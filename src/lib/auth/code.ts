/**
 * Signing in with a code sent to their inbox, no password needed (server-only).
 *
 * Someone who bought as a guest opens their hub this way: their order's email
 * is already known, they press one button, and the code both signs them in and
 * proves the address is theirs, so the order is waiting. It works for anyone
 * with an account too, which is how a member who never chose a password gets in.
 *
 * The same rules as a reset link (`./reset`): kept only as a hash, 15 minutes,
 * five tries, a few an hour for each address, never written to the outbox, and
 * the answer is the same whether or not that address has an account.
 */
import { createHash, randomInt } from 'node:crypto'
import { kvDelete, kvGet, kvSet } from '@/lib/db/kv'
import { claimByInbox, createUser, getUserByEmail, hasRealEmail, type UserRecord } from '@/lib/db/users'
import { isFounderEmail } from '@/lib/hub/founder'
import { canSendFromHub } from '@/lib/notify'
import { sendSignInCode } from '@/lib/notify/account'

const TTL_MS = 15 * 60_000
const HOUR_MS = 60 * 60_000
const MAX_TRIES = 5
const MAX_PER_HOUR = 5

interface Pending {
  codeHash: string
  expires: number
  tries: number
  /** When codes were asked for, for the hourly limit. */
  asked: number[]
}

const norm = (e: string) => e.trim().toLowerCase()
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const key = (email: string) => `signin-code:${hash(norm(email))}`

/** For the server log only: the browser is told the same thing every time. */
export type CodeOutcome = 'sent' | 'throttled' | 'failed' | 'unavailable' | 'invalid'

export async function requestSignInCode(email: string, now = Date.now()): Promise<CodeOutcome> {
  if (!canSendFromHub()) return 'unavailable'
  const to = norm(email)
  if (!/^\S+@\S+\.\S+$/.test(to) || to.length > 200 || !hasRealEmail(to)) return 'invalid'
  // A founder's address opens with their founder login; no new account is made for it here.
  if (isFounderEmail(to) && !(await getUserByEmail(to))) return 'invalid'
  const asked = ((await kvGet<Pending>(key(to)))?.asked ?? []).filter((t) => t > now - HOUR_MS)
  if (asked.length >= MAX_PER_HOUR) return 'throttled'
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await kvSet<Pending>(key(to), { codeHash: hash(`${to}:${code}`), expires: now + TTL_MS, tries: 0, asked: [...asked, now] })
  const user = await getUserByEmail(to)
  return (await sendSignInCode({ userId: user?.id ?? null, email: to, code })) ? 'sent' : 'failed'
}

export type CodeResult = { ok: true; user: UserRecord } | { ok: false; reason: 'wrong' | 'expired' | 'tries' }

/** The right code: their account, made now if there wasn't one, with the address proven. */
export async function signInWithCode(email: string, code: string, extra: { name?: string } = {}, now = Date.now()): Promise<CodeResult> {
  const to = norm(email)
  const p = await kvGet<Pending>(key(to))
  if (!p || !p.codeHash || p.expires < now) return { ok: false, reason: 'expired' }
  if (p.tries >= MAX_TRIES) return { ok: false, reason: 'tries' }
  // Counted before it's checked, so a try is never free.
  await kvSet<Pending>(key(to), { ...p, tries: p.tries + 1 })
  if (!/^\d{6}$/.test(code.trim()) || hash(`${to}:${code.trim()}`) !== p.codeHash) {
    return { ok: false, reason: p.tries + 1 >= MAX_TRIES ? 'tries' : 'wrong' }
  }
  await kvDelete(key(to))
  const had = await getUserByEmail(to)
  const user = had ?? (await createUser({ email: to, name: extra.name }))
  await claimByInbox(user)
  return { ok: true, user: (await getUserByEmail(to)) ?? user }
}

/**
 * Whether an account's email address is really theirs (server-only).
 *
 * Anyone can type anyone's address into "Create your account". Orders bought
 * as a guest are found by that address, so until it's proven an account shows
 * only the orders placed while signed in to it, never the ones found by email.
 *
 * What proves it:
 *
 *   - the 6-digit code sent to it (`./link-order`, "Ordered with this email?")
 *   - the link in the order's own receipt, which only its inbox has (`proofUrl`)
 *   - a password reset, which goes to the same inbox
 *   - signing in with Google and the rest, when they vouch for the address
 *   - a founder login on that address
 *
 * Kept as `email-proven:<userId>` with the address it was for, so it stops
 * counting if the account's address is ever changed.
 */
import { randomBytes } from 'node:crypto'
import { kvDelete, kvGet, kvSet } from '@/lib/db/kv'
import type { UserRecord } from '@/lib/db/users'

type Who = Pick<UserRecord, 'id' | 'email'>

const key = (userId: string) => `email-proven:${userId}`
const linkKey = (token: string) => `email-proof-link:${token}`
const norm = (e: string) => e.trim().toLowerCase()
/** As long as an order keeps a hub open; after that, the code still works. */
const LINK_MS = 90 * 86_400_000

export async function emailProven(user: Who): Promise<boolean> {
  if (!user.email) return false
  const p = await kvGet<{ email: string }>(key(user.id))
  return p?.email === norm(user.email)
}

export async function markEmailProven(user: Who, now = new Date()): Promise<void> {
  await kvSet(key(user.id), { email: norm(user.email), at: now.toISOString() })
}

export async function forgetEmailProof(userId: string): Promise<void> {
  await kvDelete(key(userId))
}

/**
 * Who to look up orders for: always the account, and the address only once
 * it's proven. Every member-facing read of orders goes through this.
 */
export async function ordersWho(user: Who): Promise<{ userId: string; email: string | null }> {
  // A sample member's orders are matched by its registry, on an address nobody can receive mail on.
  return { userId: user.id, email: (await emailProven(user)) ? user.email : null }
}

/** The hub's address for an email we're sending there: opening it from that inbox proves it. */
export async function proofUrl(base: string, email: string, hasAccount: boolean, now = Date.now()): Promise<string> {
  const token = randomBytes(24).toString('base64url')
  await kvSet(linkKey(token), { email: norm(email), expires: now + LINK_MS })
  return `${base}/myhub?email=${encodeURIComponent(email)}${hasAccount ? '' : '&new=1'}&key=${token}`
}

/** Someone signed in with the key from one of our emails to that address: proven. */
export async function proveWithKey(user: Who, token: unknown, now = Date.now()): Promise<boolean> {
  if (typeof token !== 'string' || !/^[\w-]{20,64}$/.test(token)) return false
  const link = await kvGet<{ email: string; expires: number }>(linkKey(token))
  if (!link || link.expires < now || link.email !== norm(user.email)) return false
  await markEmailProven(user, new Date(now))
  return true
}

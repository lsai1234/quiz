/**
 * The founders' own way into the member hub (server-only).
 *
 * A founder login works on the member hub's sign-in screen (`/myhub`) as well
 * as the Founders Hub: it opens a member account on the same email, made the
 * first time, and that hub is open without an order. Nothing about it gives a
 * member account any of the Founders Hub: the two keep separate cookies.
 *
 * It's open because the founder's password was given, never because of the
 * email on its own: signing up doesn't prove an address is yours. It closes
 * when the founder is taken off the list (`FOUNDER_n_*`).
 */
import { createUser, getUserByEmail, normaliseEmail, type UserRecord } from '@/lib/db/users'
import { kvGet, kvSet } from '@/lib/db/kv'
import { markEmailProven } from './email-proof'
import { listFounders, verifyFounder } from '@/lib/portal/auth'

const key = (userId: string) => `hub-founder:${userId}`

/** The address belongs to a founder login. */
export function isFounderEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const e = normaliseEmail(email)
  return listFounders().some((f) => f.email === e)
}

/** The founder's member account when the founder password is right (made the first time), else null. */
export async function founderHubUser(email: string, password: string, now = new Date()): Promise<UserRecord | null> {
  const founder = verifyFounder(email, password)?.founder
  if (!founder) return null
  const user = (await getUserByEmail(founder.email)) ?? (await createUser({ email: founder.email, name: founder.name === founder.email.split('@')[0] ? null : founder.name }))
  await kvSet(key(user.id), { at: now.toISOString() })
  await markEmailProven(user, now)
  return user
}

/** This account has been opened with a founder login, and that founder is still on the list. */
export async function hasFounderHub(user: Pick<UserRecord, 'id' | 'email'>): Promise<boolean> {
  return isFounderEmail(user.email) && Boolean(await kvGet(key(user.id)))
}

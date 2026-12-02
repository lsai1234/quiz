/**
 * Whether a member has finished "Set up your hub" (or said they'd rather do
 * it themselves), one key per member: `hub-welcome:<userId>`. Server-only.
 * Removed with the rest of their account on erasure.
 */
import { kvDelete, kvGet, kvSet } from '@/lib/db/kv'

interface WelcomeRecord {
  done: true
  at: string
  /** `finished` from the last screen; `dismissed` from the hub's card. */
  how: 'finished' | 'dismissed'
}

const key = (userId: string) => `hub-welcome:${userId}`

export async function welcomeDone(userId: string): Promise<boolean> {
  return Boolean((await kvGet<WelcomeRecord>(key(userId)))?.done)
}

export async function markWelcomeDone(userId: string, how: WelcomeRecord['how'], now = new Date()): Promise<void> {
  await kvSet<WelcomeRecord>(key(userId), { done: true, at: now.toISOString(), how })
}

export async function deleteWelcome(userId: string): Promise<void> {
  await kvDelete(key(userId))
}

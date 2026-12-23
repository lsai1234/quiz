/**
 * "A member needs the trainer" on both founders' phones: a comment on a
 * training plan, or a new plan waiting for its check.
 *
 * Goes to every phone on the notifications list, like an order. Same rule for
 * the lock screen: never the member's name, and never what they wrote, which
 * may be about their body. The alert opens the trainer page, where it is.
 */
import type { PushMessage } from './send'

export type TrainerAlertKind = 'comment' | 'plan-check'

/** The notification. Pure. */
export function trainerAlert(kind: TrainerAlertKind, userId: string, replyHours: number): PushMessage {
  const url = `/founderhub/trainer?member=${encodeURIComponent(userId)}`
  const within = `Members are told you usually answer within ${replyHours} hours.`
  if (kind === 'comment') {
    return { title: 'New comment for the trainer', body: `A member has commented on their training plan. ${within}`, url, tag: `trainer-comment-${userId}` }
  }
  return { title: 'Training plan to check', body: `A member’s new plan is waiting for a check. ${within}`, url, tag: `trainer-plan-${userId}` }
}

/** Tell the founders, once the member's request has been answered. Never throws. */
export async function alertFoundersOfTrainer(kind: TrainerAlertKind, userId: string, replyHours: number): Promise<void> {
  const run = async () => {
    try {
      const { getPushPrefs } = await import('./prefs')
      if (!(await getPushPrefs()).trainer) return
      const { sampleMemberIds } = await import('@/lib/samples/registry')
      if ((await sampleMemberIds()).has(userId)) return
      const { sendToDevices } = await import('./send')
      await sendToDevices(trainerAlert(kind, userId, replyHours))
    } catch (err) {
      console.error('[push] trainer alert failed:', err)
    }
  }
  try {
    const { after } = await import('next/server')
    after(run)
  } catch {
    await run()
  }
}

/**
 * The email test (Founders Hub → Settings → The quiz → "Email before the
 * stack"): the pure half.
 *
 * While it's on, a share of visitors (25% by default) are asked for their email
 * before their stack shows, and the rest see it straight away, so the hub can
 * compare the two: how many finish, give an email, see the stack, check out and
 * order.
 *
 *   asked   the email first. Required: there's no way past it without one,
 *           which is the only way to learn what asking costs
 *   open    the stack straight away, as today
 *
 * A visitor stays in their group for good. It's their bucket (the same stable
 * 0–99 the quiz and consult splits use), shuffled first, so a 25% email test
 * doesn't line up with the low buckets the quiz test uses or the high ones the
 * consult's does. `?emailGate=asked|open` pins a group, for QA and founder
 * review, while the test is on.
 *
 * Off by default: nobody is asked until a founder switches it on.
 */

import { BUCKET_COUNT } from './assignment'

export type EmailGateGroup = 'asked' | 'open'

export interface EmailGateSettings {
  on: boolean
  /** Percentage of visitors asked for their email. 0–100. */
  share: number
}

export const DEFAULT_EMAIL_GATE: EmailGateSettings = { on: false, share: 25 }

/** Cookie pinning a group outright, set from `?emailGate=`. */
export const EMAIL_GATE_COOKIE = 'chrgd_email_gate'

const clampShare = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

/** The bucket, shuffled: 37 shares no factor with 100, so every bucket lands somewhere different and the test is independent of the other splits. */
export function shuffledBucket(bucket: number): number {
  return (bucket * 37 + 11) % BUCKET_COUNT
}

/** A visitor's group, or null while the test is off. No bucket yet: open, as today. */
export function emailGateGroup(bucket: number | null, settings: EmailGateSettings, pinned?: EmailGateGroup | null): EmailGateGroup | null {
  if (!settings.on) return null
  if (pinned) return pinned
  if (bucket === null || !Number.isInteger(bucket)) return 'open'
  return shuffledBucket(bucket) < clampShare(settings.share) ? 'asked' : 'open'
}

export function parseEmailGateGroup(v: unknown): EmailGateGroup | null {
  return v === 'asked' || v === 'open' ? v : null
}

/** Settings from storage or a request, made safe. */
export function normaliseEmailGate(raw: unknown): EmailGateSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    on: r.on === true,
    share: typeof r.share === 'number' && Number.isFinite(r.share) ? clampShare(r.share) : DEFAULT_EMAIL_GATE.share,
  }
}

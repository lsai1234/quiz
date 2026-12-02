/**
 * "Set up your hub": the first-time setup, as its own experience
 * (`/myhub/welcome`). Which steps a member sees is worked out here, from what
 * their hub has in it; safe in the browser.
 *
 *   hello     what's in their hub, and what the next few minutes set up
 *   day       when they get up, go to bed and train (only with a guide)
 *   ready     the readiness questions before a first training plan
 *   setup     their week, from their answers, then the plan is built
 *   trainer   who checks their plan, and how to ask for a change
 *   done      where everything lives
 *
 * Each step is there only when it's theirs and switched on; with nothing to
 * set up there's no setup at all, and they go straight to the hub.
 */

export type WelcomeStep = 'hello' | 'day' | 'ready' | 'setup' | 'trainer' | 'done'

export interface WelcomeInput {
  /** Their hub is open (a plan running, or within 90 days of an order). */
  open: boolean
  /** They have a stack guide whose times can be set. */
  guide: boolean
  /** Training, when it's switched on and theirs; null otherwise. */
  training: { allowed: boolean; ready: boolean; hasPlan: boolean } | null
  /** The trainer is live. */
  trainer: boolean
}

export function welcomeSteps(input: WelcomeInput): WelcomeStep[] {
  if (!input.open) return []
  const middle: WelcomeStep[] = []
  if (input.guide) middle.push('day')
  const t = input.training
  if (t?.allowed && !t.hasPlan) {
    if (!t.ready) middle.push('ready')
    middle.push('setup')
  }
  if (input.trainer) middle.push('trainer')
  return middle.length ? ['hello', ...middle, 'done'] : []
}

/** Where they arrived from, for the first screen's opening line. */
export type WelcomeArrival = 'joined' | 'arrived' | null

/** Reads `?from=` safely. */
export function arrivalFrom(raw: string | null): WelcomeArrival {
  return raw === 'joined' ? 'joined' : raw === 'arrived' ? 'arrived' : null
}

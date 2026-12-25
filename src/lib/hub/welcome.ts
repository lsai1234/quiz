/**
 * The first time in the hub (`/myhub/welcome`): the training setup, with the
 * line for where they've come from. Only training needs setting up before
 * there's anything to see; everything else (when they get up, who Jack is)
 * waits where it's used. Safe in the browser.
 */

export interface WelcomeInput {
  /** Their hub is open (a plan running, or within 90 days of an order). */
  open: boolean
  /** Training, when it's switched on and theirs; null otherwise. */
  training: { allowed: boolean; hasPlan: boolean } | null
}

/** There's a week to build. Without one they go straight to the hub. */
export const needsSetup = ({ open, training }: WelcomeInput): boolean => open && Boolean(training?.allowed && !training.hasPlan)

/** Where they arrived from, for the first screen's opening line. */
export type WelcomeArrival = 'joined' | 'arrived' | null

/** Reads `?from=` safely. */
export function arrivalFrom(raw: string | null): WelcomeArrival {
  return raw === 'joined' ? 'joined' : raw === 'arrived' ? 'arrived' : null
}

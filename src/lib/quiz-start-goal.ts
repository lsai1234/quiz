import { goalSetupFor } from '@/lib/goals/setup'
import type { Goal } from '@/lib/types'

/**
 * A goal the quiz opens with already ticked, from a goal's own screen
 * (`/quiz?goal=muscle`, `components/entry/GoalLanding`). Starting from that
 * screen is the first answer, so the quiz skips "What's the main goal?",
 * starts on the goal's track, and shows the goal as a ticked chip with "Add
 * another goal" on its first question.
 *
 * Every goal in `lib/goals/setup.ts` is accepted, by its public slug or the
 * quiz's own id. Anything else opens the chooser, with no error.
 *
 * The parameter is taken off the address once the quiz starts, so a refresh
 * does not start it over again. Quiz v1 reads the goal from the store's
 * answers; quiz v2 builds its interview on first mount and reads it from here
 * (`pendingStartGoal`), so the founder's budget for the track still seeds that
 * interview as usual.
 */
export const START_GOAL_PARAM = 'goal'

/** The goal a query string asks for (as the quiz's own id), or null when it asks for none we know. */
export function startGoalFrom(search: string): Goal | null {
  return goalSetupFor(new URLSearchParams(search).get(START_GOAL_PARAM))?.goal ?? null
}

/**
 * The shop banner's goal link: the quiz, started straight away from the goal
 * (`start=quiz`), because tapping the goal on the banner was the first answer.
 * Without `start=quiz` the same address shows the goal's own screen.
 */
export function startGoalHref(goal: Goal): string {
  const slug = goalSetupFor(goal)?.slug ?? goal
  return `/quiz?${START_GOAL_PARAM}=${encodeURIComponent(slug)}&start=quiz`
}

let chip: Goal | null = null

/**
 * The quiz was started from a goal's screen: its first question shows the
 * goal as a ticked chip, and the question count leaves the goal question out.
 * In memory only, for this visit; cleared once they open the goals.
 */
export function setGoalChip(goal: Goal | null): void {
  chip = goal
}

export function goalChip(): Goal | null {
  return chip
}

let pending: Goal | null = null

/** Held for quiz v2 until its interview exists. In memory only: one visit. */
export function setPendingStartGoal(goal: Goal | null): void {
  pending = goal
}

export function pendingStartGoal(): Goal | null {
  return pending
}

/**
 * `/quiz?start=consult`: open the Amp Consult straight away, for the shop
 * banner's "Or ask Amp". Honoured only where the quiz page offers the consult
 * at all (the hub's rollout); with the consult off it shows the homepage.
 */
export const START_PARAM = 'start'
export const CONSULT_START_HREF = `/quiz?${START_PARAM}=consult`

export function wantsConsult(search: string): boolean {
  return new URLSearchParams(search).get(START_PARAM) === 'consult'
}

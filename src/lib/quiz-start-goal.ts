import { goalSetupFor, type GoalTrack } from '@/lib/goals/setup'
import type { Goal } from '@/lib/types'

/**
 * The goals the quiz opens with already ticked: every one picked on the
 * chooser (`/quiz`, as many as they like), or the one from a goal's own screen
 * (`/quiz?goal=muscle`, `components/entry/GoalLanding`). Picking them is the
 * first answer, so the quiz skips "What's the main goal?", starts on the track
 * they need, and shows them as ticked chips with "Add another goal" on its
 * first question.
 *
 * Every goal in `lib/goals/setup.ts` is accepted, by its public slug or the
 * quiz's own id. Anything else opens the chooser, with no error.
 *
 * The parameter is taken off the address once the quiz starts, so a refresh
 * does not start it over again. Quiz v1 reads the goal from the store's
 * answers; quiz v2 builds its interview on first mount and reads it from here
 * (`pendingStartGoals`), so the founder's budget for the track still seeds that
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

let chips: Goal[] = []

/**
 * The quiz was started with goals already picked (on the chooser, or a goal's
 * own screen): its first question shows them as ticked chips, and the question
 * count leaves the goal question out. In memory only, for this visit; cleared
 * once they open the goals.
 */
export function setGoalChips(goals: readonly Goal[]): void {
  chips = [...goals]
}

export function goalChips(): Goal[] {
  return chips
}

let pending: Goal[] = []

/** Held for quiz v2 until its interview exists. In memory only: one visit. */
export function setPendingStartGoals(goals: readonly Goal[]): void {
  pending = [...goals]
}

export function pendingStartGoals(): Goal[] {
  return pending
}

/**
 * The track the picked goals need: any training goal asks how they train
 * (that track covers the everyday goals too); everyday goals alone don't.
 */
export function trackForGoals(goals: readonly Goal[]): GoalTrack {
  return goals.some((g) => goalSetupFor(g)?.track === 'performance') ? 'performance' : 'wellbeing'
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

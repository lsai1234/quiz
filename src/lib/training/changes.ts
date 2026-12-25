/**
 * Making plan changes clear (pure; safe in the browser).
 *
 *   impactOf     what a change does to the week before it's made: how many
 *                exercises stay, whether it's a new week, and anything someone
 *                chose that would go (the trainer's changes, their own swaps)
 *   logChange    "What's changed": each change in words, when and by whom
 *
 * A small change (a swap, moving a day, a lighter session) just happens. One
 * that builds a new week, or would replace something chosen, is shown first.
 */

import { exerciseOf } from './library'
import type { PlanChange, StrengthSession, TrainingPlan } from './types'

/** Changes kept on a plan: enough for a few weeks of them. */
export const CHANGES_KEEP = 30

export interface ChangeImpact {
  /** A new week: most of the exercises are replaced. */
  rebuilds: boolean
  /** Exercises that stay, of the ones there now. */
  kept: number
  total: number
  /** Chosen ones that would go: the trainer's changes and their own swaps. */
  lost: { name: string; by: 'trainer' | 'you'; trainer?: string }[]
}

const strengthOf = (plan: Pick<TrainingPlan, 'sessions'>) => plan.sessions.filter((s): s is StrengthSession => s.type === 'strength')

/** What going from `before` to `after` does to the exercises. */
export function impactOf(before: Pick<TrainingPlan, 'sessions'>, after: Pick<TrainingPlan, 'sessions'> | null): ChangeImpact {
  const was = strengthOf(before).flatMap((s) => s.exercises)
  const afterEx = after ? strengthOf(after).flatMap((s) => s.exercises) : []
  const now = new Set(afterEx.map((x) => x.id))
  // The trainer's change survives only if it's still there as theirs (an exercise kept with its sets reset has lost it).
  const trainerKept = new Set(afterEx.filter((x) => x.changedBy).map((x) => x.id))
  const kept = was.filter((x) => now.has(x.id)).length
  const lost = was
    .filter((x) => (x.changedBy ? !trainerKept.has(x.id) : (x.swapped || x.mine) && !now.has(x.id)))
    .map((x) => ({
      name: exerciseOf(x)?.name ?? x.id,
      by: x.changedBy ? ('trainer' as const) : ('you' as const),
      ...(x.changedBy ? { trainer: x.changedBy.name } : {}),
    }))
  // A new week: the sessions themselves change (a new split, more or fewer days), or most exercises do.
  const sessionsBefore = strengthOf(before).map((s) => s.id).sort().join()
  const sessionsAfter = after ? strengthOf(after).map((s) => s.id).sort().join() : ''
  const rebuilds = was.length > 0 && (sessionsBefore !== sessionsAfter || kept / was.length < 0.5)
  return { rebuilds, kept, total: was.length, lost }
}

/** Whether a change should be shown before it's made: a new week, or something chosen would go. */
export const needsConfirm = (impact: ChangeImpact) => impact.rebuilds || impact.lost.length > 0

/** A change, added to "What's changed". */
export function logChange(plan: TrainingPlan, change: Omit<PlanChange, 'at'>, now: Date): TrainingPlan {
  const entry: PlanChange = { at: now.toISOString(), ...change }
  return { ...plan, changes: [entry, ...(plan.changes ?? [])].slice(0, CHANGES_KEEP) }
}

/**
 * A missed session finds a home (Phase 3). Pure; safe in the browser.
 *
 * A session whose day has passed this week, not done: it moves to the next
 * free day this week if there is one (for this week only; Monday puts it back
 * on its own day), or it's dropped for this week, said plainly, with nothing
 * to catch up.
 */
import { mondayOf, sortSessions, weekdayOf } from './generate'
import type { Session, TrainingPlan, Weekday } from './types'

/**
 * A plan built part-way through a week never had the days before it: they
 * weren't planned, so they aren't missed and don't count against the week.
 */
export function neverPlanned(plan: Pick<TrainingPlan, 'createdAt' | 'weekOf'>, s: Pick<Session, 'day' | 'done' | 'movedFrom'>): boolean {
  if (s.done || s.movedFrom != null) return false
  const built = new Date(plan.createdAt)
  return Number.isFinite(built.getTime()) && mondayOf(built) === plan.weekOf && s.day < weekdayOf(built)
}

/** Sessions this week whose day has gone, not done, not already moved or dropped. */
export function missedSessions(plan: TrainingPlan, today: Weekday, monday: string): Session[] {
  if (plan.weekOf !== monday) return []
  // Race day doesn't move: a race not ticked is a result to add, not a session to fit in.
  return plan.sessions.filter((s) => s.day < today && !s.done && !s.skipped && s.movedFrom == null && s.id !== 'r-race' && !neverPlanned(plan, s))
}

/** The next day from today to Sunday with nothing on it, or null. */
export function nextFreeDay(plan: TrainingPlan, today: Weekday): Weekday | null {
  const busy = new Set(plan.sessions.filter((s) => !s.skipped).map((s) => s.day))
  for (let d = today; d <= 6; d++) if (!busy.has(d as Weekday)) return d as Weekday
  return null
}

/** Move it to that day for this week, or drop it for this week. */
export function rehome(plan: TrainingPlan, sessionId: string, to: Weekday | null, now: Date): TrainingPlan {
  const s = plan.sessions.find((x) => x.id === sessionId)
  if (!s || s.done) return plan
  const sessions = plan.sessions.map((x) => (x.id !== sessionId ? x : to === null ? { ...x, skipped: true } : { ...x, movedFrom: x.movedFrom ?? x.day, day: to }))
  return { ...plan, sessions: sortSessions(sessions), updatedAt: now.toISOString() }
}

/**
 * How a plan reads on screen: names, lengths, the line under each exercise,
 * what's next. Words from `./copy` and the library only. Pure; safe in the
 * browser.
 */
import { ACTIVITIES, exerciseById, exerciseOf } from './library'
import { mobilityMoves, sessionMinutes, splitMobility } from './generate'
import { MOBILITY_MINUTES, goalsOf, mobilityAfterRuns } from './goal-picks'
import { neverPlanned } from './missed'
import { isRun } from './run'
import { runSummary, runTitle } from './run-view'
import { ACTIVITY_LABEL, BALANCED, EXPERIENCE_COPY, GOAL_COPY, INTENSITY_COPY, KIT_SHORT, TEMPLATE_COPY, TRAINING_COPY as C, WEEKDAY_LONG, WEEKDAY_SHORT, areasPhrase } from './copy'
import type { GoalPick, PlannedExercise, Session, TrainingPlan, TrainingPrefs, Weekday } from './types'

export function sessionTitle(s: Session): string {
  if (s.name) return s.name
  if (s.type === 'strength') return TEMPLATE_COPY[s.template]
  return isRun(s) ? runTitle(s.run) : ACTIVITIES[s.activity].name
}

/** An exercise's name in this plan: the library's, or theirs. */
export const nameOf = (plan: Pick<TrainingPlan, 'mine'>, id: string): string => exerciseById(id)?.name ?? plan.mine?.find((m) => m.id === id)?.name ?? id

export function sessionLength(s: Session): number {
  return s.type === 'strength' ? sessionMinutes(s) : s.minutes
}

/** "About 45 min · 6 exercises", "30 min · Easy", or a run's "8 km · about 55 min · Easy". */
export function sessionSummary(s: Session, prefs?: TrainingPrefs): string {
  // Mobility on top is said as what it is, not lost in the total.
  if (s.type === 'strength' && splitMobility(s.template, s.exercises).mobility.length) return `${C.aboutMinutes(Math.max(10, sessionLength(s) - MOBILITY_MINUTES))}${C.plusMobility(MOBILITY_MINUTES)}`
  if (isRun(s) && prefs && mobilityAfterRuns(prefs) && s.run.kind !== 'race') return `${runSummary(s.run, s.minutes)}${C.plusMobility(MOBILITY_MINUTES)}`
  if (s.type === 'strength' && !s.exercises.length) return C.emptySession
  if (s.type === 'strength') return `${C.aboutMinutes(sessionLength(s))} · ${C.exercisesCount(s.exercises.length)}`
  if (isRun(s)) return `${runSummary(s.run, s.minutes)} · ${INTENSITY_COPY[s.intensity]}`
  return `${s.minutes} min · ${INTENSITY_COPY[s.intensity]}`
}

/** The mobility after a run, for someone running and moving better: worked out, not kept. */
export const runMobility = (s: Session, plan: Pick<TrainingPlan, 'prefs' | 'seed'>): PlannedExercise[] =>
  isRun(s) && s.run.kind !== 'race' && mobilityAfterRuns(plan.prefs) ? mobilityMoves(plan.prefs, plan.seed + s.day) : []

/** What they're after, in their order: "Get stronger, then run more". */
export function goalsLine(prefs: Pick<TrainingPrefs, 'focus' | 'goals' | 'goalNote'>): string {
  const words = goalsOf(prefs).map((g) => (g === 'other' && prefs.goalNote ? prefs.goalNote : GOAL_COPY[g]))
  if (!words.length) return BALANCED
  return words.map((w, i) => (i ? w.charAt(0).toLowerCase() + w.slice(1) : w)).join(', then ')
}

/** "3 × 8–10", or "3 × 30–40 s". */
export function doseLine(p: PlannedExercise): string {
  const ex = exerciseOf(p)
  return ex?.unit === 'seconds' ? C.setsSeconds(p.sets, p.low, p.high) : C.setsReps(p.sets, p.low, p.high)
}

export function progressOf(plan: TrainingPlan): { done: number; planned: number } {
  // One dropped for this week isn't one still to do; nor is one from before the plan was built.
  return { done: plan.sessions.filter((s) => s.done).length, planned: plan.sessions.filter((s) => s.done || (!s.skipped && !neverPlanned(plan, s))).length }
}

/** The next session not yet done, from today on (or the first left this week). */
export function nextSession(plan: TrainingPlan, today: Weekday): Session | null {
  const open = plan.sessions.filter((s) => !s.done && !s.skipped)
  return open.find((s) => s.day >= today) ?? null
}

export function dayName(d: Weekday): string {
  return WEEKDAY_LONG[d]
}

export function activityLabel(kind: keyof typeof ACTIVITY_LABEL): string {
  return ACTIVITY_LABEL[kind]
}

/** "22 February", from an ISO date. */
export function longDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

/** Their goals as the hub lists them: running is one whenever it's in their week. */
export function planGoals(plan: Pick<TrainingPlan, 'prefs' | 'run'>): GoalPick[] {
  const goals = goalsOf(plan.prefs)
  return plan.run && !goals.includes('run') ? [...goals, 'run'] : goals
}

type Days = Pick<TrainingPrefs, 'days' | 'minutes' | 'minutesOn' | 'equipment' | 'experience' | 'avoid'>
/** "3 days (Mon, Wed, Fri) · 45 min · Gym, some experience · working around knees". */
export function daysLine(prefs: Days): string {
  const days = [...prefs.days].sort((a, b) => a - b)
  return [
    `${days.length} day${days.length === 1 ? '' : 's'}${days.length ? ` (${days.map((d) => WEEKDAY_SHORT[d]).join(', ')})` : ''}`,
    prefs.minutesOn ? C.minutesVary(prefs.minutes) : `${prefs.minutes} min`,
    `${KIT_SHORT[prefs.equipment] ?? prefs.equipment}, ${(EXPERIENCE_COPY[prefs.experience]?.label ?? prefs.experience).toLowerCase()}`,
    prefs.avoid.length ? `working around ${areasPhrase(prefs.avoid)}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Their setup in one line, for the trainer: what they're after, then the days. */
export const setupLine = (prefs: Days & Pick<TrainingPrefs, 'focus' | 'goals' | 'goalNote'>): string => `${goalsLine(prefs)} · ${daysLine(prefs)}`

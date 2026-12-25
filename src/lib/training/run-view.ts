/**
 * How a running plan reads: distances, times, paces, a run's steps in words,
 * and the goal in one line. Words from `./run-copy` only. Pure; safe in the
 * browser.
 */
import { AIM_COPY, DISTANCE_COPY, EFFORT_COPY, RUN_COPY as R, RUN_KIND_COPY, daysPhrase } from './run-copy'
import { isOngoing, raceDayOf, runPaces, runStatus } from './run'
import type { RunDistance, RunEffort, RunPiece, RunPlan, RunSetup, RunStep, RunWorkout, TrainingPlan } from './types'

/** "8 km", "4.5 km", "21.1 km". */
export const kmText = (km: number): string => `${Number.isInteger(km) ? km : Math.round(km * 10) / 10} km`

/** "28:30", "1:58:20". */
export function timeText(sec: number): string {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** "8 min", "45 sec", "1½ min" as "90 sec". */
export function spanText(sec: number): string {
  return sec % 60 === 0 ? `${sec / 60} min` : `${sec} sec`
}

/** "5:05 to 5:20", or one pace. */
export const bandText = ([a, b]: [number, number]): string => (a === b ? timeText(a) : `${timeText(a)} to ${timeText(b)}`)

const amount = (p: RunPiece) => (p.km != null ? kmText(p.km) : spanText(p.sec ?? 0))

/** The pace for an effort, when there's one to give. */
export function paceFor(effort: RunEffort, s: Pick<RunSetup, 'distance' | 'targetSec' | 'recent'>): string | null {
  const p = runPaces(s)
  if (effort === 'goal') return p.goal ? timeText(p.goal) : null
  if (effort === 'easy' || effort === 'steady' || effort === 'tempo' || effort === 'fast') {
    const band = p[effort]
    return band ? bandText(band) : null
  }
  return null
}

/** "5 × 1 km quick, with 2 min easy between", "8 km easy". */
export function stepText(step: RunStep): string {
  const on = `${amount(step.on)} ${EFFORT_COPY[step.on.effort]}`
  if (!step.reps || step.reps <= 1) return on
  return `${step.reps} × ${on}${step.off ? `, with ${amount(step.off)} ${EFFORT_COPY[step.off.effort]} between` : ''}`
}

/** The whole run in a line, for the calendar and the trainer: "2 km easy · 5 × 1 km quick, … · 1.5 km easy". */
export const runLine = (w: RunWorkout): string => w.steps.map(stepText).join(' · ')

/** "Long run, 14 km". The run-walk sessions and the race name themselves. */
export function runTitle(w: RunWorkout): string {
  return RUN_KIND_COPY[w.kind].title
}

/** "14 km · about 95 min · Easy" pieces, without the intensity. */
export const runSummary = (w: RunWorkout, minutes: number): string => (w.kind === 'run-walk' ? `About ${minutes} min` : `${kmText(w.km)} · about ${minutes} min`)

/** "Half marathon in 1:55:00"; without an event, what they're running for: "Go further, up to 10 km". */
export function goalText(s: Pick<RunSetup, 'mode' | 'aim' | 'topKm' | 'distance' | 'targetSec'>): string {
  if (isOngoing(s)) {
    const name = AIM_COPY[s.aim ?? 'steady'].label
    return s.topKm ? R.upTo(name, kmText(s.topKm)) : name
  }
  return R.goalLine(DISTANCE_COPY[s.distance].name, s.targetSec != null ? timeText(s.targetSec) : null)
}

/** "11 April" (with the year when it isn't this one). */
export function dayText(ymd: string, today?: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(today && today.slice(0, 4) !== ymd.slice(0, 4) ? { year: 'numeric' } : {}), timeZone: 'UTC' })
}
export const shortDay = (ymd: string): string => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** The running goal in one line, for whoever checks the plan. */
export function runSetupLine(plan: Pick<TrainingPlan, 'weekOf'>, run: RunPlan): string {
  const st = runStatus(plan, run)
  const base = { none: 'not running yet', '3k': 'runs 2 to 4 km now', '5k': 'runs 5 km now', '10k': 'runs 10 km now', '15k': 'runs 15 km or more now' }[run.base]
  return [
    `Running: ${goalText(run)}`,
    isOngoing(run) ? 'no event, rolls on' : run.raceOn ? `race on ${dayText(raceDayOf(run), plan.weekOf)}` : `no race day, ${run.weeks} weeks`,
    base,
    run.recent ? `recent ${DISTANCE_COPY[run.recent.distance as RunDistance].name} ${timeText(run.recent.sec)}` : null,
    `${run.days.length} run${run.days.length === 1 ? '' : 's'} a week (${daysPhrase(run.days, true)})`,
    st.week && !isOngoing(run) ? `week ${st.week} of ${st.weeks}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

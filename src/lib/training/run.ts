/**
 * Running plans: a 5K, 10K, half marathon or marathon, planned week by week
 * around the training they already do. Pure; safe in the browser.
 *
 * They say what they're running for (to finish, or a time), when (a race day,
 * or none), how far they can run now, and which days they run. From that:
 *
 *   the weeks    built back from race day: the long run grows by small steps
 *                (`stepUp`), every fourth week is lighter, the last weeks ease
 *                down, and race week holds two short runs and the race
 *   each week    one long run, one session with some pace in it (hills, then
 *                tempo and intervals, then the pace for the day), the rest easy
 *   the paces    from a recent time, or from their target; by feel without either
 *
 * It fits the rest of the plan rather than sitting beside it: midweek runs keep
 * to their time per session, the harder run stays clear of leg days and the
 * long run, a busy week shortens them, and anyone working around their knees,
 * ankles or hips gets easy runs only. When long runs are missed, the next one
 * steps back to what they've actually been running.
 *
 * Without an event (`mode: 'ongoing'`) it goes in blocks of four weeks, three
 * full and one lighter, and rolls on until they change it: no taper and no race
 * week. What they're after decides what moves: nothing (`steady`), a faster run
 * a week (`quicker`), the long run in small steps up to the longest they'd like
 * (`further`), or both.
 *
 * Someone starting from nothing runs and walks for eight weeks first. A race
 * too close for a safe build isn't planned at all: `runFit` says how many weeks
 * it needs (`minWeeks`).
 */
import type {
  ActivitySession,
  Area,
  Intensity,
  RunBase,
  RunDistance,
  RunEffort,
  RunEntry,
  RunKind,
  RunPiece,
  RunPlan,
  RunSetup,
  RunStep,
  RunWorkout,
  Session,
  TrainingPlan,
  TrainingPrefs,
  Weekday,
} from './types'
import { RUN_AIMS, RUN_BASES, RUN_DISTANCES } from './types'

export const DISTANCE_KM: Record<RunDistance, number> = { '5k': 5, '10k': 10, half: 21.1, marathon: 42.2 }
export const BASE_KM: Record<RunBase, number> = { none: 0, '3k': 3, '5k': 5, '10k': 10, '15k': 15 }
/** Runs a week, by where they're starting from. */
export const RUNS_PER_WEEK: Record<RunBase, { min: number; max: number }> = {
  none: { min: 1, max: 3 },
  '3k': { min: 1, max: 4 },
  '5k': { min: 1, max: 5 },
  '10k': { min: 1, max: 6 },
  '15k': { min: 1, max: 6 },
}
export const MAX_WEEKS = 52
export const RUN_LOG_KEEP = 250
/** Weeks of running and walking before someone new to it runs 5 km straight through. */
export const WALK_WEEKS = 8

/** The longest run: the least that's enough, to finish, and for a time from 10 km or more. */
const PEAK: Record<RunDistance, { min: number; finish: number; strong: number }> = {
  '5k': { min: 4, finish: 6, strong: 9 },
  '10k': { min: 8, finish: 10, strong: 13 },
  half: { min: 16, finish: 18, strong: 20 },
  marathon: { min: 28, finish: 30, strong: 32 },
}
/** Weeks easing down before race week. */
const TAPER: Record<RunDistance, number[]> = { '5k': [], '10k': [], half: [0.6], marathon: [0.65, 0.4] }
/** The fewest weeks for each, however fit they are, and the usual length. */
const LENGTH: Record<RunDistance, { min: number; usual: number }> = {
  '5k': { min: 4, usual: 8 },
  '10k': { min: 5, usual: 8 },
  half: { min: 7, usual: 12 },
  marathon: { min: 11, usual: 16 },
}
/** Areas that mean easy running only. */
const EASY_ONLY: Area[] = ['knees', 'ankles', 'hips']

const DAY = 86_400_000
const at = (ymd: string) => Date.parse(`${ymd}T12:00:00Z`)
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** Half-kilometres up to 10 km, whole ones above. */
const roundKm = (km: number) => (km < 10 ? Math.round(km * 2) / 2 : Math.round(km))
const roundTo = (v: number, to: number) => Math.round(v / to) * to

export const mondayOn = (date: string): string => {
  const d = new Date(at(date))
  return ymd(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY)
}
export const weekdayOn = (date: string): Weekday => ((new Date(at(date)).getUTCDay() + 6) % 7) as Weekday
export const addDays = (date: string, n: number): string => ymd(at(date) + n * DAY)
const weeksBetween = (a: string, b: string) => Math.round((at(b) - at(a)) / (7 * DAY))

/* ── The build ──────────────────────────────────────────────────────────── */

/** The most the long run grows from one full week to the next. */
export function stepUp(km: number): number {
  if (km < 10) return 1
  return km < 16 ? 2 : 2.5
}

/** Running with no event at the end. */
export const isOngoing = (s: Pick<RunSetup, 'mode'>): boolean => s.mode === 'ongoing'
/** The long run grows. */
const goesFurther = (s: Pick<RunSetup, 'aim'>) => s.aim === 'further' || s.aim === 'both'
/** A faster run in the week. */
const goesQuicker = (s: Pick<RunSetup, 'aim'>) => s.aim === 'quicker' || s.aim === 'both'
/** The longest runs they can choose to work up to. */
export const TOP_KM = [5, 8, 10, 13, 16, 21, 30] as const
/** The ones worth offering from here; the first is what we suggest. */
export const topChoices = (base: RunBase): number[] => TOP_KM.filter((km) => km > BASE_KM[base]).slice(0, 4)
/** Weeks shown ahead when there's no last one. */
const BLOCK = 4

/** Aiming for a time, from 10 km or more: the longer peak and pace inside long runs. */
const strong = (s: Pick<RunSetup, 'targetSec' | 'base'>) => s.targetSec != null && BASE_KM[s.base] >= 10

/** Where the long run starts: what they can run now, or three-quarters of the longest it'll be if that's less. */
function startKm(base: RunBase, peak: number): number {
  const now = BASE_KM[base] || 5
  return Math.min(now, Math.max(5, roundKm(peak * 0.75)))
}

/** The long runs from `start` to `peak`, one full week at a time, at the most they may grow. */
function ladder(start: number, peak: number): number[] {
  const out = [start]
  while (out[out.length - 1] < peak) out.push(Math.min(peak, out[out.length - 1] + stepUp(out[out.length - 1])))
  return out
}

/** Is build week n of b lighter? Every fourth, counted back so the longest run is never one, and never in the first two. */
const isLighter = (n: number, b: number) => n > 2 && (b - n) % 4 === 3

const fullWeeks = (b: number) => Array.from({ length: b }, (_, i) => i + 1).filter((n) => !isLighter(n, b)).length

/** Weeks needed to build to `peak`, with the easing down and race week. */
function weeksTo(distance: RunDistance, base: RunBase, peak: number): number {
  const steps = ladder(startKm(base, peak), peak).length
  let b = 1
  while (fullWeeks(b) < steps) b++
  const total = b + TAPER[distance].length + 1
  // From nothing: the run-walk weeks come first, and end at 5 km.
  if (base === 'none') return WALK_WEEKS + (distance === '5k' ? 1 : total)
  return total
}

/** The fewest weeks this can be done in from here without rushing the long run. */
export function minWeeks(distance: RunDistance, base: RunBase): number {
  return Math.max(LENGTH[distance].min, weeksTo(distance, base, PEAK[distance].min))
}

/** How long a plan with no race day runs for. */
export function usualWeeks(s: Pick<RunSetup, 'distance' | 'base' | 'targetSec'>): number {
  const peak = strong(s) ? PEAK[s.distance].strong : PEAK[s.distance].finish
  if (s.base === 'none' && s.distance === '5k') return minWeeks('5k', 'none')
  return Math.max(LENGTH[s.distance].usual, weeksTo(s.distance, s.base, peak))
}

export type RunWeekKind = 'run-walk' | 'build' | 'lighter' | 'taper' | 'race'

export interface RunWeek {
  n: number
  /** Its Monday. */
  weekOf: string
  kind: RunWeekKind
  /** The long run; 0 in run-walk weeks and race week. */
  longKm: number
}

/** Weeks 1 to `count` of running without an event: three full, one lighter, and round again. */
function ongoingWeeks(p: Pick<RunPlan, 'aim' | 'topKm' | 'base' | 'startedOn'>, count: number): RunWeek[] {
  const walk = p.base === 'none' ? WALK_WEEKS : 0
  const from = BASE_KM[p.base] || 5
  const rungs = goesFurther(p) ? ladder(from, Math.max(from, p.topKm ?? from)) : [from]
  let full = 0
  return Array.from({ length: Math.max(1, count) }, (_, i): RunWeek => {
    const n = i + 1
    const weekOf = addDays(p.startedOn, i * 7)
    if (n <= walk) return { n, weekOf, kind: 'run-walk', longKm: 0 }
    const now = rungs[Math.min(rungs.length - 1, Math.max(0, full - 1))]
    if (n % BLOCK === 0) return { n, weekOf, kind: 'lighter', longKm: roundKm(now * 0.7) }
    full++
    return { n, weekOf, kind: 'build', longKm: rungs[Math.min(rungs.length - 1, full - 1)] }
  })
}

/** Every week from the first to race week (or `through`, when it rolls on): its kind and its long run. */
export function runWeeks(p: Pick<RunPlan, 'mode' | 'aim' | 'topKm' | 'distance' | 'base' | 'targetSec' | 'weeks' | 'startedOn'>, through?: number): RunWeek[] {
  if (isOngoing(p)) return ongoingWeeks(p, through ?? BLOCK * 2)
  const taper = TAPER[p.distance]
  const walk = p.base === 'none' ? (p.distance === '5k' ? p.weeks - 1 : WALK_WEEKS) : 0
  const b = Math.max(0, p.weeks - 1 - taper.length - walk)
  const want = strong(p) ? PEAK[p.distance].strong : PEAK[p.distance].finish
  const full = Math.max(1, fullWeeks(b))
  // As far as the weeks allow, never faster than the ladder.
  const rungs = ladder(startKm(p.base, want), want)
  const reach = Math.min(rungs.length - 1, full - 1)
  const peak = rungs[reach]
  const longAt = (i: number) => {
    const t = full > 1 ? (i * reach) / (full - 1) : reach
    const lo = Math.floor(t)
    return roundKm(rungs[lo] + ((rungs[lo + 1] ?? rungs[lo]) - rungs[lo]) * (t - lo))
  }
  const out: RunWeek[] = []
  let i = 0
  let last = longAt(0)
  for (let n = 1; n <= p.weeks; n++) {
    const weekOf = addDays(p.startedOn, (n - 1) * 7)
    if (n <= walk) out.push({ n, weekOf, kind: 'run-walk', longKm: 0 })
    else if (n === p.weeks) out.push({ n, weekOf, kind: 'race', longKm: 0 })
    else if (n > walk + b) out.push({ n, weekOf, kind: 'taper', longKm: roundKm(peak * taper[n - walk - b - 1]) })
    else if (isLighter(n - walk, b)) out.push({ n, weekOf, kind: 'lighter', longKm: roundKm(last * 0.7) })
    else {
      last = longAt(i++)
      out.push({ n, weekOf, kind: 'build', longKm: last })
    }
  }
  return out
}

/* ── Paces ──────────────────────────────────────────────────────────────── */

/** The same effort over another distance (Riegel). */
export function equivalentSec(sec: number, from: RunDistance, to: RunDistance): number {
  return sec * Math.pow(DISTANCE_KM[to] / DISTANCE_KM[from], 1.06)
}

export interface RunPaces {
  /** What they came from: a recent time, their target, or neither (by feel). */
  from: 'recent' | 'target' | null
  /** Seconds a kilometre, quicker to slower; null when it's by feel. */
  easy: [number, number] | null
  steady: [number, number] | null
  tempo: [number, number] | null
  fast: [number, number] | null
  /** The pace for the day: their target's, or their recent time's over that distance. */
  goal: number | null
}

export function runPaces(s: Pick<RunSetup, 'distance' | 'targetSec' | 'recent'>): RunPaces {
  const from = s.recent ? 'recent' : s.targetSec != null ? 'target' : null
  if (!from) return { from, easy: null, steady: null, tempo: null, fast: null, goal: null }
  const ten = (s.recent ? equivalentSec(s.recent.sec, s.recent.distance, '10k') : equivalentSec(s.targetSec!, s.distance, '10k')) / 10
  const band = (lo: number, hi: number): [number, number] => [roundTo(ten * lo, 5), roundTo(ten * hi, 5)]
  const goalSec = s.targetSec ?? equivalentSec(s.recent!.sec, s.recent!.distance, s.distance)
  return { from, easy: band(1.22, 1.38), steady: band(1.1, 1.16), tempo: band(1.03, 1.08), fast: band(0.94, 0.98), goal: Math.round(goalSec / DISTANCE_KM[s.distance]) }
}

/** Their recent time over this distance, about; null without one. */
export function predictedSec(s: Pick<RunSetup, 'distance' | 'recent'>): number | null {
  return s.recent ? roundTo(equivalentSec(s.recent.sec, s.recent.distance, s.distance), s.distance === '5k' ? 5 : 30) : null
}

/** A target well ahead of where a recent time puts them. */
export function targetIsAhead(s: Pick<RunSetup, 'distance' | 'recent' | 'targetSec'>): boolean {
  const p = predictedSec(s)
  return p != null && s.targetSec != null && s.targetSec < p * 0.9
}

const FEEL: Record<RunBase, number> = { none: 480, '3k': 450, '5k': 420, '10k': 390, '15k': 370 }

/** Seconds a kilometre for working out how long a run takes, never shown. */
export function secPerKm(effort: RunEffort, s: Pick<RunSetup, 'distance' | 'targetSec' | 'recent' | 'base'>): number {
  const p = runPaces(s)
  const mid = (r: [number, number] | null, of: number) => (r ? (r[0] + r[1]) / 2 : FEEL[s.base] * of)
  switch (effort) {
    case 'walk':
      return 660
    case 'easy':
      return mid(p.easy, 1)
    case 'steady':
      return mid(p.steady, 0.88)
    case 'tempo':
      return mid(p.tempo, 0.82)
    case 'fast':
      return mid(p.fast, 0.76)
    case 'hill':
      return mid(p.easy, 1)
    case 'goal':
      return p.goal ?? FEEL[s.base] * (s.distance === 'marathon' ? 0.95 : s.distance === 'half' ? 0.88 : 0.82)
  }
}

type PaceFrom = Pick<RunSetup, 'distance' | 'targetSec' | 'recent' | 'base'>
const pieceSec = (p: RunPiece, s: PaceFrom) => p.sec ?? (p.km ?? 0) * secPerKm(p.effort, s)
const pieceKm = (p: RunPiece, s: PaceFrom) => p.km ?? (p.sec ?? 0) / secPerKm(p.effort, s)
const sumSteps = (steps: RunStep[], f: (p: RunPiece) => number) => steps.reduce((t, x) => t + (x.reps ?? 1) * (f(x.on) + (x.off ? f(x.off) : 0)), 0)

/** About how long it takes, to the nearest 5 minutes. */
export function runMinutes(w: Pick<RunWorkout, 'steps'>, s: PaceFrom): number {
  return Math.max(10, roundTo(sumSteps(w.steps, (p) => pieceSec(p, s)) / 60, 5))
}

/* ── One run ────────────────────────────────────────────────────────────── */

const main = (on: RunPiece, more: Partial<RunStep> = {}): RunStep => ({ part: 'main', on, ...more })
const warm = (km: number): RunStep => ({ part: 'warmup', on: { effort: 'easy', km } })
const cool = (km: number): RunStep => ({ part: 'cooldown', on: { effort: 'easy', km } })
const WALK5: RunPiece = { effort: 'walk', sec: 300 }

const plain = (kind: RunKind, km: number, effort: RunEffort = 'easy'): RunWorkout => ({ kind, km: roundKm(km), steps: [main({ effort, km: roundKm(km) })] })

/** Running and walking, from a minute at a time to 5 km straight through. */
const WALK_RUN: { reps: number; run: number; walk: number }[] = [
  { reps: 8, run: 60, walk: 90 },
  { reps: 6, run: 120, walk: 120 },
  { reps: 6, run: 180, walk: 120 },
  { reps: 4, run: 300, walk: 120 },
  { reps: 3, run: 480, walk: 120 },
  { reps: 2, run: 720, walk: 120 },
  { reps: 2, run: 900, walk: 60 },
  { reps: 1, run: 1800, walk: 0 },
]

function walkRun(week: number, of: number, s: PaceFrom): RunWorkout {
  const l = WALK_RUN[clamp(Math.floor(((week - 1) * WALK_RUN.length) / of), 0, WALK_RUN.length - 1)]
  const steps: RunStep[] = [
    { part: 'warmup', on: WALK5 },
    main({ effort: 'easy', sec: l.run }, l.reps > 1 ? { reps: l.reps, off: { effort: 'walk', sec: l.walk } } : {}),
    { part: 'cooldown', on: WALK5 },
  ]
  return { kind: 'run-walk', km: roundKm(sumSteps(steps, (p) => pieceKm(p, s))), steps }
}

/** The week's session with some pace in it, inside `km`. `through` is how far into the build they are, 0 to 1. */
function paceSession(s: RunSetup, turn: number, through: number, km: number): RunWorkout {
  const w = km >= 7 ? 2 : 1.5
  const c = km >= 7 ? 1.5 : 1
  const room = Math.max(1.5, km - w - c)
  // Whatever the main part doesn't use is more easy running before it.
  const done = (kind: RunKind, step: RunStep): RunWorkout => {
    const used = sumSteps([step], (p) => pieceKm(p, s))
    const steps = [warm(roundKm(Math.max(w, km - used - c))), step, cool(c)]
    return { kind, km: roundKm(sumSteps(steps, (p) => pieceKm(p, s))), steps }
  }
  if (through < 0.35) {
    if (turn % 2 === 0) return done('steady', main({ effort: 'steady', km: roundKm(room) }))
    return done('hills', main({ effort: 'hill', sec: 45 }, { reps: clamp(Math.round(4 + through * 12), 4, 8), off: { effort: 'walk', sec: 90 } }))
  }
  if (through >= 0.7 && turn % 2 === 0) {
    if (s.distance === 'marathon') return done('goal-pace', main({ effort: 'goal', km: roundKm(clamp(room, 3, 12)) }))
    // The longest pieces that still fit at least two.
    const each = (s.distance === '5k' ? [1] : s.distance === '10k' ? [2, 1] : [3, 2, 1]).find((k) => room / k >= 2) ?? 1
    return done('goal-pace', main({ effort: 'goal', km: each }, { reps: clamp(Math.floor(room / each), 2, 4), off: { effort: 'easy', sec: each === 3 ? 180 : 120 } }))
  }
  if (turn % 2 === 0) {
    // Tempo: 12 minutes building to 24, in one, two or three pieces.
    const most = (room * secPerKm('tempo', s)) / 60
    const minutes = clamp(roundTo(10 + through * 16, 2), 10, Math.max(10, Math.min(24, most)))
    const reps = minutes <= 12 ? 1 : minutes <= 18 ? 2 : 3
    const each = Math.max(5, Math.floor(minutes / reps)) * 60
    return done('tempo', main({ effort: 'tempo', sec: each }, reps > 1 ? { reps, off: { effort: 'easy', sec: 120 } } : {}))
  }
  const each = s.distance === '5k' ? 0.4 : s.distance === '10k' ? 0.8 : 1
  const jog = s.distance === '5k' ? 90 : 120
  const cost = each + jog / secPerKm('easy', s)
  return done('intervals', main({ effort: 'fast', km: each }, { reps: clamp(Math.floor(room / cost), 3, 8), off: { effort: 'easy', sec: jog } }))
}

/** The easier version of a run, for today: shorter, and easy all the way. */
export function easierRun(w: RunWorkout, s: PaceFrom): RunWorkout {
  if (w.kind === 'run-walk') {
    const steps = w.steps.map((x) => (x.part === 'main' && (x.reps ?? 1) > 1 ? { ...x, reps: Math.max(2, Math.round((x.reps ?? 1) * 0.6)) } : x.part === 'main' ? { ...x, on: { ...x.on, sec: Math.round(((x.on.sec ?? 0) * 0.6) / 60) * 60 } } : x))
    return { kind: 'run-walk', km: roundKm(sumSteps(steps, (p) => pieceKm(p, s))), steps }
  }
  return plain('easy', Math.max(2, w.km * 0.6))
}

/* ── A week of runs ─────────────────────────────────────────────────────── */

/** The Monday-first week the plan is in, from 1; null before it starts or after race week. It rolls on without an event. */
export function runWeekOn(p: Pick<RunPlan, 'mode' | 'startedOn' | 'weeks'>, monday: string): number | null {
  const n = weeksBetween(p.startedOn, monday) + 1
  return n >= 1 && (isOngoing(p) || n <= p.weeks) ? n : null
}

export const raceDayOf = (p: Pick<RunPlan, 'raceOn' | 'startedOn' | 'weeks' | 'longDay'>): string => p.raceOn ?? addDays(p.startedOn, (p.weeks - 1) * 7 + p.longDay)

const LEGS = ['lower', 'legs', 'full-a', 'full-b', 'full-c']

/** The day for the harder run: clear of the long run, not on a gym day or the day after legs. */
function paceDay(s: RunSetup, others: Weekday[], gym: Map<number, boolean>): Weekday {
  const score = (d: number) => {
    const gap = Math.min((d - s.longDay + 7) % 7, (s.longDay - d + 7) % 7)
    const prev = (d + 6) % 7
    return Math.min(gap, 3) * 2 - (gym.has(d) ? 1 : 0) - (gym.get(d) ? 1 : 0) - (gym.get(prev) ? 2 : 0)
  }
  return [...others].sort((a, b) => score(b) - score(a) || a - b)[0]
}

/** How far the long run should go this week, given the long runs they've actually done. */
function easedLong(plan: Pick<TrainingPlan, 'runLog'>, run: RunPlan, week: RunWeek, weeks: RunWeek[]): number {
  if (week.n < 3 || (week.kind !== 'build' && week.kind !== 'lighter')) return week.longKm
  const log = (plan.runLog ?? []).filter((e) => e.on >= run.startedOn && e.on < week.weekOf)
  // Only for people who tick their runs: an empty log says nothing.
  if (log.length === 0) return week.longKm
  const from = addDays(week.weekOf, -21)
  const recent = Math.max(0, ...log.filter((e) => e.on >= from).map((e) => e.km))
  const first = weeks.find((w) => w.kind === 'build')?.longKm ?? week.longKm
  const most = recent > 0 ? Math.max(first, recent + stepUp(recent) * 1.5) : Math.max(first, week.longKm * 0.6)
  return week.longKm > most ? roundKm(most) : week.longKm
}

interface WeekInput {
  run: RunPlan
  prefs: Pick<TrainingPrefs, 'minutes' | 'avoid'>
  /** Strength days this week, and whether each works the legs. */
  gym?: Map<number, boolean>
  /** Their log, to step back after missed long runs. Left out for weeks still to come. */
  log?: Pick<TrainingPlan, 'runLog'> | null
  busy?: boolean
}

export interface PlannedRun {
  day: Weekday
  workout: RunWorkout
}

/** The runs of the week starting on this Monday; none before it starts or once it's over. */
export function runsForWeek({ run, prefs, gym = new Map(), log = null, busy = false }: WeekInput, monday: string): PlannedRun[] {
  const n = runWeekOn(run, monday)
  if (n === null) return []
  const weeks = runWeeks(run, isOngoing(run) ? n : undefined)
  const week = weeks[n - 1]
  const easySec = secPerKm('easy', run)
  // Midweek runs keep to their time per session; a half or a marathon asks for 45 minutes at least.
  const floor = !isOngoing(run) && (run.distance === 'half' || run.distance === 'marathon') ? 45 : 30
  const midMinutes = busy ? 30 : Math.max(prefs.minutes, floor)
  const midKm = Math.min(12, (midMinutes * 60) / easySec)

  if (week.kind === 'race') {
    const race = raceDayOf(run)
    const day = weekdayOn(race)
    // Two short easy runs, the last at least two days before.
    const before = run.days.filter((d) => d < day - 1).slice(-2)
    const km = run.distance === '5k' ? 3 : 4
    return [...before.map((d, i) => ({ day: d, workout: plain('easy', i === before.length - 1 ? km - 1 : km) })), { day, workout: { kind: 'race' as const, km: DISTANCE_KM[run.distance], steps: [main({ effort: 'goal', km: DISTANCE_KM[run.distance] })] } }]
  }
  if (week.kind === 'run-walk') {
    const of = weeks.filter((w) => w.kind === 'run-walk').length
    const w = walkRun(n, of, run)
    return run.days.map((day) => ({ day, workout: busy ? easierRun(w, run) : w }))
  }

  const planned = busy ? roundKm(week.longKm * 0.7) : week.longKm
  const eased = log ? Math.min(planned, easedLong(log, run, week, weeks)) : planned
  const others = run.days.filter((d) => d !== run.longDay)
  const easyKm = clamp(eased * (eased < 6 ? 0.7 : 0.5), 2, midKm)
  const taper = week.kind === 'taper' ? 0.75 : 1
  const long: PlannedRun = { day: run.longDay, workout: { ...longRun(run, week, weeks, eased), ...(eased < planned ? { eased: true } : {}) } }

  // The harder run: not in a lighter or busy week, not for anyone working around their legs, and once there's a base to put it on.
  const build = weeks.filter((w) => w.kind === 'build' || w.kind === 'lighter')
  const into = build.findIndex((w) => w.n === n)
  const settled = BASE_KM[run.base] >= 5 ? 1 : 4
  const canPush = !busy && week.kind !== 'lighter' && eased === planned && !prefs.avoid.some((a) => EASY_ONLY.includes(a)) && (into >= settled || week.kind === 'taper')

  if (isOngoing(run)) {
    const push = canPush && goesQuicker(run)
    const turn = build.slice(0, Math.max(0, into)).filter((w) => w.kind === 'build').length
    // Harder a little at a time over the first few blocks, and never at a race pace: there's no race.
    const through = Math.min(0.65, turn * 0.07)
    // One run a week: getting quicker, it has the pace in it; both, it takes turns with the long one.
    if (others.length === 0) {
      if (!push || (run.aim === 'both' && turn % 2 === 0)) return [long]
      return [{ day: run.longDay, workout: paceSession(run, run.aim === 'both' ? Math.floor(turn / 2) : turn, through, clamp(eased, 5, midKm + 1)) }]
    }
    const hard = push ? paceDay(run, others, gym) : null
    return [...others.map((day): PlannedRun => ({ day, workout: day === hard ? paceSession(run, turn, through, clamp(eased * 0.6, 5, midKm + 1)) : plain('easy', Math.max(2, easyKm)) })), long].sort((a, b) => a.day - b.day)
  }

  // Two runs a week: the other one takes turns, a week easy and a week with some pace.
  const push = canPush && others.length > 0 && (others.length > 1 || n % 2 === 0)
  const hard = push ? paceDay(run, others, gym) : null
  const through = week.kind === 'taper' ? 1 : build.length > 1 ? into / (build.length - 1) : 1
  const fullSoFar = build.slice(0, Math.max(0, into)).filter((w) => w.kind === 'build').length
  const turn = others.length > 1 ? fullSoFar : Math.floor(n / 2)

  // Five or more, from 10 km: one of the easy runs is steady.
  const steadyDay = canPush && others.length >= 4 && week.kind === 'build' && BASE_KM[run.base] >= 10 ? others.filter((d) => d !== hard).sort((a, b) => Math.abs(b - (hard ?? 0)) - Math.abs(a - (hard ?? 0)))[0] : null

  return [
    ...others.map((day): PlannedRun => {
      if (day === hard) return { day, workout: paceSession(run, turn, through, clamp(eased * 0.6, 5, midKm + 1) * taper) }
      if (day === steadyDay) return { day, workout: plain('steady', easyKm, 'steady') }
      return { day, workout: plain('easy', Math.max(2, easyKm * taper)) }
    }),
    long,
  ].sort((a, b) => a.day - b.day)
}

/** The long run: easy all the way; for a half or a marathon with a time, every other one late on ends at that pace. */
function longRun(run: RunSetup, week: RunWeek, weeks: RunWeek[], km: number): RunWorkout {
  const b = weeks.filter((w) => w.kind === 'build')
  const i = b.findIndex((w) => w.n === week.n)
  const late = i >= 0 && i >= b.length * 0.6 && (b.length - 1 - i) % 2 === 1
  if (late && strong(run) && (run.distance === 'half' || run.distance === 'marathon') && km >= 14) {
    const goal = Math.round(km * 0.3)
    return { kind: 'long', km, steps: [main({ effort: 'easy', km: km - goal }), main({ effort: 'goal', km: goal })] }
  }
  return plain('long', km)
}

const INTENSITY: Record<RunKind, Intensity> = { easy: 'easy', long: 'easy', 'run-walk': 'easy', steady: 'steady', tempo: 'hard', intervals: 'hard', hills: 'hard', 'goal-pace': 'hard', race: 'hard' }

export const runIntensity = (kind: RunKind): Intensity => INTENSITY[kind]

/* ── In the plan's week ─────────────────────────────────────────────────── */

export const isRun = (s: Session): s is ActivitySession & { run: RunWorkout } => s.type === 'activity' && Boolean(s.run)

/** Strength days and whether each works the legs. */
export function gymDays(sessions: Session[]): Map<number, boolean> {
  const m = new Map<number, boolean>()
  for (const s of sessions) if (s.type === 'strength') m.set(s.movedFrom ?? s.day, (m.get(s.movedFrom ?? s.day) ?? false) || LEGS.includes(s.template))
  return m
}

/** The running plan is on this week: it has runs, and stands in for the week's suggested cardio. */
export function runningThisWeek(plan: Pick<TrainingPlan, 'run' | 'weekOf'>): boolean {
  return Boolean(plan.run && runWeekOn(plan.run, plan.weekOf) !== null)
}

const runId = (r: PlannedRun) => (r.workout.kind === 'race' ? 'r-race' : `r-${r.day}`)

/** This week's runs as sessions, with anything they've already done to them kept. */
export function runSessions(plan: TrainingPlan): ActivitySession[] {
  const run = plan.run
  if (!run) return []
  const was = new Map(plan.sessions.filter(isRun).map((s) => [s.id, s]))
  // Set up part-way through week 1: the days already gone aren't runs they missed.
  const from = run.setOn && mondayOn(run.setOn) === plan.weekOf ? weekdayOn(run.setOn) : 0
  const planned = runsForWeek({ run, prefs: plan.prefs, gym: gymDays(plan.sessions), log: plan, busy: plan.weekMode?.kind === 'busy' }, plan.weekOf).filter((r) => r.day >= from || was.get(runId(r))?.done)
  const ids = new Set(planned.map(runId))
  // A run already done stays, even on a day that isn't a running day any more.
  const ran = [...was.values()].filter((s) => s.done && !ids.has(s.id))
  const fresh = planned.map((r): ActivitySession => {
    const id = runId(r)
    const old = was.get(id)
    // A run already done stays as it was run.
    const full = old?.done ? old.run : r.workout
    const workout = old?.easier && !old.done ? easierRun(full, run) : full
    return {
      id,
      type: 'activity',
      day: old?.movedFrom != null ? old.day : r.day,
      activity: 'run',
      minutes: runMinutes(workout, run),
      intensity: INTENSITY[workout.kind],
      suggested: false,
      done: old?.done ?? false,
      ...(old?.movedFrom != null ? { movedFrom: old.movedFrom } : {}),
      ...(old?.skipped ? { skipped: true } : {}),
      run: workout,
      ...(old?.easier ? { easier: old.done ? old.easier : full } : {}),
    }
  })
  return [...ran, ...fresh]
}

/* ── Setting it up ──────────────────────────────────────────────────────── */

/** Good days to run around the days they train: rest kept, runs spread, the long one at the weekend. */
export function suggestRunDays(gym: readonly Weekday[], count: number): { days: Weekday[]; longDay: Weekday } {
  let best: { days: Weekday[]; longDay: Weekday; score: number } | null = null
  for (let mask = 0; mask < 128; mask++) {
    const days = ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter((d) => mask & (1 << d))
    if (days.length !== count) continue
    const rest = 7 - new Set([...days, ...gym]).size
    const longDay = ([6, 5] as Weekday[]).filter((d) => days.includes(d)).sort((a, b) => Number(gym.includes(a)) - Number(gym.includes(b)))[0] ?? days[days.length - 1]
    const backToBack = days.filter((d) => days.includes(((d + 1) % 7) as Weekday)).length
    const score = (rest >= 1 ? 6 : 0) + (rest >= 2 ? 1 : 0) - days.filter((d) => gym.includes(d)).length - backToBack * 2 + (longDay >= 5 ? 4 : 0) - (gym.includes(longDay) ? 2 : 0) + (longDay === 6 ? 0.5 : 0)
    if (!best || score > best.score) best = { days, longDay, score }
  }
  return { days: best!.days, longDay: best!.longDay }
}

/** The Monday a plan set up today starts: this week, from their next running day, while there's one still to come. */
export function startsFrom(today: string, days: readonly Weekday[]): string {
  const monday = mondayOn(today)
  return days.some((d) => d >= weekdayOn(today)) ? monday : addDays(monday, 7)
}

/**
 * The first week that counts towards being ready for a race: this one while the
 * long run is still to come, else the next. Only for how soon a race can be;
 * the running itself starts on their next day (`startsFrom`).
 */
export function startMonday(today: string, longDay: Weekday): string {
  const monday = mondayOn(today)
  return weekdayOn(today) <= Math.min(longDay, 3) ? monday : addDays(monday, 7)
}

/** The soonest race day this can be planned for. */
export function soonestRace(s: Pick<RunSetup, 'distance' | 'base' | 'longDay'>, today: string): string {
  return addDays(startMonday(today, s.longDay), (minWeeks(s.distance, s.base) - 1) * 7)
}

export type RunProblem = 'too-soon' | 'too-far' | 'time' | 'recent' | 'days'

/** Quickest and slowest times we'll plan for, in seconds a kilometre. */
const PACE_LIMITS = [150, 720] as const
const timeOk = (sec: number, d: RunDistance) => sec / DISTANCE_KM[d] >= PACE_LIMITS[0] && sec / DISTANCE_KM[d] <= PACE_LIMITS[1]

/**
 * Is this the plan they're in, changed? The same goal, race day and starting
 * point: new days or a new time carry on from the week they've reached.
 */
export function carriesOn(s: RunSetup, was: RunPlan | null | undefined, today: string): was is RunPlan {
  if (isOngoing(s)) {
    // The aim decides what grows, so a new one starts its own block from where they are now.
    return Boolean(was && isOngoing(was) && was.base === s.base && was.aim === s.aim && (was.topKm ?? null) === (s.topKm ?? null))
  }
  return Boolean(was && !isOngoing(was) && !was.done && was.distance === s.distance && was.base === s.base && was.raceOn === s.raceOn && mondayOn(today) <= addDays(was.startedOn, (was.weeks - 1) * 7))
}

/** What's wrong with a setup, or null when it can be planned. `was`: the plan it changes, whose race day is already set. */
export function runProblem(s: RunSetup, today: string, was?: RunPlan | null): RunProblem | null {
  const per = RUNS_PER_WEEK[s.base]
  if (s.days.length < per.min || s.days.length > per.max || !s.days.includes(s.longDay)) return 'days'
  if (s.targetSec != null && !timeOk(s.targetSec, s.distance)) return 'time'
  if (s.recent && !timeOk(s.recent.sec, s.recent.distance)) return 'recent'
  if (isOngoing(s)) return null
  if (s.raceOn && !carriesOn(s, was, today)) {
    if (s.raceOn < soonestRace(s, today)) return 'too-soon'
    if (weeksBetween(startMonday(today, s.longDay), mondayOn(s.raceOn)) + 1 > MAX_WEEKS) return 'too-far'
  }
  return null
}

const ISO = /^\d{4}-\d{2}-\d{2}$/
const isDate = (v: unknown): v is string => typeof v === 'string' && ISO.test(v) && !Number.isNaN(at(v)) && ymd(at(v)) === v
const seconds = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 100_000 ? Math.round(v) : null)

/** Without an event: the distance their faster runs are shaped for. */
export const shapedFor = (base: RunBase): RunDistance => (BASE_KM[base] >= 10 ? '10k' : '5k')
/** The longest run they'd like, within what we offer; the first step up from here without one. */
export const topFor = (base: RunBase, want: unknown): number => TOP_KM.find((km) => km === want && km >= BASE_KM[base]) ?? topChoices(base)[0]

/** A setup from outside, made safe; null when it isn't one. Whether it can be planned is `runProblem`. */
export function normaliseRun(raw: unknown): RunSetup | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const base = RUN_BASES.find((b) => b === r.base)
  const ongoing = r.mode === 'ongoing'
  const distance = ongoing && base ? shapedFor(base) : RUN_DISTANCES.find((d) => d === r.distance)
  if (!distance || !base || !Array.isArray(r.days)) return null
  const days = [...new Set(r.days.filter((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
  if (!days.length) return null
  const rec = r.recent && typeof r.recent === 'object' ? (r.recent as Record<string, unknown>) : null
  const recDistance = RUN_DISTANCES.find((d) => d === rec?.distance)
  const recSec = seconds(rec?.sec)
  const aim = RUN_AIMS.find((a) => a === r.aim) ?? 'steady'
  return {
    ...(ongoing ? { mode: 'ongoing' as const, aim, ...(goesFurther({ aim }) ? { topKm: topFor(base, r.topKm) } : {}) } : {}),
    distance,
    base,
    targetSec: ongoing ? null : seconds(r.targetSec),
    raceOn: !ongoing && isDate(r.raceOn) ? r.raceOn : null,
    recent: recDistance && recSec ? { distance: recDistance, sec: recSec } : null,
    days,
    longDay: days.includes(r.longDay as Weekday) ? (r.longDay as Weekday) : days[days.length - 1],
  }
}

/**
 * The running plan for a setup. A change that keeps the goal, the race day and
 * the starting point (new days, a new time) carries on from the week they're
 * in; anything bigger starts again from this week.
 */
export function newRunPlan(s: RunSetup, today: string, was?: RunPlan | null): RunPlan {
  if (carriesOn(s, was, today)) return { ...s, startedOn: was.startedOn, weeks: was.weeks, setOn: was.setOn, done: null }
  const startedOn = startsFrom(today, s.days)
  if (isOngoing(s)) return { ...s, startedOn, weeks: 0, setOn: today, done: null }
  const weeks = s.raceOn ? weeksBetween(startedOn, mondayOn(s.raceOn)) + 1 : usualWeeks(s)
  return { ...s, startedOn, weeks, setOn: today, done: null }
}

/* ── What they've run ───────────────────────────────────────────────────── */

/** A run ticked, or put right after: one entry a session. */
export function logRun(plan: TrainingPlan, entry: RunEntry): RunEntry[] {
  return [entry, ...(plan.runLog ?? []).filter((e) => !(e.session === entry.session && mondayOn(e.on) === mondayOn(entry.on)))].sort((a, b) => b.on.localeCompare(a.on)).slice(0, RUN_LOG_KEEP)
}

export const unlogRun = (plan: TrainingPlan, session: string): RunEntry[] => (plan.runLog ?? []).filter((e) => !(e.session === session && e.on >= plan.weekOf))

export const entryFor = (plan: TrainingPlan, session: string): RunEntry | null => (plan.runLog ?? []).find((e) => e.session === session && e.on >= plan.weekOf) ?? null

export interface RunMilestone {
  id: string
  kind: 'first' | 'km' | 'race'
  km?: number
  on: string | null
}

/** The first run, each new furthest on the way, and the day itself. Never a streak. */
export function runMilestones(plan: Pick<TrainingPlan, 'runLog'>, run: RunPlan): RunMilestone[] {
  const log = (plan.runLog ?? []).filter((e) => e.on >= run.startedOn).sort((a, b) => a.on.localeCompare(b.on))
  if (isOngoing(run)) {
    const to = goesFurther(run) ? (run.topKm ?? 0) : run.base === 'none' ? 5 : 0
    return [
      { id: 'first', kind: 'first', on: log[0]?.on ?? null },
      ...[3, 5, 8, 10, 13, 16, 21, 25, 30].filter((km) => km > BASE_KM[run.base] && km <= to).map((km) => ({ id: `km-${km}`, kind: 'km' as const, km, on: log.find((e) => e.km >= km)?.on ?? null })),
    ]
  }
  const peak = Math.max(0, ...runWeeks(run).map((w) => w.longKm))
  const marks = [3, 5, 8, 10, 15, 20, 25, 30].filter((km) => km > BASE_KM[run.base] && km <= peak && km < DISTANCE_KM[run.distance])
  // From nothing to 5K: the run-walk weeks have no long run, so 3 km is the mark on the way.
  if (run.base === 'none' && run.distance === '5k' && !marks.length) marks.push(3)
  return [
    { id: 'first', kind: 'first', on: log[0]?.on ?? null },
    ...marks.map((km) => ({ id: `km-${km}`, kind: 'km' as const, km, on: log.find((e) => e.km >= km)?.on ?? null })),
    { id: 'race', kind: 'race', on: run.done?.on ?? null },
  ]
}

/**
 * Kilometres run, week by week, against the plan's: the whole plan to race
 * week; without an event, the last block, this one and the next.
 */
export function runTotals(plan: Pick<TrainingPlan, 'sessions' | 'weekOf' | 'runLog'> & { run?: RunPlan | null; prefs: Pick<TrainingPrefs, 'minutes' | 'avoid'> }, run: RunPlan): { n: number; weekOf: string; kind: RunWeekKind; planned: number; done: number; runs: PlannedRun[] }[] {
  const gym = gymDays(plan.sessions)
  const now = runWeekOn(run, plan.weekOf) ?? 1
  const first = isOngoing(run) ? Math.max(1, (Math.ceil(now / BLOCK) - 2) * BLOCK + 1) : 1
  const weeks = isOngoing(run) ? runWeeks(run, (Math.ceil(now / BLOCK) + 1) * BLOCK).slice(first - 1) : runWeeks(run)
  return weeks.map((w) => ({
    n: w.n,
    weekOf: w.weekOf,
    kind: w.kind,
    runs: runsForWeek({ run, prefs: plan.prefs, gym }, w.weekOf),
    done: Math.round((plan.runLog ?? []).filter((e) => e.on >= w.weekOf && e.on < addDays(w.weekOf, 7)).reduce((t, e) => t + e.km, 0) * 10) / 10,
  })).map((w) => ({ ...w, planned: Math.round(w.runs.reduce((t, r) => t + r.workout.km, 0) * 10) / 10 }))
}

const FASTER: RunKind[] = ['steady', 'hills', 'tempo', 'intervals', 'goal-pace']

/**
 * How many weeks until their first faster run, while every run so far has been
 * easy: 1 is next week. Null once they've reached it, or when none is coming.
 */
export function firstFasterIn(plan: Pick<TrainingPlan, 'sessions' | 'weekOf'> & { prefs: Pick<TrainingPrefs, 'minutes' | 'avoid'> }, run: RunPlan): number | null {
  const now = runWeekOn(run, plan.weekOf)
  if (now === null) return null
  const gym = gymDays(plan.sessions)
  const weeks = isOngoing(run) ? now + 16 : run.weeks
  for (let n = 1; n <= weeks; n++) {
    const runs = runsForWeek({ run, prefs: plan.prefs, gym }, addDays(run.startedOn, (n - 1) * 7))
    if (runs.some((r) => FASTER.includes(r.workout.kind))) return n > now ? n - now : null
  }
  return null
}

export interface RunStatus {
  /** This week, from 1; null before it starts. */
  week: number | null
  weeks: number
  kind: RunWeekKind | null
  /** Starts on a Monday still to come. */
  startsOn: string | null
  /** Race day; null when it rolls on. */
  raceOn: string | null
  /** Race day done, or its week gone by; never when it rolls on. */
  finished: boolean
}

export function runStatus(plan: Pick<TrainingPlan, 'weekOf'>, run: RunPlan): RunStatus {
  const week = runWeekOn(run, plan.weekOf)
  return {
    week,
    weeks: run.weeks,
    kind: week ? runWeeks(run, isOngoing(run) ? week : undefined)[week - 1].kind : null,
    startsOn: plan.weekOf < run.startedOn ? run.startedOn : null,
    raceOn: isOngoing(run) ? null : raceDayOf(run),
    finished: !isOngoing(run) && (Boolean(run.done) || (week === null && plan.weekOf > run.startedOn)),
  }
}

/* ── What's getting better ──────────────────────────────────────────────── */

/** Their times over about 3 or 5 km, oldest first: the longer one once they have it. */
export function timedRuns(log: readonly RunEntry[]): { km: 3 | 5; times: { on: string; sec: number }[] } | null {
  const over = (km: 3 | 5) => log.filter((e) => e.sec != null && e.km >= km && e.km <= km * 1.06).map((e) => ({ on: e.on, sec: Math.round((e.sec! / e.km) * km) })).sort((a, b) => a.on.localeCompare(b.on))
  const five = over(5)
  if (five.length) return { km: 5, times: five }
  const three = over(3)
  return three.length ? { km: 3, times: three } : null
}

/** A run they did on their own, added to the log: no session behind it. */
export function addOwnRun(plan: TrainingPlan, entry: { on: string; km: number; sec: number | null }, id: string): RunEntry[] {
  return [{ ...entry, kind: 'easy' as const, session: `own-${id}` }, ...(plan.runLog ?? [])].sort((a, b) => b.on.localeCompare(a.on)).slice(0, RUN_LOG_KEEP)
}

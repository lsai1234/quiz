/**
 * The setup: checked when it arrives from a browser (`normalisePrefs`), and
 * filled in from what we already know (`prefillPrefs`): the training answers
 * from the quiz or the consult, carried on the order or plan as the guide
 * seed. Pure.
 */
import type { TrainingExperience, Goal } from '@/lib/types'
import type { TrainingSeed } from './seed'

export { normaliseTrainingSeed, type TrainingSeed } from './seed'
import type { RoutineDay } from '@/lib/routine'
import {
  ACTIVITY_KINDS,
  AREAS,
  EQUIPMENT,
  EXPERIENCES,
  FOCUSES,
  SPLITS,
  type ActivityChoice,
  type ActivityKind,
  type Equipment,
  type Experience,
  type GoalPick,
  type Minutes,
  type TrainingPrefs,
  type Weekday,
} from './types'
import { focusOf, normaliseGoalNote, normaliseGoals } from './goal-picks'
import { ownName } from './own-name'
import { sameActivity } from './generate'
import { ACTIVITIES } from './library'

const oneOf = <T extends string | number>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null)

function weekdays(raw: unknown): Weekday[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((n): n is Weekday => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b)
}

function activities(raw: unknown): ActivityChoice[] {
  if (!Array.isArray(raw)) return []
  const out: ActivityChoice[] = []
  for (const a of raw.slice(0, 21)) {
    if (!a || typeof a !== 'object') continue
    const r = a as Record<string, unknown>
    const kind = oneOf(ACTIVITY_KINDS, r.kind)
    const day = Number.isInteger(r.day) && (r.day as number) >= 0 && (r.day as number) <= 6 ? (r.day as Weekday) : null
    if (!kind || day === null) continue
    const minutes = typeof r.minutes === 'number' && Number.isFinite(r.minutes) ? Math.round(Math.min(MAX_ACTIVITY_MINUTES, Math.max(5, r.minutes))) : ACTIVITIES[kind].minutes
    // Theirs, in their words; without any, it isn't something we can name.
    const name = kind === 'other' ? ownName(r.name) : null
    if (kind === 'other' && !name) continue
    const next: ActivityChoice = { day, kind, minutes, ...(name ? { name } : {}) }
    if (out.some((o) => sameActivity(o, next))) continue
    out.push(next)
  }
  return out.sort((a, b) => a.day - b.day)
}

/** The longest activity and session anyone can set. */
export const MAX_ACTIVITY_MINUTES = 600
export const MAX_SESSION_MINUTES = 180

/** A session length: any whole number of minutes from ten to three hours. */
const sessionMinutes = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 10 && v <= MAX_SESSION_MINUTES ? Math.round(v) : null)

/** A different length on some of their days. */
function minutesOn(raw: unknown, days: readonly Weekday[], usual: number): TrainingPrefs['minutesOn'] {
  if (!raw || typeof raw !== 'object') return undefined
  const out: Partial<Record<Weekday, number>> = {}
  for (const d of days) {
    const m = sessionMinutes((raw as Record<string, unknown>)[d])
    if (m && m !== usual) out[d] = m
  }
  return Object.keys(out).length ? out : undefined
}

/** A setup from outside, made safe; null when it can't make a plan. `running`: a running goal is a plan on its own. */
export function normalisePrefs(raw: unknown, running = false): TrainingPrefs | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const minutes = sessionMinutes(r.minutes)
  // The list leads; a setup from before it has a focus only.
  const goals = normaliseGoals(r.goals)
  const goalNote = goals?.includes('other') ? normaliseGoalNote(r.goalNote) : null
  const focus = goals ? focusOf(goals) : oneOf(FOCUSES, r.focus)
  const split = oneOf(SPLITS, r.split) ?? 'auto'
  const equipment = oneOf(EQUIPMENT, r.equipment)
  const experience = oneOf(EXPERIENCES, r.experience)
  if (!minutes || !focus || !equipment || !experience) return null
  const days = weekdays(r.days)
  const own = minutes && minutesOn(r.minutesOn, days, minutes)
  const twice = weekdays(r.twice).filter((d) => days.includes(d))
  const prefs: TrainingPrefs = {
    days,
    minutes,
    ...(own ? { minutesOn: own } : {}),
    ...(twice.length ? { twice } : {}),
    focus,
    ...(goals ? { goals } : {}),
    ...(goalNote ? { goalNote } : {}),
    split,
    equipment,
    experience,
    avoid: Array.isArray(r.avoid) ? AREAS.filter((a) => (r.avoid as unknown[]).includes(a)) : [],
    activities: activities(r.activities),
    trainAt: typeof r.trainAt === 'number' && r.trainAt >= 0 && r.trainAt < 1440 ? Math.round(r.trainAt) : null,
  }
  if (prefs.days.length === 0 && prefs.activities.length === 0 && !running) return null
  return prefs
}

/** A setup with gaps: the ones we couldn't fill are for them to choose. */
export type PrefsDraft = Omit<TrainingPrefs, 'equipment' | 'experience'> & {
  /** The days are theirs (from their answers, or tapped), so a goal doesn't move them. */
  ownDays?: boolean
  equipment: Equipment | null
  experience: Experience | null
}

/** A setup part-way through, from outside: anything missing is left for them to choose. */
export function normaliseDraft(raw: unknown): PrefsDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const whole = normalisePrefs({ ...r, equipment: oneOf(EQUIPMENT, r.equipment) ?? 'gym', experience: oneOf(EXPERIENCES, r.experience) ?? 'some' }, true)
  return whole && { ...whole, equipment: oneOf(EQUIPMENT, r.equipment), experience: oneOf(EXPERIENCES, r.experience), ownDays: r.ownDays === true }
}

/** Spread a number of sessions over the week, a day apart where possible. */
export const SPREAD: Record<number, Weekday[]> = {
  1: [2],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
}

const GOAL_OF: Partial<Record<Goal, GoalPick>> = { muscle: 'muscle', bulking: 'muscle', cutting: 'lean', performance: 'stronger' }
const SEED_GOAL: Record<string, GoalPick> = { hypertrophy: 'muscle', powerlifting: 'stronger', football: 'sport', rugby: 'sport', basketball: 'sport', other: 'sport' }

/** Every goal their answers give, in the order they gave them; the training focus first. */
export function goalsFrom(seed: TrainingSeed | null, goals: readonly Goal[]): GoalPick[] {
  const types = seed?.types ?? []
  const all = [
    seed?.focus ? SEED_GOAL[seed.focus] : undefined,
    ...goals.map((g) => GOAL_OF[g]),
    types.length > 0 && types.every((t) => t === 'cardio') ? ('run' as const) : undefined,
    types.includes('hiit') ? ('fitter' as const) : undefined,
  ]
  return [...new Set(all.filter((g): g is GoalPick => Boolean(g)))]
}

/**
 * The days and length a list of goals suggests, for someone who hasn't said
 * when they train: runs lead with a gym day or two beside them, and moving
 * better comes in shorter sessions.
 */
export function suggestDays(goals: readonly GoalPick[]): { days: Weekday[]; minutes: Minutes } {
  const lifts = goals.includes('stronger') || goals.includes('muscle')
  if (goals[0] === 'run') return { days: SPREAD[lifts || goals.includes('fitter') ? 2 : 1], minutes: 45 }
  if (goals[0] === 'move') return goals.length === 1 ? { days: SPREAD[3], minutes: 20 } : { days: SPREAD[2], minutes: 30 }
  return { days: SPREAD[3], minutes: 45 }
}

const EXPERIENCE_OF: Record<TrainingExperience, Experience> = { new: 'new', intermediate: 'some', experienced: 'experienced' }

/**
 * A first setup from their day (when and how often they train), their goals
 * and their training answers. Experience and kit are left for them when the
 * answers don't say.
 */
export function prefillPrefs(input: { day: RoutineDay | null; goals: readonly Goal[]; training: TrainingSeed | null }): PrefsDraft {
  const { day, goals, training } = input
  const types = training?.types ?? []
  const lifts = types.length === 0 || types.includes('strength') || types.includes('mixed')
  const cardio = types.includes('cardio')
  const sport = types.includes('sport')

  // Their usual training days, or their usual number spread over the week.
  const count = Math.min(7, Math.max(1, day?.trainWeekdays?.length ?? day?.trainDays ?? 3))
  const all: Weekday[] = (day?.trainWeekdays?.length ? (day.trainWeekdays as Weekday[]) : SPREAD[count]) ?? SPREAD[3]

  // Some of those days are for what they already do: a run, a match.
  const extra: ActivityKind[] = []
  if (sport) extra.push('sport')
  if (cardio) extra.push('jog')
  let days = [...all]
  const acts: ActivityChoice[] = []
  if (!lifts) {
    // No lifting: two short sessions, and their activities on the rest.
    const strengthDays = days.slice(0, Math.min(2, days.length))
    const rest = days.filter((d) => !strengthDays.includes(d))
    rest.forEach((d, i) => {
      const kind = extra[i % Math.max(1, extra.length)] ?? 'jog'
      acts.push({ day: d, kind, minutes: ACTIVITIES[kind].minutes })
    })
    days = strengthDays
  } else if (extra.length && days.length >= 4) {
    const take = Math.min(extra.length, days.length - 3)
    const moved = days.slice(-take)
    moved.forEach((d, i) => acts.push({ day: d, kind: extra[i], minutes: ACTIVITIES[extra[i]].minutes }))
    days = days.filter((d) => !moved.includes(d))
  }

  const picks = goalsFrom(training, goals)
  const told = Boolean(day?.trainWeekdays?.length || day?.trainDays)
  const suggested = suggestDays(picks)
  return {
    days: told ? days : suggested.days,
    ownDays: told,
    minutes: told ? (45 as Minutes) : suggested.minutes,
    focus: focusOf(picks),
    goals: picks,
    split: 'auto',
    equipment: lifts && types.length > 0 ? 'gym' : null,
    experience: training?.experience ? EXPERIENCE_OF[training.experience] : null,
    avoid: [],
    activities: acts.sort((a, b) => a.day - b.day),
    trainAt: day?.trainAt ?? null,
  }
}

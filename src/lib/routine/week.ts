/**
 * Their times through the week: the same every day, one set for weekdays and
 * another for the weekend, or set day by day.
 *
 * `RoutineDay.wake` and `.bed` stay a usual weekday's (Monday's), so everything
 * that reads one day (the results page's ring, the guide's picture, the
 * training plan) reads what it always did. `week` holds all seven when they
 * differ, and `dayOn` gives the day as it is on one weekday: the Today card and
 * the calendar reminders use that, so a lie-in on Saturday moves Saturday's
 * breakfast and not Monday's.
 *
 * `weekNotes` is what the fields say back under them when a night is short or
 * the week swings a long way: a plain fact about their own times and a common
 * sleep guideline, worded in `./week-copy` and signed off in the review pack.
 * Nothing about any product. Pure.
 */
import type { RoutineDay } from './index'
import { WEEK_COPY } from './week-copy'

export type WeekPattern = 'same' | 'weekend' | 'each'

/** Up and bed on one day, minutes past midnight. */
export interface DayTimes {
  wake: number
  bed: number
}

export const WEEK_PATTERNS: readonly WeekPattern[] = ['same', 'weekend', 'each']

/** Monday = 0. */
export const SATURDAY = 5
export const SUNDAY = 6

/** A night shorter than this between going to bed and getting up gets a note. */
export const SHORT_NIGHT = 7 * 60
/** Times that move this much or more across the week get a note. */
export const BIG_SWING = 2 * 60

const minutes = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1439, Math.round(v))) : null)

/** Bed measured on the evening's clock: 1am is 25:00, so it sorts after 11pm. */
export const bedOnEvening = (bed: number) => (bed < 12 * 60 ? bed + 1440 : bed)

/**
 * The week from outside (a request body, storage), made whole: seven days,
 * weekdays alike and the weekend alike for `weekend`. Null for `same`, or when
 * there's nothing usable.
 */
export function normaliseWeek(pattern: unknown, raw: unknown, usual: DayTimes): { pattern: WeekPattern; week: DayTimes[] | null } {
  const p: WeekPattern = pattern === 'weekend' || pattern === 'each' ? pattern : 'same'
  if (p === 'same' || !Array.isArray(raw) || raw.length !== 7) return { pattern: 'same', week: null }
  const days = raw.map((d): DayTimes => {
    const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
    return { wake: minutes(o.wake) ?? usual.wake, bed: minutes(o.bed) ?? usual.bed }
  })
  if (p === 'weekend') {
    const weekday = days[0]
    const weekend = days[SATURDAY]
    return { pattern: p, week: days.map((_, i) => ({ ...(i >= SATURDAY ? weekend : weekday) })) }
  }
  return { pattern: p, week: days }
}

/** Their times on one weekday (Monday = 0). */
export function timesOn(day: Pick<RoutineDay, 'wake' | 'bed' | 'week'>, weekday: number): DayTimes {
  const w = day.week?.[((weekday % 7) + 7) % 7]
  return w ? { wake: w.wake, bed: w.bed } : { wake: day.wake, bed: day.bed }
}

/** The day as it is on one weekday: that day's up and bed, the rest unchanged. */
export function dayOn(day: RoutineDay, weekday: number): RoutineDay {
  return { ...day, ...timesOn(day, weekday) }
}

/** Whether any day differs from another. */
export function varies(day: Pick<RoutineDay, 'wake' | 'bed' | 'week'>): boolean {
  if (!day.week) return false
  const first = timesOn(day, 0)
  return day.week.some((w) => w.wake !== first.wake || w.bed !== first.bed)
}

/** Minutes between going to bed on `weekday` and getting up the next morning. */
export function nightLength(day: Pick<RoutineDay, 'wake' | 'bed' | 'week'>, weekday: number): number {
  const tonight = timesOn(day, weekday)
  const tomorrow = timesOn(day, weekday + 1)
  return tomorrow.wake + 1440 - bedOnEvening(tonight.bed)
}

/** "6 hours", "6½ hours", "1 hour", "6 hours 15 minutes". */
export function hoursWords(mins: number): string {
  const m = Math.max(0, Math.round(mins))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (r === 0) return h === 1 ? '1 hour' : `${h} hours`
  if (r === 30) return `${h}½ hours`
  return `${h === 1 ? '1 hour' : `${h} hours`} ${r} minutes`
}

/** "Sunday", "Sunday and Monday", "Sunday, Monday and Thursday". */
export function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? ''
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

export interface WeekNote {
  kind: 'short-night' | 'big-swing'
  text: string
}

/**
 * What to say back about their times, if anything: nights under seven hours
 * between bed and getting up, and times that swing two hours or more across the
 * week. A note each, never a block on saving.
 */
export function weekNotes(day: Pick<RoutineDay, 'wake' | 'bed' | 'week'> & { pattern?: WeekPattern }): WeekNote[] {
  const notes: WeekNote[] = []
  const C = WEEK_COPY
  const lengths = Array.from({ length: 7 }, (_, d) => nightLength(day, d))
  const short = lengths.map((len, d) => ({ len, d })).filter((n) => n.len < SHORT_NIGHT)
  if (short.length) {
    const shortest = Math.min(...short.map((n) => n.len))
    const every = short.length === 7 && short.every((n) => n.len === shortest)
    notes.push({
      kind: 'short-night',
      text: every
        ? C.shortEveryNight(hoursWords(shortest))
        : C.shortSomeNights(listWords(short.map((n) => C.night[n.d])), short.length, hoursWords(shortest), new Set(short.map((n) => n.len)).size > 1),
    })
  }
  if (varies(day)) {
    const all = Array.from({ length: 7 }, (_, d) => timesOn(day, d))
    const beds = all.map((t) => bedOnEvening(t.bed))
    const wakes = all.map((t) => t.wake)
    const swing = Math.max(Math.max(...beds) - Math.min(...beds), Math.max(...wakes) - Math.min(...wakes))
    if (swing >= BIG_SWING) notes.push({ kind: 'big-swing', text: C.bigSwing(hoursWords(swing)) })
  }
  return notes
}

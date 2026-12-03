'use client'

import { Button, Note, Segmented, Select } from '@/components/system'
import { spokenClock } from '@/lib/routine/ring'
import { SATURDAY, WEEK_PATTERNS, weekNotes, type DayTimes, type WeekPattern } from '@/lib/routine/week'
import { WEEK_COPY as W } from '@/lib/routine/week-copy'
import type { HubHome } from '@/lib/hub/home-types'

/**
 * The day a guide is timed around: when they get up, go to bed and train, and
 * which days. Up and bed can be the same every day, one set for weekdays and
 * another for the weekend, or set day by day; a note under them says when a
 * night is short or the week swings a long way (`weekNotes`), and never stops
 * them saving. The fields only; "Set your day" (a sheet on the Today card) and
 * "Set up your hub" (a step of its own) each put them in their own frame and
 * save through `saveDay`.
 */
export type Day = NonNullable<HubHome['guide']>['day']
export interface DayValue {
  /** Monday's (every day's, when they're the same). */
  wake: number
  bed: number
  trainAt: number | null
  weekdays: number[]
  pattern: WeekPattern
  /** All seven, Monday first; read only when `pattern` isn't 'same'. */
  week: DayTimes[]
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const steps = (from: number, to: number) => {
  const out: number[] = []
  for (let m = from; m <= to; m += 30) out.push(m % 1440)
  return out
}
const LEGEND = { fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)', marginBottom: 'var(--space-2)' } as const
const COLUMN = { fontSize: 'var(--text-meta)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-3)' } as const
const WAKE = steps(4 * 60, 11 * 60 + 30)
const BED = steps(19 * 60, 26 * 60)
const TRAIN = steps(5 * 60, 22 * 60 + 30)

const sameWeek = (t: DayTimes): DayTimes[] => Array.from({ length: 7 }, () => ({ ...t }))

export const dayValue = (day: Day): DayValue => ({
  wake: day.wake,
  bed: day.bed,
  trainAt: day.trainAt,
  weekdays: day.trainWeekdays ?? [],
  pattern: day.week ? (day.pattern ?? 'each') : 'same',
  week: day.week?.length === 7 ? day.week.map((t) => ({ ...t })) : sameWeek({ wake: day.wake, bed: day.bed }),
})

/** The value with a new pattern: the week reshaped to fit it, from what's set now. */
function withPattern(v: DayValue, pattern: WeekPattern): DayValue {
  const monday = v.pattern === 'same' ? { wake: v.wake, bed: v.bed } : v.week[0]
  if (pattern === 'same') return { ...v, pattern, ...monday, week: sameWeek(monday) }
  if (pattern === 'weekend') {
    const saturday = v.pattern === 'same' ? monday : v.week[SATURDAY]
    return { ...v, pattern, ...monday, week: v.week.map((_, d) => ({ ...(d >= SATURDAY ? saturday : monday) })) }
  }
  return { ...v, pattern, ...monday, week: v.pattern === 'same' ? sameWeek(monday) : v.week }
}

/** The value with new times on some days; Monday's also lead `wake` and `bed`. */
function withTimes(v: DayValue, days: readonly number[], patch: Partial<DayTimes>): DayValue {
  const week = v.week.map((t, d) => (days.includes(d) ? { ...t, ...patch } : t))
  return { ...v, week, wake: week[0].wake, bed: week[0].bed }
}

/** What the notes read: the week as it would be saved. */
const asDay = (v: DayValue) => ({ wake: v.wake, bed: v.bed, pattern: v.pattern, week: v.pattern === 'same' ? null : v.week })

/** Saves the day to their guide; null when it saved, otherwise what to tell them. */
export async function saveDay(v: DayValue): Promise<string | null> {
  try {
    const res = await fetch('/api/hub/guide-day', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        wake: v.wake,
        bed: v.bed,
        trainAt: v.trainAt,
        trainWeekdays: v.weekdays,
        trainDays: v.weekdays.length || null,
        pattern: v.pattern,
        week: v.pattern === 'same' ? null : v.week,
      }),
    })
    if (res.ok) return null
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    return data.error ?? 'That didn’t save. Please try again.'
  } catch {
    return 'We couldn’t reach your account. Check your connection and try again.'
  }
}

export function DayFields({ value, onChange }: { value: DayValue; onChange: (v: DayValue) => void }) {
  const set = (patch: Partial<DayValue>) => onChange({ ...value, ...patch })
  const toggle = (d: number) => set({ weekdays: value.weekdays.includes(d) ? value.weekdays.filter((x) => x !== d) : [...value.weekdays, d].sort() })
  const options = (list: number[], current: number | null) => {
    const all = current !== null && !list.includes(current) ? [...list, current].sort((a, b) => a - b) : list
    return all.map((m) => (
      <option key={m} value={m}>
        {spokenClock(m)}
      </option>
    ))
  }

  const times = (days: readonly number[], patch: Partial<DayTimes>) => onChange(withTimes(value, days, patch))
  const pair = (days: readonly number[], t: DayTimes) => (
    <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)' }}>
      <Select label="You get up at" value={t.wake} onChange={(e) => times(days, { wake: Number(e.target.value) })}>
        {options(WAKE, t.wake)}
      </Select>
      <Select label="You go to bed at" value={t.bed} onChange={(e) => times(days, { bed: Number(e.target.value) })}>
        {options(BED, t.bed)}
      </Select>
    </div>
  )
  const notes = weekNotes(asDay(value))

  return (
    <div style={{ display: 'grid', gap: 'var(--space-4)' }} data-day-fields data-day-pattern={value.pattern}>
      <Segmented
        label={W.patternLabel}
        columns={3}
        value={value.pattern}
        onChange={(p: WeekPattern) => onChange(withPattern(value, p))}
        options={WEEK_PATTERNS.map((p) => ({ value: p, label: W.pattern[p].label, sub: W.pattern[p].sub }))}
      />
      {value.pattern === 'same' && pair([0, 1, 2, 3, 4, 5, 6], { wake: value.wake, bed: value.bed })}
      {value.pattern === 'weekend' && (
        <>
          <fieldset data-day-group="weekdays">
            <legend style={LEGEND}>{W.weekdays}</legend>
            {pair([0, 1, 2, 3, 4], value.week[0])}
          </fieldset>
          <fieldset data-day-group="weekend">
            <legend style={LEGEND}>{W.weekend}</legend>
            {pair([SATURDAY, SATURDAY + 1], value.week[SATURDAY])}
          </fieldset>
        </>
      )}
      {value.pattern === 'each' && (
        <div className="grid items-center" style={{ gridTemplateColumns: 'auto 1fr 1fr', gap: 'var(--space-2) var(--space-3)' }} data-day-each>
          <span aria-hidden />
          <span aria-hidden style={COLUMN}>{W.up}</span>
          <span aria-hidden style={COLUMN}>{W.bed}</span>
          {value.week.map((t, d) => (
            <div key={d} className="contents" data-day-row={d}>
              <span aria-hidden style={{ ...COLUMN, color: 'var(--ink-1)' }}>{W.dayShort[d]}</span>
              <Select compact label={W.upOn(W.day[d])} value={t.wake} onChange={(e) => times([d], { wake: Number(e.target.value) })}>
                {options(WAKE, t.wake)}
              </Select>
              <Select compact label={W.bedOn(W.day[d])} value={t.bed} onChange={(e) => times([d], { bed: Number(e.target.value) })}>
                {options(BED, t.bed)}
              </Select>
            </div>
          ))}
        </div>
      )}
      {notes.length > 0 && (
        <div style={{ display: 'grid', gap: 'var(--space-2)' }} data-day-notes>
          {notes.map((n) => (
            <Note key={n.kind} tone="neutral" icon="moon" live="polite">
              <span data-day-note={n.kind}>{n.text}</span>
            </Note>
          ))}
        </div>
      )}
      <Select label="You usually train at" value={value.trainAt === null ? '' : value.trainAt} onChange={(e) => set({ trainAt: e.target.value === '' ? null : Number(e.target.value) })}>
        <option value="">It varies</option>
        {options(TRAIN, value.trainAt)}
      </Select>
      <fieldset>
        <legend style={{ fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)', marginBottom: 'var(--space-2)' }}>Which days you train</legend>
        <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
          {WEEKDAYS.map((label, d) => (
            <Button
              key={label}
              type="button"
              size="sm"
              variant={value.weekdays.includes(d) ? 'primary' : 'secondary'}
              aria-pressed={value.weekdays.includes(d)}
              aria-label={WEEKDAY_NAMES[d]}
              onClick={() => toggle(d)}
            >
              {label}
            </Button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

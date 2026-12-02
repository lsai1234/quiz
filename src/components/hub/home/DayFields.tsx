'use client'

import { Button, Select } from '@/components/system'
import { spokenClock } from '@/lib/routine/ring'
import type { HubHome } from '@/lib/hub/home-types'

/**
 * The day a guide is timed around: when they get up, go to bed and train, and
 * which days. The fields only; "Set your day" (a sheet on the Today card) and
 * "Set up your hub" (a step of its own) each put them in their own frame and
 * save through `saveDay`.
 */
export type Day = NonNullable<HubHome['guide']>['day']
export interface DayValue {
  wake: number
  bed: number
  trainAt: number | null
  weekdays: number[]
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const steps = (from: number, to: number) => {
  const out: number[] = []
  for (let m = from; m <= to; m += 30) out.push(m % 1440)
  return out
}
const WAKE = steps(4 * 60, 11 * 60 + 30)
const BED = steps(19 * 60, 26 * 60)
const TRAIN = steps(5 * 60, 22 * 60 + 30)

export const dayValue = (day: Day): DayValue => ({ wake: day.wake, bed: day.bed, trainAt: day.trainAt, weekdays: day.trainWeekdays ?? [] })

/** Saves the day to their guide; null when it saved, otherwise what to tell them. */
export async function saveDay(v: DayValue): Promise<string | null> {
  try {
    const res = await fetch('/api/hub/guide-day', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wake: v.wake, bed: v.bed, trainAt: v.trainAt, trainWeekdays: v.weekdays, trainDays: v.weekdays.length || null }),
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

  return (
    <div style={{ display: 'grid', gap: 'var(--space-4)' }} data-day-fields>
      <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)' }}>
        <Select label="You get up at" value={value.wake} onChange={(e) => set({ wake: Number(e.target.value) })}>
          {options(WAKE, value.wake)}
        </Select>
        <Select label="You go to bed at" value={value.bed} onChange={(e) => set({ bed: Number(e.target.value) })}>
          {options(BED, value.bed)}
        </Select>
      </div>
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

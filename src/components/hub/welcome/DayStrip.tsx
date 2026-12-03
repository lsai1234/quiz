'use client'

import type { CSSProperties } from 'react'
import { Icon, type IconName } from '@/components/ui/Icon'
import { spokenClock } from '@/lib/routine/ring'
import { SATURDAY, type DayTimes } from '@/lib/routine/week'
import { WEEK_COPY as W } from '@/lib/routine/week-copy'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import type { DayValue } from '@/components/hub/home/DayFields'
import { meta } from '@/components/hub/home/ui'

/**
 * Their day at a glance, above the fields that set it: the hours they're up
 * lit along a track from 4am to 2am, and a mark where they train. It moves as
 * they change the times, so the fields read as their day rather than a form.
 * When their times aren't the same every day it becomes their week: a row for
 * weekdays and one for the weekend, or a row a day. The fields carry every
 * value for a screen reader; this is the picture.
 */
const FROM = 4 * 60
const SPAN = 22 * 60

/** Minutes past midnight onto the track: after-midnight bedtimes sit at the far end. */
const along = (m: number) => {
  const t = m < FROM ? m + 1440 : m
  return Math.max(0, Math.min(1, (t - FROM) / SPAN))
}

export function DayStrip({ value }: { value: DayValue }) {
  if (value.pattern !== 'same') return <WeekStrip value={value} />
  const up = along(value.wake)
  const bed = Math.max(up, along(value.bed))
  const train = value.trainAt === null ? null : along(value.trainAt)
  const marks: { icon: IconName; word: string; at: number | null }[] = [
    { icon: 'sun', word: C.dayWake, at: value.wake },
    { icon: 'bolt', word: C.dayTrain, at: value.trainAt },
    { icon: 'moon', word: C.dayBed, at: value.bed },
  ]
  return (
    <div aria-hidden className="welcome-day" data-welcome-strip>
      <div className="welcome-day-track">
        <span className="welcome-day-span" style={{ left: `${up * 100}%`, width: `${(bed - up) * 100}%` }} />
        <Pin at={up} icon="sun" />
        <Pin at={bed} icon="moon" />
        {train !== null && <Pin at={train} icon="bolt" lit />}
      </div>
      <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
        {marks.map((m) => (
          <div key={m.word} className="flex flex-col" style={{ gap: 'var(--space-1)' }}>
            <span className="inline-flex items-center" style={{ ...meta, gap: 'var(--space-1)' }}>
              <Icon name={m.icon} size={12} />
              {m.word}
            </span>
            <span className="hub-figure" style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-lead)', fontWeight: 'var(--weight-strong)', color: m.at === null ? 'var(--ink-3)' : 'var(--ink-1)' }}>
              {m.at === null ? '—' : spokenClock(m.at)}
            </span>
          </div>
        ))}
      </div>
      {value.trainAt === null && <p style={{ ...meta, marginTop: 'var(--space-2)' }}>{C.dayNoTrain}</p>}
    </div>
  )
}

/** A row per group of days that share their times. */
function WeekStrip({ value }: { value: DayValue }) {
  const rows: { label: string; days: number[]; t: DayTimes }[] =
    value.pattern === 'weekend'
      ? [
          { label: W.rowWeekdays, days: [0, 1, 2, 3, 4], t: value.week[0] },
          { label: W.rowWeekend, days: [SATURDAY, SATURDAY + 1], t: value.week[SATURDAY] },
        ]
      : value.week.map((t, d) => ({ label: W.dayShort[d], days: [d], t }))
  return (
    <div aria-hidden className="welcome-day welcome-week" data-welcome-strip data-welcome-week={value.pattern}>
      {rows.map((r) => {
        const up = along(r.t.wake)
        const bed = Math.max(up, along(r.t.bed))
        const trains = value.trainAt !== null && r.days.some((d) => value.weekdays.includes(d))
        return (
          <div key={r.label} className="contents" data-week-row={r.label}>
            <span style={{ ...meta, color: 'var(--ink-1)', fontWeight: 'var(--weight-strong)' }}>{r.label}</span>
            <div className="welcome-day-track">
              <span className="welcome-day-span" style={{ left: `${up * 100}%`, width: `${(bed - up) * 100}%` }} />
              {trains && <Pin at={along(value.trainAt!)} icon="bolt" lit size={10} />}
            </div>
            <span className="hub-figure" style={{ ...meta, color: 'var(--ink-2)', textAlign: 'right' }}>
              {spokenClock(r.t.wake)}–{spokenClock(r.t.bed)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function Pin({ at, icon, lit = false, size = 12 }: { at: number; icon: IconName; lit?: boolean; size?: number }) {
  return (
    <span className="welcome-day-pin" data-lit={lit} style={{ left: `${at * 100}%` } as CSSProperties}>
      <Icon name={icon} size={size} />
    </span>
  )
}

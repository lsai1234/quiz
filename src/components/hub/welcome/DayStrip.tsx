'use client'

import type { CSSProperties } from 'react'
import { Icon, type IconName } from '@/components/ui/Icon'
import { spokenClock } from '@/lib/routine/ring'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import type { DayValue } from '@/components/hub/home/DayFields'
import { meta } from '@/components/hub/home/ui'

/**
 * Their day at a glance, above the fields that set it: the hours they're up
 * lit along a track from 4am to 2am, and a mark where they train. It moves as
 * they change the times, so the fields read as their day rather than a form.
 * The fields carry every value for a screen reader; this is the picture.
 */
const FROM = 4 * 60
const SPAN = 22 * 60

/** Minutes past midnight onto the track: after-midnight bedtimes sit at the far end. */
const along = (m: number) => {
  const t = m < FROM ? m + 1440 : m
  return Math.max(0, Math.min(1, (t - FROM) / SPAN))
}

export function DayStrip({ value }: { value: DayValue }) {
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

function Pin({ at, icon, lit = false }: { at: number; icon: IconName; lit?: boolean }) {
  return (
    <span className="welcome-day-pin" data-lit={lit} style={{ left: `${at * 100}%` } as CSSProperties}>
      <Icon name={icon} size={12} />
    </span>
  )
}

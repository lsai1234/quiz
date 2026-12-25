'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Card, TickRow, buttonSurface } from '@/components/system'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { HubHome, TodayItem } from '@/lib/hub/home-types'
import { body, meta, Plate, strong } from './ui'
import { SetYourDayButton } from './SetYourDay'

/** Today's session: what it is, when, and the one thing to press. */
export function SessionCard({ session: s, quiet = false }: { session: NonNullable<HubHome['todaySession']>; /** Something above it is the thing to press. */ quiet?: boolean }) {
  const start = buttonSurface(quiet ? 'secondary' : 'primary', 'lg')
  const look = buttonSurface('secondary', 'lg')
  const inside = `/myhub/training?open=${encodeURIComponent(s.id)}`
  const f = s.first
  return (
    <div data-today-session={s.id} data-session-done={s.done}>
      <Card padding="normal" elevation={2}>
        <p style={strong}>{s.done ? C.sessionDone : C.sessionWhen(s.time, s.minutes)}</p>
        <h2 className="hub-name" style={{ fontSize: 'var(--text-display)', marginTop: 'var(--space-2)' }}>
          {s.title}
        </h2>
        {f && !s.done && (
          <p style={{ ...body, marginTop: 'var(--space-2)' }}>
            {[C.sessionFirst(f.name), f.last && (f.next ? C.sessionLastTry(f.last, f.next) : C.sessionLast(f.last))].filter(Boolean).join(' ')}
          </p>
        )}
        <div className={s.done ? undefined : 'grid grid-cols-2'} style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
          {!s.done && (
            <Link href={s.workout ? `/myhub/training?workout=${encodeURIComponent(s.id)}` : inside} className={start.className} style={start.style} data-today-start>
              {C.sessionStart}
            </Link>
          )}
          <Link href={inside} className={look.className} style={look.style} data-today-look>
            {C.sessionLook}
          </Link>
        </div>
      </Card>
    </div>
  )
}

/**
 * What to take today, in the order of their day: the product on the shop's
 * light plate, when and how much, and a tick. Ticks save straight away and
 * last the day.
 */
export function TodayCard({
  items: initial,
  alone,
  day = null,
  onDayChanged,
}: {
  items: TodayItem[]
  /** Nothing else is on today, so it isn't "also". */
  alone: boolean
  /** The day the guide is timed around, to set it ("Set your day"). */
  day?: NonNullable<HubHome['guide']>['day'] | null
  onDayChanged?: () => void
}) {
  const [items, setItems] = useState(initial)
  const [busy, setBusy] = useState<string | null>(null)

  async function toggle(item: TodayItem) {
    // One save at a time per product; the row stays live, so a tick never dims.
    if (busy === item.productId) return
    setBusy(item.productId)
    const want = !item.done
    // A small buzz under the thumb, where the phone has one.
    if (want && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(8)
    setItems((xs) => xs.map((x) => (x.productId === item.productId ? { ...x, done: want } : x)))
    const res = await fetch('/api/hub/today', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: item.productId, done: want }),
    }).catch(() => null)
    if (!res?.ok) setItems((xs) => xs.map((x) => (x.productId === item.productId ? { ...x, done: !want } : x)))
    setBusy(null)
  }

  return (
    <section data-today aria-labelledby="hub-today-title">
      <div className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <h2 id="hub-today-title" style={{ ...strong, fontSize: 'var(--text-lead)' }}>
          {alone ? C.onlyToday : C.alsoToday}
        </h2>
      </div>
      {items.length === 0 ? (
        <p style={body}>{C.todayEmpty}</p>
      ) : (
        <ul className="hub-list">
          {items.map((item) => (
            <li key={item.productId} data-today-item={item.productId} data-done={item.done}>
              <TickRow
                lead={<Plate imageUrl={item.imageUrl} />}
                label={item.title}
                sub={[item.time ?? item.moment, item.amount].filter(Boolean).join(', ')}
                done={item.done}
                name={item.done ? C.todayUntick(item.title) : C.todayTick(item.title)}
                onClick={() => void toggle(item)}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">
        {items.length > 0 && items.every((i) => i.done) ? C.todayAllDone : ''}
      </p>
      {day && onDayChanged && (
        <div className="flex items-center justify-between" style={{ marginTop: 'var(--space-2)', gap: 'var(--space-2)' }}>
          {day.assumed && <span style={meta}>{C.timesGuessed}</span>}
          <SetYourDayButton day={day} onSaved={onDayChanged} />
        </div>
      )}
    </section>
  )
}

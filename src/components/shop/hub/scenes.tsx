'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { Icon } from '@/components/ui/Icon'
import { ChargeRing } from '@/components/hub/ChargeRing'
import { BANNER_WEEKS, DAY_COUNTS, HUB_SHOW_COPY as C, TEMPLATE_WORD, clock, type DayCount, type DayItem } from '@/lib/hub-plan/showcase'
import { TEMPLATE_COPY, WEEKDAY_LONG, WEEKDAY_SHORT } from '@/lib/training/copy'

/**
 * The hub's scenes, live: the ones the shop's banner plays and the hub's page
 * reuses. Each is given its state, so whoever holds it (the banner's timeline
 * or the visitor's thumb) can move it. Every change is a CSS transition; under
 * reduced motion each scene simply shows its new state.
 */

/** The week as seven columns, an exercise a block, dropping in day by day. */
export function WeekScene({ days, onDays }: { days: DayCount; onDays: (d: DayCount) => void }) {
  const week = BANNER_WEEKS[days]
  return (
    <div className="sf-hb-week">
      <div className="sf-hb-row">
        <span className="sf-hb-k" id="hub-days-label">{C.daysLabel}</span>
        <div className="sf-hb-seg" role="group" aria-labelledby="hub-days-label">
          {DAY_COUNTS.map((d) => (
            <button key={d} type="button" className="sf-tnum" aria-pressed={d === days} onClick={() => onDays(d)}>
              {d}
            </button>
          ))}
        </div>
      </div>
      <ol className="sf-hb-cols" key={days}>
        {WEEKDAY_SHORT.map((name, i) => {
          const s = week.find((x) => x.day === i)
          const order = week.findIndex((x) => x.day === i)
          return (
            <li key={name} data-on={Boolean(s)} style={{ '--n': Math.max(0, order) } as CSSProperties}>
              <span className="sr-only">{`${WEEKDAY_LONG[i]}: ${s ? TEMPLATE_COPY[s.template] : C.rest}`}</span>
              <span aria-hidden className="sf-hb-stack">
                {s && Array.from({ length: s.moves }, (_, b) => <i key={b} style={{ '--b': b } as CSSProperties} />)}
              </span>
              <span aria-hidden className="sf-hb-what">{s ? TEMPLATE_WORD[s.template] : ''}</span>
              <span aria-hidden className="sf-hb-day">{name}</span>
            </li>
          )
        })}
      </ol>
      <p className="sf-hb-line sf-tnum" aria-live="polite">{C.weekLine(week.length, week[0].minutes)}</p>
    </div>
  )
}

/** The day as a list you tick, and a ring that charges as you do. */
export function DayScene({ items, ticked, onTick }: { items: DayItem[]; ticked: readonly number[]; onTick: (at: number) => void }) {
  const done = items.filter((i) => ticked.includes(i.at)).length
  const full = done === items.length
  return (
    <div className="sf-hb-dayscene">
      <ChargeRing done={done} total={items.length} size={88} stroke={8} label={C.dayDone(done, items.length)}>
        <span className="sf-hb-ring-n sf-tnum">{full ? <Icon name="bolt" size={30} /> : `${done}/${items.length}`}</span>
      </ChargeRing>
      <ul className="sf-hb-ticks">
        {items.map((i) => {
          const on = ticked.includes(i.at)
          return (
            <li key={i.at}>
              <button type="button" aria-pressed={on} onClick={() => onTick(i.at)}>
                <span aria-hidden className="sf-hb-box">{on && <Icon name="check" size={13} />}</span>
                <span className="sf-hb-time sf-tnum">{clock(i.at)}</span>
                <span className="sf-hb-item">{i.what}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Text that types itself. All there at once for a screen reader, and under reduced motion. */
export function Typed({ text, reduced }: { text: string; reduced: boolean }) {
  const [n, setN] = useState(reduced ? text.length : 0)
  useEffect(() => {
    if (reduced) {
      setN(text.length)
      return
    }
    setN(0)
    const t = setInterval(() => setN((x) => {
      if (x >= text.length) clearInterval(t)
      return Math.min(text.length, x + 1)
    }), 32)
    return () => clearInterval(t)
  }, [text, reduced])
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.slice(0, n)}
        <i className="sf-hb-caret" />
        <span className="sf-hb-unsaid">{text.slice(n)}</span>
      </span>
    </>
  )
}

export const ASKS = [
  { chip: C.ask1, full: C.ask1Full },
  { chip: C.ask2, full: C.ask2Full },
  { chip: C.ask3, full: C.ask3Full },
]

export interface ShownTrainer {
  name: string
  role: string
  photoUrl: string | null
  replyHours: number
}

/** The real person who answers, and the kind of thing to ask them. No made-up reply. */
export function TrainerScene({ trainer, ask, onAsk, reduced }: { trainer: ShownTrainer; ask: number; onAsk: (i: number) => void; reduced: boolean }) {
  return (
    <div className="sf-hb-trainer">
      <div className="sf-hb-who">
        <span className="sf-hb-face">
          {trainer.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={trainer.photoUrl} alt="" />
          ) : (
            <span aria-hidden>{trainer.name.charAt(0).toUpperCase()}</span>
          )}
        </span>
        <span className="sf-hb-name">
          <b>{trainer.name}</b>
          <span>{trainer.role}</span>
          <span>{C.replies(trainer.name, trainer.replyHours)}</span>
        </span>
      </div>
      <p className="sf-hb-compose">
        <span className="sf-hb-said"><Typed text={ASKS[ask].full} reduced={reduced} /></span>
        <span aria-hidden className="sf-hb-send"><Icon name="send" size={15} /></span>
      </p>
      <div className="sf-hb-asks" role="group" aria-label={C.askLabel}>
        {ASKS.map((a, i) => (
          <button key={a.chip} type="button" aria-pressed={i === ask} onClick={() => onAsk(i)}>
            {a.chip}
          </button>
        ))}
      </div>
    </div>
  )
}

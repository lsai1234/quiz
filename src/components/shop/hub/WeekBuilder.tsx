'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Icon } from '@/components/ui/Icon'
import { ChargeRing } from '@/components/hub/ChargeRing'
import { track } from '@/lib/analytics/events'
import { BANNER_SEED, DAY_COUNTS, HUB_SHOW_COPY as C, TEMPLATE_WORD, showcasePrefs, type DayCount } from '@/lib/hub-plan/showcase'
import { FOCUS_COPY, TEMPLATE_COPY, TRAINING_COPY, WEEKDAY_LONG, WEEKDAY_SHORT } from '@/lib/training/copy'
import { doseFor } from '@/lib/training/dose'
import { alternativesFor, sessionMinutes, strengthWeek } from '@/lib/training/generate'
import { exerciseById } from '@/lib/training/library'
import type { Equipment, Focus, PlannedExercise, Weekday } from '@/lib/training/types'

/**
 * The hub's plan builder, to play with: the same rules a member's plan comes
 * from (`lib/training/generate`), run here on three quick choices. Each change
 * sweeps the week clear and lands a new one, an exercise a block. Open a day
 * and it works as it does in the hub: tick the sets, swap an exercise. The
 * column in the week fills as the sets are ticked.
 *
 * Nothing is saved: it's a preview, and joining asks the real questions.
 */
const GOALS: Focus[] = ['muscle', 'strength', 'fitness', 'allround']
const KIT: { id: Equipment; label: string }[] = [
  { id: 'gym', label: C.kitGym },
  { id: 'home', label: C.kitHome },
  { id: 'bodyweight', label: C.kitNone },
]
const BUILD_MS = 850

const slot = (day: number, i: number) => `${day}:${i}`

export function WeekBuilder({ reduced }: { reduced: boolean }) {
  const [focus, setFocus] = useState<Focus>('muscle')
  const [days, setDays] = useState<DayCount>(4)
  const [kit, setKit] = useState<Equipment>('gym')
  const [open, setOpen] = useState<Weekday>(0)
  const [building, setBuilding] = useState(true)
  const [run, setRun] = useState(0)
  const [ticks, setTicks] = useState<Record<string, number>>({})
  const [swaps, setSwaps] = useState<Record<string, number>>({})
  const [said, setSaid] = useState('')

  const prefs = useMemo(() => showcasePrefs(days, focus, kit), [days, focus, kit])
  const week = useMemo(() => strengthWeek(prefs, BANNER_SEED), [prefs])

  // Every build, the first one included, sweeps before it lands.
  useEffect(() => {
    if (reduced) {
      setBuilding(false)
      return
    }
    setBuilding(true)
    const t = setTimeout(() => setBuilding(false), BUILD_MS)
    return () => clearTimeout(t)
  }, [run, reduced])

  const rebuild = (what: string, change: () => void) => {
    track('hub_page_preview', { what })
    change()
    setTicks({})
    setSwaps({})
    setSaid('')
    setOpen(0)
    setRun((r) => r + 1)
  }

  /** The exercise in a slot: the plan's own, or one they've swapped in. */
  const inSlot = (day: Weekday, list: PlannedExercise[], i: number): PlannedExercise => {
    const turns = swaps[slot(day, i)] ?? 0
    if (!turns) return list[i]
    const options = [list[i].id, ...alternativesFor(list[i].id, prefs, list.map((e) => e.id)).map((e) => e.id)]
    const id = options[turns % options.length]
    const ex = exerciseById(id)
    return ex ? { id, ...doseFor(ex, focus, prefs.experience), doneSets: 0 } : list[i]
  }

  const session = week.find((s) => s.day === open) ?? week[0]
  const moves = session.exercises.map((_, i) => inSlot(session.day, session.exercises, i))
  const total = moves.reduce((n, m) => n + m.sets, 0)
  const done = moves.reduce((n, m, i) => n + Math.min(m.sets, ticks[slot(session.day, i)] ?? 0), 0)

  const tabs = useRef<Partial<Record<number, HTMLButtonElement | null>>>({})
  const onKey = (e: React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const at = week.indexOf(session)
    const next = week[(at + dir + week.length) % week.length]
    setOpen(next.day)
    tabs.current[next.day]?.focus()
  }

  return (
    <div className="sf-hp-builder" data-hub-builder data-building={building}>
      <div className="sf-hp-choices">
        <Choice label={C.goalLabel} options={GOALS.map((g) => ({ id: g, label: FOCUS_COPY[g].label }))} value={focus} onPick={(g) => rebuild('goal', () => setFocus(g))} />
        <Choice label={C.daysLabel} options={DAY_COUNTS.map((d) => ({ id: d, label: String(d) }))} value={days} onPick={(d) => rebuild('days', () => setDays(d))} />
        <Choice label={C.kitLabel} options={KIT} value={kit} onPick={(k) => rebuild('kit', () => setKit(k))} />
      </div>

      <div className="sf-hp-week">
        <p className="sf-hp-status" role="status">{building ? C.building : C.weekLine(week.length, sessionMinutes(week[0]))}</p>
        <div className="sf-hp-cols" role="tablist" aria-label={C.yourWeek} onKeyDown={onKey}>
          {WEEKDAY_SHORT.map((name, i) => {
            const s = week.find((x) => x.day === i)
            const order = week.findIndex((x) => x.day === i)
            if (!s || building) {
              return (
                <span key={name} className="sf-hp-col" aria-hidden>
                  <span className="sf-hb-stack" />
                  <span className="sf-hb-what" />
                  <span className="sf-hb-day">{name}</span>
                </span>
              )
            }
            const on = s === session
            return (
              <button
                key={name}
                ref={(el) => { tabs.current[i] = el }}
                type="button"
                role="tab"
                id={`hub-day-${i}`}
                aria-selected={on}
                aria-controls="hub-session"
                tabIndex={on ? 0 : -1}
                aria-label={`${WEEKDAY_LONG[i]}: ${TEMPLATE_COPY[s.template]}`}
                className="sf-hp-col"
                style={{ '--n': order } as CSSProperties}
                onClick={() => { setOpen(i as Weekday); track('hub_page_preview', { what: 'open-day' }) }}
              >
                <span aria-hidden className="sf-hb-stack">
                  {s.exercises.map((e, b) => {
                    const m = inSlot(s.day, s.exercises, b)
                    return <i key={b} data-full={(ticks[slot(s.day, b)] ?? 0) >= m.sets} style={{ '--b': b } as CSSProperties} />
                  })}
                </span>
                <span aria-hidden className="sf-hb-what">{TEMPLATE_WORD[s.template]}</span>
                <span aria-hidden className="sf-hb-day">{name}</span>
              </button>
            )
          })}
          <span aria-hidden className="sf-hp-sweep" />
        </div>
      </div>

      <div id="hub-session" role="tabpanel" aria-labelledby={building ? undefined : `hub-day-${session.day}`} className="sf-hp-session" key={`${run}-${session.day}`}>
        <div className="sf-hp-session-head">
          <ChargeRing done={done} total={total} size={68} stroke={7} label={C.setsDone(done, total)}>
            <span className="sf-hp-ring-n sf-tnum">{done === total ? <Icon name="bolt" size={24} /> : done}</span>
          </ChargeRing>
          <div>
            <h2 className="sf-hp-session-name">{TEMPLATE_COPY[session.template]}</h2>
            <p className="sf-hp-session-facts sf-tnum">{done === total ? C.sessionDone : `${WEEKDAY_LONG[session.day]}. ${C.sessionFacts(moves.length, sessionMinutes({ ...session, exercises: moves }))}`}</p>
          </div>
        </div>
        <p className="sf-hp-hint">{C.tickHint}</p>
        <ol className="sf-hp-moves">
          {moves.map((m, i) => {
            const ex = exerciseById(m.id)
            if (!ex) return null
            const k = slot(session.day, i)
            const ticked = ticks[k] ?? 0
            const canSwap = alternativesFor(session.exercises[i].id, prefs, session.exercises.map((e) => e.id)).length > 0
            return (
              <li key={i} style={{ '--n': i } as CSSProperties} data-done={ticked >= m.sets}>
                <span className="sf-hp-move" key={m.id}>
                  <b>{ex.name}</b>
                  <span className="sf-tnum">{(ex.unit === 'seconds' ? TRAINING_COPY.setsSeconds : TRAINING_COPY.setsReps)(m.sets, m.low, m.high)}</span>
                </span>
                <span className="sf-hp-sets">
                  {Array.from({ length: m.sets }, (_, n) => (
                    <button key={n} type="button" className="sf-hp-set sf-tnum" aria-pressed={n < ticked} aria-label={C.setLabel(n + 1, m.sets, ex.name)} onClick={() => setTicks((t) => ({ ...t, [k]: ticked === n + 1 ? n : n + 1 }))}>
                      {n < ticked ? <Icon name="check" size={14} /> : n + 1}
                    </button>
                  ))}
                </span>
                {canSwap && (
                  <button
                    type="button"
                    className="sf-hp-swap"
                    aria-label={C.swapLabel(ex.name)}
                    onClick={() => {
                      const turns = (swaps[k] ?? 0) + 1
                      const ids = session.exercises.map((e) => e.id)
                      const options = [ids[i], ...alternativesFor(ids[i], prefs, ids).map((e) => e.id)]
                      const to = exerciseById(options[turns % options.length])
                      setSwaps((s) => ({ ...s, [k]: turns }))
                      setTicks((t) => ({ ...t, [k]: 0 }))
                      if (to) setSaid(C.swapped(ex.name, to.name))
                      track('hub_page_preview', { what: 'swap' })
                    }}
                  >
                    <Icon name="swap" size={15} />
                    <span>{C.swap}</span>
                  </button>
                )}
              </li>
            )
          })}
        </ol>
        <p className="sr-only" role="status">{said}</p>
      </div>
    </div>
  )
}

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void }) {
  const id = `hub-choice-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div className="sf-hp-choice">
      <span id={id} className="sf-hb-k">{label}</span>
      <div role="group" aria-labelledby={id} className="sf-hp-options">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => o.id !== value && onPick(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

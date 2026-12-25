'use client'

import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Button, Grip, Input, RowButton } from '@/components/system'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import { exerciseOf } from '@/lib/training/library'
import type { TrainingAction } from '@/lib/training/state'
import type { PlannedExercise, StrengthSession } from '@/lib/training/types'
import { doseLine } from '@/lib/training/view'
import { meta, stack, strong } from './styles'
import { useDragTo } from './useDragTo'

type Act = (a: TrainingAction) => Promise<boolean>

/** How far left a row goes before letting go takes it out. */
const SWIPE = 96

/**
 * A session's exercises, to change: drag for the order, tap the numbers to set
 * sets, reps and rest, swipe left or press the bin to take one out (and Undo
 * puts it back where it was). Everything is saved as it happens.
 */
export function EditExercises({ session, act, busy }: { session: StrengthSession; act: Act; busy: string | null }) {
  const list = useRef<HTMLOListElement>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [gone, setGone] = useState<{ p: PlannedExercise; name: string; order: string[] } | null>(null)
  const ids = session.exercises.map((p) => p.id)
  const waiting = busy !== null

  const place = (id: string, at: number) => {
    const to = Math.max(0, Math.min(ids.length - 1, at))
    if (ids.indexOf(id) === to || waiting) return
    const order = ids.filter((x) => x !== id)
    order.splice(to, 0, id)
    void act({ action: 'reorder', sessionId: session.id, order })
  }
  const drag = useDragTo({ list, places: ':scope > li', onDrop: place })

  const remove = async (p: PlannedExercise, name: string) => {
    if (await act({ action: 'remove-exercise', sessionId: session.id, exerciseId: p.id })) setGone({ p, name, order: ids })
  }
  const undo = async () => {
    if (!gone) return
    const { p, order } = gone
    if (!(await act({ action: 'add-exercise', sessionId: session.id, exerciseId: p.id }))) return
    if (p.mine) await act({ action: 'dose', sessionId: session.id, exerciseId: p.id, sets: p.sets, low: p.low, high: p.high, restSec: p.restSec })
    if (await act({ action: 'reorder', sessionId: session.id, order })) setGone(null)
  }

  return (
    <div data-edit-exercises>
      <p style={{ ...meta, marginBottom: 'var(--space-2)' }}>{C.dragHint}</p>
      <ol ref={list} className="hub-list">
        {session.exercises.map((p, i) => {
          const ex = exerciseOf(p)
          if (!ex) return null
          return (
            <li key={p.id} data-edit={p.id} data-over={drag.over === i || undefined}>
              <SwipeRow className="hub-drag-row" {...drag.row(p.id)} onAway={() => void remove(p, ex.name)} disabled={waiting}>
                <Grip name={C.drag(ex.name)} disabled={waiting} onStep={(by) => place(p.id, i + by)} drag={drag.grip(p.id)} />
                <div className="min-w-0" style={{ flex: 1 }}>
                  <RowButton name={C.doseOpen(ex.name)} expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                    <span className="min-w-0" data-dose-open={p.id}>
                      <span style={{ ...strong, display: 'block' }}>{ex.name}</span>
                      <span style={{ ...meta, display: 'block' }}>{`${doseLine(p)}, ${C.rest_(p.restSec)}`}</span>
                    </span>
                  </RowButton>
                </div>
                <Button variant="ghost" size="sm" icon="trash" aria-label={C.removeExercise(ex.name)} disabled={waiting} onClick={() => void remove(p, ex.name)} data-remove-exercise={p.id} />
              </SwipeRow>
              {open === p.id && (
                <DoseEditor
                  key={`${p.sets}-${p.low}-${p.high}-${p.restSec}`}
                  p={p}
                  seconds={ex.unit === 'seconds'}
                  busy={busy}
                  first={i === 0}
                  last={i === ids.length - 1}
                  onStep={(by) => place(p.id, i + by)}
                  onSave={async (dose) => {
                    if (await act({ action: 'dose', sessionId: session.id, exerciseId: p.id, ...dose })) setOpen(null)
                  }}
                />
              )}
            </li>
          )
        })}
      </ol>
      {gone && (
        <div role="status" className="flex items-center justify-between" style={{ gap: 'var(--space-3)', marginTop: 'var(--space-3)' }} data-removed>
          <p style={meta}>{C.removedExercise(gone.name)}</p>
          <Button variant="ghost" size="sm" disabled={waiting} onClick={() => void undo()} data-undo-remove>
            {C.undo}
          </Button>
        </div>
      )}
    </div>
  )
}

function DoseEditor({
  p,
  seconds,
  busy,
  first,
  last,
  onStep,
  onSave,
}: {
  p: PlannedExercise
  seconds: boolean
  busy: string | null
  first: boolean
  last: boolean
  onStep: (by: -1 | 1) => void
  onSave: (dose: { sets: number; low: number; high: number; restSec: number }) => void
}) {
  const [v, setV] = useState({ sets: String(p.sets), low: String(p.low), high: String(p.high), restSec: String(p.restSec) })
  const field = (k: keyof typeof v, label: string, min: number, max: number) => (
    <Input label={label} type="number" inputMode="numeric" min={min} max={max} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
  )
  const nums = { sets: Number(v.sets), low: Number(v.low), high: Number(v.high), restSec: Number(v.restSec) }
  const ok = Object.entries(v).every(([, x]) => x.trim() !== '') && nums.sets >= 1 && nums.sets <= 8 && nums.low >= 1 && nums.high <= 120 && nums.low <= nums.high && nums.restSec >= 0 && nums.restSec <= 600
  return (
    <div style={{ ...stack('var(--space-3)'), paddingBottom: 'var(--space-4)' }} data-dose={p.id}>
      <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
        {field('sets', C.doseSets, 1, 8)}
        {field('restSec', C.doseRest, 0, 600)}
        {field('low', seconds ? C.doseLowSeconds : C.doseLow, 1, 120)}
        {field('high', seconds ? C.doseHighSeconds : C.doseHigh, 1, 120)}
      </div>
      {!ok && <p style={meta}>{C.doseBad}</p>}
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Button variant="primary" size="sm" disabled={!ok || busy !== null} loading={busy?.startsWith('dose:')} onClick={() => onSave(nums)} data-dose-save>
          {C.doseSave}
        </Button>
        <Button variant="ghost" size="sm" icon="chevron-up" disabled={first || busy !== null} onClick={() => onStep(-1)}>
          {C.moveUp}
        </Button>
        <Button variant="ghost" size="sm" icon="chevron-down" disabled={last || busy !== null} onClick={() => onStep(1)}>
          {C.moveDown}
        </Button>
      </div>
    </div>
  )
}

/** A row that can be swiped away to the left. The page still scrolls under a finger going up or down. */
function SwipeRow({ children, onAway, disabled, style, className, ...rest }: { children: ReactNode; onAway: () => void; disabled: boolean; style?: React.CSSProperties; className?: string } & Record<`data-${string}`, unknown>) {
  const [dx, setDx] = useState(0)
  const from = useRef<{ x: number; y: number; on: boolean } | null>(null)
  // The tap at the end of a swipe isn't a tap.
  const swiped = useRef(false)
  const end = () => {
    if (from.current?.on && dx < -SWIPE && !disabled) onAway()
    from.current = null
    setDx(0)
  }
  return (
    <div
      {...rest}
      className={`flex items-center ${className ?? ''}`}
      style={{ gap: 'var(--space-2)', touchAction: 'pan-y', ...(dx ? { transform: `translateX(${dx}px)` } : {}), ...style }}
      data-going={dx < -SWIPE || undefined}
      onPointerDown={(e: PointerEvent) => {
        swiped.current = false
        // The handle has its own drag.
        if (disabled || (e.target as HTMLElement).closest('[aria-keyshortcuts]')) return
        from.current = { x: e.clientX, y: e.clientY, on: false }
      }}
      onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
        const at = from.current
        if (!at) return
        const x = e.clientX - at.x
        if (!at.on) {
          if (Math.abs(e.clientY - at.y) > 10) return void (from.current = null)
          if (x > -12) return
          at.on = true
          swiped.current = true
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }
        setDx(Math.min(0, x))
      }}
      onPointerUp={end}
      onPointerCancel={() => {
        from.current = null
        setDx(0)
      }}
      onClickCapture={(e) => {
        if (!swiped.current) return
        swiped.current = false
        e.stopPropagation()
        e.preventDefault()
      }}
    >
      {children}
    </div>
  )
}

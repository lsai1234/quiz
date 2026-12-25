'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Button, Card, Grip, Input, Modal, ModalBody, ModalFooter, ModalHeader, Note, TickRow, buttonSurface } from '@/components/system'
import { useDragTo } from '@/components/training/useDragTo'
import { ownName } from '@/lib/training/own-name'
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
  hidden: initialHidden = [],
  alone,
  day = null,
  onDayChanged,
  onArranged,
}: {
  items: TodayItem[]
  /** Ones they've hidden from here. */
  hidden?: TodayItem[]
  /** Nothing else is on today, so it isn't "also". */
  alone: boolean
  /** The day the guide is timed around, to set it ("Set your day"). */
  day?: NonNullable<HubHome['guide']>['day'] | null
  onDayChanged?: () => void
  /** They added, moved or hid something: what's kept for the other tabs catches up. */
  onArranged?: () => void
}) {
  const [items, setItems] = useState(initial)
  const [hidden, setHidden] = useState(initialHidden)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  // The list as the server has it, whenever the page asks again (a new thing gets its id that way).
  useEffect(() => {
    setItems(initial)
    setHidden(initialHidden)
    // Only when what came back is different, not on every draw.
  }, [JSON.stringify([initial, initialHidden])]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Their list, changed: drawn at once, put back if it doesn't save. */
  async function change(next: { items: TodayItem[]; hidden: TodayItem[] }, body: Record<string, unknown>): Promise<boolean> {
    const was = { items, hidden }
    setItems(next.items)
    setHidden(next.hidden)
    setError(false)
    const res = await fetch('/api/hub/today', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    if (res?.ok) {
      onArranged?.()
      return true
    }
    setItems(was.items)
    setHidden(was.hidden)
    setError(true)
    return false
  }
  const arrange = (next: TodayItem[], away: TodayItem[]) => void change({ items: next, hidden: away }, { action: 'arrange', order: next.map((x) => x.productId), hidden: away.map((x) => x.productId) })
  const place = (id: string, at: number) => {
    const from = items.findIndex((x) => x.productId === id)
    const to = Math.max(0, Math.min(items.length - 1, at))
    if (from < 0 || from === to) return
    const next = items.filter((x) => x.productId !== id)
    next.splice(to, 0, items[from])
    arrange(next, hidden)
  }
  const drag = useDragTo({ list, places: ':scope > li', onDrop: place })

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
      <div className="flex items-center justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <h2 id="hub-today-title" style={{ ...strong, fontSize: 'var(--text-lead)' }}>
          {alone ? C.onlyToday : C.alsoToday}
        </h2>
        <div className="flex" style={{ gap: 'var(--space-1)' }}>
          {items.length + hidden.length > 0 && (
            <Button variant="ghost" size="sm" aria-pressed={editing} onClick={() => setEditing((v) => !v)} data-today-edit>
              {editing ? C.todayEditDone : C.todayEdit}
            </Button>
          )}
          <Button variant="secondary" size="sm" icon="plus" onClick={() => setAdding(true)} data-today-add>
            {C.todayAdd}
          </Button>
        </div>
      </div>
      {error && (
        <Note tone="critical" live="assertive">
          {C.todayError}
        </Note>
      )}
      {editing && <p style={{ ...meta, marginBottom: 'var(--space-2)' }}>{C.todayEditHint}</p>}
      {items.length === 0 ? (
        <p style={body}>{C.todayEmpty}</p>
      ) : (
        <ul ref={list} className="hub-list">
          {items.map((item, i) => (
            <li key={item.productId} data-today-item={item.productId} data-done={item.done} data-over={(editing && drag.over === i) || undefined}>
              {editing ? (
                <div className="hub-drag-row flex items-center" {...drag.row(item.productId)}>
                  <Grip name={C.todayMove(item.title)} onStep={(by) => place(item.productId, i + by)} drag={drag.grip(item.productId)} />
                  <p className="min-w-0" style={{ ...strong, flex: 1, paddingInline: 'var(--space-2)' }}>
                    {item.title}
                  </p>
                  {item.mine ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash"
                      aria-label={C.todayRemove(item.title)}
                      onClick={() => void change({ items: items.filter((x) => x !== item), hidden }, { action: 'remove', id: item.productId })}
                      data-today-remove
                    />
                  ) : (
                    <Button variant="ghost" size="sm" aria-label={C.todayHideName(item.title)} onClick={() => arrange(items.filter((x) => x !== item), [...hidden, item])} data-today-hide>
                      {C.todayHide}
                    </Button>
                  )}
                </div>
              ) : (
                <TickRow
                  lead={<Plate imageUrl={item.imageUrl} icon={item.mine ? 'star' : 'capsule'} />}
                  label={item.title}
                  sub={item.mine ? C.todayMine : [item.time ?? item.moment, item.amount].filter(Boolean).join(', ')}
                  done={item.done}
                  name={item.mine ? (item.done ? C.todayMineUntick(item.title) : C.todayMineTick(item.title)) : item.done ? C.todayUntick(item.title) : C.todayTick(item.title)}
                  onClick={() => void toggle(item)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && hidden.length > 0 && (
        <div style={{ marginTop: 'var(--space-4)' }} data-today-hidden>
          <h3 style={{ ...meta, marginBottom: 'var(--space-2)' }}>{C.todayHidden}</h3>
          <ul className="hub-list">
            {hidden.map((item) => (
              <li key={item.productId} className="flex items-center justify-between" style={{ gap: 'var(--space-3)', padding: 'var(--space-2) 0' }}>
                <span style={body}>{item.title}</span>
                <Button variant="ghost" size="sm" aria-label={C.todayShowName(item.title)} onClick={() => arrange([...items, item], hidden.filter((x) => x !== item))}>
                  {C.todayShow}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding && (
        <AddToDay
          onClose={() => setAdding(false)}
          onAdd={async (name) => {
            // The page asks again, so it comes back with the id it was given.
            const fresh: TodayItem = { productId: `new-${name}`, title: name, imageUrl: null, time: null, minutes: null, moment: '', amount: '', done: false, mine: true }
            if (await change({ items: [...items, fresh], hidden }, { action: 'add', name })) setAdding(false)
          }}
        />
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

/** Something of their own to tick off each day: a name is all it needs. */
function AddToDay({ onAdd, onClose }: { onAdd: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const typed = ownName(name, 60)
  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={C.todayAddTitle}>
      <ModalHeader title={C.todayAddTitle} />
      <ModalBody>
        <Input label={C.todayAddLabel} hint={C.todayAddHint} maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </ModalBody>
      <ModalFooter>
        <Button
          variant="primary"
          fullWidth
          disabled={!typed}
          loading={saving}
          onClick={async () => {
            if (!typed) return
            setSaving(true)
            await onAdd(typed)
            setSaving(false)
          }}
          data-today-add-save
        >
          {C.todayAddCta}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

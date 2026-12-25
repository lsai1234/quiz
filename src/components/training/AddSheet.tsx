'use client'

import { useState } from 'react'
import { Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Note, RowButton, Segmented } from '@/components/system'
import { ACTIVITY_LABEL, TEMPLATE_COPY, TRAINING_COPY as C, WEEKDAY_LONG } from '@/lib/training/copy'
import { ACTIVITIES } from '@/lib/training/library'
import { NAME_MAX, ownName } from '@/lib/training/own-name'
import { runningThisWeek } from '@/lib/training/run'
import type { TrainingAction } from '@/lib/training/state'
import { ACTIVITY_KINDS, type ActivityKind, type Template, type TrainingPlan, type Weekday } from '@/lib/training/types'
import { DayPicker, Field } from './PrefsFields'
import { OwnRun } from './Running'
import { meta, stack, strong } from './styles'

type Act = (a: TrainingAction) => Promise<boolean>
const SHAPES: Template[] = ['full-a', 'upper', 'lower', 'push', 'pull', 'legs', 'conditioning', 'mobility']

/**
 * "+ Add" on the week: a gym session (built for them, or an empty one of their
 * own), any activity for any length, or a run they did. Two gym sessions on a
 * day is fine, and says so.
 */
export function AddSheet({ plan, today, act, busy, error, onClose, onOpen }: { plan: TrainingPlan; today: Weekday; act: Act; busy: string | null; error: string | null; onClose: () => void; /** The session just added, so an empty one can be filled. */ onOpen: (name: string, day: Weekday) => void }) {
  const [what, setWhat] = useState<'gym' | 'activity' | null>(null)
  const [day, setDay] = useState<Weekday>(today)
  const [shape, setShape] = useState<Template | 'own'>('full-a')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<ActivityKind>('other')
  const [minutes, setMinutes] = useState('60')

  const gymThere = plan.sessions.filter((s) => s.type === 'strength' && (s.movedFrom ?? s.day) === day).length
  const typed = ownName(name)
  const m = Number(minutes)
  const okMinutes = Number.isInteger(m) && m >= 5 && m <= 600
  const kinds = ACTIVITY_KINDS.filter((k) => !(runningThisWeek(plan) && (k === 'run' || k === 'jog'))).sort((a, b) => Number(b === 'other') - Number(a === 'other'))
  const ready = what === 'gym' ? gymThere < 2 && (shape !== 'own' || typed !== null) : okMinutes && (kind !== 'other' || typed !== null)

  const add = async () => {
    if (what === 'gym') {
      if (!(await act(shape === 'own' ? { action: 'add-session', day, name: typed! } : { action: 'add-session', day, template: shape }))) return
      onClose()
      if (shape === 'own') onOpen(typed!, day)
      return
    }
    if (await act({ action: 'add-activity', day, kind, minutes: m, ...(kind === 'other' ? { name: typed! } : {}) })) onClose()
  }

  const row = (title: string, line: string, data: string, onClick: () => void) => (
    <li>
      <RowButton onClick={onClick}>
        <span className="min-w-0" {...{ [`data-add-${data}`]: '' }}>
          <span style={{ ...strong, display: 'block' }}>{title}</span>
          <span style={{ ...meta, display: 'block' }}>{line}</span>
        </span>
      </RowButton>
    </li>
  )

  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={C.addTitle}>
      <ModalHeader title={what === 'gym' ? C.addGym : what === 'activity' ? C.addActivityRow : C.addTitle} />
      <ModalBody>
        <div style={stack('var(--space-6)')} data-add-sheet={what ?? 'what'}>
          {!what && (
            <>
              <ul className="hub-list">
                {row(C.addGym, C.addGymLine, 'gym', () => setWhat('gym'))}
                {row(C.addActivityRow, C.addActivityLine, 'activity', () => setWhat('activity'))}
              </ul>
              {plan.run && (
                <div>
                  <OwnRun act={act} busy={busy} />
                </div>
              )}
            </>
          )}
          {what && (
            <Field title={C.addWhichDay}>
              <DayPicker label={C.addWhichDay} value={day} onChange={setDay} />
            </Field>
          )}
          {what === 'gym' && (
            <>
              {gymThere === 1 && <Note tone="neutral">{C.twoToday}</Note>}
              {gymThere > 1 && <Note tone="attention">{C.dayFull}</Note>}
              <Field title={C.addShape}>
                <Segmented label={C.addShape} columns="wrap" value={shape} onChange={setShape} options={[{ value: 'own' as const, label: C.addOwnSession }, ...SHAPES.map((t) => ({ value: t, label: TEMPLATE_COPY[t] }))]} />
              </Field>
              {shape === 'own' && <Input label={C.addOwnName} hint={C.addOwnNameHint} maxLength={NAME_MAX} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
            </>
          )}
          {what === 'activity' && (
            <>
              <Field title={C.addActivityWhat}>
                <Segmented
                  label={C.addActivityWhat}
                  columns="wrap"
                  value={kind}
                  onChange={(k) => {
                    setKind(k)
                    if (k !== 'other') setMinutes(String(ACTIVITIES[k].minutes))
                  }}
                  options={kinds.map((k) => ({ value: k, label: ACTIVITY_LABEL[k] }))}
                />
              </Field>
              {kind === 'other' && <Input label={C.otherName} hint={C.otherNameHint} maxLength={NAME_MAX} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
              <Input label={C.activityMinutes} type="number" inputMode="numeric" min={5} max={600} value={minutes} error={minutes !== '' && !okMinutes ? C.activityMinutesBad : undefined} onChange={(e) => setMinutes(e.target.value)} />
            </>
          )}
          {error && (
            <Note tone="critical" live="assertive">
              {error}
            </Note>
          )}
        </div>
      </ModalBody>
      {what && (
        <ModalFooter>
          <div className="flex w-full" style={{ gap: 'var(--space-2)' }}>
            <Button variant="secondary" onClick={() => setWhat(null)} data-add-back>
              {C.back}
            </Button>
            <Button variant="primary" fullWidth disabled={!ready || busy !== null} loading={busy?.startsWith('add-')} onClick={() => void add()} data-add-save>
              {C.addToDay(WEEKDAY_LONG[day])}
            </Button>
          </div>
        </ModalFooter>
      )}
    </Modal>
  )
}

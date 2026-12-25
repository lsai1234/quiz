'use client'

import { useState, type ReactNode } from 'react'
import { Button, Disclosure, Input, Segmented, Select } from '@/components/system'
import {
  ACTIVITY_LABEL,
  AREA_COPY,
  EQUIPMENT_COPY,
  EXPERIENCE_COPY,
  SPLIT_COPY,
  TRAINING_COPY as C,
  WEEKDAY_LONG,
  WEEKDAY_SHORT,
} from '@/lib/training/copy'
import { onlyMobility } from '@/lib/training/goal-picks'
import { ACTIVITIES } from '@/lib/training/library'
import type { PrefsDraft } from '@/lib/training/prefs'
import {
  ACTIVITY_KINDS,
  AREAS,
  EQUIPMENT,
  EXPERIENCES,
  MINUTES,
  SPLITS,
  WEEKDAYS,
  type ActivityChoice,
  type ActivityKind,
  type Area,
  type Weekday,
} from '@/lib/training/types'
import { sameActivity } from '@/lib/training/generate'
import { NAME_MAX, ownName } from '@/lib/training/own-name'
import { body, label, meta, stack } from './styles'

/**
 * The setup's fields, shared by the first setup and "Change your plan". Every
 * control is the system's own; the multi-picks (days, areas) are buttons that
 * say whether they're on (`aria-pressed`).
 */

export function Field({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p style={label}>{title}</p>
      {hint && <p style={{ ...meta, marginTop: 'calc(-1 * var(--space-2))', marginBottom: 'var(--space-3)' }}>{hint}</p>}
      {children}
    </div>
  )
}

export function DayToggles({ value, onChange, label: name }: { value: Weekday[]; onChange: (days: Weekday[]) => void; label: string }) {
  return (
    <div role="group" aria-label={name} className="grid grid-cols-7" style={{ gap: 'var(--space-1)' }}>
      {WEEKDAYS.map((d) => {
        const on = value.includes(d)
        return (
          <Button
            key={d}
            size="sm"
            variant={on ? 'primary' : 'secondary'}
            aria-pressed={on}
            aria-label={WEEKDAY_LONG[d]}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b))}
            data-day={d}
          >
            {WEEKDAY_SHORT[d].slice(0, 2)}
          </Button>
        )
      })}
    </div>
  )
}

/** One day of the seven: where something goes. */
export function DayPicker({ value, onChange, label: name }: { value: Weekday; onChange: (d: Weekday) => void; label: string }) {
  return (
    <div className="hub-days">
      <Segmented label={name} columns="wrap" value={value} onChange={onChange} options={WEEKDAYS.map((d) => ({ value: d, label: WEEKDAY_SHORT[d].slice(0, 2), ariaLabel: WEEKDAY_LONG[d] }))} />
    </div>
  )
}

function AreaToggles({ value, onChange }: { value: Area[]; onChange: (a: Area[]) => void }) {
  return (
    <div role="group" aria-label={C.avoidLabel} className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
      {AREAS.map((a) => {
        const on = value.includes(a)
        const word = AREA_COPY[a]
        return (
          <Button
            key={a}
            size="sm"
            variant={on ? 'primary' : 'secondary'}
            aria-pressed={on}
            icon={on ? 'check' : undefined}
            onClick={() => onChange(on ? value.filter((x) => x !== a) : [...value, a])}
            data-area={a}
          >
            {word.charAt(0).toUpperCase() + word.slice(1)}
          </Button>
        )
      })}
    </div>
  )
}

export function ActivitiesField({
  activities,
  onAdd,
  onRemove,
  busy = false,
  running = false,
}: {
  activities: ActivityChoice[]
  onAdd: (a: ActivityChoice) => void
  onRemove: (a: ActivityChoice) => void
  busy?: boolean
  /** Their runs come from a running goal: runs and jogs aren't added here as well. */
  running?: boolean
}) {
  const kinds = running ? ACTIVITY_KINDS.filter((k) => k !== 'run' && k !== 'jog') : ACTIVITY_KINDS
  const [picked, setKind] = useState<ActivityKind>('walk')
  const kind = kinds.includes(picked) ? picked : 'walk'
  const [day, setDay] = useState<Weekday>(5)
  const [minutes, setMinutes] = useState<number>(ACTIVITIES.walk.minutes)
  const [other, setOther] = useState('')
  // Something else is theirs to name, and there can be several in a day.
  const name = kind === 'other' ? ownName(other) : null
  const next: ActivityChoice = { day, kind, minutes, ...(name ? { name } : {}) }
  const taken = activities.some((a) => sameActivity(a, next))
  return (
    <div style={stack('var(--space-3)')} data-activities>
      {activities.length > 0 && (
        <ul style={stack('var(--space-2)')}>
          {activities.map((a) => (
            <li key={`${a.day}-${a.kind}-${a.name ?? ''}`} className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }} data-activity={a.kind}>
              <span style={body}>
                <strong style={{ color: 'var(--ink-1)' }}>{a.name ?? ACTIVITY_LABEL[a.kind]}</strong> · {WEEKDAY_LONG[a.day]} · {a.minutes} min
              </span>
              <Button variant="ghost" size="sm" icon="x" aria-label={C.removeActivity(a.name ?? ACTIVITY_LABEL[a.kind], WEEKDAY_LONG[a.day])} disabled={busy} onClick={() => onRemove(a)} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)' }}>
        <Select
          label={C.activityKind}
          compact
          value={kind}
          onChange={(e) => {
            const k = e.target.value as ActivityKind
            setKind(k)
            setMinutes(ACTIVITIES[k].minutes)
          }}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {ACTIVITY_LABEL[k]}
            </option>
          ))}
        </Select>
        <Select label={C.activityDay} compact value={day} onChange={(e) => setDay(Number(e.target.value) as Weekday)}>
          {WEEKDAYS.map((d) => (
            <option key={d} value={d}>
              {WEEKDAY_SHORT[d]}
            </option>
          ))}
        </Select>
        <Input label={C.activityMinutes} compact type="number" inputMode="numeric" min={5} max={600} value={minutes || ''} onChange={(e) => setMinutes(Math.round(Number(e.target.value)) || 0)} />
      </div>
      {kind === 'other' && <Input label={C.otherName} hint={C.otherNameHint} maxLength={NAME_MAX} autoComplete="off" value={other} onChange={(e) => setOther(e.target.value)} />}
      <div>
        <Button variant="secondary" size="sm" icon="plus" disabled={taken || busy || (kind === 'other' && !name) || minutes < 5 || minutes > 600} onClick={() => onAdd(next)} data-add-activity>
          {C.addActivity} {name ?? ACTIVITY_LABEL[kind].toLowerCase()} on {WEEKDAY_LONG[day]}
        </Button>
      </div>
    </div>
  )
}

/** How long a session is: the usual ones, any other length, and a different one on some of their days. */
function LengthField({ value, onChange }: { value: PrefsDraft; onChange: (next: PrefsDraft) => void }) {
  const usual = MINUTES.includes(value.minutes)
  const [other, setOther] = useState(!usual)
  const on = value.minutesOn ?? {}
  const setDay = (d: Weekday, m: number | null) => {
    const { [d]: _was, ...rest } = on
    onChange({ ...value, minutesOn: m === null || m === value.minutes ? rest : { ...rest, [d]: m } })
  }
  return (
    <Field title={C.minutesLabel}>
      <div style={stack('var(--space-3)')}>
        <Segmented
          label={C.minutesLabel}
          columns={4}
          value={other ? 0 : value.minutes}
          onChange={(m) => {
            setOther(false)
            onChange({ ...value, minutes: m })
          }}
          options={MINUTES.map((m) => ({ value: m, label: C.minutesOption(m) }))}
        />
        {other ? (
          <MinutesInput label={C.minutesOtherLabel} value={value.minutes} onChange={(m) => m !== null && onChange({ ...value, minutes: m })} />
        ) : (
          <div>
            <Button variant="ghost" size="sm" onClick={() => setOther(true)} data-minutes-other>
              {C.minutesOther}
            </Button>
          </div>
        )}
        {value.days.length > 1 && (
          <Disclosure summary={C.minutesOnDays} defaultOpen={Object.keys(on).length > 0}>
            <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }} data-minutes-on>
              {value.days.map((d) => (
                <MinutesInput key={d} label={C.minutesOnDay(WEEKDAY_LONG[d])} value={on[d] ?? value.minutes} onChange={(m) => setDay(d, m)} />
              ))}
            </div>
          </Disclosure>
        )}
      </div>
    </Field>
  )
}

/** Any whole number of minutes from ten to three hours; null while it isn't one. */
function MinutesInput({ label: name, value, onChange }: { label: string; value: number; onChange: (m: number | null) => void }) {
  const [text, setText] = useState(String(value))
  const read = (v: string) => (/^\d+$/.test(v.trim()) && Number(v) >= 10 && Number(v) <= 180 ? Number(v) : null)
  return (
    <Input
      label={name}
      type="number"
      inputMode="numeric"
      min={10}
      max={180}
      value={read(text) === null || read(text) === value ? text : String(value)}
      error={text !== '' && read(text) === null ? C.minutesBad : undefined}
      onChange={(e) => {
        setText(e.target.value)
        const m = read(e.target.value)
        if (m !== null) onChange(m)
      }}
    />
  )
}

/** Everything but the goals and the activities. `setup`: the first time, without how the week is split. */
export function PrefsFields({ value, onChange, setup = false }: { value: PrefsDraft; onChange: (next: PrefsDraft) => void; setup?: boolean }) {
  const set = <K extends keyof PrefsDraft>(k: K, v: PrefsDraft[K]) => onChange({ ...value, [k]: v })
  return (
    <div style={stack('var(--space-6)')}>
      <Field title={C.daysLabel} hint={C.daysHint}>
        <DayToggles label={C.daysLabel} value={value.days} onChange={(d) => set('days', d)} />
      </Field>
      <LengthField value={value} onChange={onChange} />
      {!setup && !onlyMobility(value) && (
        <Field title={C.splitLabel}>
          <Segmented
            label={C.splitLabel}
            columns={2}
            value={value.split}
            onChange={(s) => set('split', s)}
            options={SPLITS.map((s) => ({ value: s, label: SPLIT_COPY[s].label, sub: SPLIT_COPY[s].sub }))}
          />
        </Field>
      )}
      <Field title={C.equipmentLabel}>
        <Segmented
          label={C.equipmentLabel}
          columns={3}
          value={value.equipment}
          onChange={(e) => set('equipment', e)}
          options={EQUIPMENT.map((e) => ({ value: e, label: EQUIPMENT_COPY[e].label, sub: EQUIPMENT_COPY[e].sub }))}
        />
      </Field>
      <Field title={C.experienceLabel}>
        <Segmented
          label={C.experienceLabel}
          columns={3}
          value={value.experience}
          onChange={(e) => set('experience', e)}
          options={EXPERIENCES.map((e) => ({ value: e, label: EXPERIENCE_COPY[e].label, sub: EXPERIENCE_COPY[e].sub }))}
        />
      </Field>
      <Field title={C.avoidLabel} hint={C.avoidHint}>
        <AreaToggles value={value.avoid} onChange={(a) => set('avoid', a)} />
      </Field>
    </div>
  )
}

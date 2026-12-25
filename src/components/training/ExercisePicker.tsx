'use client'

import { useMemo, useState } from 'react'
import { Button, Input, RowButton, Segmented } from '@/components/system'
import { MUSCLE_COPY, TRAINING_COPY as C, areasPhrase } from '@/lib/training/copy'
import { alternativesFor } from '@/lib/training/generate'
import { EXERCISES } from '@/lib/training/library'
import { ownName } from '@/lib/training/own-name'
import type { TrainingAction } from '@/lib/training/state'
import type { Exercise, StrengthSession, TrainingPlan, Unit } from '@/lib/training/types'
import { eyebrow, meta, stack, strong } from './styles'

/**
 * Pick an exercise: the same movement first (for a swap), then theirs, then
 * the whole library, by searching; or type one of their own. What needs kit
 * they haven't said they have, or loads somewhere they're working round, says
 * so and is still theirs to choose.
 */
export function ExercisePicker({
  plan,
  session,
  from = null,
  act,
  busy,
  onDone,
}: {
  plan: TrainingPlan
  session: StrengthSession
  /** The one being swapped out; null to add. */
  from?: string | null
  act: (a: TrainingAction) => Promise<boolean>
  busy: string | null
  /** Picked: the exercise's id, when it's one we know. */
  onDone: () => void
}) {
  const [query, setQuery] = useState('')
  const [unit, setUnit] = useState<Unit>('reps')
  const prefs = plan.prefs
  const here = useMemo(() => new Set(session.exercises.map((p) => p.id)), [session])
  const same = useMemo(() => (from ? alternativesFor(from, prefs, [...here].filter((id) => id !== from)) : []), [from, prefs, here])

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (text: string) => words.every((w) => text.toLowerCase().includes(w))
  const matches = (e: Exercise) => hit(`${e.name} ${e.muscles.map((m) => MUSCLE_COPY[m]).join(' ')}`)
  const sames = same.filter(matches)
  const rest = EXERCISES.filter((e) => !here.has(e.id) && !same.includes(e) && matches(e)).sort((a, b) => a.name.localeCompare(b.name))
  const mine = (plan.mine ?? []).filter((m) => !here.has(m.id) && hit(m.name))
  const typed = ownName(query)
  const known = typed !== null && [...EXERCISES, ...(plan.mine ?? [])].some((e) => e.name.toLowerCase() === typed.toLowerCase())

  const choose = async (id: string) => {
    if (await act(from ? { action: 'swap', sessionId: session.id, from, to: id } : { action: 'add-exercise', sessionId: session.id, exerciseId: id })) onDone()
  }
  const lineOf = (e: Exercise) =>
    [
      e.equipment.includes(prefs.equipment) ? e.kit : C.needsKit(e.kit),
      e.loads.some((a) => prefs.avoid.includes(a)) ? C.loadsArea(areasPhrase(e.loads.filter((a) => prefs.avoid.includes(a)))) : '',
    ]
      .filter(Boolean)
      .join('. ')

  const group = (title: string, rows: { id: string; name: string; line: string }[]) =>
    rows.length > 0 && (
      <section>
        <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{title}</h3>
        <ul className="hub-list">
          {rows.map((r) => (
            <li key={r.id}>
              <RowButton disabled={busy !== null} onClick={() => void choose(r.id)} name={from ? C.swapTo(r.name) : `${C.add} ${r.name}`}>
                <span className="min-w-0" data-pick={r.id}>
                  <span style={{ ...strong, display: 'block' }}>{r.name}</span>
                  {r.line && <span style={{ ...meta, display: 'block' }}>{r.line}</span>}
                </span>
              </RowButton>
            </li>
          ))}
        </ul>
      </section>
    )

  return (
    <div style={stack('var(--space-5)')} data-exercise-picker>
      <Input label={C.addExerciseSearch} type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      {typed && !known && (
        <section style={stack('var(--space-3)')} data-own-exercise>
          {sames.length + rest.length + mine.length === 0 && <p style={meta}>{C.addExerciseNone}</p>}
          <Segmented
            label={C.ownUnit}
            columns={2}
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'reps', label: C.ownReps },
              { value: 'seconds', label: C.ownSeconds },
            ]}
          />
          <Button
            variant="secondary"
            fullWidth
            icon="plus"
            disabled={busy !== null}
            loading={busy?.startsWith('custom-exercise:')}
            onClick={async () => {
              if (await act({ action: 'custom-exercise', name: typed, unit, sessionId: session.id, ...(from ? { from } : {}) })) onDone()
            }}
            data-own-exercise-add
          >
            {C.addExerciseOwn(typed)}
          </Button>
        </section>
      )}
      {group(C.addExerciseSame, sames.map((e) => ({ id: e.id, name: e.name, line: lineOf(e) })))}
      {group(
        C.addExerciseMine,
        mine.map((m) => ({ id: m.id, name: m.name, line: '' })),
      )}
      {group(from ? C.addExerciseRest : C.addExerciseAll, rest.map((e) => ({ id: e.id, name: e.name, line: lineOf(e) })))}
    </div>
  )
}

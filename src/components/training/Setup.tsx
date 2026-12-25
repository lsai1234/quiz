'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Card, Note, Segmented } from '@/components/system'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import type { PrefsDraft } from '@/lib/training/prefs'
import { suggestRunDays } from '@/lib/training/run'
import { DISTANCE_COPY, RUN_COPY as R } from '@/lib/training/run-copy'
import { RUN_DISTANCES, type RunDistance, type RunSetup, type TrainingPrefs } from '@/lib/training/types'
import { ActivitiesField, Field, PrefsFields } from './PrefsFields'
import { RunFields, newRunDraft, plannableRun, runMissing, type RunDraft } from './RunFields'
import { body, display, eyebrow, stack } from './styles'

/** A draft with nothing left to choose, as a setup. A running goal is a plan on its own. */
export function completePrefs(d: PrefsDraft, running = false): TrainingPrefs | null {
  if (!d.equipment || !d.experience) return null
  if (d.days.length === 0 && d.activities.length === 0 && !running) return null
  return { ...d, equipment: d.equipment, experience: d.experience }
}

/** The first setup, filled in from their answers; theirs to change before the first plan. */
export function Setup({
  draft,
  draftRun = null,
  known = true,
  onDraft,
  onBuild,
  busy,
  error,
  bare = false,
}: {
  draft: PrefsDraft
  /** The running part of a setup they'd started. */
  draftRun?: unknown
  /** The draft has their answers in it, rather than a typical week. */
  known?: boolean
  /** Keep what they've chosen so far, so leaving part-way loses nothing. */
  onDraft?: (p: PrefsDraft, run: RunDraft | null) => void
  onBuild: (p: TrainingPrefs, run: RunSetup | null) => void
  busy: boolean
  error: string | null
  /** Inside "Set up your hub": the step draws its own heading. */
  bare?: boolean
}) {
  const [value, setValue] = useState<PrefsDraft>(draft)
  const [slow, setSlow] = useState(false)
  // A running goal, if they have one: their runs are planned with everything else.
  const [running, setRunning] = useState<RunDraft | null>((draftRun as RunDraft | null) ?? null)
  const run = running ? plannableRun(running) : null
  const prefs = completePrefs(value, Boolean(running))
  const ready = prefs && (!running || run) ? prefs : null
  const missing = [...(value.equipment ? [] : [C.needEquipment]), ...(value.experience ? [] : [C.needExperience])]
  const change = (next: PrefsDraft) => {
    setValue(next)
    // Run days we suggested move with the gym days; ones they chose stay.
    if (String(next.days) !== String(value.days)) setRunning((r) => (r && !r.ownDays ? { ...r, ...suggestRunDays(next.days, r.days.length) } : r))
  }

  const keep = useRef(onDraft)
  const first = useRef(true)
  useEffect(() => {
    keep.current = onDraft
  })
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = setTimeout(() => keep.current?.(value, running), 600)
    return () => clearTimeout(t)
  }, [value, running])

  useEffect(() => {
    if (!busy) return
    const t = setTimeout(() => setSlow(true), 5000)
    return () => {
      clearTimeout(t)
      setSlow(false)
    }
  }, [busy])

  return (
    <div style={stack('var(--stack)')} data-setup>
      {!bare && (
        <header>
          <p style={eyebrow}>{C.eyebrow}</p>
          <h1 style={{ ...display, marginTop: 'var(--space-2)' }}>{C.setupTitle}</h1>
          <p style={{ ...body, marginTop: 'var(--space-2)' }}>{known ? C.setupBody : C.setupBodyFresh}</p>
        </header>
      )}

      <Card padding="roomy">
        <div style={stack('var(--space-6)')}>
          <PrefsFields value={value} onChange={change} />
          <Field title={R.title} hint={R.setupHint}>
            <Segmented<RunDistance | 'none'>
              label={R.title}
              columns="wrap"
              value={running?.distance ?? 'none'}
              onChange={(d) => setRunning((r) => (d === 'none' ? null : r ? { ...r, distance: d } : newRunDraft(d, value.days)))}
              options={[{ value: 'none' as const, label: R.setupNone }, ...RUN_DISTANCES.map((d) => ({ value: d, label: DISTANCE_COPY[d].label }))]}
            />
          </Field>
          {running && <RunFields value={running} onChange={setRunning} gym={value.days} avoid={value.avoid} withDistance={false} />}
          <Field title={C.activitiesLabel} hint={C.activitiesHint}>
            <ActivitiesField
              activities={value.activities.filter((a) => !running || (a.kind !== 'run' && a.kind !== 'jog'))}
              running={Boolean(running)}
              onAdd={(a) => setValue((v) => ({ ...v, activities: [...v.activities, a].sort((x, y) => x.day - y.day) }))}
              onRemove={(a) => setValue((v) => ({ ...v, activities: v.activities.filter((x) => !(x.day === a.day && x.kind === a.kind)) }))}
            />
          </Field>
        </div>
      </Card>

      <div style={stack('var(--space-2)')}>
        {value.days.length === 0 && value.activities.length === 0 && !running && <Note tone="attention">{C.needOne}</Note>}
        {missing.length > 0 && <Note tone="attention">{C.needMore(missing)}</Note>}
        {running && runMissing(running) && <Note tone="attention">{runMissing(running)}</Note>}
        {error && (
          <Note tone="critical" live="assertive">
            {error}
          </Note>
        )}
        {busy && <Note tone="info" live="polite">{slow ? C.buildingSlow : C.building}</Note>}
        <Button variant="primary" size="lg" fullWidth disabled={!ready} loading={busy} onClick={() => ready && onBuild(ready, run)} data-build>
          {C.buildCta}
        </Button>
      </div>
    </div>
  )
}

'use client'

import { useMemo, useState } from 'react'
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, Note } from '@/components/system'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import type { PrefsDraft } from '@/lib/training/prefs'
import type { TrainingAction } from '@/lib/training/state'
import type { TrainingPlan, TrainingPrefs } from '@/lib/training/types'
import { ActivitiesField, Field, PrefsFields } from './PrefsFields'
import { body, eyebrow, meta, stack } from './styles'
import { changePrefs } from '@/lib/training/edit'
import { sameActivity } from '@/lib/training/generate'
import { runningThisWeek } from '@/lib/training/run'
import { impactOf, needsConfirm } from '@/lib/training/changes'
import { CHANGES_COPY } from '@/lib/training/changes-copy'
import { ConfirmChange } from './ConfirmChange'
import { WhatsChanged } from './WhatsChanged'

type Act = (a: TrainingAction) => Promise<boolean>

const KEYS = ['days', 'minutes', 'minutesOn', 'split', 'equipment', 'experience', 'avoid'] as const

/** Nothing set and an empty set are the same: "different on some days" with no days. */
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? {}) === JSON.stringify(b ?? {})

/**
 * "Change your plan": the setup again, on the plan they have. Saving sends
 * only what changed, and the server re-plans only what that touches.
 * Activities are added and removed straight away; the week rebuilds from the
 * same setup.
 *
 * Nothing big happens by surprise: a change that builds a new week, or would
 * replace what they or their trainer chose, says so first and waits for a yes
 * (`ConfirmChange`). So does rebuilding the week, and starting again. Below,
 * "What's changed" lists every change, and who made it.
 */
export function ChangePlanSheet({ plan, act, busy, error, onClose }: { plan: TrainingPlan; act: Act; busy: string | null; error: string | null; onClose: () => void }) {
  const [value, setValue] = useState<PrefsDraft>(plan.prefs)
  const patch: Partial<TrainingPrefs> = {}
  for (const k of KEYS) {
    if (!same(value[k], plan.prefs[k])) Object.assign(patch, { [k]: value[k] ?? {} })
  }
  const changed = Object.keys(patch).length > 0
  const running = runningThisWeek(plan)
  const empty = value.days.length === 0 && plan.prefs.activities.length === 0 && !running
  // What saving would do, worked out here the way the server will.
  const saveImpact = useMemo(() => (changed ? impactOf(plan, changePrefs(plan, patch, new Date())) : null), [changed, plan, JSON.stringify(patch)]) // eslint-disable-line react-hooks/exhaustive-deps
  const [confirming, setConfirming] = useState<'save' | 'rebuild' | 'reset' | null>(null)
  const save = async () => {
    if (await act({ action: 'prefs', patch })) onClose()
  }

  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={C.changeTitle}>
      <ModalHeader eyebrow={C.eyebrow} title={C.changeTitle} subtitle={C.changeBody} />
      <ModalBody>
        <div style={stack('var(--space-6)')} data-change-plan>
          <PrefsFields value={value} onChange={setValue} />
          <Field title={C.activitiesLabel} hint={C.activitiesHint}>
            <ActivitiesField
              activities={plan.prefs.activities}
              running={running}
              busy={busy !== null}
              onAdd={(a) => void act({ action: 'add-activity', day: a.day, kind: a.kind, minutes: a.minutes, name: a.name })}
              onRemove={(a) => {
                const s = plan.sessions.find((x) => x.type === 'activity' && !x.suggested && !x.run && sameActivity({ day: x.movedFrom ?? x.day, kind: x.activity, name: x.name }, a))
                if (s) void act({ action: 'remove', sessionId: s.id })
              }}
            />
          </Field>
          <section style={{ ...stack('var(--space-3)'), paddingTop: 'var(--space-5)', borderTop: '1px solid var(--edge)' }}>
            <h3 style={eyebrow}>{C.rebuildWeek}</h3>
            <p style={body}>{C.rebuildWeekBody}</p>
            <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
              <Button variant="secondary" size="sm" icon="refresh" disabled={busy !== null} onClick={() => setConfirming('rebuild')} data-rebuild-week>
                {C.rebuildWeek}
              </Button>
              <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setConfirming('reset')} data-start-again>
                {C.startAgain}
              </Button>
            </div>
            {confirming === 'rebuild' && (
              <ConfirmChange
                impact={impactOf(plan, null)}
                busy={busy === 'rebuild-week:'}
                onCancel={() => setConfirming(null)}
                onConfirm={async () => {
                  if (await act({ action: 'rebuild-week' })) setConfirming(null)
                }}
              />
            )}
            {confirming === 'reset' && (
              <ConfirmChange
                impact={null}
                title={CHANGES_COPY.startAgainTitle}
                text={CHANGES_COPY.startAgainBody}
                confirmLabel={CHANGES_COPY.startAgainConfirm}
                busy={busy === 'reset:'}
                onCancel={() => setConfirming(null)}
                onConfirm={async () => {
                  if (await act({ action: 'reset' })) onClose()
                }}
              />
            )}
          </section>
          <section style={{ ...stack('var(--space-3)'), paddingTop: 'var(--space-5)', borderTop: '1px solid var(--edge)' }}>
            <WhatsChanged changes={plan.changes ?? []} />
          </section>
        </div>
      </ModalBody>
      <ModalFooter>
        <div style={{ ...stack('var(--space-2)'), width: '100%' }}>
          {empty && <Note tone="attention">{C.needOne}</Note>}
          {error && (
            <Note tone="critical" live="assertive">
              {error}
            </Note>
          )}
          {confirming === 'save' && saveImpact ? (
            <ConfirmChange impact={saveImpact} busy={busy === 'prefs:'} onCancel={() => setConfirming(null)} onConfirm={() => void save()} />
          ) : (
            <>
              {/* What saving does, in a line, before they press it. */}
              {saveImpact && !needsConfirm(saveImpact) && saveImpact.total > 0 && (
                <p style={meta} data-save-impact>
                  {saveImpact.kept === saveImpact.total ? CHANGES_COPY.allStay : CHANGES_COPY.someBody(saveImpact.kept, saveImpact.total)}
                </p>
              )}
              <Button
                variant="primary"
                fullWidth
                disabled={!changed || empty}
                loading={busy === 'prefs:'}
                onClick={() => (saveImpact && needsConfirm(saveImpact) ? setConfirming('save') : void save())}
                data-save-plan
              >
                {busy === 'prefs:' ? C.saving : C.save}
              </Button>
            </>
          )}
        </div>
      </ModalFooter>
    </Modal>
  )
}

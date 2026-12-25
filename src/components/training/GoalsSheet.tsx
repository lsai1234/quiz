'use client'

import { useMemo, useState } from 'react'
import { Button, Modal, ModalBody, ModalFooter, ModalHeader, Note } from '@/components/system'
import { impactOf, needsConfirm } from '@/lib/training/changes'
import { CHANGES_COPY } from '@/lib/training/changes-copy'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import { changePrefs } from '@/lib/training/edit'
import type { TrainingAction } from '@/lib/training/state'
import type { GoalPick, TrainingPlan } from '@/lib/training/types'
import { planGoals } from '@/lib/training/view'
import { ConfirmChange } from './ConfirmChange'
import { GoalsPicker } from './GoalsPicker'
import { GoalCard, ProgrammeCard } from './ProgrammeBits'
import { meta, stack, title } from './styles'

/**
 * Everything they're working towards, in one place: what they're after, in
 * order, and below it anything to aim for (a block of weeks, a target). A race
 * is part of running, which has its own sheet (`onRun`).
 */
export function GoalsSheet({
  plan,
  trainer,
  programmes,
  act,
  busy,
  error,
  onClose,
  onRun,
}: {
  plan: TrainingPlan
  trainer: string | null
  programmes: boolean
  act: (a: TrainingAction) => Promise<boolean>
  busy: string | null
  error: string | null
  onClose: () => void
  onRun: () => void
}) {
  const was = planGoals(plan)
  const [goals, setGoals] = useState<GoalPick[]>(was)
  const [note, setNote] = useState(plan.prefs.goalNote ?? '')
  const [confirming, setConfirming] = useState(false)
  const patch = { goals, goalNote: goals.includes('other') ? note.trim() || undefined : undefined }
  const changed = String(goals) !== String(was) || (patch.goalNote ?? '') !== (plan.prefs.goalNote ?? '')
  const impact = useMemo(() => (changed ? impactOf(plan, changePrefs(plan, patch, new Date())) : null), [changed, plan, JSON.stringify(patch)]) // eslint-disable-line react-hooks/exhaustive-deps
  const addsRun = goals.includes('run') && !plan.run
  const dropsRun = !goals.includes('run') && Boolean(plan.run)
  const save = async () => {
    if (!(await act({ action: 'prefs', patch }))) return
    if (addsRun) onRun()
    else onClose()
  }
  const offers = programmes && ((!plan.programme || plan.programme.endedOn) || !plan.goal)

  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={C.goalsHead}>
      <ModalHeader title={C.goalsHead} subtitle={C.goalsSheetBody} />
      <ModalBody>
        <div style={stack('var(--space-6)')} data-goals-sheet>
          <GoalsPicker
            goals={goals}
            note={note}
            onChange={(g, n) => {
              setGoals(g)
              setNote(n)
              setConfirming(false)
            }}
          />
          {offers && !changed && (
            <section style={stack('var(--space-3)')}>
              <h3 style={title}>{C.goalsAim}</h3>
              <ProgrammeCard offer plan={plan} trainer={trainer} act={act} busy={busy} />
              <GoalCard offer plan={plan} act={act} busy={busy} />
            </section>
          )}
        </div>
      </ModalBody>
      {changed && (
        <ModalFooter>
          <div style={{ ...stack('var(--space-2)'), width: '100%' }}>
            {error && (
              <Note tone="critical" live="assertive">
                {error}
              </Note>
            )}
            {confirming && impact ? (
              <ConfirmChange impact={impact} busy={busy === 'prefs:'} onCancel={() => setConfirming(false)} onConfirm={() => void save()} />
            ) : (
              <>
                {impact && !needsConfirm(impact) && impact.total > 0 && <p style={meta}>{impact.kept === impact.total ? CHANGES_COPY.allStay : CHANGES_COPY.someBody(impact.kept, impact.total)}</p>}
                {addsRun && <p style={meta}>{C.goalsRunNext}</p>}
                {dropsRun && <p style={meta}>{C.goalsRunOut}</p>}
                <Button variant="primary" fullWidth loading={busy === 'prefs:'} onClick={() => (impact && needsConfirm(impact) ? setConfirming(true) : void save())} data-goals-save>
                  {C.save}
                </Button>
              </>
            )}
          </div>
        </ModalFooter>
      )}
    </Modal>
  )
}

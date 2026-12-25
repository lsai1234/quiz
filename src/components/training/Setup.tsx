'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Disclosure, Modal, ModalBody, ModalFooter, ModalHeader, Note, RowButton } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { BackStep } from '@/hooks/useBackStep'
import { AREA_COPY, TRAINING_COPY as C, WEEKDAY_LONG, WEEKDAY_SHORT } from '@/lib/training/copy'
import { newPlan, setRun } from '@/lib/training/edit'
import { mondayOf } from '@/lib/training/generate'
import { exerciseById } from '@/lib/training/library'
import { suggestDays, type PrefsDraft } from '@/lib/training/prefs'
import { isRun, suggestRunDays } from '@/lib/training/run'
import { RUN_COPY as R, daysPhrase } from '@/lib/training/run-copy'
import { runLine } from '@/lib/training/run-view'
import { WEEKDAYS, type GoalPick, type RunSetup, type Session, type TrainingPlan, type TrainingPrefs, type Weekday } from '@/lib/training/types'
import { doseLine, runMobility, sessionSummary, sessionTitle } from '@/lib/training/view'
import { GoalsPicker } from './GoalsPicker'
import { ActivitiesField, DayPicker, Field, PrefsFields } from './PrefsFields'
import { sameActivity } from '@/lib/training/generate'
import { Readiness } from './Readiness'
import { RunFields, newRunDraft, plannableRun, readRunDraft, runMissing, type RunDraft } from './RunFields'
import { body, meta, stack, strong } from './styles'

/** A draft with nothing left to choose, as a setup. Running is a plan on its own. */
export function completePrefs(d: PrefsDraft, running = false): TrainingPrefs | null {
  const { ownDays: _own, ...prefs } = d
  if (!d.equipment || !d.experience) return null
  if (d.days.length === 0 && d.activities.length === 0 && !running) return null
  return { ...prefs, equipment: d.equipment, experience: d.experience }
}

/** The week this setup makes, whole, as the server will build it. */
export function previewWeek(prefs: TrainingPrefs, run: RunSetup | null, now: Date): TrainingPlan {
  const monday = new Date(`${mondayOf(now)}T12:00:00Z`)
  const plan = newPlan('preview', prefs, monday, 0)
  return run ? setRun(plan, run, monday) : plan
}

type Step = 'goals' | 'run' | 'days' | 'week' | 'health'

/**
 * The first setup, in four short screens: what they're after (several, in
 * order), how they want to run (only for runners), their days, and then the
 * week itself, already built, where any line opens to be changed. The health
 * questions, while the founders have them on, come after they've seen it.
 *
 * Every tap is kept (`onDraft`), so leaving part-way loses nothing.
 */
export function Setup({
  draft,
  draftRun = null,
  health = 'questions',
  onDraft,
  onBuild,
  busy,
  error,
  intro,
  later,
}: {
  draft: PrefsDraft
  /** The running part of a setup they'd started. */
  draftRun?: unknown
  /** What's asked before a first plan; null when it's been done. */
  health?: 'questions' | 'statement' | null
  /** Keep what they've chosen so far. */
  onDraft?: (p: PrefsDraft, run: RunDraft | null) => void
  /** Build it; `cleared` when they've just been through the health questions. */
  onBuild: (p: TrainingPrefs, run: RunSetup | null, cleared: boolean) => void
  busy: boolean
  error: string | null
  /** A line above the first screen: where they've just come from. */
  intro?: ReactNode
  /** A way out for now. */
  later?: ReactNode
}) {
  const [running, setRunning] = useState<RunDraft | null>(() => readRunDraft(draftRun) ?? (draft.goals?.includes('run') ? newRunDraft(draft.days) : null))
  // Running and its goal go together, whichever a kept draft had.
  const [value, setValue] = useState<PrefsDraft>(() => ({ ...draft, goals: running && !draft.goals?.includes('run') ? [...(draft.goals ?? []), 'run'] : (draft.goals ?? []) }))
  const [note, setNote] = useState(draft.goalNote ?? '')
  const goals = value.goals ?? []
  const steps: Step[] = ['goals', ...(running ? ['run' as const] : []), 'days', 'week']
  const [step, setStep] = useState<Step>('goals')
  const at = step === 'health' ? steps.length - 1 : Math.max(0, steps.indexOf(step))

  const run = running ? plannableRun(running) : null
  const prefs = completePrefs(value, Boolean(running))
  const ready = prefs && (!running || run) ? prefs : null

  const change = (next: PrefsDraft) => {
    setValue(next)
    // Run days we suggested move with the gym days; ones they chose stay.
    if (String(next.days) !== String(value.days)) setRunning((r) => (r && !r.ownDays ? { ...r, ...suggestRunDays(next.days, r.days.length) } : r))
  }
  // Taking running off keeps what they'd said, in case it goes back on.
  const wasRunning = useRef(running)
  useEffect(() => {
    if (running) wasRunning.current = running
  }, [running])
  const pickGoals = (list: GoalPick[], words: string) => {
    const next = { ...value, goals: list, goalNote: words.trim() || undefined, ...(value.ownDays ? {} : suggestDays(list)) }
    setNote(words)
    setValue(next)
    setRunning((r) => {
      if (!list.includes('run')) return null
      const d = r ?? wasRunning.current ?? newRunDraft(next.days)
      return d.ownDays ? d : { ...d, ...suggestRunDays(next.days, d.days.length) }
    })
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
    const t = setTimeout(() => keep.current?.(value, running), 400)
    return () => clearTimeout(t)
  }, [value, running])

  // A new screen: to the top, and the reader to its heading. Not on arrival.
  const heading = useRef<HTMLHeadingElement>(null)
  const arrived = useRef(true)
  useEffect(() => {
    if (arrived.current) {
      arrived.current = false
      return
    }
    window.scrollTo({ top: 0 })
    heading.current?.focus()
  }, [step])

  const next = () => setStep(steps[at + 1])
  const back = () => setStep(step === 'health' ? 'week' : steps[Math.max(0, at - 1)])
  const TITLE: Record<Step, [string, string | null]> = {
    goals: [C.goalsTitle, C.goalsBody],
    run: [R.howLabel, null],
    days: [C.weekTitle, C.weekBody],
    week: [C.yourWeek, C.planBody],
    health: [C.readyTitle, C.readyBody],
  }
  const missing = [...(value.equipment ? [] : [C.needEquipment]), ...(value.experience ? [] : [C.needExperience])]
  const nothing = value.days.length === 0 && value.activities.length === 0 && !running

  return (
    <div style={stack('var(--space-6)')} data-setup data-setup-step={step}>
      <Progress at={at} of={steps.length} />
      {/* The phone's back button goes back a step, as far as the first. */}
      {Array.from({ length: at + (step === 'health' ? 1 : 0) }, (_, k) => (
        <BackStep key={k} onBack={() => setStep(steps[k])} />
      ))}

      <header>
        {step === 'goals' && intro}
        <h1 ref={heading} tabIndex={-1} className="hub-name" style={{ fontSize: 'var(--text-display)', outline: 'none' }} data-setup-title>
          {TITLE[step][0]}
        </h1>
        {TITLE[step][1] && <p style={{ ...body, marginTop: 'var(--space-2)' }}>{TITLE[step][1]}</p>}
      </header>

      {step === 'goals' && <GoalsPicker goals={goals} note={note} onChange={pickGoals} />}

      {step === 'run' && running && <RunFields value={running} onChange={setRunning} gym={value.days} avoid={value.avoid} minutes={value.minutes} />}

      {step === 'days' && (
        <div style={stack('var(--space-6)')}>
          <PrefsFields value={value} onChange={(v) => change({ ...v, ownDays: value.ownDays || String(v.days) !== String(value.days) || v.minutes !== value.minutes })} setup />
          {running && <p style={meta}>{C.daysRunning(daysPhrase(running.days))}</p>}
          <Disclosure summary={C.activitiesSummary} defaultOpen={value.activities.length > 0}>
            <div style={{ paddingTop: 'var(--space-3)' }}>
              <ActivitiesField
                activities={value.activities.filter((a) => !running || (a.kind !== 'run' && a.kind !== 'jog'))}
                running={Boolean(running)}
                onAdd={(a) => setValue((v) => ({ ...v, activities: [...v.activities, a].sort((x, y) => x.day - y.day) }))}
                onRemove={(a) => setValue((v) => ({ ...v, activities: v.activities.filter((x) => !sameActivity(x, a)) }))}
              />
            </div>
          </Disclosure>
        </div>
      )}

      {step === 'week' && ready && <Preview prefs={ready} run={run} draft={value} running={running} onDraft={change} onRunning={setRunning} goTo={setStep} />}

      {step === 'health' && ready && <Readiness busy={busy} onCleared={() => onBuild(ready, run, true)} later={later} />}

      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}

      {step !== 'health' && (
        <div style={stack('var(--space-2)')} data-setup-foot>
          {step === 'run' && running && runMissing(running) && <Missing>{runMissing(running)}</Missing>}
          {step === 'days' && nothing && <Missing>{C.needOne}</Missing>}
          {step === 'days' && missing.length > 0 && <Missing>{C.needMore(missing)}</Missing>}
          {step === 'week' ? (
            <>
              <p style={{ ...meta, marginBottom: 'var(--space-2)' }} data-health-line>
                {C.healthLine}
              </p>
              <Button variant="primary" size="lg" fullWidth disabled={!ready} loading={busy} onClick={() => (health === 'questions' ? setStep('health') : ready && onBuild(ready, run, false))} data-build>
                {C.planCta}
              </Button>
            </>
          ) : (
            <Button variant="primary" size="lg" fullWidth disabled={step === 'goals' ? goals.length === 0 : step === 'run' ? !run : !ready} onClick={next} data-setup-next>
              {C.next}
            </Button>
          )}
          {step === 'goals' && (
            <Button
              variant="ghost"
              size="lg"
              fullWidth
              onClick={() => {
                pickGoals([], '')
                setStep('days')
              }}
              data-goals-none
            >
              {C.goalsNone}
            </Button>
          )}
          {step === 'goals' && later}
        </div>
      )}
      {step !== 'goals' && (
        <div>
          <Button variant="ghost" size="sm" icon="arrow-left" disabled={busy} onClick={back} data-setup-back>
            {C.back}
          </Button>
        </div>
      )}
    </div>
  )
}

const Missing = ({ children }: { children: ReactNode }) => (
  <p style={{ ...meta, textAlign: 'center' }} aria-live="polite" data-setup-missing>
    {children}
  </p>
)

/** Where they are: a line for each screen, white as far as this one. */
function Progress({ at, of }: { at: number; of: number }) {
  return (
    <div role="progressbar" aria-label={C.setupProgress} aria-valuemin={1} aria-valuemax={of} aria-valuenow={at + 1} aria-valuetext={C.setupStep(at + 1, of)} className="flex" style={{ gap: 'var(--space-2)' }} data-setup-progress>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} style={{ flex: 1, height: 3, borderRadius: 'var(--radius-pill)', background: i <= at ? 'var(--ink-1)' : 'var(--surface-3)' }} />
      ))}
    </div>
  )
}

/* ── The week, already built ────────────────────────────────────────────── */

function Preview({
  prefs,
  run,
  draft,
  running,
  onDraft,
  onRunning,
  goTo,
}: {
  prefs: TrainingPrefs
  run: RunSetup | null
  draft: PrefsDraft
  running: RunDraft | null
  onDraft: (p: PrefsDraft) => void
  onRunning: (r: RunDraft | null) => void
  goTo: (s: Step) => void
}) {
  const key = JSON.stringify([prefs, run])
  const plan = useMemo(() => previewWeek(prefs, run, new Date()), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const [openId, setOpenId] = useState<string | null>(null)
  const open = plan.sessions.find((s) => s.id === openId) ?? null

  /** This session to another day: the day it's on goes with it. */
  const move = (s: Session, day: Weekday) => {
    const swap = (days: Weekday[]) => [...new Set(days.map((d) => (d === s.day ? day : d === day ? s.day : d)))].sort((a, b) => a - b)
    if (isRun(s) && running) onRunning({ ...running, days: swap(running.days), longDay: running.longDay === s.day ? day : running.longDay === day ? s.day : running.longDay, ownDays: true })
    else if (s.type === 'strength') onDraft({ ...draft, days: swap(draft.days), ownDays: true })
    else onDraft({ ...draft, activities: draft.activities.map((a) => (sameActivity(a, { day: s.day, kind: s.activity, name: s.name }) ? { ...a, day } : a)).sort((a, b) => a.day - b.day) })
    setOpenId(null)
  }
  const out = (s: Session) => {
    if (isRun(s) && running) {
      const days = running.days.filter((d) => d !== s.day)
      onRunning({ ...running, days, longDay: days.includes(running.longDay) ? running.longDay : days[days.length - 1], ownDays: true })
    } else if (s.type === 'strength') onDraft({ ...draft, days: draft.days.filter((d) => d !== s.day), ownDays: true })
    else onDraft({ ...draft, activities: draft.activities.filter((a) => !sameActivity(a, { day: s.day, kind: s.activity, name: s.name })) })
    setOpenId(null)
  }
  const canGo = (s: Session) => (isRun(s) ? (running?.days.length ?? 0) > 1 : plan.sessions.filter((x) => x.type !== 'activity' || !x.suggested).length > 1)

  return (
    <>
      <ol className="hub-week" aria-label={C.yourWeek} data-setup-week>
        {WEEKDAYS.map((d) => {
          const sessions = plan.sessions.filter((s) => s.day === d)
          return (
            <li key={d} data-weekday={d}>
              {(sessions.length ? sessions : [null]).map((s, i) => (
                <div key={s?.id ?? 'rest'} className="hub-week-row" data-quiet={!s}>
                  <h2 className={i > 0 ? 'sr-only' : undefined}>
                    <span className="hub-name" aria-hidden style={{ display: 'block' }}>
                      {WEEKDAY_SHORT[d]}
                    </span>
                    <span className="sr-only">{WEEKDAY_LONG[d]}</span>
                  </h2>
                  {i > 0 && <span aria-hidden />}
                  {s ? (
                    <div style={{ gridColumn: 'span 2' }} data-session={s.id} data-session-type={s.type}>
                      <RowButton onClick={() => setOpenId(s.id)}>
                        <span className="min-w-0" style={{ flex: 1 }}>
                          <span className="hub-week-title" style={{ ...strong, display: 'block' }}>
                            {sessionTitle(s)}
                          </span>
                          <span style={{ ...meta, display: 'block' }}>{s.type === 'activity' && s.suggested ? `${sessionSummary(s, prefs)} · ${C.suggested}` : sessionSummary(s, prefs)}</span>
                        </span>
                        <span aria-hidden className="shrink-0" style={{ color: 'var(--ink-3)' }}>
                          <Icon name="chevron-right" size={16} />
                        </span>
                      </RowButton>
                    </div>
                  ) : (
                    <p style={{ ...meta, gridColumn: 'span 2' }}>{C.rest}</p>
                  )}
                </div>
              ))}
            </li>
          )
        })}
      </ol>
      {prefs.avoid.length > 0 && <p style={meta}>{C.workingAround(prefs.avoid.map((a) => AREA_COPY[a]).join(', '))}</p>}

      {open && (
        <Modal onClose={() => setOpenId(null)} presentation="sheet" size="md" label={sessionTitle(open)}>
          <ModalHeader eyebrow={WEEKDAY_LONG[open.day]} title={sessionTitle(open)} subtitle={sessionSummary(open, prefs)} />
          <ModalBody>
            <div style={stack('var(--space-5)')} data-setup-session>
              <Inside session={open} plan={plan} />
              {open.type === 'activity' && open.suggested ? (
                <p style={meta}>{C.editSuggested}</p>
              ) : (
                <>
                  <Field title={C.editMove}>
                    <DayPicker label={C.editMove} value={open.day} onChange={(d) => move(open, d)} />
                  </Field>
                  <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setOpenId(null)
                        goTo(isRun(open) ? 'run' : 'days')
                      }}
                      data-setup-edit
                    >
                      {isRun(open) ? C.editRun : C.editDays}
                    </Button>
                    {canGo(open) && (
                      <Button variant="ghost" size="sm" onClick={() => out(open)} data-setup-out>
                        {C.editOut}
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="primary" fullWidth onClick={() => setOpenId(null)}>
              {C.doneBadge}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </>
  )
}

/** What's in one session, in a line each. */
function Inside({ session: s, plan }: { session: Session; plan: TrainingPlan }) {
  const lines = s.type === 'strength' ? s.exercises : runMobility(s, plan)
  return (
    <>
      {isRun(s) && <p style={body}>{runLine(s.run)}</p>}
      {isRun(s) && lines.length > 0 && <p style={strong}>{C.mobilityAfter}</p>}
      {lines.length > 0 && (
        <ul className="hub-list">
          {lines.map((p) => (
            <li key={p.id} className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', padding: 'var(--space-2) 0' }}>
              <span style={{ ...body, color: 'var(--ink-1)' }}>{exerciseById(p.id)?.name ?? p.id}</span>
              <span style={{ ...meta, whiteSpace: 'nowrap' }}>{doseLine(p)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

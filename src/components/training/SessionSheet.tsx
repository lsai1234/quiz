'use client'

import { CooldownBlock, RampNote } from './ProgrammeBits'
import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, Note, OptionRow, Select, buttonSurface } from '@/components/system'
import { INTENSITY_COPY, MUSCLE_COPY, TRAINING_COPY as C, WARMUP_DOSE, WEEKDAY_LONG, areasPhrase } from '@/lib/training/copy'
import { activityConflicts, alternativesFor } from '@/lib/training/generate'
import { ACTIVITIES, exerciseById, exerciseOf } from '@/lib/training/library'
import type { TrainingAction } from '@/lib/training/state'
import { WEEKDAYS, type ActivitySession, type PlannedExercise, type Session, type StrengthSession, type TrainingPlan, type TrainingPrefs, type Weekday } from '@/lib/training/types'
import { lastTime, nextStep, todays, type NextStep } from '@/lib/training/progress'
import { doseLine, nameOf, sessionSummary, sessionTitle } from '@/lib/training/view'
import { body, eyebrow, meta, stack, strong } from './styles'
import type { PublicTrainer } from '@/lib/trainer/types'
import { COACHING_COPY as W } from '@/lib/training/coaching-copy'
import { ChangedBy } from './CoachingBits'
import { EditExercises } from './EditExercises'
import { ExercisePicker } from './ExercisePicker'
import { ConfirmChange } from './ConfirmChange'
import { RunBody } from './Running'
import { isRun, RUNS_PER_WEEK } from '@/lib/training/run'
import { TellTrainer } from './TellTrainer'
import type { FeedbackTarget } from '@/lib/trainer/feedback'
import { impactOf } from '@/lib/training/changes'
import { CHANGES_COPY } from '@/lib/training/changes-copy'

type Act = (a: TrainingAction) => Promise<boolean>

/**
 * One session, opened: its warm-up and exercises with sets to tick, or an
 * activity and how to pace it; and everything to change about it. Tapping
 * an exercise opens its detail in the same sheet, with a way back.
 */
export function SessionSheet({
  session,
  plan,
  prefs,
  tutorials,
  act,
  busy,
  onClose,
  coaching = false,
  programmes = false,
  trainer = null,
  tips = {},
  videos = {},
  onStart,
  onMove,
  waitingFeedback = new Set<string>(),
  onFeedback = () => {},
}: {
  session: Session
  plan: TrainingPlan
  prefs: TrainingPrefs
  tutorials: Record<string, string>
  act: Act
  busy: string | null
  onClose: () => void
  /** The coaching tools are on: workout mode, a lighter session, the trainer's tips. */
  coaching?: boolean
  /** Programmes and goals are on: the ramp sets and the cool-down. */
  programmes?: boolean
  trainer?: PublicTrainer | null
  tips?: Record<string, string>
  /** Uploaded videos by exercise or activity id. */
  videos?: Record<string, string>
  onStart?: (sessionId: string) => void
  /** To another day: the week does it, and asks whether it's every week. */
  onMove: (day: Weekday) => void
  /** Feedback with the trainer: `sessionId:exerciseId`, and "plan". */
  waitingFeedback?: Set<string>
  onFeedback?: (target: FeedbackTarget) => void
}) {
  // "Not liking this? Tell [Name]", on each exercise while there's a trainer.
  const tell = (exerciseId: string, name: string, compact: boolean) =>
    trainer ? (
      <TellTrainer
        trainer={trainer}
        target={{ kind: 'exercise', sessionId: session.id, exerciseId }}
        about={name}
        waiting={waitingFeedback.has(`${session.id}:${exerciseId}`)}
        onSent={onFeedback}
        compact={compact}
      />
    ) : null
  const [detail, setDetail] = useState<{ id: string; main: boolean } | null>(null)
  // Picking an exercise: to add, or in place of one.
  const [picking, setPicking] = useState<{ from: string | null } | null>(null)
  const nameIn = (id: string) => nameOf(plan, id)

  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={`${WEEKDAY_LONG[session.day]}: ${sessionTitle(session)}`}>
      <ModalHeader eyebrow={WEEKDAY_LONG[session.day]} title={sessionTitle(session)} subtitle={sessionSummary(session, plan.prefs)} />
      <ModalBody>
        {picking && session.type === 'strength' ? (
          <div style={stack('var(--space-4)')}>
            <div>
              <Button variant="ghost" size="sm" icon="arrow-left" onClick={() => setPicking(null)} data-back>
                {sessionTitle(session)}
              </Button>
            </div>
            <h3 style={{ ...strong, fontSize: 'var(--text-title)', fontFamily: 'var(--font-display)' }}>{picking.from ? C.swapTitle(nameIn(picking.from)) : C.addExercise}</h3>
            <ExercisePicker
              plan={plan}
              session={session}
              from={picking.from}
              act={act}
              busy={busy}
              onDone={() => {
                setPicking(null)
                setDetail(null)
              }}
            />
          </div>
        ) : detail ? (
          <ExerciseDetail
            id={detail.id}
            own={plan.mine?.some((m) => m.id === detail.id) ? nameIn(detail.id) : null}
            main={detail.main}
            session={session as StrengthSession}
            prefs={prefs}
            tutorial={tutorials[detail.id] ?? null}
            video={videos[detail.id] ?? null}
            tip={coaching && trainer && tips[detail.id] ? { name: trainer.name, text: tips[detail.id] } : null}
            tell={detail.main ? tell(detail.id, nameIn(detail.id), false) : null}
            busy={busy}
            onBack={() => setDetail(null)}
            onOpen={(id) => setDetail({ id, main: false })}
            onMore={() => setPicking({ from: detail.id })}
            onSwap={async (to) => {
              if (await act({ action: 'swap', sessionId: session.id, from: detail.id, to })) setDetail({ id: to, main: true })
            }}
          />
        ) : session.type === 'strength' ? (
          <>
            {session.changedBy && (
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <ChangedBy change={session.changedBy} />
              </div>
            )}
            {programmes && <RampNote session={session} prefs={prefs} />}
            <StrengthBody session={session} plan={plan} prefs={prefs} act={act} busy={busy} onOpen={(id, main) => setDetail({ id, main })} onPick={(from) => setPicking({ from })} tell={(id, name) => tell(id, name, true)} />
            {programmes && <CooldownBlock session={session} prefs={prefs} onOpen={(id) => setDetail({ id, main: false })} />}
            {coaching && !session.done && session.exercises.length > 0 && <LighterChoice session={session} act={act} busy={busy} />}
          </>
        ) : isRun(session) ? (
          <RunBody session={session} plan={plan} prefs={prefs} act={act} busy={busy} coaching={coaching} />
        ) : (
          <ActivityBody session={session} prefs={prefs} tutorial={tutorials[session.activity] ?? null} video={videos[session.activity] ?? null} />
        )}
        {/* Race day stays where it is, and a run that's done stays done. */}
        {!detail && !picking && !(isRun(session) && (session.run.kind === 'race' || session.done)) && (
          <SessionActions session={session} onMove={onMove} act={act} busy={busy} onRemoved={onClose} canRemove={!isRun(session) || !plan.run || plan.run.days.length > RUNS_PER_WEEK[plan.run.base].min} />
        )}
      </ModalBody>
      {!detail && !picking && !(session.type === 'strength' && !session.exercises.length) && (
        <ModalFooter>
          <div className="flex w-full flex-col" style={{ gap: 'var(--space-2)' }}>
            {onStart && session.type === 'strength' && !session.done && (
              <Button variant="primary" fullWidth icon="play" onClick={() => onStart(session.id)} data-sheet-start-workout>
                {W.start}
              </Button>
            )}
            <Button
              variant={session.done || (onStart && session.type === 'strength') ? 'secondary' : 'primary'}
              fullWidth
              icon={session.done ? undefined : 'check'}
              loading={busy === `done:${session.id}`}
              onClick={() => void act({ action: 'done', sessionId: session.id, done: !session.done })}
              data-session-done
            >
              {session.done ? C.markNotDone : C.markDone}
            </Button>
          </div>
        </ModalFooter>
      )}
    </Modal>
  )
}

function Safety({ prefs }: { prefs: TrainingPrefs }) {
  return (
    <div style={{ ...stack('var(--space-2)'), marginTop: 'var(--space-5)' }}>
      {prefs.avoid.length > 0 && <p style={meta}>{C.workingAround(areasPhrase(prefs.avoid))}</p>}
      <p style={meta}>{C.notMedical}</p>
    </div>
  )
}

function StrengthBody({
  session,
  plan,
  prefs,
  act,
  busy,
  onOpen,
  onPick,
  tell,
}: {
  session: StrengthSession
  plan: TrainingPlan
  prefs: TrainingPrefs
  act: Act
  busy: string | null
  onOpen: (id: string, main: boolean) => void
  /** Another exercise: to add, or in place of `from`. */
  onPick: (from: string | null) => void
  tell: (exerciseId: string, name: string) => React.ReactNode
}) {
  const today = new Date().toISOString().slice(0, 10)
  const timer = useRestTimer()
  const [editing, setEditing] = useState(false)
  return (
    <div style={stack('var(--space-5)')}>
      {timer.view}
      {session.warmup.length > 0 && (
        <section>
          <h3 style={eyebrow}>{C.warmupTitle}</h3>
          <p style={{ ...meta, marginTop: 'var(--space-1)', marginBottom: 'var(--space-2)' }}>{C.warmupBody}</p>
          <div style={stack('var(--space-2)')}>
            {session.warmup.map((id) => (
              <OptionRow key={id} label={[exerciseById(id)?.name ?? id, WARMUP_DOSE[id]].filter(Boolean).join(', ')} navigates onClick={() => onOpen(id, false)} />
            ))}
          </div>
        </section>
      )}
      <section>
        <div className="flex items-center justify-between" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
          <h3 style={eyebrow}>{C.mainTitle}</h3>
          {session.exercises.length > 0 && (
            <Button variant="ghost" size="sm" aria-pressed={editing} onClick={() => setEditing((v) => !v)} data-edit-session>
              {editing ? C.editDone : C.editSession}
            </Button>
          )}
        </div>
        {session.exercises.length === 0 && <p style={{ ...body, marginBottom: 'var(--space-3)' }}>{C.emptySessionBody}</p>}
        {editing && session.exercises.length > 0 ? (
          <EditExercises session={session} act={act} busy={busy} />
        ) : (
        <ol style={stack('var(--space-5)')}>
          {session.exercises.map((p) => {
            const ex = exerciseOf(p)
            if (!ex) return null
            return (
              <li key={p.id} data-exercise={p.id}>
                <OptionRow label={ex.name} sub={`${doseLine(p)} · ${C.rest_(p.restSec)}`} navigates onClick={() => onOpen(p.id, true)} />
                <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  {Array.from({ length: p.sets }, (_, i) => {
                    const n = i + 1
                    const on = p.doneSets >= n
                    return (
                      <Button
                        key={n}
                        size="sm"
                        variant={on ? 'primary' : 'secondary'}
                        aria-pressed={on}
                        aria-label={C.tickSet(n, ex.name)}
                        disabled={busy !== null && busy.startsWith('sets:')}
                        onClick={async () => {
                          const ticking = !(on && p.doneSets === n)
                          if (await act({ action: 'sets', sessionId: session.id, exerciseId: p.id, doneSets: ticking ? n : n - 1 })) {
                            // Rest between sets, not after the last one.
                            if (ticking && n < p.sets) timer.start(p.restSec)
                            else timer.stop()
                          }
                        }}
                      >
                        {on ? '✓' : n}
                      </Button>
                    )
                  })}
                  <span style={meta}>{C.setTicks(p.doneSets, p.sets)}</span>
                  <Button variant="ghost" size="sm" icon="swap" disabled={busy !== null} aria-label={C.swapOne(ex.name)} onClick={() => onPick(p.id)} data-swap-open={p.id}>
                    {C.swap}
                  </Button>
                  {p.changedBy && <ChangedBy change={p.changedBy} />}
                  {tell(p.id, ex.name)}
                </div>
                <LogRow planned={p} name={ex.name} seconds={ex.unit === 'seconds'} plan={plan} today={today} act={act} busy={busy} />
              </li>
            )
          })}
        </ol>
        )}
        <div style={{ marginTop: 'var(--space-4)' }}>
          <Button variant="secondary" fullWidth icon="plus" disabled={busy !== null} onClick={() => onPick(null)} data-add-exercise>
            {C.addExercise}
          </Button>
        </div>
      </section>
      {prefs.focus !== 'mobility' && session.exercises.length > 0 && <Note tone="info">{C.progressionTip}</Note>}
      <Safety prefs={prefs} />
    </div>
  )
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

/** A rest countdown between sets: started by ticking a set, skippable, quiet until it ends. */
function useRestTimer() {
  const [until, setUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === null) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [until])
  const left = until === null ? null : Math.max(0, Math.ceil((until - now) / 1000))
  const start = (sec: number) => {
    setNow(Date.now())
    setUntil(Date.now() + sec * 1000)
  }
  const stop = () => setUntil(null)
  const view =
    left === null ? null : left > 0 ? (
      <div className="flex items-center justify-between" style={{ gap: 'var(--space-3)' }} data-rest-timer>
        <p role="timer" aria-live="off" style={{ ...strong, fontSize: 'var(--text-title)', fontFamily: 'var(--font-display)', fontVariantNumeric: 'tabular-nums' }}>
          {C.restFor(clock(left))}
        </p>
        <Button variant="secondary" size="sm" onClick={stop}>
          {C.restSkip}
        </Button>
      </div>
    ) : (
      <Note tone="positive" live="polite">
        {C.restDone}
      </Note>
    )
  return { start, stop, view }
}

function nextLine(step: NextStep): string {
  switch (step.kind) {
    case 'weight':
      return C.nextWeight(step.kg)
    case 'reps':
      return C.nextReps(step.reps)
    case 'seconds':
      return C.nextSeconds(step.seconds)
    case 'harder':
      return C.nextHarder(step.name)
    case 'same':
      return C.nextSame
  }
}

/** What they did last time, what to try, and a place to note today's best set. */
function LogRow({
  planned,
  name,
  seconds,
  plan,
  today,
  act,
  busy,
}: {
  planned: PlannedExercise
  name: string
  seconds: boolean
  plan: TrainingPlan
  today: string
  act: Act
  busy: string | null
}) {
  const last = lastTime(plan, planned.id, today)
  const now = todays(plan, planned.id, today)
  const step = nextStep(planned, last)
  const [kg, setKg] = useState(now?.weightKg != null ? String(now.weightKg) : last?.weightKg != null ? String(last.weightKg) : '')
  const [reps, setReps] = useState(now?.reps != null ? String(now.reps) : '')
  const num = (v: string) => (v.trim() === '' ? null : Number(v))
  const canSave = (num(kg) ?? 0) > 0 || (num(reps) ?? 0) > 0
  const dirty = !now || (seconds ? null : num(kg)) !== now.weightKg || num(reps) !== now.reps
  return (
    <div style={{ ...stack('var(--space-2)'), marginTop: 'var(--space-3)' }} data-log={planned.id}>
      {(last || now || step) && (
        <div>
          {last && <p style={meta}>{C.lastTime(last.weightKg, last.reps, seconds)}</p>}
          {step && <p style={{ ...meta, color: 'var(--ink-2)', fontWeight: 'var(--weight-strong)' }}>{nextLine(step)}</p>}
          {now && <p style={meta}>{C.todayLogged(now.weightKg, now.reps, seconds)}</p>}
        </div>
      )}
      <div className="flex items-end" style={{ gap: 'var(--space-2)' }} role="group" aria-label={C.logLabel(name)}>
        {!seconds && (
          <div style={{ flex: 1, minWidth: 0 }}>
            <Input label={C.logKg} compact suffix={C.logKg} type="number" inputMode="decimal" min={0} step={0.5} value={kg} onChange={(e) => setKg(e.target.value)} />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Input label={seconds ? C.logSeconds : C.logReps} compact suffix={seconds ? 's' : 'reps'} type="number" inputMode="numeric" min={0} step={1} value={reps} onChange={(e) => setReps(e.target.value)} />
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canSave || !dirty || busy !== null}
          loading={busy === 'log:'}
          onClick={() => void act({ action: 'log', exerciseId: planned.id, weightKg: seconds ? null : num(kg), reps: num(reps) })}
          data-log-save
        >
          {dirty ? C.logSave : C.logSaved}
        </Button>
      </div>
    </div>
  )
}

/** "Not feeling it today?": a lighter version of the session, their choice, just for today. */
function LighterChoice({ session, act, busy }: { session: StrengthSession; act: Act; busy: string | null }) {
  const on = Boolean(session.lighter)
  return (
    <section style={{ ...stack('var(--space-2)'), marginTop: 'var(--space-5)' }} data-lighter={on}>
      <h3 style={eyebrow}>{W.lighterTitle}</h3>
      <p style={meta}>{W.lighterLine}</p>
      <div>
        <Button variant="secondary" size="sm" loading={busy === `lighter:${session.id}`} disabled={busy !== null} onClick={() => void act({ action: 'lighter', sessionId: session.id, on: !on })} data-lighter-toggle>
          {on ? W.lighterOff : W.lighterOn}
        </Button>
      </div>
    </section>
  )
}

/** An uploaded video: a silent loop on the page, with its controls. */
function VideoLoop({ src, label }: { src: string; label: string }) {
  return <video src={src} muted loop playsInline autoPlay controls aria-label={label} style={{ width: '100%', borderRadius: 'var(--radius-card)', background: 'var(--surface-1)' }} data-exercise-video />
}

function ActivityBody({ session, prefs, tutorial, video = null }: { session: ActivitySession; prefs: TrainingPrefs; tutorial: string | null; video?: string | null }) {
  const a = ACTIVITIES[session.activity]
  const clash = activityConflicts(session.activity, prefs.avoid)
  return (
    <div style={stack('var(--space-5)')}>
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Badge tone="accent">{INTENSITY_COPY[session.intensity]}</Badge>
        {session.suggested && <Badge tone="info">{C.suggested}</Badge>}
      </div>
      {clash.length > 0 && !session.suggested && <Note tone="attention">{C.activityLoads(areasPhrase(clash))}</Note>}
      {video && <VideoLoop src={video} label={a.name} />}
      <Tutorial url={tutorial} />
      <section>
        <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{C.pace}</h3>
        <ol style={{ ...stack('var(--space-2)'), ...body, listStyle: 'decimal', paddingLeft: 'var(--space-5)' }}>
          {a.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
      <List title={C.tips} items={a.tips} />
      <Safety prefs={prefs} />
    </div>
  )
}

function SessionActions({ session, onMove, act, busy, onRemoved, canRemove = true }: { session: Session; onMove: (day: Weekday) => void; act: Act; busy: string | null; onRemoved: () => void; canRemove?: boolean }) {
  const [confirming, setConfirming] = useState(false)
  // New exercises for this session: what goes, if anyone chose it.
  const impact = impactOf({ sessions: [session] }, null)
  const rebuild = () => void act({ action: 'rebuild-day', sessionId: session.id }).then((ok) => ok && setConfirming(false))
  return (
    <section style={{ ...stack('var(--space-3)'), marginTop: 'var(--space-6)', paddingTop: 'var(--space-5)', borderTop: '1px solid var(--edge)' }} data-session-actions>
      <Select
        label={C.moveLabel(sessionTitle(session))}
        compact
        value={session.day}
        onChange={(e) => onMove(Number(e.target.value) as Weekday)}
        disabled={busy !== null}
      >
        {WEEKDAYS.map((d) => (
          <option key={d} value={d}>
            {WEEKDAY_LONG[d]}
          </option>
        ))}
      </Select>
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        {session.type === 'strength' && !session.own && (
          <Button
            variant="secondary"
            size="sm"
            icon="refresh"
            loading={busy === `rebuild-day:${session.id}`}
            disabled={busy !== null}
            onClick={() => (impact.lost.length > 0 ? setConfirming(true) : rebuild())}
            data-rebuild-day
          >
            {busy === `rebuild-day:${session.id}` ? C.rebuildingDay : C.rebuildDay}
          </Button>
        )}
        {canRemove && (
          <Button
            variant="ghost"
            size="sm"
            icon="trash"
            disabled={busy !== null}
            onClick={async () => {
              if (await act({ action: 'remove', sessionId: session.id })) onRemoved()
            }}
            data-remove-session
          >
            {C.removeSession}
          </Button>
        )}
      </div>
      {confirming && (
        <ConfirmChange impact={{ ...impact, rebuilds: false }} title={CHANGES_COPY.newDay(sessionTitle(session).toLowerCase())} text="" busy={busy === `rebuild-day:${session.id}`} onCancel={() => setConfirming(false)} onConfirm={rebuild} />
      )}
    </section>
  )
}

function List({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  if (!items.length) return null
  const Tag = ordered ? 'ol' : 'ul'
  return (
    <section>
      <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{title}</h3>
      <Tag style={{ ...stack('var(--space-2)'), ...body, listStyle: ordered ? 'decimal' : 'disc', paddingLeft: 'var(--space-5)' }}>
        {items.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </Tag>
    </section>
  )
}

function Tutorial({ url }: { url: string | null }) {
  const link = buttonSurface('secondary', 'sm')
  return (
    <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
      {/* No video yet: the steps lead, and nothing promises one is coming. */}
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className={link.className} style={link.style} data-tutorial-link>
          {C.tutorial}
        </a>
      )}
    </div>
  )
}

function ExerciseDetail({
  id,
  own = null,
  main,
  session,
  prefs,
  tutorial,
  video = null,
  tip = null,
  tell = null,
  busy,
  onBack,
  onOpen,
  onSwap,
  onMore,
}: {
  id: string
  /** One of theirs: its name, which is all we know about it. */
  own?: string | null
  main: boolean
  session: StrengthSession
  prefs: TrainingPrefs
  tutorial: string | null
  video?: string | null
  tip?: { name: string; text: string } | null
  /** "Not liking this? Tell [Name]", for an exercise in their plan. */
  tell?: React.ReactNode
  busy: string | null
  onBack: () => void
  onOpen: (id: string) => void
  onSwap: (to: string) => void
  /** Everything else it could be. */
  onMore: () => void
}) {
  const ex = exerciseOf({ id, name: own ?? undefined })
  // Opening an exercise starts at its name, not wherever the list was scrolled.
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' })
  }, [id])
  if (!ex) return null
  const others = session.exercises.map((p) => p.id).filter((x) => x !== id)
  const alternatives = main ? alternativesFor(id, prefs, others) : []
  const ladder: { label: string; id: string }[] = []
  if (ex.easier && exerciseById(ex.easier)) ladder.push({ label: C.easier, id: ex.easier })
  if (ex.harder && exerciseById(ex.harder)) ladder.push({ label: C.harder, id: ex.harder })

  return (
    <div ref={top} style={stack('var(--space-5)')} data-exercise-detail={id}>
      <div>
        <Button variant="ghost" size="sm" icon="arrow-left" onClick={onBack} data-back>
          {sessionTitle(session)}
        </Button>
      </div>
      <div style={stack('var(--space-2)')}>
        <h3 style={{ ...strong, fontSize: 'var(--text-title)', fontFamily: 'var(--font-display)' }}>{ex.name}</h3>
        <p style={meta}>{own ? C.ownExerciseLine : `${C.kit}: ${ex.kit}`}</p>
        <div className="flex flex-wrap" style={{ gap: 'var(--space-1)' }} aria-label={C.works}>
          {ex.muscles.map((m) => (
            <Badge key={m}>{MUSCLE_COPY[m]}</Badge>
          ))}
        </div>
      </div>
      {video && <VideoLoop src={video} label={ex.name} />}
      <Tutorial url={tutorial} />
      {tell}
      {tip && (
        <Note tone="accent" icon="chat">
          <span style={{ ...strong, display: 'block' }}>{W.tipFrom(tip.name)}</span>
          <span style={{ display: 'block', marginTop: 'var(--space-1)' }} data-trainer-tip>
            {tip.text}
          </span>
        </Note>
      )}
      <List title={C.how} items={ex.steps} ordered />
      <List title={C.cues} items={ex.cues} />
      <List title={C.mistakes} items={ex.mistakes} />
      <List title={C.tips} items={ex.tips} />

      {ladder.length > 0 && (
        <section style={stack('var(--space-2)')}>
          {ladder.map((l) => (
            <OptionRow key={l.id} label={exerciseById(l.id)!.name} sub={l.label} navigates onClick={() => onOpen(l.id)} />
          ))}
        </section>
      )}

      {main && (
        <section>
          <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{C.alternatives}</h3>
          {alternatives.length === 0 ? (
            <p style={meta}>{C.noAlternatives}</p>
          ) : (
            <ul style={stack('var(--space-2)')}>
              {alternatives.slice(0, 5).map((alt) => (
                <li key={alt.id} className="flex items-center justify-between" style={{ gap: 'var(--space-3)' }} data-alternative={alt.id}>
                  <div className="min-w-0">
                    <p style={{ ...strong, fontSize: 'var(--text-body-sm)' }}>{alt.name}</p>
                    <p style={meta}>{alt.kit}</p>
                  </div>
                  <Button variant="secondary" size="sm" icon="swap" aria-label={C.swapTo(alt.name)} loading={busy === `swap:${session.id}`} disabled={busy !== null} onClick={() => onSwap(alt.id)}>
                    {C.swap}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: 'var(--space-3)' }}>
            <Button variant="ghost" size="sm" disabled={busy !== null} onClick={onMore} data-swap-more>
              {C.swapAnything}
            </Button>
          </div>
        </section>
      )}
      <Safety prefs={prefs} />
    </div>
  )
}

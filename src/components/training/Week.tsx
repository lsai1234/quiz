'use client'

import { useEffect, useState } from 'react'
import { TellTrainer, feedbackKey } from './TellTrainer'
import type { FeedbackTarget } from '@/lib/trainer/feedback'
import { Button, Note, RowButton, Tick, buttonSurface } from '@/components/system'
import { PageHead, RowLink, SectionHead } from '@/components/hub/home/ui'
import { Icon } from '@/components/ui/Icon'
import { TRAINER_COPY } from '@/lib/trainer/copy'
import type { PublicTrainer } from '@/lib/trainer/types'
import type { PlanCheck } from '@/lib/training/types'
import { BALANCED, GOAL_COPY, TRAINING_COPY as C, WEEKDAY_LONG, WEEKDAY_SHORT, areasPhrase } from '@/lib/training/copy'
import { weekdayOf } from '@/lib/training/generate'
import type { TrainingAction, TrainingState } from '@/lib/training/state'
import { WEEKDAYS, type Session, type TrainingPlan } from '@/lib/training/types'
import { longDay, nextSession, progressOf, planGoals, sessionSummary, sessionTitle, daysLine } from '@/lib/training/view'
import { ChangePlanSheet } from './ChangePlanSheet'
import { BackAfterGapCard, ChangedBy, LiveCalendarCard, MeetTrainerCard, TrainingEmailsCard, WeekModeCard, backAfterGap } from './CoachingBits'
import { RunSheet, RunningCard } from './Running'
import { GoalsSheet } from './GoalsSheet'
import { goalText } from '@/lib/training/run-view'
import { SessionSheet } from './SessionSheet'
import { GoalCard, MissedCard, ProgrammeCard } from './ProgrammeBits'
import { RUN_COPY as R } from '@/lib/training/run-copy'
import { neverPlanned } from '@/lib/training/missed'
import { isRun } from '@/lib/training/run'
import { PROGRAMME_COPY as P } from '@/lib/training/programme-copy'
import { COACHING_COPY as W } from '@/lib/training/coaching-copy'
import { body, meta, stack, strong } from './styles'
import { emailSwitchedOn } from '@/lib/notify/switched'

type Act = (a: TrainingAction) => Promise<boolean>

/**
 * The week: Monday to Sunday, a line each, today marked. Each session is one
 * tap from its detail and one from done; the next one has the blue button.
 */
export function Week({
  state,
  plan,
  act,
  busy,
  error,
  onStart,
}: {
  state: TrainingState
  plan: TrainingPlan
  act: Act
  busy: string | null
  error: string | null
  /** Workout mode, while the coaching tools are on. */
  onStart?: (sessionId: string) => void
}) {
  const coaching = Boolean(state.coaching?.coaching)
  // Programmes and goals (Phase 3).
  const programmes = Boolean(state.coaching?.programmes)
  // `?open=<session id>`: straight to that session (Today's "Look inside").
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('open'))
  useEffect(() => {
    if (window.location.search.includes('open=')) window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])
  const [changing, setChanging] = useState(false)
  const [running, setRunning] = useState(false)
  const [aiming, setAiming] = useState(false)
  const goals = planGoals(plan)
  // Feedback sent from this page, on top of what the server says is with the trainer.
  const [told, setTold] = useState<string[]>([])
  const waiting = new Set([...(state.feedback?.exercises ?? []), ...(state.feedback?.plan ? ['plan'] : []), ...told])
  const onTold = (t: FeedbackTarget) => setTold((xs) => [...xs, feedbackKey(t)])
  const today = weekdayOf(new Date())
  const { done, planned } = progressOf(plan)
  const open = plan.sessions.find((s) => s.id === openId) ?? null
  const last = plan.history[0]

  const next = nextSession(plan, today as Session['day'])
  const checker = state.trainer && plan.check ? state.trainer : null

  return (
    <div className="hub-page" data-week>
      <PageHead title={C.title} sub={planned > 0 ? `${C.progress(done, planned)}.` : undefined} />

      {/* What changes the next session comes before it. */}
      {coaching && backAfterGap(plan) && <BackAfterGapCard next={next} act={act} busy={busy} />}
      {programmes && <MissedCard plan={plan} act={act} busy={busy} />}
      {checker && plan.check && <PlanCheckLine trainer={checker} check={plan.check} />}
      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}

      <ol className="hub-week" aria-label={C.title}>
        {WEEKDAYS.map((d) => {
          const sessions = plan.sessions.filter((s) => s.day === d)
          return (
            <li key={d} data-weekday={d} data-now={d === today}>
              {(sessions.length ? sessions : [null]).map((s, i) => (
                <div key={s?.id ?? 'rest'} className="hub-week-row" data-now={d === today} data-quiet={!s || s.done || Boolean(s.skipped)}>
                  <h2 className={i > 0 ? 'sr-only' : undefined}>
                    <span className="hub-name" aria-hidden style={{ display: 'block' }}>
                      {WEEKDAY_SHORT[d]}
                    </span>
                    <span className="sr-only">{WEEKDAY_LONG[d]}</span>
                    <span style={{ ...meta, display: 'block', fontWeight: 'var(--weight-body)' }}>{d === today ? C.today : dateOf(plan.weekOf, d)}</span>
                  </h2>
                  {i > 0 && <span aria-hidden />}
                  {s ? (
                    <SessionLine
                      session={s}
                      plan={plan}
                      later={neverPlanned(plan, s)}
                      up={next?.id === s.id}
                      act={act}
                      busy={busy}
                      onOpen={() => setOpenId(s.id)}
                      onStart={coaching ? onStart : undefined}
                    />
                  ) : (
                    <p style={{ ...meta, gridColumn: 'span 2' }}>{C.restBody}</p>
                  )}
                </div>
              ))}
            </li>
          )
        })}
      </ol>
      {!next && (plan.sessions.some((s) => s.done) && plan.sessions.every((s) => s.done || s.skipped) ? <Note tone="positive">{C.allDone}</Note> : <Note tone="neutral">{C.weekLeft}</Note>)}

      {coaching && state.trainer && !plan.introSeen && <MeetTrainerCard trainer={state.trainer} plan={plan} act={act} busy={busy} />}
      {coaching && <WeekModeCard plan={plan} act={act} busy={busy} />}

      <section data-goals>
        <SectionHead title={C.goalsHead} />
        <ol className="hub-list">
          {goals.map((g, i) => (
            <li key={g} className="flex items-center" style={{ gap: 'var(--space-3)', minHeight: 'var(--control-lg)', padding: 'var(--space-2) 0' }} data-goal-pick={g}>
              <span
                aria-hidden
                className="inline-flex shrink-0 items-center justify-center"
                style={{ width: 'var(--space-6)', height: 'var(--space-6)', borderRadius: 'var(--radius-pill)', background: 'var(--ink-1)', color: 'var(--ground-base)', fontSize: 'var(--text-meta)', fontWeight: 'var(--weight-strong)' }}
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span style={{ ...strong, display: 'block' }}>{g === 'other' && plan.prefs.goalNote ? plan.prefs.goalNote : GOAL_COPY[g]}</span>
                {g === 'run' && plan.run && <span style={{ ...meta, display: 'block' }}>{goalText(plan.run)}</span>}
              </span>
            </li>
          ))}
          {goals.length === 0 && <li style={{ ...strong, padding: 'var(--space-3) 0' }}>{BALANCED}</li>}
          <li>
            <RowButton onClick={() => setAiming(true)}>
              <RowText title={C.goalsChange} line={C.goalsChangeLine} data="goals-open" />
            </RowButton>
          </li>
        </ol>
      </section>

      {plan.run && <RunningCard plan={plan} act={act} busy={busy} onSet={() => setRunning(true)} />}
      {programmes && <ProgrammeCard plan={plan} trainer={state.trainer?.checksPlans ? state.trainer.name : null} act={act} busy={busy} />}
      {programmes && <GoalCard plan={plan} act={act} busy={busy} />}

      <section>
        <SectionHead title={C.planTitle} />
        <ul className="hub-list">
          <li>
            <RowButton onClick={() => setChanging(true)}>
              <RowText title={C.changeCta} line={daysLine(plan.prefs)} data="change" />
            </RowButton>
          </li>
          {programmes && (
            <li>
              <RowLink href="/myhub/training/progress" title={C.progressRow} line={last ? C.lastWeek(last.done, last.planned) : C.progressRowLine} data="progress" />
            </li>
          )}
          {state.trainer && (
            <li>
              <RowLink href="/myhub/trainer" title={C.jackRow(state.trainer.name)} line={C.jackRowLine(state.trainer.role)} data="trainer" />
            </li>
          )}
        </ul>
        {state.trainer && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <TellTrainer trainer={state.trainer} target={{ kind: 'plan' }} about={null} waiting={waiting.has('plan')} onSent={onTold} />
          </div>
        )}
      </section>

      {coaching ? (
        <>
          <LiveCalendarCard url={state.calendarUrl ?? null} act={act} busy={busy} />
          {/* Training emails are switched off for now (`lib/notify/switched`): no switch for something that doesn't send. */}
          {emailSwitchedOn('training-day') && <TrainingEmailsCard plan={plan} act={act} busy={busy} />}
        </>
      ) : (
        <div style={stack('var(--space-1)')}>
          <div>
            <a href="/api/hub/training/calendar" className={buttonSurface('secondary', 'sm').className} style={buttonSurface('secondary', 'sm').style} data-training-calendar>
              {C.calendar}
            </a>
          </div>
          <p style={meta}>{C.calendarNote}</p>
        </div>
      )}

      <footer style={stack('var(--space-2)')}>
        {plan.prefs.avoid.length > 0 && <p style={meta}>{C.workingAround(areasPhrase(plan.prefs.avoid))}</p>}
        <p style={meta}>{C.notMedical}</p>
        <p style={meta}>{state.access.via === 'order' && state.access.until ? C.openUntil(longDay(state.access.until)) : C.openMonthly}</p>
      </footer>

      {open && (
        <SessionSheet
          session={open}
          plan={plan}
          prefs={plan.prefs}
          tutorials={state.tutorials}
          act={act}
          busy={busy}
          onClose={() => setOpenId(null)}
          coaching={coaching}
          programmes={programmes}
          trainer={state.trainer}
          tips={state.tips ?? {}}
          videos={state.videos ?? {}}
          waitingFeedback={waiting}
          onFeedback={onTold}
          onStart={
            coaching && onStart
              ? (id) => {
                  setOpenId(null)
                  onStart(id)
                }
              : undefined
          }
        />
      )}
      {running && <RunSheet plan={plan} trainer={state.trainer?.checksPlans ? state.trainer.name : null} act={act} busy={busy} error={error} onClose={() => setRunning(false)} />}
      {aiming && (
        <GoalsSheet
          plan={plan}
          trainer={state.trainer?.checksPlans ? state.trainer.name : null}
          programmes={programmes}
          act={act}
          busy={busy}
          error={error}
          onClose={() => setAiming(false)}
          onRun={() => {
            setAiming(false)
            setRunning(true)
          }}
        />
      )}
      {changing && <ChangePlanSheet plan={plan} act={act} busy={busy} error={error} onClose={() => setChanging(false)} />}
    </div>
  )
}

/** One session on its line: open it, tick it off, or (the next one) start it. */
function SessionLine({
  session: s,
  plan,
  later,
  up,
  act,
  busy,
  onOpen,
  onStart,
}: {
  session: Session
  plan: TrainingPlan
  /** Its day had gone before the plan was made, so nobody's late for it. */
  later: boolean
  /** The next one: its button starts it. */
  up: boolean
  act: Act
  busy: string | null
  onOpen: () => void
  onStart?: (id: string) => void
}) {
  const workout = Boolean(onStart) && s.type === 'strength'
  // One quiet line of what's different about it; never more than the one that matters.
  const note = s.skipped
    ? P.dropped
    : later
      ? C.beforeYouStarted
      : s.movedFrom != null
        ? P.movedFrom(WEEKDAY_LONG[s.movedFrom])
        : isRun(s) && s.easier
          ? R.easierBadge
          : s.type === 'strength' && s.changedBy
            ? W.changedBy(s.changedBy.name)
            : s.type === 'strength' && s.lighter
              ? W.lighterBadge
              : s.type === 'activity' && s.suggested
                ? C.suggested
                : null
  return (
    <div className="contents" data-session={s.id} data-session-type={s.type} data-done={s.done} {...(up ? { 'data-up': s.id } : {})}>
      <RowButton onClick={onOpen} name={`${C.open} ${sessionTitle(s)}`} className="min-w-0">
        <span className="min-w-0" data-open-session>
          <span className="hub-week-title" style={{ ...strong, display: 'block' }}>
            {sessionTitle(s)}
          </span>
          <span style={{ ...meta, display: 'block' }}>{sessionSummary(s, plan.prefs)}</span>
          {note && (
            <span style={{ ...meta, display: 'block', color: 'var(--ink-2)' }} {...(later && !s.skipped ? { 'data-session-later': '' } : s.movedFrom != null || s.skipped ? { 'data-session-moved': '' } : {})}>
              {note}
            </span>
          )}
        </span>
      </RowButton>
      {up && !s.done ? (
        <Button variant="primary" onClick={() => (workout && onStart ? onStart(s.id) : onOpen())} {...(workout ? { 'data-start-workout': '' } : { 'data-start': '' })}>
          {C.startShort}
        </Button>
      ) : (
        <Tick
          done={s.done}
          name={`${s.done ? C.markNotDone : C.markDone}: ${sessionTitle(s)}`}
          disabled={busy !== null}
          onClick={() => void act({ action: 'done', sessionId: s.id, done: !s.done })}
        />
      )}
    </div>
  )
}

/** The words of a row that opens something here, with the chevron. */
function RowText({ title, line, data }: { title: string; line: string; data: string }) {
  return (
    <>
      <span className="min-w-0" style={{ flex: 1 }} {...{ [`data-${data}`]: '' }}>
        <span style={{ ...strong, display: 'block' }}>{title}</span>
        <span style={{ ...meta, display: 'block' }}>{line}</span>
      </span>
      <span aria-hidden className="shrink-0" style={{ color: 'var(--ink-3)' }}>
        <Icon name="chevron-right" size={16} />
      </span>
    </>
  )
}

/** The day of the month, for a day of this week. */
function dateOf(weekOf: string, day: number): string {
  const d = new Date(`${weekOf}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + day)
  return String(d.getUTCDate())
}

/**
 * The trainer's check on this plan: waiting (start anyway), or checked, by
 * name. Only while the trainer checks plans.
 */
function PlanCheckLine({ trainer, check }: { trainer: PublicTrainer; check: PlanCheck }) {
  const checked = check.state === 'checked'
  return (
    <div data-plan-check={check.state}>
      <p className="flex items-center" style={{ ...strong, gap: 'var(--space-2)' }}>
        <Icon name={checked ? 'check' : 'clock'} size={16} />
        {checked ? TRAINER_COPY.planChecked(trainer.name) : TRAINER_COPY.planChecking(trainer.name)}
      </p>
      <p style={{ ...body, marginTop: 'var(--space-1)' }}>{checked ? TRAINER_COPY.planCheckedLine(trainer.name) : TRAINER_COPY.planCheckingLine(trainer.name, trainer.replyHours)}</p>
    </div>
  )
}

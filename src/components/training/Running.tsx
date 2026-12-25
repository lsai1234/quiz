'use client'

import { useState } from 'react'
import { Badge, Button, Card, Disclosure, Input, Modal, ModalBody, ModalFooter, ModalHeader, Note } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { INTENSITY_COPY, TRAINING_COPY as C, WEEKDAY_SHORT, areasPhrase } from '@/lib/training/copy'
import { COACHING_COPY as W } from '@/lib/training/coaching-copy'
import { entryFor, firstFasterIn, isOngoing, isRun, runMilestones, runMinutes, runPaces, runStatus, runTotals, timedRuns } from '@/lib/training/run'
import { DISTANCE_COPY, RUN_COPY as R, RUN_KIND_COPY, RUN_WEEK_COPY } from '@/lib/training/run-copy'
import { bandText, dayText, goalText, kmText, paceFor, runTitle, shortDay, stepText, timeText } from '@/lib/training/run-view'
import type { TrainingAction } from '@/lib/training/state'
import type { ActivitySession, RunPlan, RunWorkout, TrainingPlan, TrainingPrefs } from '@/lib/training/types'
import { exerciseById } from '@/lib/training/library'
import { doseLine, runMobility } from '@/lib/training/view'
import { RunBars } from './RunBars'
import { RunFields, draftFrom, newRunDraft, plannableRun, runMissing, type RunDraft } from './RunFields'
import { body, display, eyebrow, meta, stack, strong } from './styles'

type Act = (a: TrainingAction) => Promise<boolean>
type RunSession = ActivitySession & { run: RunWorkout }

/**
 * Running on the training pages: the goal and where they are in it, the sheet
 * that sets it, a run opened, logging one, and what they've run so far.
 */

/* ── The goal, and where they are in it ─────────────────────────────────── */

export function RunningCard({ plan, act, busy, onSet }: { plan: TrainingPlan; act: Act; busy: string | null; onSet: () => void }) {
  const run = plan.run
  // No runs planned: "Your goals" on the training page offers them.
  if (!run) return null

  const st = runStatus(plan, run)
  const name = DISTANCE_COPY[run.distance].name
  if (st.finished) {
    return (
      <div data-running="finished">
        <Card padding="normal" tone="positive">
          <div style={stack('var(--space-3)')}>
            <div style={stack('var(--space-1)')}>
              <p style={eyebrow}>{R.title}</p>
              <p style={strong}>{run.done ? R.finishedTitle(name) : goalText(run)}</p>
              <p style={body}>{run.done ? R.finishedOn(dayText(run.done.on, plan.weekOf), run.done.sec ? timeText(run.done.sec) : null) : R.finishedUnlogged}</p>
            </div>
            <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
              <Button variant="secondary" size="sm" disabled={busy !== null} onClick={onSet} data-run-again>
                {R.again}
              </Button>
              <Button variant="ghost" size="sm" disabled={busy !== null} loading={busy === 'run:'} onClick={() => void act({ action: 'run', run: null })} data-run-close>
                {R.close}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  const runs = plan.sessions.filter(isRun).filter((s) => !s.skipped)
  const km = Math.round(runs.reduce((t, s) => t + s.run.km, 0) * 10) / 10
  const ongoing = isOngoing(run)
  const faster = firstFasterIn(plan, run)
  const day = st.raceOn ? dayText(st.raceOn, plan.weekOf) : null
  return (
    <div data-running={st.kind ?? 'soon'}>
      <Card padding="normal">
        <div style={stack('var(--space-4)')}>
          <div style={stack('var(--space-1)')}>
            <div className="flex flex-wrap items-center justify-between" style={{ gap: 'var(--space-2)' }}>
              <p style={eyebrow}>{st.week && !ongoing ? `${R.title}, ${R.weekOf(st.week, st.weeks).toLowerCase()}` : R.title}</p>
              {st.kind && !(ongoing && st.kind === 'build') && <Badge tone={st.kind === 'race' ? 'positive' : st.kind === 'build' || st.kind === 'run-walk' ? 'accent' : 'attention'}>{RUN_WEEK_COPY[st.kind].label}</Badge>}
            </div>
            <p style={{ ...display, fontSize: 'var(--text-title)' }}>{goalText(run)}</p>
            {day && <p style={meta}>{run.raceOn ? R.onDay(day) : R.onDayNoRace(day, name)}</p>}
          </div>
          <RunBars rows={runTotals(plan, run)} week={st.week} />
          <p style={body}>
            {st.startsOn ? R.startsOn(dayText(st.startsOn, plan.weekOf)) : ongoing && st.kind === 'build' ? R.rollsOn : st.kind ? RUN_WEEK_COPY[st.kind].line : ''}
            {runs.length > 0 && st.kind !== 'race' ? ` ${R.thisWeek(runs.length, kmText(km))}` : ''}
          </p>
          {faster !== null && (
            <p style={strong} data-run-first-faster={faster}>
              {R.firstFaster(faster)}
            </p>
          )}
          <NowBetter plan={plan} run={run} />
          <Disclosure summary={ongoing ? R.seeAhead : R.see}>
            <div style={{ ...stack('var(--space-5)'), paddingTop: 'var(--space-3)' }}>
              <WeekList plan={plan} run={run} week={st.week} />
              <Paces run={run} />
            </div>
          </Disclosure>
          <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
            <Button variant="secondary" size="sm" disabled={busy !== null} onClick={onSet} data-run-change>
              {R.change}
            </Button>
            <OwnRun act={act} busy={busy} />
          </div>
        </div>
      </Card>
    </div>
  )
}

/** What's getting better, by what they're running for: how many, how far, or how quick. An event has its own week count. */
function NowBetter({ plan, run }: { plan: TrainingPlan; run: RunPlan }) {
  if (!isOngoing(run)) return null
  const log = plan.runLog ?? []
  const month = new Date().toISOString().slice(0, 7)
  const furthest = log.length ? Math.max(...log.map((e) => e.km)) : null
  const timed = timedRuns(log)
  const last = timed?.times[timed.times.length - 1]
  const was = timed && timed.times.length > 1 ? timed.times[0] : null
  const quicker = run.aim === 'quicker' || run.aim === 'both'
  const further = run.aim === 'further' || run.aim === 'both'
  return (
    <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)' }} data-run-now={run.aim}>
      {!quicker && !further && <Figure label={R.nowMonth} value={String(log.filter((e) => e.on.startsWith(month)).length)} sub="" />}
      {further && <Figure label={R.nowLongest} value={furthest != null ? kmText(furthest) : '–'} sub={furthest == null ? R.nowNone : ''} />}
      {quicker && <Figure label={R.nowTimed(timed?.km ?? 5)} value={last ? timeText(last.sec) : '–'} sub={was ? R.nowTimedWas(timeText(was.sec)) : last ? shortDay(last.on) : R.nowTimedNone} />}
    </div>
  )
}

/** A run that wasn't on the plan, added to what they've run. */
export function OwnRun({ act, busy }: { act: Act; busy: string | null }) {
  const today = new Date().toISOString().slice(0, 10)
  const [open, setOpen] = useState(false)
  const [on, setOn] = useState(today)
  const [km, setKm] = useState('')
  const [time, setTime] = useState('')
  const k = Number(km.replace(',', '.'))
  const okKm = Number.isFinite(k) && k > 0 && k <= 100
  const sec = readTime(time)
  const okTime = time.trim() === '' || sec !== null
  return (
    <>
      <Button variant="ghost" size="sm" icon="plus" disabled={busy !== null} onClick={() => setOpen(true)} data-run-own>
        {R.ownCta}
      </Button>
      {open && (
        <Modal onClose={() => setOpen(false)} presentation="sheet" size="md" label={R.ownTitle}>
          <ModalHeader title={R.ownTitle} subtitle={R.ownBody} />
          <ModalBody>
            <div style={stack('var(--space-4)')} data-run-own-sheet>
              <Input label={R.ownWhen} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} />
              <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
                <Input label={R.logKm} inputMode="decimal" autoComplete="off" value={km} onChange={(e) => setKm(e.target.value)} />
                <Input label={R.logTime} hint={R.logTimeHint} error={okTime ? undefined : R.logTimeBad} autoComplete="off" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              variant="primary"
              fullWidth
              disabled={!okKm || !okTime || !on || busy !== null}
              loading={busy === 'log-run:'}
              onClick={async () => {
                if (!(await act({ action: 'log-run', on, km: k, sec }))) return
                setOpen(false)
                setKm('')
                setTime('')
              }}
              data-run-own-save
            >
              {R.logSave}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </>
  )
}

function WeekList({ plan, run, week }: { plan: TrainingPlan; run: RunPlan; week: number | null }) {
  const rows = runTotals(plan, run)
  return (
    <ol style={stack('var(--space-2)')} data-run-weeks>
      {rows.map((r) => {
        return (
          <li key={r.n} className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)' }} aria-current={r.n === week ? 'step' : undefined}>
            <span className="min-w-0">
              <span style={{ ...body, display: 'block', color: r.n === week ? 'var(--accent)' : 'var(--ink-1)', fontWeight: r.n === week ? 'var(--weight-strong)' : undefined }}>{R.weekRow(r.n, shortDay(r.weekOf))}</span>
              <span style={{ ...meta, display: 'block' }}>{RUN_WEEK_COPY[r.kind].label}</span>
              {/* Every run that week, not only the long one. */}
              {r.runs.map((x) => (
                <span key={x.day} style={{ ...meta, display: 'block' }} data-run-ahead={x.workout.kind}>
                  {R.aheadRun(WEEKDAY_SHORT[x.day], runTitle(x.workout), kmText(x.workout.km))}
                </span>
              ))}
            </span>
            <span style={{ ...meta, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{R.weekKm(kmText(r.planned))}</span>
          </li>
        )
      })}
    </ol>
  )
}

function Paces({ run }: { run: RunPlan }) {
  const p = runPaces(run)
  const rows = (['easy', 'steady', 'tempo', 'fast'] as const).flatMap((k) => (p[k] ? [[R.pace[k], bandText(p[k])] as const] : []))
  return (
    <section style={stack('var(--space-2)')} aria-label={R.pacesTitle} data-run-paces={p.from ?? 'feel'}>
      <p style={eyebrow}>{R.pacesTitle}</p>
      <p style={meta}>{R.pacesFrom[p.from ?? 'none']}</p>
      {rows.length > 0 && (
        <dl style={stack('var(--space-1)')}>
          {[...rows, ...(p.goal ? [[R.pace.goal, timeText(p.goal)] as const] : [])].map(([what, pace]) => (
            <div key={what} className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)' }}>
              <dt style={body}>{what}</dt>
              <dd style={{ ...body, margin: 0, color: 'var(--ink-1)', fontVariantNumeric: 'tabular-nums' }}>{R.perKm(pace)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/* ── Setting it ─────────────────────────────────────────────────────────── */

export function RunSheet({ plan, trainer, act, busy, error, onClose }: { plan: TrainingPlan; trainer: string | null; act: Act; busy: string | null; error: string | null; onClose: () => void }) {
  const gym = plan.prefs.days
  const live = plan.run && !runStatus(plan, plan.run).finished ? plan.run : null
  const [draft, setDraft] = useState<RunDraft>(() => (live ? draftFrom(live) : newRunDraft(gym)))
  const [stopping, setStopping] = useState(false)
  const ready = plannableRun(draft, live)
  const missing = runMissing(draft, live)
  const own = !live && plan.prefs.activities.some((a) => a.kind === 'run' || a.kind === 'jog')
  return (
    <Modal onClose={onClose} presentation="sheet" size="md" label={R.sheetTitle}>
      <ModalHeader eyebrow={C.eyebrow} title={R.sheetTitle} subtitle={R.sheetBody} />
      <ModalBody>
        <div style={stack('var(--space-6)')} data-run-sheet>
          <RunFields value={draft} onChange={setDraft} gym={gym} avoid={plan.prefs.avoid} minutes={plan.prefs.minutes} was={live} />
          {(own || trainer) && <p style={meta}>{[own ? R.replaces : null, trainer ? R.checked(trainer) : null].filter(Boolean).join(' ')}</p>}
          {live && (
            <section style={{ ...stack('var(--space-3)'), paddingTop: 'var(--space-5)', borderTop: '1px solid var(--edge)' }}>
              {stopping ? (
                <div role="alertdialog" aria-labelledby="run-stop-title" aria-describedby="run-stop-body" style={stack('var(--space-3)')} data-run-stopping>
                  <Note tone="attention">
                    <p id="run-stop-title" style={strong}>
                      {R.stopTitle}
                    </p>
                    <p id="run-stop-body" style={{ ...body, marginTop: 'var(--space-1)' }}>
                      {R.stopBody}
                    </p>
                  </Note>
                  <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busy === 'run:'}
                      onClick={async () => {
                        if (await act({ action: 'run', run: null })) onClose()
                      }}
                      data-run-stop-yes
                    >
                      {R.stopConfirm}
                    </Button>
                    <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => setStopping(false)}>
                      {R.stopKeep}
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setStopping(true)} data-run-stop>
                    {R.stop}
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <div style={{ ...stack('var(--space-2)'), width: '100%' }}>
          {error && (
            <Note tone="critical" live="assertive">
              {error}
            </Note>
          )}
          {missing && (
            <p style={{ ...meta, textAlign: 'center' }} data-run-missing>
              {missing}
            </p>
          )}
          <Button
            variant="primary"
            fullWidth
            disabled={!ready || busy !== null}
            loading={busy === 'run:' && !stopping}
            onClick={async () => {
              if (ready && (await act({ action: 'run', run: ready }))) onClose()
            }}
            data-run-save
          >
            {live ? R.save : R.build}
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  )
}

/* ── One run, opened ────────────────────────────────────────────────────── */

export function RunBody({ session, plan, prefs, act, busy, coaching }: { session: RunSession; plan: TrainingPlan; prefs: TrainingPrefs; act: Act; busy: string | null; coaching: boolean }) {
  const w = session.run
  const copy = RUN_KIND_COPY[w.kind]
  const run = plan.run ?? null
  const gymToday = plan.sessions.some((s) => s.type === 'strength' && s.day === session.day && !s.skipped)
  const parts = (['warmup', 'main', 'cooldown'] as const).map((part) => ({ part, steps: w.steps.filter((s) => s.part === part) })).filter((p) => p.steps.length > 0)
  const heads = { warmup: R.warmup, main: R.main, cooldown: R.cooldown }
  return (
    <div style={stack('var(--space-5)')} data-run-body={w.kind}>
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <Badge tone="accent">{INTENSITY_COPY[session.intensity]}</Badge>
        {session.easier && <Badge tone="attention">{R.easierBadge}</Badge>}
      </div>
      <p style={{ ...body, fontSize: 'var(--text-body)', color: 'var(--ink-1)' }}>{copy.line}</p>
      {w.eased && <Note tone="info">{R.eased}</Note>}
      <ol style={stack('var(--space-3)')} data-run-steps>
        {parts.map(({ part, steps }) => (
          <li key={part}>
            {parts.length > 1 && <h3 style={{ ...eyebrow, marginBottom: 'var(--space-1)' }}>{heads[part]}</h3>}
            {steps.map((s, i) => {
              const pace = run ? paceFor(s.on.effort, run) : null
              return (
                <div key={i} style={{ marginTop: i ? 'var(--space-2)' : undefined }}>
                  <p style={strong}>{stepText(s)}</p>
                  {pace && <p style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>{R.perKm(pace)}</p>}
                </div>
              )
            })}
          </li>
        ))}
      </ol>
      <RunMobility session={session} plan={plan} />
      {!session.done && gymToday && w.kind !== 'race' && <Note tone="info">{R.gymToday}</Note>}
      {!session.done && w.kind === 'long' && run && runMinutes(w, run) > 90 && <Note tone="info">{R.overNinety}</Note>}
      <RunResult key={`${session.id}-${session.done}-${w.km}`} session={session} plan={plan} act={act} busy={busy} />
      <section>
        <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{C.tips}</h3>
        <ul style={{ ...stack('var(--space-1)'), ...body, listStyle: 'disc', paddingLeft: 'var(--space-5)' }}>
          {copy.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>
      {coaching && !session.done && w.kind !== 'race' && (
        <section style={stack('var(--space-2)')} data-lighter={Boolean(session.easier)}>
          <h3 style={eyebrow}>{W.lighterTitle}</h3>
          <p style={meta}>{R.easierLine}</p>
          <div>
            <Button variant="secondary" size="sm" loading={busy === `lighter:${session.id}`} disabled={busy !== null} onClick={() => void act({ action: 'lighter', sessionId: session.id, on: !session.easier })} data-lighter-toggle>
              {session.easier ? R.easierOff : R.easierOn}
            </Button>
          </div>
        </section>
      )}
      <div style={stack('var(--space-2)')}>
        {prefs.avoid.length > 0 && <p style={meta}>{C.workingAround(areasPhrase(prefs.avoid))}</p>}
        <p style={meta}>{C.notMedical}</p>
      </div>
    </div>
  )
}

/** Running and moving better together: ten minutes of mobility once they're back. */
function RunMobility({ session, plan }: { session: RunSession; plan: TrainingPlan }) {
  const moves = runMobility(session, plan)
  if (!moves.length) return null
  return (
    <section data-run-mobility>
      <h3 style={{ ...eyebrow, marginBottom: 'var(--space-2)' }}>{C.mobilityAfter}</h3>
      <ul className="hub-list">
        {moves.map((p) => (
          <li key={p.id} className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)', padding: 'var(--space-2) 0' }}>
            <span style={{ ...body, color: 'var(--ink-1)' }}>{exerciseById(p.id)?.name ?? p.id}</span>
            <span style={{ ...meta, whiteSpace: 'nowrap' }}>{doseLine(p)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** "1:02:30", "28:30" or "45" (minutes) as seconds; null when it isn't a time. */
export function readTime(v: string): number | null {
  const t = v.trim().replace(/[.\s]+/g, ':')
  if (!t) return null
  const parts = t.split(':')
  if (parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null
  const n = parts.map(Number)
  if (n.slice(1).some((x) => x > 59)) return null
  const sec = n.length === 1 ? n[0] * 60 : n.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2]
  return sec > 0 && sec < 86_400 ? sec : null
}

/** What the run really was: the distance, and the time if they want it. Saving it ticks the run. */
function RunResult({ session, plan, act, busy }: { session: RunSession; plan: TrainingPlan; act: Act; busy: string | null }) {
  const entry = session.done ? entryFor(plan, session.id) : null
  const [km, setKm] = useState(String(entry?.km ?? session.run.km))
  const [time, setTime] = useState(entry?.sec ? timeText(entry.sec) : '')
  const k = Number(km.replace(',', '.'))
  const okKm = Number.isFinite(k) && k > 0 && k <= 100
  const sec = readTime(time)
  const okTime = time.trim() === '' || sec !== null
  const dirty = !entry || Math.abs(entry.km - k) > 0.001 || (entry.sec ?? null) !== sec
  return (
    <section style={{ ...stack('var(--space-3)'), padding: 'var(--space-4)', borderRadius: 'var(--radius-card)', background: 'var(--surface-2)' }} data-run-result={session.done ? 'done' : 'open'}>
      <div>
        <h3 style={eyebrow}>{R.logTitle}</h3>
        <p style={{ ...(entry ? body : meta), marginTop: 'var(--space-1)' }} aria-live="polite">
          {entry ? R.logged(kmText(entry.km), entry.sec ? timeText(entry.sec) : null, entry.sec ? timeText(entry.sec / entry.km) : null) : R.logLine}
        </p>
      </div>
      <div className="grid grid-cols-2" style={{ gap: 'var(--space-2)' }}>
        <Input label={R.logKm} inputMode="decimal" autoComplete="off" value={km} onChange={(e) => setKm(e.target.value)} data-run-km />
        <Input label={R.logTime} hint={R.logTimeHint} error={okTime ? undefined : R.logTimeBad} inputMode="text" autoComplete="off" placeholder="0:00" value={time} onChange={(e) => setTime(e.target.value)} data-run-time />
      </div>
      <div>
        <Button variant="secondary" size="sm" loading={busy === `run-done:${session.id}`} disabled={!okKm || !okTime || !dirty || busy !== null} onClick={() => void act({ action: 'run-done', sessionId: session.id, km: k, sec })} data-run-log>
          {R.logSave}
        </Button>
      </div>
    </section>
  )
}

/* ── What they've run so far (the progress page) ────────────────────────── */

export function RunProgress({ plan }: { plan: TrainingPlan }) {
  const log = plan.runLog ?? []
  const run = plan.run ?? null
  if (!run && log.length === 0) return null
  const month = new Date().toISOString().slice(0, 7)
  const mine = log.filter((e) => e.on.startsWith(month))
  const km = Math.round(mine.reduce((t, e) => t + e.km, 0) * 10) / 10
  const furthest = log.length ? log.reduce((a, b) => (b.km > a.km ? b : a)) : null
  const st = run ? runStatus(plan, run) : null
  const rows = run ? runTotals(plan, run) : []
  const marks = run ? runMilestones(plan, run) : []
  return (
    <div data-run-progress>
      <Card padding="normal">
        <section style={stack('var(--space-5)')} aria-label={R.progressTitle}>
          <div style={stack('var(--space-3)')}>
            <p style={eyebrow}>{R.progressTitle}</p>
            <div className="grid grid-cols-2" style={{ gap: 'var(--space-3)' }}>
              <Figure label={R.progressMonth} value={kmText(km)} sub={R.progressRuns(mine.length)} />
              <Figure label={R.progressLongest} value={furthest ? kmText(furthest.km) : '–'} sub={furthest ? shortDay(furthest.on) : R.progressEmpty} />
            </div>
          </div>
          {rows.length > 0 && <KmChart rows={rows} week={st?.week ?? null} />}
          {run && (
            <div style={stack('var(--space-2)')}>
              <p style={eyebrow}>{R.milestonesTitle}</p>
              <ol style={stack('var(--space-2)')} data-run-milestones>
                {marks.map((m) => (
                  <li key={m.id} className="flex items-center justify-between" style={{ gap: 'var(--space-2)' }} data-milestone={m.id} data-milestone-done={Boolean(m.on)}>
                    <span className="flex items-center" style={{ gap: 'var(--space-2)', ...body, color: m.on ? 'var(--ink-1)' : 'var(--ink-2)' }}>
                      <span
                        aria-hidden
                        className="inline-flex shrink-0 items-center justify-center"
                        style={{ width: 'var(--space-5)', height: 'var(--space-5)', borderRadius: 'var(--radius-pill)', background: m.on ? 'var(--tone-positive)' : 'var(--surface-3)', color: 'var(--surface-0)' }}
                      >
                        {m.on && <Icon name="check" size={12} />}
                      </span>
                      {m.kind === 'first' ? R.milestoneFirst : m.kind === 'km' ? R.milestoneKm(m.km ?? 0) : DISTANCE_COPY[run.distance].name}
                    </span>
                    {m.on && <span style={meta}>{shortDay(m.on)}</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </Card>
    </div>
  )
}

function Figure({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div>
      <p style={meta}>{label}</p>
      <p style={{ ...display, fontVariantNumeric: 'tabular-nums' }}>{value}</p>
      <p style={meta}>{sub}</p>
    </div>
  )
}

/**
 * Kilometres a week, run against planned: the plan as a pale column, what
 * they ran filling it. Tap or hover a week to read it out; the list under it
 * says every week for a screen reader.
 */
function KmChart({ rows, week }: { rows: ReturnType<typeof runTotals>; week: number | null }) {
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(1, ...rows.map((r) => Math.max(r.planned, r.done)))
  const shown = rows[at ?? Math.max(0, (week ?? 1) - 1)]
  const says = (r: (typeof rows)[number]) => `${R.weekRow(r.n, shortDay(r.weekOf))}: ${R.chartRow(kmText(r.done), kmText(r.planned))}`
  return (
    <figure style={stack('var(--space-2)')} data-run-chart>
      <figcaption style={stack('var(--space-1)')}>
        <span style={{ ...strong, fontSize: 'var(--text-body-sm)' }}>{R.progressChart}</span>
        <span className="flex flex-wrap" style={{ gap: 'var(--space-3)' }}>
          {([[R.progressDone, 1], [R.progressPlanned, 0.28]] as const).map(([name, o]) => (
            <span key={name} className="inline-flex items-center" style={{ ...meta, gap: 'var(--space-1)' }}>
              <span aria-hidden style={{ width: 'var(--space-3)', height: 'var(--space-3)', borderRadius: 2, background: 'var(--accent)', opacity: o }} />
              {name}
            </span>
          ))}
        </span>
      </figcaption>
      <div aria-hidden className="flex items-end" style={{ gap: 2, height: 'calc(var(--space-8) * 3)', borderBottom: '1px solid var(--edge)' }} onPointerLeave={() => setAt(null)}>
        {rows.map((r, i) => (
          <span key={r.n} className="relative flex h-full items-end" style={{ flex: 1, minWidth: 0 }} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <span className="absolute bottom-0" style={{ insetInline: 0, height: `${(r.planned / top) * 100}%`, borderRadius: '4px 4px 0 0', background: 'var(--accent)', opacity: r === shown ? 0.42 : 0.28 }} />
            {r.done > 0 && <span className="absolute bottom-0" style={{ insetInline: 0, height: `${(r.done / top) * 100}%`, borderRadius: '4px 4px 0 0', background: 'var(--accent)' }} />}
          </span>
        ))}
      </div>
      <p aria-hidden style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>
        {says(shown)}
      </p>
      <ul className="sr-only">
        {rows.map((r) => (
          <li key={r.n}>{says(r)}</li>
        ))}
      </ul>
    </figure>
  )
}

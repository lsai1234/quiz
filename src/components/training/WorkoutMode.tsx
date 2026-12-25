'use client'

import { CooldownBlock } from './ProgrammeBits'
import { TellTrainer } from './TellTrainer'
import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, Disclosure, Input, Note, Tick } from '@/components/system'
import { WarmupArt } from './WarmupArt'
import { ExercisePicker } from './ExercisePicker'
import { Icon } from '@/components/ui/Icon'
import { ChargeRing } from '@/components/hub/ChargeRing'
import { COACHING_COPY as W } from '@/lib/training/coaching-copy'
import { TRAINING_COPY as C, WARMUP_DOSE } from '@/lib/training/copy'
import { exerciseById, exerciseOf } from '@/lib/training/library'
import { bestBefore, isPersonalBest, lastTime, nextStep, todays } from '@/lib/training/progress'
import { lastFelt } from '@/lib/training/edit'
import { useBackStep } from '@/hooks/useBackStep'
import type { TrainingAction } from '@/lib/training/state'
import type { Felt, PlannedExercise, StrengthSession, TrainingPlan } from '@/lib/training/types'
import { nameOf, sessionTitle } from '@/lib/training/view'
import type { PublicTrainer } from '@/lib/trainer/types'
import { body, meta, stack, strong, title } from './styles'

/**
 * Workout mode: one exercise at a time, full screen, with every set in a
 * table: what they did last time, and the weight and reps typed in for this
 * one. One big button does the set and starts the rest; the rest counts down
 * in the dock, so a set can be put right while it runs. After the last set,
 * one tap for how it felt, then the next exercise.
 *
 * It's theirs to run: add a set, swap it, skip it, leave it for later, note
 * something for next time, or finish early. The screen stays awake, and every
 * set is queued on the phone when there's no signal (`send`).
 */
type Phase = 'warmup' | 'set' | 'rest' | 'felt' | 'done'
type Entry = { kg: string; reps: string }

const numberOf = (v: string): number | null => {
  const n = Number(v.trim().replace(',', '.'))
  return v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null
}
const clockOf = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
const MOST_SETS = 8

export function WorkoutMode({
  plan,
  session,
  trainer,
  tips,
  videos,
  offline,
  send,
  act,
  busy,
  onClose,
  programmes = false,
  waitingFeedback = [],
}: {
  plan: TrainingPlan
  session: StrengthSession
  trainer: PublicTrainer | null
  /** The trainer's tip on each exercise, by id. */
  tips: Record<string, string>
  /** Uploaded videos by exercise id, played as a silent loop. */
  videos: Record<string, string>
  offline: boolean
  send: (a: TrainingAction) => void
  /** For a swap, which needs an answer before it shows. */
  act: (a: TrainingAction) => Promise<boolean>
  busy: string | null
  onClose: () => void
  /** Programmes and goals are on: the cool-down after the last set. */
  programmes?: boolean
  /** Feedback with the trainer, as `sessionId:exerciseId`. */
  waitingFeedback?: string[]
}) {
  const today = new Date().toISOString().slice(0, 10)
  const planned = useMemo(() => new Map(session.exercises.filter((p) => exerciseOf(p)).map((p) => [p.id, p])), [session.exercises])

  // Their order for today, kept here so "do it later" works with no signal.
  const [order, setOrder] = useState<string[]>(() => [...planned.keys()])
  const [at, setAt] = useState<string>(() => (session.exercises.find((p) => planned.has(p.id) && p.doneSets < p.sets) ?? session.exercises[0])?.id ?? '')
  // Sets done today, by exercise: ticked here first, then sent.
  const [ticked, setTicked] = useState<Record<string, number[]>>(() => Object.fromEntries([...planned.values()].map((p) => [p.id, Array.from({ length: p.doneSets }, (_, k) => k + 1)])))
  const [typed, setTyped] = useState<Record<string, Entry>>({})
  const [moreSets, setMoreSets] = useState<Record<string, number>>({})
  const [phase, setPhase] = useState<Phase>(() => (session.warmup.length && session.exercises.every((p) => p.doneSets === 0) ? 'warmup' : planned.size ? 'set' : 'done'))
  const [restUntil, setRestUntil] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [showTip, setShowTip] = useState(false)
  const [picking, setPicking] = useState(false)
  const [noting, setNoting] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>(() => plan.notes ?? {})
  const [setsLogged, setSetsLogged] = useState(0)
  const [bests, setBests] = useState<{ name: string; line: string }[]>([])
  // The first session they ever log: the trainer's note after the first exercise.
  const firstEver = useMemo(() => !Object.values(plan.log ?? {}).some((entries) => entries.some((e) => e.on < today)) && !plan.history.some((h) => h.done > 0), [plan, today])

  // A swap: the new one takes the old one's place.
  useEffect(() => {
    const ids = [...planned.keys()]
    const fresh = ids.filter((id) => !order.includes(id))
    if (!fresh.length && order.every((id) => planned.has(id))) return
    const next = [...order.map((id) => (planned.has(id) ? id : fresh.shift())), ...fresh].filter((id): id is string => Boolean(id))
    if (!planned.has(at)) setAt(next[Math.max(0, order.indexOf(at))] ?? next[0] ?? '')
    setOrder(next)
  }, [planned, order, at])

  const i = Math.max(0, order.indexOf(at))
  const p = planned.get(at)
  const ex = p ? exerciseOf(p) : undefined
  const seconds = ex?.unit === 'seconds'
  const last = p ? lastTime(plan, p.id, today) : null
  const step = p ? nextStep(p, last, lastFelt(plan, p.id, today)) : null

  // The page behind stays put while the workout is up.
  useEffect(() => {
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = was
    }
  }, [])

  useBackStep(true, onClose)

  // Keep the screen on while they train.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => void lock?.release().catch(() => {})
  }, [])

  // The rest, counting down in the dock.
  useEffect(() => {
    if (restUntil === null) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [restUntil])
  const restLeft = restUntil === null ? 0 : Math.max(0, Math.ceil((restUntil - now) / 1000))
  useEffect(() => {
    if (phase === 'rest' && restUntil !== null && restLeft === 0) {
      navigator.vibrate?.([180, 80, 180])
      setRestUntil(null)
      setPhase('set')
    }
  }, [phase, restUntil, restLeft])

  if (!p || !ex) return null
  const name = trainer?.name ?? null
  const setsOf = (q: PlannedExercise) => Math.max(q.sets, moreSets[q.id] ?? 0, ...(ticked[q.id] ?? []))
  const sets = setsOf(p)
  const done = ticked[p.id] ?? []
  /** The set they're on: the first one not done. */
  const setN = Array.from({ length: sets }, (_, k) => k + 1).find((n) => !done.includes(n)) ?? null
  const tickedAny = Object.values(ticked).some((xs) => xs.length > 0)

  /** What a set starts out saying: what they've typed, did, or put on the set before; then the next step from last time. */
  const entry = (n: number): Entry => {
    const own = typed[`${p.id}:${n}`]
    if (own) return own
    const did = todays(plan, p.id, today)?.sets?.[n - 1]
    if (did && done.includes(n)) return { kg: did.weightKg != null ? String(did.weightKg) : '', reps: did.reps != null ? String(did.reps) : '' }
    const before = n > 1 ? entry(n - 1) : null
    const kg = before?.kg ?? (step?.kind === 'weight' ? String(step.kg) : last?.weightKg ? String(last.weightKg) : '')
    const reps = step?.kind === 'reps' ? step.reps : step?.kind === 'seconds' ? step.seconds : p.high
    return { kg, reps: String(reps) }
  }
  const type = (n: number, patch: Partial<Entry>) => setTyped((t) => ({ ...t, [`${p.id}:${n}`]: { ...entry(n), ...patch } }))
  const log = (n: number) => {
    const e = entry(n)
    send({ action: 'log-set', sessionId: session.id, exerciseId: p.id, set: n, weightKg: seconds ? null : numberOf(e.kg) || null, reps: numberOf(e.reps) })
  }

  const go = (id: string) => {
    setAt(id)
    setShowTip(false)
    setNoting(null)
    setRestUntil(null)
    setPhase('set')
  }
  const finish = (early: boolean) => {
    send({ action: 'done', sessionId: session.id, done: true, ...(early ? { early: true } : {}) })
    setRestUntil(null)
    setPhase('done')
  }
  /** On to the next one with sets to do; after the last, that's the session. */
  const onwards = (list = order, from = i, all = ticked) => {
    const next = list.slice(from + 1).find((id) => (all[id] ?? []).length < setsOf(planned.get(id)!))
    if (next) return go(next)
    if (Object.values(all).every((xs) => xs.length === 0)) return onClose()
    finish(list.some((id) => (all[id] ?? []).length < setsOf(planned.get(id)!)))
  }

  function doneSet(n: number) {
    if (!p || !ex) return
    // Every set goes with what was lifted, so leaving part-way loses nothing.
    log(n)
    setTyped((t) => ({ ...t, [`${p.id}:${n}`]: entry(n) }))
    setSetsLogged((x) => x + 1)
    const all = [...done, n].sort((a, b) => a - b)
    setTicked((t) => ({ ...t, [p.id]: all }))
    if (all.length < sets) {
      if (p.restSec === 0) return
      setNow(Date.now())
      setRestTotal(p.restSec)
      setRestUntil(Date.now() + p.restSec * 1000)
      setPhase('rest')
      return
    }
    // The last set: a best, if it was one, and how it felt.
    const did = all.map((k) => ({ kg: seconds ? 0 : (numberOf(entry(k).kg) ?? 0), reps: numberOf(entry(k).reps) ?? 0 }))
    const b = did.reduce((x, y) => (y.kg > x.kg || (y.kg === x.kg && y.reps > x.reps) ? y : x))
    if (isPersonalBest({ weightKg: b.kg || null, reps: b.reps }, bestBefore(plan, p.id, today))) {
      setBests((xs) => [...xs.filter((x) => x.name !== ex.name), { name: ex.name, line: seconds ? W.targetSeconds(b.reps) : b.kg ? W.targetWeight(b.kg, b.reps) : W.targetReps(b.reps, b.reps) }])
    }
    setRestUntil(null)
    setPhase('felt')
  }
  function undoSet(n: number) {
    if (!p) return
    const left = done.filter((k) => k !== n)
    setTicked((t) => ({ ...t, [p.id]: left }))
    send({ action: 'sets', sessionId: session.id, exerciseId: p.id, doneSets: left.length })
  }
  function addSet() {
    if (!p || sets >= MOST_SETS) return
    setMoreSets((m) => ({ ...m, [p.id]: sets + 1 }))
    send({ action: 'dose', sessionId: session.id, exerciseId: p.id, sets: sets + 1 })
    if (phase === 'felt') setPhase('set')
  }
  function felt(f: Felt) {
    if (!p) return
    send({ action: 'felt', exerciseId: p.id, felt: f })
    onwards()
  }
  function later() {
    if (!p) return
    const next = [...order.filter((id) => id !== p.id), p.id]
    setOrder(next)
    send({ action: 'reorder', sessionId: session.id, order: next })
    onwards(next, i - 1)
  }
  function saveNote() {
    if (!p || noting === null) return
    send({ action: 'note', exerciseId: p.id, text: noting })
    setNotes((n) => ({ ...n, [p.id]: noting.trim() }))
    setNoting(null)
  }

  const video = videos[p.id] ?? null
  const working = phase === 'set' || phase === 'rest'
  const lastSet = (n: number): string => {
    if (!last) return '–'
    const s = last.sets ? last.sets[n - 1] : { weightKg: last.weightKg, reps: last.reps }
    if (!s || (s.weightKg === null && s.reps === null)) return '–'
    return seconds ? `${s.reps} s` : s.weightKg ? `${s.weightKg} × ${s.reps ?? '–'}` : String(s.reps ?? '–')
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`${W.start}: ${sessionTitle(session)}`} data-workout data-workout-phase={phase} className="my-hub hub-workout">
      <header className="hub-workout-top">
        <div className="mx-auto w-full max-w-lg flex items-center justify-between" style={{ gap: 'var(--space-3)' }}>
          <Button variant="ghost" size="sm" icon="x" aria-label={W.leave} onClick={onClose} data-workout-close />
          <p style={{ ...strong, fontSize: 'var(--text-body-sm)', flex: 1 }} data-workout-place>
            {phase === 'warmup' || phase === 'done' ? sessionTitle(session) : W.place(i + 1, order.length)}
          </p>
          {phase !== 'done' && phase !== 'warmup' && (
            <Button variant="ghost" size="sm" onClick={() => (tickedAny ? finish(true) : onClose())} data-workout-early>
              {W.finishEarly}
            </Button>
          )}
        </div>
      </header>

      <div className="hub-workout-body">
        <div className="mx-auto w-full max-w-lg flex flex-col" style={{ gap: 'var(--space-5)' }}>
          {offline && (
            <Note tone="attention" live="polite">
              {W.offline}
            </Note>
          )}

          {phase === 'warmup' && (
            <section className="hub-rise" style={stack('var(--space-4)')} data-workout-warmup>
              <h2 className="hub-day">{W.warmupTitle}</h2>
              <p style={{ ...body, fontSize: 'var(--text-body)' }}>{W.warmupLine}</p>
              <ol className="hub-list">
                {session.warmup.map((id) => (
                  <li key={id} className="flex items-center" style={{ gap: 'var(--space-4)', padding: 'var(--space-3) 0' }} data-warmup-move={id}>
                    <WarmupArt id={id} />
                    <span className="min-w-0">
                      <span style={{ ...strong, display: 'block' }}>{exerciseById(id)?.name ?? id}</span>
                      <span style={{ ...body, display: 'block' }}>{[WARMUP_DOSE[id], exerciseById(id)?.cues[0]].filter(Boolean).join('. ')}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {picking && (
            <section style={stack('var(--space-4)')} data-workout-swap>
              <div className="flex items-center justify-between" style={{ gap: 'var(--space-3)' }}>
                <h2 style={title}>{C.swapTitle(ex.name)}</h2>
                <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setPicking(false)}>
                  {W.keepIt}
                </Button>
              </div>
              <ExercisePicker plan={plan} session={session} from={p.id} act={act} busy={busy} onDone={() => setPicking(false)} />
            </section>
          )}

          {!picking && (working || phase === 'felt') && (
            <section key={`exercise-${p.id}`} className="hub-rise" style={stack('var(--space-4)')} data-workout-exercise={p.id}>
              {video && <video src={video} muted loop playsInline autoPlay aria-label={ex.name} style={{ width: '100%', borderRadius: 'var(--radius-card)', background: 'var(--surface-1)' }} />}
              <div>
                <h2 className="hub-day">{ex.name}</h2>
                <p style={{ ...body, marginTop: 'var(--space-2)' }} data-workout-target>
                  {[setN ? W.setOf(setN, sets) : W.setsDone(sets), seconds ? W.rangeSeconds(p.low, p.high) : W.targetReps(p.low, p.high), ex.cues[0]].filter(Boolean).join('. ').replace(/\.*$/, '.')}
                </p>
                {notes[p.id] && noting === null && (
                  <p style={{ ...body, color: 'var(--ink-1)', marginTop: 'var(--space-1)' }} data-workout-note>
                    {W.yourNote(notes[p.id])}
                  </p>
                )}
              </div>

              <div role="table" aria-label={W.setsLabel(ex.name)} className="hub-sets" data-seconds={seconds || undefined}>
                <div role="row" className="hub-sets-row" style={meta}>
                  <span role="columnheader">{W.colSet}</span>
                  <span role="columnheader">{W.colLast}</span>
                  {!seconds && <span role="columnheader">{W.colKg}</span>}
                  <span role="columnheader">{seconds ? W.seconds : W.reps}</span>
                  <span role="columnheader">
                    <span className="sr-only">{W.done}</span>
                  </span>
                </div>
                {Array.from({ length: sets }, (_, k) => {
                  const n = k + 1
                  const e = entry(n)
                  const on = done.includes(n)
                  return (
                    <div role="row" key={n} className="hub-sets-row" data-workout-set={n} data-now={n === setN || undefined} data-done={on}>
                      <span role="cell" className="hub-name">
                        {n}
                      </span>
                      <span role="cell" style={meta}>
                        {lastSet(n)}
                      </span>
                      {!seconds && (
                        <span role="cell">
                          <Input label={W.kgFor(n)} compact className="w-full" inputMode="decimal" autoComplete="off" value={e.kg} onFocus={(x) => x.target.select()} onChange={(x) => type(n, { kg: x.target.value })} onBlur={() => on && typed[`${p.id}:${n}`] && log(n)} data-kg={n} />
                        </span>
                      )}
                      <span role="cell">
                        <Input label={seconds ? W.secondsFor(n) : W.repsFor(n)} compact className="w-full" inputMode="numeric" autoComplete="off" value={e.reps} onFocus={(x) => x.target.select()} onChange={(x) => type(n, { reps: x.target.value })} onBlur={() => on && typed[`${p.id}:${n}`] && log(n)} data-reps={n} />
                      </span>
                      <span role="cell">
                        <Tick done={on} name={W.tick(n)} onClick={() => (on ? undoSet(n) : doneSet(n))} />
                      </span>
                    </div>
                  )
                })}
              </div>
              {sets < MOST_SETS && (
                <div>
                  <Button variant="ghost" size="sm" icon="plus" onClick={addSet} data-add-set>
                    {W.addSet}
                  </Button>
                </div>
              )}

              {phase !== 'felt' && (
                <>
                  <div className="grid grid-cols-4" style={{ gap: 'var(--space-1)' }} data-workout-tools>
                    <Button variant="ghost" size="sm" disabled={offline} onClick={() => setPicking(true)} data-workout-swap-open>
                      {C.swap}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => onwards()} data-workout-skip-exercise>
                      {W.skip}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={i === order.length - 1} onClick={later} data-workout-later>
                      {W.later}
                    </Button>
                    <Button variant="ghost" size="sm" aria-expanded={noting !== null} onClick={() => setNoting(noting === null ? (notes[p.id] ?? '') : null)} data-workout-note-open>
                      {W.note}
                    </Button>
                  </div>
                  {noting !== null && (
                    <div className="flex items-end" style={{ gap: 'var(--space-2)' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Input label={W.noteLabel} hint={W.noteHint} maxLength={200} autoComplete="off" value={noting} onChange={(x) => setNoting(x.target.value)} />
                      </div>
                      <Button variant="secondary" onClick={saveNote} data-workout-note-save>
                        {W.noteSave}
                      </Button>
                    </div>
                  )}
                  {ex.steps.length > 0 && (
                    <Disclosure summary={W.howTo}>
                      <ol style={{ ...stack('var(--space-2)'), ...body, listStyle: 'decimal', paddingLeft: 'var(--space-5)' }}>
                        {ex.steps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ol>
                    </Disclosure>
                  )}
                  {name && tips[p.id] && (
                    <div>
                      <Button variant="ghost" size="sm" icon="chat" onClick={() => setShowTip((v) => !v)} aria-expanded={showTip} data-workout-tip-toggle>
                        {W.tipFrom(name)}
                      </Button>
                      {showTip && (
                        <p style={{ ...body, marginTop: 'var(--space-2)' }} data-workout-tip>
                          {tips[p.id]}
                        </p>
                      )}
                    </div>
                  )}
                  {/* Not liking it: tell the trainer, without leaving the workout. */}
                  {trainer && (
                    <TellTrainer key={p.id} trainer={trainer} target={{ kind: 'exercise', sessionId: session.id, exerciseId: p.id }} about={ex.name} waiting={waitingFeedback.includes(`${session.id}:${p.id}`)} onSent={() => {}} compact />
                  )}
                </>
              )}
            </section>
          )}

          {phase === 'felt' && !picking && (
            <section key={`felt-${p.id}`} className="hub-rise" style={stack('var(--space-2)')} data-workout-felt>
              <h3 style={{ ...title, fontSize: 'var(--text-display)' }}>{W.feltTitle}</h3>
              <p style={{ ...meta, fontSize: 'var(--text-body-sm)' }}>{W.feltHint}</p>
              {firstEver && i === 0 && name && <Note tone="accent">{W.firstNote(name)}</Note>}
              {order[i + 1] && <p style={meta}>{W.next(nameOf(plan, order[i + 1]))}</p>}
            </section>
          )}

          {phase === 'done' && (
            <section className="hub-rise" style={stack('var(--space-5)')} data-workout-finished>
              <div className="flex flex-col items-center text-center" style={{ gap: 'var(--space-4)', paddingTop: 'var(--space-5)' }}>
                <FinishRing done={order.filter((id) => (ticked[id] ?? []).length > 0).length} parts={order.length} label={W.finishTitle} />
                <h2 className="hub-day">{W.finishTitle}</h2>
                <p style={{ ...body, fontSize: 'var(--text-body)' }}>{W.finishBody(setsLogged)}</p>
              </div>
              {firstEver ? (
                <Note tone="positive">{W.bestFirst}</Note>
              ) : (
                bests.length > 0 && (
                  <ul className="flex flex-col items-center" style={{ gap: 'var(--space-2)' }} data-workout-bests>
                    {bests.map((b) => (
                      <li key={b.name} className="hub-best">
                        <Badge tone="positive" dot>
                          {W.best(b.name, b.line)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )
              )}
              {programmes && <CooldownBlock session={session} prefs={plan.prefs} />}
            </section>
          )}
        </div>
      </div>

      {/* The one thing to press, docked where the thumb is. */}
      {!picking && (
        <footer className="hub-workout-dock">
          <div className="mx-auto w-full max-w-lg" style={stack('var(--space-2)')}>
            {phase === 'warmup' && (
              <Button variant="primary" size="lg" fullWidth onClick={() => setPhase('set')} data-workout-warmup-done>
                {W.warmupDone}
              </Button>
            )}
            {phase === 'set' &&
              (setN ? (
                <Button variant="primary" size="lg" fullWidth onClick={() => doneSet(setN)} data-workout-done>
                  {done.length + 1 < sets && p.restSec > 0 ? W.doneRest(clockOf(p.restSec)) : W.done}
                </Button>
              ) : (
                <Button variant="primary" size="lg" fullWidth onClick={() => onwards()} data-workout-next>
                  {W.nextExercise}
                </Button>
              ))}
            {phase === 'rest' && (
              <div className="flex items-center justify-between" style={{ gap: 'var(--space-3)' }} data-workout-rest>
                <div className="min-w-0" style={{ flex: 1 }}>
                  <p role="timer" aria-live="off" className="hub-figure" style={{ color: 'var(--ink-1)', fontSize: 'var(--text-display)', fontVariantNumeric: 'tabular-nums' }} data-workout-rest-clock>
                    <span className="sr-only">{W.restTitle} </span>
                    {clockOf(restLeft)}
                  </p>
                  <span aria-hidden className="hub-rest-bar">
                    <span style={{ transform: `scaleX(${restTotal > 0 ? restLeft / restTotal : 0})` }} />
                  </span>
                </div>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    setRestUntil(null)
                    setPhase('set')
                  }}
                  data-workout-skip
                >
                  {W.restSkip}
                </Button>
              </div>
            )}
            {phase === 'felt' && (
              <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)' }}>
                {(['easy', 'right', 'hard'] as Felt[]).map((f) => (
                  <Button key={f} variant="secondary" size="lg" onClick={() => felt(f)} data-felt={f}>
                    {W.felt[f]}
                  </Button>
                ))}
              </div>
            )}
            {phase === 'done' && (
              <Button variant="primary" size="lg" fullWidth onClick={onClose} data-workout-finish>
                {W.finish}
              </Button>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}

/** The session, finished: a ring with a part for each exercise, lit one after another, then the sparks. */
function FinishRing({ done, parts, label }: { done: number; parts: number; label: string }) {
  const [lit, setLit] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(() => setLit(done), 200)
    return () => window.clearTimeout(t)
  }, [done])
  return (
    <ChargeRing done={lit} total={parts} size={148} stroke={12} label={label}>
      <span className="hub-finish-mark" data-on={lit >= done}>
        <Icon name="check" size={56} />
      </span>
    </ChargeRing>
  )
}

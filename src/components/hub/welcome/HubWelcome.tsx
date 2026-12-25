'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Button, Card, ChargeCell, Note, buttonSurface } from '@/components/system'
import { Icon, type IconName } from '@/components/ui/Icon'
import { HubShell } from '@/components/hub/HubShell'
import { HubSignedOut } from '@/components/hub/HubSignedOut'
import { HubSkeleton } from '@/components/hub/HubSkeleton'
import { welcomeLine } from '@/components/hub/home/MemberHome'
import { DayFields, dayValue, saveDay, type DayValue } from '@/components/hub/home/DayFields'
import { Rise, body, col, meta, strong, titleStyle } from '@/components/hub/home/ui'
import { RealBadge, TrainerAvatar, TrainerIntro } from '@/components/hub/trainer/TrainerBits'
import { Readiness } from '@/components/training/Readiness'
import { BackStep } from '@/hooks/useBackStep'
import { Setup } from '@/components/training/Setup'
import { useHubStore } from '@/lib/hub-store'
import type { HubHome } from '@/lib/hub/home-types'
import { arrivalFrom, welcomeSteps, type WelcomeArrival, type WelcomeStep } from '@/lib/hub/welcome'
import { DayStrip } from './DayStrip'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import { FEEDBACK_COPY } from '@/lib/trainer/feedback-copy'
import { TRAINING_COPY as T } from '@/lib/training/copy'
import type { PrefsDraft } from '@/lib/training/prefs'
import type { TrainingAction, TrainingState } from '@/lib/training/state'
import type { Weekday } from '@/lib/training/types'

/**
 * "Set up your hub" (`/myhub/welcome`): the first time in the hub, as its own
 * experience rather than a page of cards. It is the CHRGD cell charging: the
 * first screen shows the cell empty, one bar per step; each step pours charge
 * into its bar (the cell rides along at the top); and the last screen fills the
 * final bar, turns the cell into the mark and strikes the bolt. One thing per
 * screen, and every step one they can come back to:
 *
 *   hello → their day → the readiness questions → their week → meet the
 *   trainer → where everything lives
 *
 * Each step is there only when it's theirs (`welcomeSteps`). Each saves
 * through the route the hub already uses for it (the day, training), so
 * nothing here is a second way of storing anything. "Do this later" leaves
 * at any point; the hub's home offers the rest until it's done.
 */
export function HubWelcome() {
  const session = useHubStore((s) => s.session)
  const hydrated = useHubStore((s) => s.hydrated)
  const hydrate = useHubStore((s) => s.hydrate)
  const logout = useHubStore((s) => s.logout)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <HubShell>
        <HubSkeleton />
      </HubShell>
    )
  }
  if (!session) return <HubSignedOut />
  return (
    <HubShell onSignOut={logout}>
      <Flow name={session.name ? session.name.trim().split(/\s+/)[0] : null} />
    </HubShell>
  )
}

function Flow({ name }: { name: string | null }) {
  const [home, setHome] = useState<HubHome | null>(null)
  const [training, setTraining] = useState<TrainingState | null>(null)
  const [steps, setSteps] = useState<WelcomeStep[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [arrival, setArrival] = useState<WelcomeArrival>(null)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const h = (await fetch('/api/hub/home').then((r) => (r.ok ? r.json() : Promise.reject(new Error())))) as HubHome
      const t = h.services.training ? ((await fetch('/api/hub/training').then((r) => (r.ok ? r.json() : null))) as TrainingState | null) : null
      setHome(h)
      setTraining(t)
      setSteps(
        welcomeSteps({
          open: h.access.state === 'subscriber' || h.access.state === 'member',
          guide: Boolean(h.guide),
          training: t ? { allowed: t.access.allowed, ready: Boolean(t.readiness), hasPlan: Boolean(t.plan) } : null,
          trainer: Boolean(h.trainer),
        }),
      )
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    setArrival(arrivalFrom(new URLSearchParams(window.location.search).get('from')))
    void load()
  }, [load])

  // Nothing to set up: straight to the hub, with the arrival's own welcome.
  useEffect(() => {
    if (steps && steps.length === 0) window.location.replace(arrival === 'joined' ? '/myhub?joined=1' : arrival ? '/myhub?welcome=1' : '/myhub')
  }, [steps, arrival])

  if (failed) {
    return (
      <Card padding="roomy">
        <p style={body}>{C.loadFailed}</p>
        <div style={{ marginTop: 'var(--space-4)' }}>
          <Button variant="secondary" onClick={() => void load()}>
            {C.retry}
          </Button>
        </div>
      </Card>
    )
  }
  if (!home || !steps || steps.length === 0) return <HubSkeleton />
  return <Steps home={home} training={training} setTraining={setTraining} steps={steps} name={home.firstName ?? name} arrival={arrival} />
}

/* ── The steps ──────────────────────────────────────────────────────────── */

function Steps({
  home,
  training,
  setTraining,
  steps,
  name,
  arrival,
}: {
  home: HubHome
  training: TrainingState | null
  setTraining: (t: TrainingState) => void
  steps: WelcomeStep[]
  name: string | null
  arrival: WelcomeArrival
}) {
  const [at, setAt] = useState(0)
  const [dir, setDir] = useState<'on' | 'back'>('on')
  const step = steps[at]
  // The steps between hello and done: what the charge counts.
  const middle: WelcomeStep[] = steps.filter((s) => s !== 'hello' && s !== 'done')
  const n = middle.indexOf(step) + 1

  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    // A new screen: to the top, and the reader to its heading. Not on arrival.
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo({ top: 0 })
    heading.current?.focus()
  }, [at])

  const go = (to: number) => {
    setDir(to < at ? 'back' : 'on')
    setAt(Math.max(0, Math.min(steps.length - 1, to)))
  }
  const next = () => go(at + 1)
  const back = () => go(at - 1)
  /** Past every training step: "skip training for now". */
  const pastTraining = () => {
    const after = steps.findIndex((s, i) => i > at && s !== 'ready' && s !== 'setup')
    go(after < 0 ? steps.length - 1 : after)
  }

  // What got done here, for the last screen.
  const [did, setDid] = useState<{ day: boolean; plan: boolean }>({ day: false, plan: false })
  const [day, setDay] = useState<DayValue | null>(home.guide ? dayValue(home.guide.day) : null)

  // Training, through the hub's own route; the whole state comes back.
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const act = async (a: TrainingAction): Promise<boolean> => {
    setBusy(a.action)
    setError(null)
    try {
      const res = await fetch('/api/hub/training', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })
      if (!res.ok) throw new Error()
      setTraining((await res.json()) as TrainingState)
      return true
    } catch {
      setError(T.error)
      return false
    } finally {
      setBusy(null)
    }
  }

  const trainerName = home.trainer?.name ?? null
  const later = buttonSurface('ghost', 'sm')

  const stepName = (s: WelcomeStep) => (s === 'day' ? C.stepDay : s === 'ready' ? C.stepReady : s === 'setup' ? C.stepSetup : C.stepTrainer)

  return (
    <div className="mx-auto w-full max-w-xl" style={col('var(--stack)')} data-welcome-flow data-welcome-step={step}>
      {step !== 'hello' && step !== 'done' && (
        // The cell rides along: a bar per step, the one in hand pouring.
        <div className="welcome-rail flex items-center" style={{ gap: 'var(--space-3)' }} data-welcome-rail>
          <ChargeCell size="sm" total={middle.length} lit={n - 1} pouring label={C.progressLabel} valueText={C.stepValue(n, middle.length, stepName(step))} />
          <div className="min-w-0" style={{ flex: 1 }}>
            <p style={{ ...meta, fontVariantNumeric: 'tabular-nums' }}>{C.stepOf(n, middle.length)}</p>
            <p style={{ ...strong, fontFamily: 'var(--font-display)' }}>{stepName(step)}</p>
          </div>
          <Link href="/myhub" className={later.className} style={later.style} data-welcome-later>
            {C.later}
          </Link>
        </div>
      )}

      {/* The phone's back button goes back a step, as far as the first. */}
      {Array.from({ length: at }, (_, k) => (
        <BackStep key={k} onBack={() => go(k)} />
      ))}

      {/* Keyed on the step, so each screen arrives on the spring (and holds still under reduced motion). */}
      <div key={step} className="welcome-screen" data-welcome-dir={dir} style={col('var(--space-5)')}>
        {step === 'hello' && (
          <Hello home={home} name={name} arrival={arrival} middle={middle} trainerName={trainerName} heading={heading} onStart={next} />
        )}

        {step === 'day' && day && (
          <DayStep
            heading={heading}
            assumed={Boolean(home.guide?.day.assumed)}
            value={day}
            onChange={setDay}
            onBack={back}
            onSaved={() => {
              setDid((d) => ({ ...d, day: true }))
              next()
            }}
            onKeep={next}
          />
        )}

        {step === 'ready' && (
          <>
            <StepHead heading={heading} title={T.readyTitle} text={T.readyBody} />
            <Readiness
              bare
              busy={busy === 'ready'}
              onCleared={() => void act({ action: 'ready' }).then((ok) => ok && next())}
              onWait={{ label: C.readyWait, line: C.readyWaitLine, go: pastTraining }}
            />
            <BackRow onBack={back} />
          </>
        )}

        {step === 'setup' && training?.draft && (
          <>
            <StepHead heading={heading} title={T.setupTitle} text={training.draftKnown || did.day ? T.setupBody : T.setupBodyFresh} />
            <Setup
              bare
              draft={withDay(training.draft, did.day ? day : null)}
              draftRun={training.draftRun}
              onDraft={(prefs, run) => void fetch('/api/hub/training', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'draft', prefs, run }) }).catch(() => null)}
              busy={busy === 'build'}
              error={error}
              onBuild={(prefs, run) =>
                void act({ action: 'build', prefs, run }).then((ok) => {
                  if (!ok) return
                  setDid((d) => ({ ...d, plan: true }))
                  next()
                })
              }
            />
            <BackRow onBack={back} />
          </>
        )}
        {step === 'setup' && !training?.draft && (
          // The plan was built elsewhere in the meantime: nothing left to set.
          <>
            <StepHead heading={heading} title={C.setupBuilt} text={null} />
            <NavRow onBack={back} onNext={next} />
          </>
        )}

        {step === 'trainer' && home.trainer && (
          <TrainerStep heading={heading} home={home.trainer} trainer={training?.trainer ?? null} checking={did.plan && Boolean(training?.trainer?.checksPlans)} onBack={back} onNext={next} />
        )}

        {step === 'done' && <Done heading={heading} count={middle.length} trainerName={trainerName} training={Boolean(training?.plan)} guide={Boolean(home.guide)} />}
      </div>
    </div>
  )
}

/** Their day's training days and time, carried into their week when they set them a step ago. */
function withDay(draft: PrefsDraft, day: DayValue | null): PrefsDraft {
  if (!day) return draft
  return { ...draft, ...(day.weekdays.length ? { days: day.weekdays as Weekday[] } : {}), trainAt: day.trainAt ?? draft.trainAt }
}


/* ── Pieces ─────────────────────────────────────────────────────────────── */

const heroTitle: CSSProperties = { ...titleStyle, fontSize: 'var(--text-hero)', letterSpacing: 'var(--tracking-display)', lineHeight: 'var(--leading-tight)', outline: 'none' }
const stepTitle: CSSProperties = { ...titleStyle, fontSize: 'var(--text-display)', outline: 'none' }

function StepHead({ heading, title, text }: { heading: RefObject<HTMLHeadingElement | null>; title: string; text: string | null }) {
  return (
    <Rise i={0}>
      <header>
        <h1 ref={heading} tabIndex={-1} style={stepTitle} data-welcome-title>
          {title}
        </h1>
        {text && <p style={{ ...body, marginTop: 'var(--space-2)' }}>{text}</p>}
      </header>
    </Rise>
  )
}

function BackRow({ onBack }: { onBack: () => void }) {
  return (
    <div>
      <Button variant="ghost" size="sm" icon="arrow-left" onClick={onBack} data-welcome-back>
        {C.back}
      </Button>
    </div>
  )
}

function NavRow({ onBack, onNext, nextLabel = C.next, children }: { onBack: () => void; onNext: () => void; nextLabel?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between" style={{ gap: 'var(--space-2)' }}>
      <Button variant="ghost" icon="arrow-left" onClick={onBack} data-welcome-back>
        {C.back}
      </Button>
      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        {children}
        <Button variant="primary" iconRight="arrow-right" onClick={onNext} data-welcome-next>
          {nextLabel}
        </Button>
      </div>
    </div>
  )
}

/** The cell, large, with its light behind it. `--charge` (0–1) is how bright the light is. */
function HeroCell({ total, lit, pouring = false, charged = false, label, decorative = false }: { total: number; lit: number; pouring?: boolean; charged?: boolean; label: string; decorative?: boolean }) {
  const [burst, setBurst] = useState(false)
  useEffect(() => {
    if (charged) setBurst(true)
  }, [charged])
  return (
    <div className="welcome-hero" style={{ ['--charge' as string]: charged ? 1 : lit / Math.max(1, total) } as CSSProperties} data-charged={charged}>
      <span aria-hidden className="welcome-hero-light" />
      <ChargeCell size="lg" total={total} lit={lit} pouring={pouring} charged={charged} label={label} decorative={decorative} />
      {burst && (
        <span aria-hidden className="hub-burst welcome-burst">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ ['--a' as string]: `${(360 / 16) * i}deg`, ['--i' as string]: i } as CSSProperties} />
          ))}
        </span>
      )}
    </div>
  )
}

/** A line in a list of what's coming or where things are: a glyph, a name, a line. */
function Item({ icon, title, line, index }: { icon: IconName; title: string; line: string; index?: number }) {
  return (
    <li className="welcome-item flex items-start" style={{ gap: 'var(--space-4)' }}>
      <span aria-hidden className="welcome-glyph inline-flex shrink-0 items-center justify-center">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0" style={{ paddingTop: 'var(--space-1)' }}>
        <p style={strong}>
          {index !== undefined && <span className="sr-only">{`${index}. `}</span>}
          {title}
        </p>
        <p style={{ ...body, marginTop: 'var(--space-1)' }}>{line}</p>
      </div>
    </li>
  )
}

function Hello({
  home,
  name,
  arrival,
  middle,
  trainerName,
  heading,
  onStart,
}: {
  home: HubHome
  name: string | null
  arrival: WelcomeArrival
  middle: WelcomeStep[]
  trainerName: string | null
  heading: RefObject<HTMLHeadingElement | null>
  onStart: () => void
}) {
  const items: { icon: IconName; title: string; line: string }[] = []
  for (const s of middle) {
    if (s === 'day') items.push({ icon: 'clock', title: C.itemDay, line: C.itemDayLine })
    if (s === 'ready') items.push({ icon: 'check', title: C.itemReady, line: C.itemReadyLine })
    if (s === 'setup') items.push({ icon: 'dumbbell', title: C.itemTraining, line: C.itemTrainingLine })
    if (s === 'trainer' && trainerName) items.push({ icon: 'chat', title: C.itemTrainer(trainerName), line: C.itemTrainerLine(trainerName) })
  }
  const later = buttonSurface('ghost', 'md')

  return (
    <>
      <Rise i={0}>
        <HeroCell total={middle.length} lit={0} pouring label={C.progressLabel} decorative />
      </Rise>
      <Rise i={1}>
        <header className="text-center">
          <h1 ref={heading} tabIndex={-1} style={heroTitle} data-welcome-title>
            {C.helloTitle(name)}
          </h1>
          {arrival && (
            <p style={{ ...body, color: 'var(--ink-1)', fontSize: 'var(--text-body)', marginTop: 'var(--space-4)' }} data-hub-welcome>
              {welcomeLine(arrival, home, 'setup')}
            </p>
          )}
          <p style={{ ...body, marginTop: 'var(--space-3)' }}>{C.helloBody}</p>
        </header>
      </Rise>
      <Rise i={2}>
        <section aria-labelledby="welcome-list-title">
          <h2 id="welcome-list-title" style={{ ...meta, fontWeight: 'var(--weight-strong)', color: 'var(--ink-2)' }}>
            {C.helloList}
          </h2>
          <ol className="welcome-list" style={{ marginTop: 'var(--space-3)' }} data-welcome-list>
            {items.map((it, i) => (
              <Item key={it.title} icon={it.icon} title={it.title} line={it.line} index={i + 1} />
            ))}
          </ol>
        </section>
      </Rise>
      <Rise i={3}>
        <div style={col('var(--space-2)')}>
          <Button variant="primary" size="lg" fullWidth iconRight="arrow-right" onClick={onStart} data-welcome-start>
            {C.start}
          </Button>
          <Link href="/myhub" className={later.className} style={{ ...later.style, justifyContent: 'center' }} data-welcome-later>
            {C.later}
          </Link>
        </div>
      </Rise>
    </>
  )
}

function DayStep({
  heading,
  assumed,
  value,
  onChange,
  onBack,
  onSaved,
  onKeep,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  assumed: boolean
  value: DayValue
  onChange: (v: DayValue) => void
  onBack: () => void
  onSaved: () => void
  onKeep: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setSaving(true)
    setError(null)
    const problem = await saveDay(value)
    setSaving(false)
    if (problem) setError(problem)
    else onSaved()
  }
  return (
    <>
      <StepHead heading={heading} title={C.dayTitle} text={C.dayBody} />
      <Rise i={1}>
        <Card padding="roomy">
          <div style={col('var(--space-5)')} data-welcome-day>
            <DayStrip value={value} />
            {assumed && <Note tone="info">{C.dayAssumed}</Note>}
            <DayFields value={value} onChange={onChange} />
          </div>
        </Card>
      </Rise>
      {error && (
        <Note tone="critical" live="assertive">
          {error}
        </Note>
      )}
      <Rise i={2}>
        <div style={col('var(--space-2)')}>
          <Button variant="primary" size="lg" fullWidth loading={saving} onClick={() => void save()} data-welcome-day-save>
            {saving ? C.saving : C.daySave}
          </Button>
          <div className="flex flex-wrap items-center justify-between" style={{ gap: 'var(--space-2)' }}>
            <Button variant="ghost" icon="arrow-left" onClick={onBack} data-welcome-back>
              {C.back}
            </Button>
            <Button variant="ghost" onClick={onKeep} disabled={saving} data-welcome-day-keep>
              {C.dayKeep}
            </Button>
          </div>
        </div>
      </Rise>
    </>
  )
}

function TrainerStep({
  heading,
  home,
  trainer,
  checking,
  onBack,
  onNext,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  home: NonNullable<HubHome['trainer']>
  trainer: TrainingState['trainer']
  checking: boolean
  onBack: () => void
  onNext: () => void
}) {
  const nm = home.name
  const how = [C.trainerHow1(nm), C.trainerHow2, C.trainerHow3(nm)]
  return (
    <>
      <Rise i={0}>
        <Card padding="roomy" glow="accent">
          <div style={col('var(--space-4)')} data-welcome-trainer>
            <div className="flex items-center" style={{ gap: 'var(--space-4)' }}>
              <span className="welcome-avatar">
                <TrainerAvatar name={nm} photoUrl={home.photoUrl} size={80} />
              </span>
              <div className="min-w-0">
                <h1 ref={heading} tabIndex={-1} style={stepTitle} data-welcome-title>
                  {C.trainerTitle(nm)}
                </h1>
                <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{home.role}</p>
                <div style={{ marginTop: 'var(--space-2)' }}>
                  <RealBadge />
                </div>
              </div>
            </div>
            {trainer && <TrainerIntro name={nm} bio={trainer.bio} facts={trainer.facts} />}
            {trainer?.qualifications && (
              <p style={meta}>
                <span style={{ fontWeight: 'var(--weight-strong)', color: 'var(--ink-2)' }}>{C.trainerQualified}: </span>
                {trainer.qualifications}
              </p>
            )}
          </div>
        </Card>
      </Rise>
      {checking && (
        <Rise i={1}>
          <div data-welcome-checking>
            <Note tone="info" icon="clock" live="polite">
              {C.trainerChecking(nm)}
            </Note>
          </div>
        </Rise>
      )}
      <Rise i={2}>
        <section aria-labelledby="welcome-how-title">
          <h2 id="welcome-how-title" style={{ ...strong, fontFamily: 'var(--font-display)', fontSize: 'var(--text-title)' }}>
            {C.trainerHowTitle}
          </h2>
          <ol className="welcome-how" style={{ marginTop: 'var(--space-4)' }}>
            {how.map((line, i) => (
              <li key={i} className="welcome-how-step">
                <span aria-hidden className="welcome-how-mark">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p style={{ ...body, color: 'var(--ink-1)' }}>{line}</p>
                  {i === 0 && (
                    // What it looks like on an exercise: a picture of the way in, not the way in itself.
                    <div aria-hidden className="welcome-example">
                      <span style={{ ...body, color: 'var(--ink-1)' }}>{C.trainerExample}</span>
                      <span className="welcome-example-ask inline-flex items-center">
                        <Icon name="chat" size={14} />
                        {FEEDBACK_COPY.tellExercise(nm)}
                      </span>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </Rise>
      <Rise i={3}>
        <NavRow onBack={onBack} onNext={onNext} />
      </Rise>
    </>
  )
}

function Done({ heading, count, trainerName, training, guide }: { heading: RefObject<HTMLHeadingElement | null>; count: number; trainerName: string | null; training: boolean; guide: boolean }) {
  // Arrive one bar short, pour the last as they watch, then the cell becomes the mark.
  const total = Math.max(1, count)
  const [lit, setLit] = useState(total - 1)
  const [charged, setCharged] = useState(false)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setLit(total)
      setCharged(true)
      return
    }
    const a = setTimeout(() => setLit(total), 380)
    const b = setTimeout(() => setCharged(true), 1050)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [total])

  // Done: the hub's home stops offering this.
  useEffect(() => {
    void fetch('/api/hub/welcome', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ how: 'finished' }) }).catch(() => undefined)
  }, [])

  const places: { icon: IconName; title: string; line: string }[] = [
    { icon: 'home', title: C.placeHome, line: guide ? C.placeHomeLine : C.placeHomeLineTraining },
    ...(training ? [{ icon: 'dumbbell' as const, title: C.placeTraining, line: C.placeTrainingLine }] : []),
    ...(trainerName ? [{ icon: 'chat' as const, title: C.placeTrainer, line: C.placeTrainerLine(trainerName) }] : []),
  ]
  const primary = buttonSurface('primary', 'lg')
  const secondary = buttonSurface('secondary', 'lg')

  return (
    <>
      <Rise i={0}>
        <HeroCell total={total} lit={lit} charged={charged} label={C.doneCell(total)} />
      </Rise>
      <Rise i={1}>
        <header className="text-center">
          <h1 ref={heading} tabIndex={-1} style={heroTitle} data-welcome-title>
            {C.doneTitle}
          </h1>
          <p style={{ ...body, marginTop: 'var(--space-3)' }}>{C.doneBody}</p>
        </header>
      </Rise>
      <Rise i={2}>
        <section aria-labelledby="welcome-places-title">
          <h2 id="welcome-places-title" style={{ ...meta, fontWeight: 'var(--weight-strong)', color: 'var(--ink-2)' }}>
            {C.donePlaces}
          </h2>
          <ul className="welcome-list" style={{ marginTop: 'var(--space-3)' }} data-welcome-places>
            {places.map((p) => (
              <Item key={p.title} icon={p.icon} title={p.title} line={p.line} />
            ))}
          </ul>
        </section>
      </Rise>
      <Rise i={3}>
        <div style={col('var(--space-2)')}>
          <Link href="/myhub" className={primary.className} style={{ ...primary.style, justifyContent: 'center' }} data-welcome-finish>
            {C.doneCta}
          </Link>
          {training && (
            <Link href="/myhub/training" className={secondary.className} style={{ ...secondary.style, justifyContent: 'center' }} data-welcome-plan>
              {C.doneTraining}
            </Link>
          )}
        </div>
      </Rise>
    </>
  )
}

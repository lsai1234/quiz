'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { CHRGDMark } from '@/components/brand/CHRGDLogo'
import { Button, Card, ChargeMeter, Note, buttonSurface } from '@/components/system'
import { Icon, type IconName } from '@/components/ui/Icon'
import { HubShell } from '@/components/hub/HubShell'
import { HubSignedOut } from '@/components/hub/HubSignedOut'
import { HubSkeleton } from '@/components/hub/HubSkeleton'
import { welcomeLine } from '@/components/hub/home/MemberHome'
import { DayFields, dayValue, saveDay, type DayValue } from '@/components/hub/home/DayFields'
import { ChargeRing, Rise, body, col, eyebrow, meta, strong, titleStyle } from '@/components/hub/home/ui'
import { RealBadge, TrainerAvatar } from '@/components/hub/trainer/TrainerBits'
import { Readiness } from '@/components/training/Readiness'
import { Setup } from '@/components/training/Setup'
import { useHubStore } from '@/lib/hub-store'
import type { HubHome } from '@/lib/hub/home-types'
import { arrivalFrom, welcomeSteps, type WelcomeArrival, type WelcomeStep } from '@/lib/hub/welcome'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import { FEEDBACK_COPY } from '@/lib/trainer/feedback-copy'
import { TRAINING_COPY as T } from '@/lib/training/copy'
import type { PrefsDraft } from '@/lib/training/prefs'
import type { TrainingAction, TrainingState } from '@/lib/training/state'
import type { Weekday } from '@/lib/training/types'

/**
 * "Set up your hub" (`/myhub/welcome`): the first time in the hub, as its own
 * experience rather than a page of cards. One thing per screen, a charge that
 * pours as they go, and every step one they can come back to:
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

  return (
    <div style={col('var(--stack)')} data-welcome-flow data-welcome-step={step}>
      {step !== 'hello' && step !== 'done' && (
        <div className="flex items-end" style={{ gap: 'var(--space-4)' }}>
          <div style={{ flex: 1 }}>
            <ChargeMeter size="sm" value={(n / (middle.length + 1)) * 100} label={C.progressLabel} valueText={C.stepOf(n, middle.length)} />
          </div>
          <Link href="/myhub" className={later.className} style={later.style} data-welcome-later>
            {C.later}
          </Link>
        </div>
      )}

      {/* Keyed on the step, so each screen arrives on the spring (and holds still under reduced motion). */}
      <div key={step} data-welcome-dir={dir} style={col('var(--stack)')}>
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
            <StepHead heading={heading} eyebrowText={C.trainingEyebrow} title={T.readyTitle} text={T.readyBody} />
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
            <StepHead heading={heading} eyebrowText={C.trainingEyebrow} title={T.setupTitle} text={T.setupBody} />
            <Setup
              bare
              draft={withDay(training.draft, did.day ? day : null)}
              busy={busy === 'build'}
              error={error}
              onBuild={(prefs) =>
                void act({ action: 'build', prefs }).then((ok) => {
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
            <StepHead heading={heading} eyebrowText={C.trainingEyebrow} title={C.setupBuilt} text={null} />
            <NavRow onBack={back} onNext={next} />
          </>
        )}

        {step === 'trainer' && home.trainer && (
          <TrainerStep heading={heading} home={home.trainer} trainer={training?.trainer ?? null} checking={did.plan && Boolean(training?.trainer?.checksPlans)} onBack={back} onNext={next} />
        )}

        {step === 'done' && <Done heading={heading} count={middle.length} trainerName={trainerName} training={Boolean(training?.plan)} />}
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

function StepHead({ heading, eyebrowText, title, text }: { heading: RefObject<HTMLHeadingElement | null>; eyebrowText: string; title: string; text: string | null }) {
  return (
    <Rise i={0}>
      <header>
        <p style={eyebrow}>{eyebrowText}</p>
        <h1 ref={heading} tabIndex={-1} style={{ ...titleStyle, fontSize: 'var(--text-display)', marginTop: 'var(--space-2)', outline: 'none' }} data-welcome-title>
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
  if (middle.includes('day')) items.push({ icon: 'clock', title: C.itemDay, line: C.itemDayLine })
  if (middle.includes('setup')) items.push({ icon: 'dumbbell', title: C.itemTraining, line: C.itemTrainingLine })
  if (middle.includes('trainer') && trainerName) items.push({ icon: 'chat', title: C.itemTrainer(trainerName), line: C.itemTrainerLine(trainerName) })
  const later = buttonSurface('ghost', 'md')

  return (
    <>
      <Rise i={0}>
        <div className="flex justify-center" style={{ paddingBlock: 'var(--space-6)' }}>
          <ChargeRing done={0} total={Math.max(1, middle.length)} size={168} stroke={8} label={C.progressLabel}>
            <CHRGDMark size={56} tone="var(--ink-1)" accent="var(--accent)" keyline="var(--ground-base)" />
          </ChargeRing>
        </div>
      </Rise>
      <Rise i={1}>
        <header className="text-center">
          <p style={eyebrow}>{C.helloEyebrow}</p>
          <h1 ref={heading} tabIndex={-1} style={{ ...titleStyle, fontSize: 'var(--text-display)', marginTop: 'var(--space-2)', outline: 'none' }} data-welcome-title>
            {C.helloTitle(name)}
          </h1>
          {arrival && (
            <p style={{ ...body, color: 'var(--ink-1)', marginTop: 'var(--space-3)' }} data-hub-welcome>
              {welcomeLine(arrival, home, 'setup')}
            </p>
          )}
          <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.helloBody}</p>
        </header>
      </Rise>
      <Rise i={2}>
        <Card padding="roomy">
          <p style={{ ...meta, fontWeight: 'var(--weight-strong)', color: 'var(--ink-2)' }}>{C.helloList}</p>
          <ol style={{ ...col('var(--space-4)'), marginTop: 'var(--space-4)' }} data-welcome-list>
            {items.map((it, i) => (
              <li key={it.title} className="flex items-start" style={{ gap: 'var(--space-3)' }}>
                <span
                  aria-hidden
                  className="inline-flex shrink-0 items-center justify-center"
                  style={{
                    width: 'var(--control-md)',
                    height: 'var(--control-md)',
                    borderRadius: 'var(--radius-pill)',
                    background: 'var(--accent-fill)',
                    border: '1px solid var(--accent-line)',
                    color: 'var(--accent)',
                  }}
                >
                  <Icon name={it.icon} size={18} />
                </span>
                <div className="min-w-0">
                  <p style={strong}>
                    <span className="sr-only">{`${i + 1}. `}</span>
                    {it.title}
                  </p>
                  <p style={{ ...body, marginTop: 'var(--space-1)' }}>{it.line}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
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
      <StepHead heading={heading} eyebrowText={C.dayEyebrow} title={C.dayTitle} text={C.dayBody} />
      <Rise i={1}>
        <Card padding="roomy">
          <div style={col('var(--space-4)')} data-welcome-day>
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
  return (
    <>
      <StepHead heading={heading} eyebrowText={C.trainerEyebrow} title={C.trainerTitle(nm)} text={null} />
      <Rise i={1}>
        <Card padding="roomy" glow="accent">
          <div className="flex items-center" style={{ gap: 'var(--space-4)' }} data-welcome-trainer>
            <TrainerAvatar name={nm} photoUrl={home.photoUrl} size={72} />
            <div className="min-w-0">
              <p style={{ ...strong, fontFamily: 'var(--font-display)', fontSize: 'var(--text-lead)' }}>{nm}</p>
              <p style={meta}>{home.role}</p>
              <div style={{ marginTop: 'var(--space-2)' }}>
                <RealBadge />
              </div>
            </div>
          </div>
          {trainer?.bio && <p style={{ ...body, marginTop: 'var(--space-4)' }}>{trainer.bio}</p>}
          {trainer?.qualifications && (
            <p style={{ ...meta, marginTop: 'var(--space-2)' }}>
              <span style={{ fontWeight: 'var(--weight-strong)', color: 'var(--ink-2)' }}>{C.trainerQualified}: </span>
              {trainer.qualifications}
            </p>
          )}
        </Card>
      </Rise>
      {checking && (
        <Rise i={2}>
          <div data-welcome-checking>
            <Note tone="info" icon="clock" live="polite">
              {C.trainerChecking(nm)}
            </Note>
          </div>
        </Rise>
      )}
      <Rise i={2}>
        <Card padding="roomy">
          <p style={strong}>{C.trainerHowTitle}</p>
          <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.trainerHow(nm)}</p>
          {/* What it looks like on an exercise: a picture of the way in, not the way in itself. */}
          <div
            aria-hidden
            className="flex flex-wrap items-center justify-between"
            style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)', padding: 'var(--space-3)', borderRadius: 'var(--radius-row)', background: 'var(--surface-solid)', border: '1px solid var(--edge)' }}
          >
            <span style={{ ...body, color: 'var(--ink-1)' }}>{C.trainerExample}</span>
            <span className="inline-flex items-center" style={{ gap: 'var(--space-1)', color: 'var(--accent)', fontSize: 'var(--text-meta)', fontWeight: 'var(--weight-strong)' }}>
              <Icon name="chat" size={14} />
              {FEEDBACK_COPY.tellExercise(nm)}
            </span>
          </div>
          <p style={{ ...body, marginTop: 'var(--space-4)' }}>{C.trainerPromise(nm)}</p>
        </Card>
      </Rise>
      <Rise i={3}>
        <NavRow onBack={onBack} onNext={onNext} />
      </Rise>
    </>
  )
}

function Done({ heading, count, trainerName, training }: { heading: RefObject<HTMLHeadingElement | null>; count: number; trainerName: string | null; training: boolean }) {
  // Arrive one short and fill the last segment as they watch: the ring's own finish.
  const total = Math.max(1, count)
  const [lit, setLit] = useState(total - 1)
  useEffect(() => {
    const t = setTimeout(() => setLit(total), 350)
    return () => clearTimeout(t)
  }, [total])

  // Done: the hub's home stops offering this.
  useEffect(() => {
    void fetch('/api/hub/welcome', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ how: 'finished' }) }).catch(() => undefined)
  }, [])

  const places: { icon: IconName; title: string; line: string }[] = [
    { icon: 'home', title: C.placeHome, line: C.placeHomeLine },
    ...(training ? [{ icon: 'dumbbell' as const, title: C.placeTraining, line: C.placeTrainingLine }] : []),
    ...(trainerName ? [{ icon: 'chat' as const, title: C.placeTrainer, line: C.placeTrainerLine(trainerName) }] : []),
  ]
  const primary = buttonSurface('primary', 'lg')
  const secondary = buttonSurface('secondary', 'lg')

  return (
    <>
      <Rise i={0}>
        <div className="flex justify-center" style={{ paddingBlock: 'var(--space-6)' }}>
          <ChargeRing done={lit} total={total} size={168} stroke={8} label={C.doneRing(total)}>
            <CHRGDMark size={56} tone="var(--ink-1)" accent="var(--accent)" keyline="var(--ground-base)" />
          </ChargeRing>
        </div>
      </Rise>
      <Rise i={1}>
        <header className="text-center">
          <p style={eyebrow}>{C.doneEyebrow}</p>
          <h1 ref={heading} tabIndex={-1} style={{ ...titleStyle, fontSize: 'var(--text-display)', marginTop: 'var(--space-2)', outline: 'none' }} data-welcome-title>
            {C.doneTitle}
          </h1>
          <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.doneBody}</p>
        </header>
      </Rise>
      <Rise i={2}>
        <Card padding="roomy">
          <ul style={col('var(--space-4)')} data-welcome-places>
            {places.map((p) => (
              <li key={p.title} className="flex items-start" style={{ gap: 'var(--space-3)' }}>
                <span aria-hidden className="inline-flex shrink-0 items-center justify-center" style={{ width: 'var(--control-md)', height: 'var(--control-md)', borderRadius: 'var(--radius-pill)', background: 'var(--surface-2)', color: 'var(--ink-1)' }}>
                  <Icon name={p.icon} size={18} />
                </span>
                <div className="min-w-0">
                  <p style={strong}>{p.title}</p>
                  <p style={{ ...body, marginTop: 'var(--space-1)' }}>{p.line}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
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

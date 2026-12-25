'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Button, Checkbox, Input, OptionRow, Segmented } from '@/components/system'
import { body, meta, stack, strong } from '@/components/training/styles'
import { BackStep, useBackStep } from '@/hooks/useBackStep'
import { funnel } from '@/lib/analytics/quiz'
import type { StopReason } from '@/lib/consult/circuit'
import { CIRCUIT_GROUPS, CIRCUIT_SHORT } from '@/lib/consult/circuit-copy'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import { loadCatalogue } from '@/lib/catalogue/load'
import { HEALTH_DATA_VERSION } from '@/lib/legal/versions'
import { GOALS_DATA, WELLBEING_DATA } from '@/lib/quiz-goals'
import { trackForGoals } from '@/lib/quiz-start-goal'
import { buildQuickBox } from '@/lib/quick-quiz/build'
import { AGES, AVOID_LABEL, MEALS, QUICK_COPY as C, SEXES, SLEEP_OPTIONS, TAKES, WEEK_LABEL } from '@/lib/quick-quiz/copy'
import {
  NO_HEALTH,
  NO_QUICK,
  avoidOptions,
  healthReady,
  healthResult,
  isUnder18,
  quickPatch,
  quickSteps,
  stillFit,
  thinGoals,
  toggleOrNothing,
  toggleWeek,
  type AvoidId,
  type QuickAnswers,
  type QuickHealth,
  type QuickStepId,
  type WeekId,
} from '@/lib/quick-quiz/quiz'
import { useQuizStore } from '@/lib/store'
import type { AgeBracket, Gender } from '@/lib/types'
import { Foot, Frame, Title } from './Frame'
import { GoalPicker } from './GoalPicker'
import { QuizStop } from './QuizStop'

/**
 * The Quick quiz: seven screens at most, in the member hub's look, and then
 * straight to the box. One heading, one line of help, one button in the same
 * place, and "2 of 7" for where they are.
 *
 * The rules (which screens, what each answer means, when to stop) are in
 * `lib/quick-quiz/quiz.ts`; every word is in `lib/quick-quiz/copy.ts`.
 */
export function QuickQuiz({
  onComplete,
  onLeave,
}: {
  /** The box is being built: on to the building screen. */
  onComplete: () => void
  /** Back from the first screen, when there was a screen before it. */
  onLeave?: () => void
}) {
  const { step, answers, setStep, setAnswers } = useQuizStore()
  const steps = useMemo(() => quickSteps(answers.goals), [answers.goals])
  const index = Math.min(step, steps.length - 1)
  const id = steps[index]
  const quick: QuickAnswers = answers.quick ?? NO_QUICK

  const [products, setProducts] = useState<CatalogueProduct[]>([])
  useEffect(() => {
    let live = true
    void loadCatalogue().then((c) => live && setProducts(c.products))
    return () => {
      live = false
    }
  }, [])

  const [age, setAge] = useState<AgeBracket | 'under-18' | null>(answers.ageBracket)
  const [name, setName] = useState(answers.name)
  /** Only while this screen is open: the answers themselves are never saved. */
  const [health, setHealth] = useState<QuickHealth>(NO_HEALTH)
  const [stop, setStop] = useState<StopReason | null>(null)
  /** What a stop cleared, for "Change my answer". Memory only. */
  const cleared = useRef<{ answers: typeof answers; step: number } | null>(null)

  const patch = (next: Partial<typeof answers>) => setAnswers({ ...useQuizStore.getState().answers, ...next })
  const setQuick = (next: Partial<QuickAnswers>) => patch(quickPatch({ ...quick, ...next }))

  // ── What's still needed ───────────────────────────────────────────────────
  const trains = Boolean(quick.week?.length && !quick.week.includes('none'))
  const need = ((): string | null => {
    switch (id) {
      case 'goals':
        return answers.goals.length ? null : C.needs.goals
      case 'follow-up':
        return answers.wellbeingAnswers.sleepQuality ? null : C.needs['follow-up']
      case 'week':
        return !quick.week ? C.needs.week : trains && !quick.days ? C.needs.days : null
      case 'avoid':
        return !quick.avoid ? C.needs.avoid : !answers.diet ? C.needs.meals : null
      case 'supps':
        return quick.takes ? null : C.needs.supps
      case 'personal':
        return age ? null : C.needs.personal
      case 'safety':
        if (healthReady(health)) return null
        return !health.answer ? C.needs.safety : health.flags.length === 0 ? C.needs.which : C.needs.consent
    }
  })()

  // ── The funnel ────────────────────────────────────────────────────────────
  const started = useRef(0)
  const entered = useRef(0)
  const at = useRef<{ id: QuickStepId; index: number }>({ id, index })
  const done = useRef(false)
  useEffect(() => {
    started.current = performance.now()
    funnel.start({ track: useQuizStore.getState().answers.track })
    const leave = () => {
      if (!done.current) funnel.abandon({ lastStepId: at.current.id, index: at.current.index, msTotal: Math.round(performance.now() - started.current) })
    }
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [])
  useEffect(() => {
    at.current = { id, index }
    entered.current = performance.now()
    funnel.stepView({ stepId: id, index, total: steps.length, track: useQuizStore.getState().answers.track })
  }, [id, index]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Moving ────────────────────────────────────────────────────────────────
  const heading = useRef<HTMLHeadingElement>(null)
  const arrived = useRef(true)
  useEffect(() => {
    if (arrived.current) {
      arrived.current = false
      return
    }
    window.scrollTo({ top: 0 })
    heading.current?.focus()
  }, [id, stop])

  const back = (to: number) => {
    funnel.stepBack({ from: id, to: steps[to], via: 'back' })
    setStep(to)
  }
  const halt = (why: StopReason) => {
    // Under 18, or not saying: nothing they told us stays on this device.
    if (why === 'under-18') {
      cleared.current = { answers, step: index }
      useQuizStore.getState().reset()
    }
    setStop(why)
  }
  const resume = () => {
    const was = cleared.current
    if (was) {
      setAnswers(was.answers)
      setStep(was.step)
      setAge(null)
      cleared.current = null
    }
    if (stop === 'declined') setHealth(NO_HEALTH)
    setStop(null)
  }

  const next = () => {
    if (need) return
    funnel.stepComplete({ stepId: id, index, msOnStep: Math.round(performance.now() - entered.current) })
    if (id === 'goals') patch({ track: trackForGoals(answers.goals) })
    if (id === 'personal') {
      if (isUnder18(age)) return halt('under-18')
      patch({ ageBracket: age as AgeBracket, name: name.trim() })
      funnel.profile({ ageBracket: age as AgeBracket, gender: answers.gender })
    }
    if (id !== 'safety') return setStep(index + 1)

    const result = healthResult(health)
    if ('stop' in result) return halt(result.stop)
    patch(result.patch)
    done.current = true
    funnel.complete({
      track: answers.track,
      goalCount: answers.goals.length,
      primaryGoal: answers.primaryGoal ?? answers.goals[0],
      budget: answers.budget,
      msTotal: Math.round(performance.now() - started.current),
    })
    void buildQuickBox()
    onComplete()
  }

  const goBack = index > 0 ? () => back(index - 1) : onLeave

  if (stop) {
    return <QuizStop reason={stop} onChange={resume} innerRef={heading} />
  }

  const { title, help } = C.steps[id]
  return (
    <Frame back={goBack} progress={C.progress(index + 1, steps.length)}>
      {/* The phone's own Back goes back a screen, as far as the one before the quiz. */}
      {onLeave && <LeaveStep onLeave={onLeave} />}
      {Array.from({ length: index }, (_, k) => (
        <BackStep key={k} onBack={() => back(k)} />
      ))}
      <div key={id} className="quick-in" style={{ ...stack('var(--space-6)'), flex: 1 }} data-quick-step={id}>
        <header>
          <Title innerRef={heading}>{title}</Title>
          <p style={{ ...body, fontSize: 'var(--text-body)', marginTop: 'var(--space-2)' }}>{help}</p>
        </header>
        {id === 'goals' && (
          <GoalPicker
            goals={answers.goals}
            hidden={thinGoals([...GOALS_DATA, ...WELLBEING_DATA].map((g) => g.id), products)}
            onChange={(goals) => patch({ goals, primaryGoal: goals[0] ?? null, track: goals.length ? trackForGoals(goals) : null })}
          />
        )}
        {id === 'follow-up' && (
          <div role="radiogroup" aria-label={title} className="hub-options">
            {SLEEP_OPTIONS.map((o) => (
              <OptionRow key={o.id} role="radio" label={o.label} selected={answers.wellbeingAnswers.sleepQuality === o.id} onClick={() => patch({ wellbeingAnswers: { sleepQuality: o.id } })} />
            ))}
          </div>
        )}
        {id === 'week' && (
          <>
            <div role="group" aria-label={title} className="hub-options">
              {(Object.keys(WEEK_LABEL) as WeekId[]).map((w) => (
                <OptionRow key={w} label={WEEK_LABEL[w]} selected={Boolean(quick.week?.includes(w))} onClick={() => setQuick({ week: toggleWeek(quick.week, w) })} />
              ))}
            </div>
            {trains && (
              <Part label={C.days}>
                <div className="hub-numbers">
                  <Segmented
                    label={C.days}
                    value={quick.days}
                    onChange={(days) => setQuick({ days })}
                    options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: n === 6 ? '6+' : String(n), ariaLabel: C.daysAria(n === 6 ? '6 or 7' : String(n)) }))}
                  />
                </div>
              </Part>
            )}
          </>
        )}
        {id === 'avoid' && <Avoid products={products} quick={quick} setQuick={setQuick} title={title} />}
        {id === 'supps' && (
          <div role="group" aria-label={title} className="hub-options">
            <OptionRow label={C.nothingYet} selected={quick.takes?.length === 0} onClick={() => setQuick({ takes: toggleOrNothing(quick.takes, null) })} />
            {TAKES.map((t) => (
              <OptionRow key={t.id} label={t.label} selected={Boolean(quick.takes?.includes(t.id))} onClick={() => setQuick({ takes: toggleOrNothing(quick.takes, t.id) })} />
            ))}
          </div>
        )}
        {id === 'personal' && (
          <>
            <div role="radiogroup" aria-label={C.age} className="hub-options">
              {AGES.map((a) => (
                <OptionRow key={a.id} role="radio" label={a.label} selected={age === a.id} onClick={() => setAge(a.id)} />
              ))}
            </div>
            <Input label={C.name} hint={C.nameHint} value={name} maxLength={30} autoComplete="given-name" onChange={(e) => setName(e.target.value)} data-quick-name />
            <Part label={C.sex}>
              <Segmented<Gender> label={C.sex} columns={3} value={answers.gender} onChange={(g) => patch({ gender: answers.gender === g ? null : g })} options={SEXES} />
            </Part>
          </>
        )}
        {id === 'safety' && <Health health={health} onChange={setHealth} onDecline={() => halt('declined')} />}
      </div>
      <Foot>
        <p style={{ ...meta, textAlign: 'center', minHeight: 'var(--space-5)' }} aria-live="polite" data-quick-line>
          {need ?? (id === 'avoid' && products.length > 0 ? C.fits(stillFit(products, quick.avoid ?? []).length) : '')}
        </p>
        <Button variant="primary" size="lg" fullWidth disabled={Boolean(need)} onClick={next} data-quick-next>
          {id === 'safety' ? C.seeBox : C.next}
        </Button>
      </Foot>
    </Frame>
  )

}

function LeaveStep({ onLeave }: { onLeave: () => void }) {
  useBackStep(true, onLeave)
  return null
}

function Part({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <h2 style={{ ...strong, marginBottom: 'var(--space-2)' }}>{label}</h2>
      {children}
    </section>
  )
}

function Avoid({ products, quick, setQuick, title }: { products: CatalogueProduct[]; quick: QuickAnswers; setQuick: (q: Partial<QuickAnswers>) => void; title: string }) {
  const diet = useQuizStore((s) => s.answers.diet)
  const setAnswer = useQuizStore((s) => s.setAnswer)
  const { offer, cannot } = useMemo(() => avoidOptions(products), [products])
  return (
    <>
      <div>
        <div role="group" aria-label={title} className="hub-options">
          <OptionRow label={C.nothing} selected={quick.avoid?.length === 0} onClick={() => setQuick({ avoid: toggleOrNothing(quick.avoid, null) })} />
          {offer.map((a: AvoidId) => (
            <OptionRow key={a} label={AVOID_LABEL[a]} selected={Boolean(quick.avoid?.includes(a))} onClick={() => setQuick({ avoid: toggleOrNothing(quick.avoid, a) })} />
          ))}
        </div>
        {cannot.length > 0 && <p style={{ ...meta, marginTop: 'var(--space-3)' }}>{C.cantCheck(cannot.map((a) => AVOID_LABEL[a].toLowerCase()))}</p>}
      </div>
      <Part label={C.meals}>
        <Segmented label={C.meals} columns={3} value={MEALS.some((m) => m.value === diet) ? (diet as (typeof MEALS)[number]['value']) : null} onChange={(d) => setAnswer('diet', d)} options={MEALS} />
      </Part>
    </>
  )
}

/**
 * The health check. Most people have none of these, so the list is there to
 * read and "None of these" is one tap. Only "Yes, some do" opens the boxes and
 * the permission, and nothing is used or kept without it.
 */
function Health({ health, onChange, onDecline }: { health: QuickHealth; onChange: (h: QuickHealth) => void; onDecline: () => void }) {
  const some = health.answer === 'some'
  const flags = CIRCUIT_GROUPS.flatMap((g) => g.flags)
  return (
    <div style={stack('var(--space-4)')}>
      {!some && (
        <ul className="hub-list">
          {flags.map((f) => (
            <li key={f} style={{ ...body, fontSize: 'var(--text-body)', color: 'var(--ink-1)', padding: 'var(--space-2) 0' }}>
              {CIRCUIT_SHORT[f]}
            </li>
          ))}
        </ul>
      )}
      <div role="radiogroup" aria-label={C.steps.safety.title} className="quick-cards" style={stack('var(--space-2)')}>
        <OptionRow role="radio" label={C.none} selected={health.answer === 'none'} onClick={() => onChange({ ...NO_HEALTH, answer: 'none' })} />
        <OptionRow role="radio" label={C.some} sub={some ? undefined : C.someHint} selected={some} onClick={() => onChange({ ...health, answer: 'some' })} />
      </div>
      {some && (
        <>
          <Part label={C.which}>
            <div role="group" aria-label={C.which} className="hub-options">
              {flags.map((f) => {
                const on = health.flags.includes(f)
                return <OptionRow key={f} multi label={CIRCUIT_SHORT[f]} selected={on} onClick={() => onChange({ ...health, flags: on ? health.flags.filter((x) => x !== f) : [...health.flags, f] })} />
              })}
            </div>
          </Part>
          <Checkbox
            label={C.consent}
            hint={C.consentHint}
            checked={Boolean(health.consent)}
            onChange={(e) => onChange({ ...health, consent: e.target.checked ? { accepted: true, version: HEALTH_DATA_VERSION, at: new Date().toISOString() } : null })}
            data-quick-consent
          />
          <p style={{ ...meta, display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1) var(--space-4)' }}>
            <a href="/legal/health-data" target="_blank" rel="noopener noreferrer" className="underline system-focus">
              {C.consentMore}
            </a>
            <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="underline system-focus">
              {C.privacy}
            </a>
          </p>
          <div>
            <Button variant="ghost" size="sm" onClick={onDecline} data-quick-decline>
              {C.decline}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

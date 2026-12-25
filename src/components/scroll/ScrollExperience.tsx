'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuizStore, hasQuizProgress } from '@/lib/store'
import { STACK_RETURN_HASH } from '@/lib/shop/stack-handoff'
import { useQuizArmState } from '@/lib/experiments/client'
import { Act1Hero } from './Act1Hero'
import { QuickQuiz } from '@/components/quiz/quick/QuickQuiz'
import { QuizV2 } from '@/components/quiz/v2/QuizV2'
import { Act3Analysis } from './Act3Analysis'
import { Act5Bundle } from './Act5Bundle'
import dynamic from 'next/dynamic'
import { hasActiveConsultSession } from '@/lib/consult/persist'
import { CHANGE_ANSWERS_HASH, changeConsultAnswersHref, clearResultsOpen, markQuizResultsOpen, quizResultsOpen, resultsOpenFor } from '@/lib/consult/results-tab'
import { HUB_PLAN_COPY } from '@/lib/hub-plan/copy'
import { noteEntry } from '@/lib/analytics/events'
import { START_GOAL_PARAM, START_PARAM, setPendingStartGoals, trackForGoals, wantsConsult } from '@/lib/quiz-start-goal'
import { goalSetupFor } from '@/lib/goals/setup'
import type { GoalLandingData } from '@/lib/goals/landing'
import type { Goal } from '@/lib/types'
import type { HeroOffer } from '@/lib/experiments/consult'
import { GoalLanding } from '@/components/entry/GoalLanding'
import { EntryHeader } from '@/components/entry/EntryHeader'
import type { ConsultGoal } from '@/lib/consult/types'

/** The quiz in hub mode, after joining the hub on its own: no results page, straight to the hub. */
const HubSetupFinish = dynamic(() => import('./HubSetupFinish').then((m) => m.HubSetupFinish), { ssr: false })

/**
 * Loaded only when someone actually opens it, so the home page carries none of
 * the consult's code while it isn't offered (the default).
 */
const AmpConsult = dynamic(() => import('@/components/consult/AmpConsult').then((m) => m.AmpConsult), { ssr: false })

/**
 * The results page, loaded on the way to it rather than with the hero: nobody
 * sees it until a quiz or a consult is finished, and it is the largest thing
 * on this route (the stack, the offer, the receipt, the share card). Fetched as
 * soon as Act 2 starts (`loadReveal`), so it is here long before the analysis
 * ends; until then the light shell it sits on.
 */
const loadReveal = () => import('./Act4Reveal').then((m) => m.Act4Reveal)
const Act4Reveal = dynamic(loadReveal, {
  ssr: false,
  loading: () => <div className="bg-[#F5F5F0] min-h-screen" />,
})

/** Act 0 is a goal's own screen (`/quiz?goal=…`), before the quiz. */
type Act = 0 | 1 | 2 | 3 | 4 | 5

/** Take one parameter off the address without a navigation, keeping the rest (an ad's tags). */
function dropParam(name: string) {
  const params = new URLSearchParams(window.location.search)
  if (!params.has(name)) return
  params.delete(name)
  const rest = params.toString()
  window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash)
}

/**
 * Start the Quick quiz with goals already chosen (the start page, a goal's own
 * screen, the shop's banner): its first question is answered, so it opens on
 * the second.
 */
function startQuizFromGoals(goals: Goal[]) {
  const q = useQuizStore.getState()
  q.reset()
  clearResultsOpen()
  q.setConsultExclusions(null)
  q.setAnswer('track', trackForGoals(goals))
  q.setGoals(goals)
  setPendingStartGoals(goals)
  noteEntry({ goal: goalSetupFor(goals[0])?.slug })
  q.setStep(1)
  dropParam(START_GOAL_PARAM)
  dropParam(START_PARAM)
}

const TRANSITIONS: Record<Act, string> = {
  0: '',
  1: 'animate-[fade-in_0.6s_ease_both]',
  // The quiz moves its own screens; a transform here would unpin its button.
  2: '',
  // Act 3 enters with no wrapper fade so the charge rail can morph seamlessly
  // into the machine battery across the Act 2 -> Act 3 boundary.
  3: '',
  4: 'animate-[slide-from-right_0.5s_cubic-bezier(0.22,1,0.36,1)_both]',
  5: 'animate-[slide-from-right_0.5s_cubic-bezier(0.22,1,0.36,1)_both]',
}

interface Props {
  /**
   * A goal's own screen (`/quiz?goal=muscle`, rewritten by `proxy.ts` to
   * `/quiz/goal/[slug]`). Shown first, in place of the chooser.
   */
  landing?: GoalLandingData
  /**
   * `/consult`: the pattern-led Amp Consult straight away, with no chooser,
   * and the goal from `?goal=` ticked.
   */
  consultEntry?: { goal: ConsultGoal | null }
  /** `/quiz`: goals too few products in stock are for, left off the start page. */
  hiddenGoals?: Goal[]
  /** `/quiz`: what the start page offers until the server has said which this visitor gets. */
  startOffer?: HeroOffer
}

export function ScrollExperience({ landing, consultEntry, hiddenGoals, startOffer = 'quiz-only' }: Props = {}) {
  const [act, setAct] = useState<Act>(landing ? 0 : consultEntry ? 2 : 1)
  /**
   * `/?then=hub`: they've just joined the hub on its own (`lib/hub-plan`). The
   * quiz runs straight away, and its end saves their training answers and
   * opens the hub instead of the results page.
   */
  const [hubSetup, setHubSetup] = useState(false)
  const [hubFinishing, setHubFinishing] = useState(false)
  /**
   * The third way in from the hero: the Amp Consult. It takes Act 2's place —
   * the same hero before it, the same analysis and reveal after it once the
   * handoff (level 3 of the consult build) is wired.
   */
  const [consult, setConsult] = useState(Boolean(consultEntry))
  const [animKey, setAnimKey] = useState(0)
  /** The screen the quiz was started from here, for Back; null when a link opened it. */
  const [cameFrom, setCameFrom] = useState<0 | 1 | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  // Resume-prompt state. `hydrated` flips once the persisted store has been
  // rehydrated post-mount (store uses skipHydration to avoid an SSR mismatch),
  // and the prompt is dismissed once the user chooses either way.
  const [hydrated, setHydrated] = useState(false)
  const [resumeDismissed, setResumeDismissed] = useState(false)
  /** Rebuilding a consult's results page after a reload: show nothing rather than flash the hero. */
  const [restoring, setRestoring] = useState(false)
  /**
   * Which quiz this visitor gets.
   *
   * Resolved by `/api/config` during Act 1 — the hero, which the visitor looks
   * at for seconds before tapping Start — so it is always settled before Act 2
   * mounts. Until it resolves, and forever if it never does, the answer is v1.
   */
  const { arm, heroOffer, resolved } = useQuizArmState()

  const useV2 = arm === 'v2'

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Once a quiz or a consult is under way, fetch the results page in the
  // background, so the reveal never waits on it.
  useEffect(() => {
    if ((act >= 2 || consult) && !hubSetup) void loadReveal()
  }, [act, consult, hubSetup])

  useEffect(() => {
    void useQuizStore.persist.rehydrate()
    setHydrated(true)

    // Test views (Settings → Test views): a quiz from its first question, or a
    // sample person's results page, built in this tab and never sent anywhere.
    const test = new URLSearchParams(window.location.search)
    if (test.get('test') === 'results') {
      setRestoring(true)
      void (async () => {
        try {
          const { loadSampleResults } = await import('@/lib/samples/results')
          if (await loadSampleResults(test.get('person'), test.get('plan'))) {
            setAct(4)
            setAnimKey((k) => k + 1)
          }
        } finally {
          setRestoring(false)
        }
      })()
      return
    }
    if (test.get('test') === 'quiz' && test.get('then') !== 'hub') {
      const q = useQuizStore.getState()
      q.reset()
      clearResultsOpen()
      const track = test.get('track')
      if (track === 'performance' || track === 'wellbeing') q.setAnswer('track', track)
      setResumeDismissed(true)
      setAct(2)
      setAnimKey((k) => k + 1)
      return
    }

    // A reload on the Quick quiz's results: the box is still here, so show it again.
    if (test.get('then') !== 'hub' && !test.has(START_PARAM) && quizResultsOpen() && useQuizStore.getState().stackBlueprint) {
      setAct(4)
      setAnimKey((k) => k + 1)
      return
    }

    /*
      `/quiz?goal=muscle&start=quiz`: a goal tapped on the shop's quiz banner.
      That tap was the quiz's first answer, so the quiz starts straight away
      from the goal. Without `start=quiz` a known goal shows its own screen
      (`landing`, act 0); an unknown one is dropped and the chooser shows.
    */
    const linked = new URLSearchParams(window.location.search)
    const linkedGoal = goalSetupFor(linked.get(START_GOAL_PARAM))
    if (linkedGoal && linked.get(START_PARAM) === 'quiz') {
      startQuizFromGoals([linkedGoal.goal])
      setResumeDismissed(true)
      setAct(2)
      setAnimKey((k) => k + 1)
      return
    }
    if (landing || consultEntry) return
    if (linked.has(START_GOAL_PARAM)) dropParam(START_GOAL_PARAM)

    if (new URLSearchParams(window.location.search).get('then') === 'hub') {
      // The hub is about training: the performance track asks how they train.
      // Answers they already gave on this device are kept, so it picks up from them.
      const q = useQuizStore.getState()
      if (!q.answers.track) {
        q.setAnswer('track', 'performance')
        q.setGoals([])
      }
      q.setConsultExclusions(null)
      clearResultsOpen()
      setHubSetup(true)
      setResumeDismissed(true)
      setAct(2)
      setAnimKey((k) => k + 1)
      return
    }

    /*
      `/quiz#stack` reopens the reveal.

      This experience is one route with five acts and no URL of its own, so
      anything outside it — the shop, in this case — has nowhere to point when
      it wants to send somebody back to their stack. The hash is read once on
      arrival and cleared, so a refresh or a back-navigation does not drop
      somebody into a reveal they had left. Same trick as `/shop#basket`.

      Only when there is actually a stack to show. The blueprint is held in
      memory and NOT persisted (see `partialize`), so it survives a client-side
      trip to the shop and back — which is the journey this is for — but not a
      hard reload. Somebody who reloads the shop and then follows the link back
      lands on the hero with their answers still there and the resume prompt
      offering to pick the quiz up, which is the right failure: a reveal drawn
      from an empty blueprint would be a page of nothing.
    */
    const returning = window.location.hash === STACK_RETURN_HASH
    if (returning) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      if (useQuizStore.getState().stackBlueprint) {
        setAct(4)
        setAnimKey((k) => k + 1)
        return
      }
    }

    /*
      A hard reload on a consult's results page.

      The blueprint didn't survive it, but a consult stack can't be rebuilt from
      answers the way a quiz stack can, and its exclusions and pharmacist note
      must not quietly disappear. The consult saved its handoff on the device;
      if this tab handed one off, the results page is rebuilt from that (only
      the tiny marker module is loaded until we know there is one).
    */
    if (!useQuizStore.getState().stackBlueprint && resultsOpenFor()) {
      setRestoring(true)
      void (async () => {
        try {
          const [{ handoffToRestore, restoreResultsPage }, { loadCatalogue }] = await Promise.all([
            import('@/lib/consult/results'),
            import('@/lib/catalogue/load'),
          ])
          const payload = handoffToRestore()
          if (!payload) return clearResultsOpen()
          const { products } = await loadCatalogue()
          if (!products.length) return
          restoreResultsPage(payload, products)
          setAct(4)
          setAnimKey((k) => k + 1)
        } catch (err) {
          console.error('[results] could not rebuild the consult’s results page:', err)
        } finally {
          setRestoring(false)
        }
      })()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /*
    A refresh mid-consult goes straight back into it — but only once the
    server has said the consult is live on this page. While the rollout is off
    (the default) the home page never opens it, whatever is saved: the consult
    is founders-only at /quizv2 until then. Same tab only — someone returning
    another day gets the hero, and the consult offers to resume once chosen.
  */
  const resumedConsult = useRef(false)
  useEffect(() => {
    if (resumedConsult.current || !resolved || heroOffer === 'quiz-only' || act !== 1 || hubSetup) return
    resumedConsult.current = true
    if (window.location.hash !== STACK_RETURN_HASH && hasActiveConsultSession()) {
      setConsult(true)
      setAct(2)
      setAnimKey((k) => k + 1)
    }
  }, [resolved, heroOffer, act, hubSetup])

  /*
    `/quiz?start=consult`: the shop banner's "Or ask Amp". Opens the consult
    once the server has said it is offered here; with the consult off, the
    parameter is dropped and the homepage shows, as for anyone else. Read once.
  */
  const startedConsult = useRef(false)
  useEffect(() => {
    if (startedConsult.current || !resolved || hubSetup) return
    if (!wantsConsult(window.location.search)) return
    startedConsult.current = true
    const params = new URLSearchParams(window.location.search)
    params.delete(START_PARAM)
    const rest = params.toString()
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash)
    if (heroOffer === 'quiz-only') return
    useQuizStore.getState().setConsultExclusions(null)
    clearResultsOpen()
    setResumeDismissed(true)
    setConsult(true)
    setAct(2)
    setAnimKey((k) => k + 1)
  }, [resolved, heroOffer, hubSetup])

  /*
    "Change my answers" on a consult's results page (`ConsultNote`): reopen the
    consult on its review. Only where the home page offers the consult at all —
    while the rollout is off, typing the hash must not open a founder-only
    consult for anyone, and founders are sent to /quizv2 instead.
  */
  const [reopenConsult, setReopenConsult] = useState(false)
  useEffect(() => {
    if (!resolved || heroOffer === 'quiz-only') return
    const open = () => {
      if (window.location.hash !== CHANGE_ANSWERS_HASH) return
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setReopenConsult(true)
      setConsult(true)
      setAct(2)
      setAnimKey((k) => k + 1)
      window.scrollTo(0, 0)
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [resolved, heroOffer])

  function goTo(next: Act) {
    if (next === 2 && (act === 0 || act === 1)) setCameFrom(act)
    setAct(next)
    setAnimKey((k) => k + 1)
    window.scrollTo(0, 0)
  }

  /*
    "Change my answers", at the top of the results. A consult reopens on its
    review: here where the home page offers it, on the founders' /quizv2 where
    it doesn't. The Quick quiz reopens after its goals, with every answer still
    in; Back from there is the goals.
  */
  function changeAnswers() {
    if (useQuizStore.getState().consultExclusions) {
      window.location.assign(changeConsultAnswersHref(heroOffer))
      return
    }
    clearResultsOpen()
    setResumeDismissed(true)
    setConsult(false)
    if (arm === 'v2') return goTo(1)
    useQuizStore.getState().setStep(1)
    setCameFrom(1)
    setAct(2)
    setAnimKey((k) => k + 1)
    window.scrollTo(0, 0)
  }

  const canResume = hydrated && !restoring && !resumeDismissed && act === 1 && hasQuizProgress()

  return (
    /* The measured window height, not `min-h-screen` (`100vh`, the LARGE
       viewport): in the browsers ViewportHeight exists for, `100vh` overshoots
       the window and leaves a strip of empty page to scroll past the hero.
       `clip`, where the browser has it, rather than `hidden`: the same sideways
       clipping without making this a scroll container, which would stop every
       `position: sticky` inside it (the box's checkout column on a wide screen). */
    <div className="overflow-x-hidden supports-[overflow:clip]:overflow-x-clip" style={{ minHeight: 'var(--app-height, 100dvh)' }}>
      {/* No entrance on arrival: a direct link shows its screen at once. */}
      {!restoring && <div key={animKey} className={animKey === 0 ? '' : TRANSITIONS[act]}>
        {act === 0 && landing && (
          <GoalLanding
            data={landing}
            onStart={() => {
              startQuizFromGoals([landing.goal])
              setResumeDismissed(true)
              setConsult(false)
              goTo(2)
            }}
          />
        )}
        {act === 1 && (
          <Act1Hero
            onStart={(goals) => {
              startQuizFromGoals(goals)
              setResumeDismissed(true)
              setConsult(false)
              goTo(2)
            }}
            onEnterConsult={() => { setConsult(true); goTo(2) }}
            // Until the server has said, what the page was made with: nothing moves after.
            offer={resolved ? heroOffer : startOffer}
            hidden={hiddenGoals}
            resume={
              canResume
                ? {
                    // Finished: straight back to the box. Half-way: the question they were on.
                    done: useQuizStore.getState().stackBlueprint !== null,
                    onResume: () => {
                      setResumeDismissed(true)
                      setConsult(false)
                      clearResultsOpen()
                      if (useQuizStore.getState().stackBlueprint) {
                        markQuizResultsOpen()
                        goTo(4)
                      } else goTo(2)
                    },
                    onFresh: () => { useQuizStore.getState().reset(); clearResultsOpen(); setResumeDismissed(true) },
                  }
                : null
            }
          />
        )}
        {act === 2 && consult && consultEntry && <div className="bg-[#0A0A0A]"><EntryHeader /></div>}
        {act === 2 && consult && (
          <AmpConsult
            version={consultEntry ? 'patterns' : undefined}
            startGoal={consultEntry?.goal ?? null}
            showLength={Boolean(consultEntry)}
            reopen={reopenConsult}
            onExit={() => { setConsult(false); setReopenConsult(false); goTo(1) }}
            // The consult has already loaded the results page's data into the
            // store (and run its own analysis), so it goes straight to the reveal.
            onHandoff={() => { setReopenConsult(false); goTo(4) }}
          />
        )}
        {act === 2 && !consult && hubSetup && !hubFinishing && (
          <p className="px-5 py-3 text-center text-[13px] leading-snug text-white/85 bg-[#0A0A0A] border-b border-[#00D4FF]/30" data-hub-setup-banner>
            {HUB_PLAN_COPY.setupBanner}
          </p>
        )}
        {act === 2 && !consult && hubFinishing && <HubSetupFinish />}
        {act === 2 && !consult && !hubFinishing && (useV2
          ? <QuizV2 onComplete={() => (hubSetup ? setHubFinishing(true) : goTo(3))} reducedMotion={reducedMotion} />
          : <QuickQuiz onComplete={() => (hubSetup ? setHubFinishing(true) : goTo(3))} onLeave={cameFrom === null ? undefined : () => goTo(cameFrom)} />)}
        {act === 3 && <Act3Analysis onComplete={() => { markQuizResultsOpen(); goTo(4) }} reducedMotion={reducedMotion} />}
        {act === 4 && <Act4Reveal reducedMotion={reducedMotion} onChangeAnswers={changeAnswers} />}
        {act === 5 && <Act5Bundle reducedMotion={reducedMotion} />}
      </div>}
    </div>
  )
}

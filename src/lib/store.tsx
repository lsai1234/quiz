'use client'

import { create } from 'zustand'
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware'
import { defaultAnswers } from './quiz-answers'
import type { InterviewState } from './quiz-v2/types'
import type { QuizAnswers, StackIdentity, Product, StackLevel } from './types'
import type { DynamicQuestion } from '@/lib/ai-questions'
import type { StackBlueprint } from '@/lib/stack-blueprint'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { Usage } from '@/lib/stack-blueprint/pricing'
import { MOCK_PRODUCTS } from './mock-products'
import type { ConsultExclusions } from './consult/exclusions'

export type PlanType = 'oneoff' | 'subscription'

interface QuizStore {
  step: number
  answers: QuizAnswers
  identity: StackIdentity | null
  stackLevel: StackLevel
  selectedProducts: Product[]
  // Which offer the user is viewing on the stack page: one-off bundle vs monthly subscription
  planType: PlanType
  // Per-product usage level chosen in the subscription customisation journey
  // (productId → 'light' | 'standard' | 'heavy'). Drives ship cadence + quantity.
  subscriptionUsage: Record<string, Usage>
  // True once the member has been through the subscription customisation journey.
  subscriptionCustomised: boolean
  // The first-month intro discount (0–1) the member revealed by scratching their
  // card. null until scratched — no intro discount is applied before then.
  revealedIntroDiscount: number | null
  // AI personalisation metadata for the current stack
  aiReasons: Record<string, string>
  stackPersonalised: boolean
  // True once the (async, AI-backed) stack generation has finished and the
  // store is populated — the analysis screen waits on this before revealing.
  stackReady: boolean
  // Product catalogue — single source of truth, hydrated from /api/products
  catalogue: Product[]
  catalogueSource: 'mock' | 'real'
  stackBlueprint: StackBlueprint | null
  // CatalogueProduct[] — richer type used by the stack review page, blueprint
  // factory, swap modal, and boosters. Starts EMPTY and is filled only by
  // `loadCatalogue()` (lib/catalogue/load). It must never default to sample
  // data: the quiz picks product ids out of this list and the reveal looks
  // them back up, so a default that isn't the shop's real catalogue produces
  // a stack of ids the shop has never heard of.
  catalogueProducts: CatalogueProduct[]
  setCatalogueProducts: (products: CatalogueProduct[]) => void

  // AI-generated deep-dive follow-up questions (the deepDive quiz step).
  // Prefetched mid-quiz; `key` fingerprints the answers they were generated
  // for so stale questions are regenerated when the user back-edits.
  deepDiveQuestions: DynamicQuestion[] | null
  deepDiveStatus: 'idle' | 'loading' | 'ready'
  deepDiveKey: string | null
  setDeepDive: (s: {
    questions?: DynamicQuestion[] | null
    status?: 'idle' | 'loading' | 'ready'
    key?: string | null
  }) => void

  setStep: (step: number) => void
  nextStep: () => void
  prevStep: () => void
  setGoals: (goals: QuizAnswers['goals']) => void
  setAnswer: <K extends keyof QuizAnswers>(key: K, value: QuizAnswers[K]) => void
  /** Replace the whole answer set at once. The v2 interview projects its state
   *  into a complete `QuizAnswers` and hands it over in one go, rather than
   *  writing twenty fields one at a time and re-rendering after each. */
  setAnswers: (answers: QuizAnswers) => void
  /** The v2 adaptive interview's run, or null on the v1 arm. Persisted so a
   *  refresh mid-interview resumes instead of starting over. */
  interview: InterviewState | null
  setInterview: (state: InterviewState | null) => void
  setIdentity: (identity: StackIdentity) => void
  setStackLevel: (level: StackLevel) => void
  setSelectedProducts: (products: Product[]) => void
  setPlanType: (plan: PlanType) => void
  setSubscriptionUsage: (usage: Record<string, Usage>) => void
  setSubscriptionCustomised: (done: boolean) => void
  setRevealedIntroDiscount: (rate: number) => void
  setAiStackMeta: (reasons: Record<string, string>, personalised: boolean) => void
  setStackReady: (ready: boolean) => void
  toggleProduct: (product: Product) => void
  setCatalogue: (products: Product[], source: 'mock' | 'real') => void
  setStackBlueprint: (blueprint: StackBlueprint) => void
  /**
   * What the Amp Consult's circuit check ruled out, for a stack that came from
   * the consult (build H9). The results page draws its extras and swaps
   * through it and shows the pharmacist note. Null for a quiz stack. Held in
   * memory only, like the blueprint it belongs to.
   */
  consultExclusions: ConsultExclusions | null
  setConsultExclusions: (exclusions: ConsultExclusions | null) => void
  reset: () => void
}


export { defaultAnswers } from './quiz-answers'

export const useQuizStore = create<QuizStore>()(persist((set) => ({
  step: 0,
  answers: defaultAnswers,
  identity: null,
  stackLevel: 'performance',
  selectedProducts: [],
  planType: 'oneoff',
  subscriptionUsage: {},
  subscriptionCustomised: false,
  revealedIntroDiscount: null,
  aiReasons: {},
  stackPersonalised: false,
  stackReady: false,
  catalogue: MOCK_PRODUCTS,
  catalogueSource: 'mock',
  stackBlueprint: null,
  catalogueProducts: [],
  deepDiveQuestions: null,
  deepDiveStatus: 'idle',
  deepDiveKey: null,
  interview: null,
  consultExclusions: null,

  setDeepDive: (s) =>
    set((prev) => ({
      deepDiveQuestions: s.questions !== undefined ? s.questions : prev.deepDiveQuestions,
      deepDiveStatus: s.status ?? prev.deepDiveStatus,
      deepDiveKey: s.key !== undefined ? s.key : prev.deepDiveKey,
    })),

  setStep: (step) => set({ step }),
  nextStep: () => set((s) => ({ step: s.step + 1 })),
  prevStep: () => set((s) => ({ step: Math.max(0, s.step - 1) })),

  // The first-tapped goal is the one that matters most (wires up the previously
  // unset `primaryGoal` signal). Kept in sync as goals are toggled: it's always
  // the current first goal, or null when none remain.
  setGoals: (goals) =>
    set((s) => ({ answers: { ...s.answers, goals, primaryGoal: goals[0] ?? null } })),

  setAnswer: (key, value) =>
    set((s) => ({ answers: { ...s.answers, [key]: value } })),

  setAnswers: (answers) => set({ answers }),
  setInterview: (interview) => set({ interview }),

  setIdentity: (identity) => set({ identity }),
  setStackLevel: (level) => set({ stackLevel: level }),
  setSelectedProducts: (products) => set({ selectedProducts: products }),
  setPlanType: (plan) => set({ planType: plan }),
  setSubscriptionUsage: (usage) => set({ subscriptionUsage: usage }),
  setSubscriptionCustomised: (done) => set({ subscriptionCustomised: done }),
  setRevealedIntroDiscount: (rate) => set({ revealedIntroDiscount: rate }),
  setAiStackMeta: (reasons, personalised) => set({ aiReasons: reasons, stackPersonalised: personalised }),
  setStackReady: (ready) => set({ stackReady: ready }),
  setCatalogue: (products, source) => set({ catalogue: products, catalogueSource: source }),
  setStackBlueprint: (blueprint) => set({ stackBlueprint: blueprint }),
  setCatalogueProducts: (products) => set({ catalogueProducts: products }),
  setConsultExclusions: (consultExclusions) => set({ consultExclusions }),

  toggleProduct: (product) =>
    set((s) => {
      const exists = s.selectedProducts.some(p => p.id === product.id)
      return {
        selectedProducts: exists
          ? s.selectedProducts.filter(p => p.id !== product.id)
          : [...s.selectedProducts, product],
      }
    }),

  reset: () => set({ step: 0, interview: null, stackBlueprint: null, answers: defaultAnswers, identity: null, selectedProducts: [], planType: 'oneoff', subscriptionUsage: {}, subscriptionCustomised: false, revealedIntroDiscount: null, aiReasons: {}, stackPersonalised: false, stackReady: false, deepDiveQuestions: null, deepDiveStatus: 'idle', deepDiveKey: null, consultExclusions: null }),
}), {
  // Persist just the in-progress answers + step so a refresh no longer wipes the
  // quiz (audit §5.3 / drop-off risk #3). Heavy/transient state (catalogue,
  // identity) is deliberately excluded via `partialize`.
  name: 'chrgd-quiz',
  version: 2,
  // Answers from the quiz before this one (version 1) don't fit its questions: start fresh.
  migrate: () => ({ answers: defaultAnswers, step: 0, interview: null, stackBlueprint: null, planType: 'oneoff' as const, savedAt: Date.now() }),
  /*
    A finished box is kept too, so a reload brings the results back rather than
    the first question. Not a consult's: what its safety check ruled out stays
    in the tab, and the box is rebuilt from the consult's own handoff
    (`restoreResultsPage`).
  */
  partialize: (s) => ({
    answers: s.answers,
    step: s.step,
    interview: s.interview,
    stackBlueprint: s.consultExclusions ? null : s.stackBlueprint,
    planType: s.planType,
    savedAt: Date.now(),
  }),
  // A box already in memory (a trip to the shop and back) is the newer one.
  merge: (saved, now) => {
    const kept = (saved ?? {}) as Partial<QuizStore>
    return { ...now, ...kept, stackBlueprint: now.stackBlueprint ?? kept.stackBlueprint ?? null }
  },
  storage: expiringQuizStorage(),
  // Rehydrate manually after mount (ScrollExperience) so server and client both
  // start from defaults — no hydration mismatch from persisted answers.
  skipHydration: true,
}))

/** How long a half-finished quiz survives in the browser. */
export const QUIZ_STATE_TTL_MS = 7 * 24 * 60 * 60 * 1000

/**
 * `localStorage`, with an expiry.
 *
 * Resuming a quiz across a refresh is worth keeping. Keeping it forever is not:
 * what sits in this key is the full answer set, and once the safety screen has
 * been answered that includes whether someone is pregnant, on medication or
 * allergic to shellfish. On a shared laptop or a family tablet that is somebody
 * else's health information sitting in a browser indefinitely, long after the
 * quiz it belonged to was abandoned.
 *
 * A week is well past "I'll come back to this after dinner" and well short of
 * indefinite. Anything older is dropped on read and the visitor starts fresh,
 * which is the same thing that happens to a first-time visitor and needs no
 * separate handling anywhere else.
 *
 * Every access is wrapped: Safari in private mode throws on `localStorage`
 * rather than returning null, and a quiz that cannot start because storage is
 * unavailable would be a far worse bug than one that cannot resume.
 */
function expiringQuizStorage(): PersistStorage<PersistedQuiz> | undefined {
  if (typeof window === 'undefined') return undefined

  return {
    getItem: (name) => {
      try {
        const raw = window.localStorage.getItem(name)
        if (!raw) return null
        const parsed = JSON.parse(raw) as StorageValue<PersistedQuiz>
        const savedAt = parsed?.state?.savedAt
        if (typeof savedAt !== 'number' || Date.now() - savedAt > QUIZ_STATE_TTL_MS) {
          window.localStorage.removeItem(name)
          return null
        }
        return parsed
      } catch {
        return null
      }
    },
    setItem: (name, value) => {
      try {
        window.localStorage.setItem(name, JSON.stringify(value))
      } catch {
        /* storage full or unavailable — the quiz still works, it just won't resume */
      }
    },
    removeItem: (name) => {
      try {
        window.localStorage.removeItem(name)
      } catch {
        /* nothing to do */
      }
    },
  }
}

interface PersistedQuiz {
  answers: QuizAnswers
  step: number
  interview: InterviewState | null
  stackBlueprint: StackBlueprint | null
  planType: PlanType
  /** Stamped on every write; read back to decide whether this is still fresh. */
  savedAt: number
}

/**
 * Whether there's a resumable in-progress quiz in the persisted store — the user
 * had chosen a track/goal and moved past the first screen, but hasn't been shown
 * results this session. Drives the "resume where you left off?" prompt.
 */
export function hasQuizProgress(): boolean {
  const { step, answers } = useQuizStore.getState()
  return step > 0 && (answers.goals.length > 0 || answers.track !== null)
}

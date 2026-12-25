import { suitsDiet } from '@/lib/catalogue/dietary'
import type { CatalogueProduct, DietaryTag } from '@/lib/catalogue/types'
import { circuitOutcome, type StopReason } from '@/lib/consult/circuit'
import type { CircuitFlag } from '@/lib/consult/types'
import type { AgeBracket, Goal, HealthDataConsent, QuizAnswers, SafetyFlag, TrainingFrequency, TrainingType } from '@/lib/types'

/**
 * The Quick quiz's rules: seven screens, each one there because its answer
 * changes the box (`__tests__/earns-its-place.test.ts` holds them to it).
 *
 * What they tapped is kept as they tapped it (`QuizAnswers.quick`), and
 * `quickPatch` turns it into the fields the stack engine already reads. The
 * engine itself is unchanged.
 *
 * The health answers are never kept: only what they rule out, and only with
 * permission (`healthPatch`).
 */
export type QuickStepId = 'goals' | 'follow-up' | 'week' | 'avoid' | 'supps' | 'personal' | 'safety'
export type WeekId = 'none' | 'gym' | 'running' | 'classes'
export type AvoidId = 'dairy' | 'gluten' | 'meat' | 'animal' | 'caffeine'

/** As tapped. Null is not answered; an empty list is "nothing". */
export interface QuickAnswers {
  week: WeekId[] | null
  /** 1 to 6, where 6 is six or seven. */
  days: number | null
  avoid: AvoidId[] | null
  takes: string[] | null
}

export const NO_QUICK: QuickAnswers = { week: null, days: null, avoid: null, takes: null }

export const MAX_GOALS = 3
/** A goal shows only when at least this many products in stock are for it. */
export const MIN_FOR_GOAL = 3
/** Something to avoid shows only when at least this many products are known to be free of it. */
export const MIN_FOR_AVOID = 6

const SLEEP_GOALS: Goal[] = ['sleep-better', 'less-stress']

/** The screens for these goals: the follow-up only when its answer changes the picks. */
export function quickSteps(goals: readonly Goal[]): QuickStepId[] {
  return ['goals', ...(goals.some((g) => SLEEP_GOALS.includes(g)) ? ['follow-up' as const] : []), 'week', 'avoid', 'supps', 'personal', 'safety']
}

/** Tapped on or off, in order. A fourth does nothing: they choose which to drop. */
export function toggleQuickGoal(goals: readonly Goal[], goal: Goal): Goal[] {
  if (goals.includes(goal)) return goals.filter((g) => g !== goal)
  return goals.length >= MAX_GOALS ? [...goals] : [...goals, goal]
}

/** "I don't train" on its own; anything else takes it off. */
export function toggleWeek(week: WeekId[] | null, id: WeekId): WeekId[] | null {
  if (id === 'none') return week?.includes('none') ? null : ['none']
  const now = (week ?? []).filter((w) => w !== 'none')
  const next = now.includes(id) ? now.filter((w) => w !== id) : [...now, id]
  return next.length ? next : null
}

/** A list with a "nothing" on top: `null` picks nothing at all. */
export function toggleOrNothing<T extends string>(list: T[] | null, id: T | null): T[] | null {
  if (id === null) return list?.length === 0 ? null : []
  const now = list ?? []
  const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]
  return next.length ? next : null
}

export const inStock = (p: Pick<CatalogueProduct, 'variants'>): boolean => p.variants.length === 0 || p.variants.some((v) => v.available)

/** Goals too few products in stock are for. None until there's a catalogue to count. */
export function thinGoals(goals: readonly Goal[], products: readonly CatalogueProduct[]): Goal[] {
  if (products.length === 0) return []
  const stocked = products.filter(inStock)
  return goals.filter((g) => stocked.filter((p) => p.goals.includes(g)).length < MIN_FOR_GOAL)
}

const DIET_OF: Partial<Record<AvoidId, DietaryTag>> = { dairy: 'dairy-free', gluten: 'gluten-free', meat: 'vegetarian', animal: 'vegan' }

function freeOf(p: CatalogueProduct, id: AvoidId): boolean {
  const tag = DIET_OF[id]
  return tag ? suitsDiet(p, tag) : !p.hasStimulants
}

/** Products in stock that still fit what they avoid. */
export function stillFit(products: readonly CatalogueProduct[], avoid: readonly AvoidId[]): CatalogueProduct[] {
  return products.filter((p) => inStock(p) && avoid.every((a) => freeOf(p, a)))
}

const AVOID_ORDER: AvoidId[] = ['dairy', 'gluten', 'meat', 'animal', 'caffeine']

/** What can be avoided here, and what too few products are marked for. */
export function avoidOptions(products: readonly CatalogueProduct[]): { offer: AvoidId[]; cannot: AvoidId[] } {
  if (products.length === 0) return { offer: AVOID_ORDER, cannot: [] }
  const offer = AVOID_ORDER.filter((a) => stillFit(products, [a]).length >= MIN_FOR_AVOID)
  return { offer, cannot: AVOID_ORDER.filter((a) => !offer.includes(a)) }
}

const TYPE_OF: Partial<Record<WeekId, TrainingType>> = { gym: 'strength', running: 'cardio', classes: 'sport' }

export function frequencyOf(days: number | null): TrainingFrequency | null {
  if (!days) return null
  if (days <= 2) return '1-2x'
  if (days <= 4) return '3-4x'
  return days === 5 ? '5-6x' : 'daily'
}

const SUPPLEMENTS = ['protein', 'creatine', 'pre-workout']

/** What they tapped, as the fields the stack engine reads. */
export function quickPatch(quick: QuickAnswers): Partial<QuizAnswers> {
  const avoid = quick.avoid ?? []
  const takes = quick.takes ?? []
  const trains = Boolean(quick.week?.length && !quick.week.includes('none'))
  return {
    quick,
    trainingType: trains ? quick.week!.flatMap((w) => TYPE_OF[w] ?? []) : [],
    trainingFocus: quick.week?.includes('none') ? 'none' : quick.week?.includes('running') ? 'running' : quick.week?.includes('classes') ? 'classes' : null,
    trainingFrequency: trains ? frequencyOf(quick.days) : null,
    lifestyle: avoid.includes('animal') ? ['vegan'] : [],
    dietary: avoid.flatMap((a) => (a === 'animal' ? [] : DIET_OF[a] ?? [])),
    caffeineLevel: avoid.includes('caffeine') ? 'none' : null,
    currentSupplements: takes.filter((t) => SUPPLEMENTS.includes(t)),
    currentVitamins: takes.filter((t) => !SUPPLEMENTS.includes(t)),
  }
}

// ── The health check ────────────────────────────────────────────────────────

/** Held on the screen while they answer; never saved. */
export interface QuickHealth {
  answer: 'none' | 'some' | null
  flags: CircuitFlag[]
  consent: HealthDataConsent | null
}

export const NO_HEALTH: QuickHealth = { answer: null, flags: [], consent: null }

/** The catalogue's own marks for these answers, which later swaps are checked against. */
const SAFETY_OF: Partial<Record<CircuitFlag, SafetyFlag>> = {
  'blood-thinners': 'medication',
  'other-prescription': 'medication',
  'weight-meds': 'medication',
  shellfish: 'shellfish',
}

export function healthReady(h: QuickHealth): boolean {
  return h.answer === 'none' || (h.answer === 'some' && h.flags.length > 0 && Boolean(h.consent))
}

/** The same rule as the Amp Consult: a stop, or what to keep out. */
export function healthResult(h: QuickHealth): { stop: StopReason } | { patch: Partial<QuizAnswers> } {
  const clear = { safetyFlags: [], consultExcluded: undefined, healthDataConsent: null }
  if (h.answer !== 'some') return { patch: clear }
  const outcome = circuitOutcome({ circuit: { flags: h.flags, none: false }, healthConsent: h.consent })
  if (outcome.kind === 'stop') return { stop: outcome.reason }
  return {
    patch: {
      safetyFlags: [...new Set(h.flags.flatMap((f) => SAFETY_OF[f] ?? []))],
      consultExcluded: outcome.exclude,
      healthDataConsent: h.consent,
    },
  }
}

export const isUnder18 = (age: AgeBracket | 'under-18' | null): boolean => age === 'under-18'

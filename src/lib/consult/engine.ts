/**
 * Stack engine v2 (build H4).
 *
 * Runs once, after the review and the circuit check, with every answer in:
 *
 *   1. Need scoring   — each goal adds weight to its needs (goal 1 ×3, goal 2
 *                       ×2, goal 3 ×1), and each answer adds more: "hardly
 *                       ever" daylight adds 4 to low-sun, two or more gym days
 *                       add to protein, no oily fish adds to omega, and so on.
 *   2. Hard exclusions — from the circuit check (ingredients), diet (a fully
 *                       plant-based plate means vegan products only) and age.
 *   3. Duplicates     — nothing they already take, one product per family.
 *   4. Doses          — one caffeine source at most, counting the shelf; none
 *                       at all at four or more drinks a day.
 *   5. Tiers          — Essentials = top 3, Standard = top 5, Complete = top
 *                       7–8. Each contains the one below.
 *
 * Pure and deterministic: the same answers and catalogue always give the same
 * three lists, down to the order (ties break on price, then id). Only products
 * that are live and in stock can be picked, so every SKU handed over is
 * buyable at handoff time.
 *
 * Rules decide; nothing here calls an AI.
 */

import { journeyOf } from './journey'
import { pinpointEffects } from './pinpoint/effects'
import { patternEffects } from './patterns/effects'
import { whoOf } from './patterns/round'
import { isOut, leads } from './pinpoint/leads'
import type { PatternId } from './pinpoint/types'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import { inStockOnly } from '@/lib/catalogue/filters'
import { claimsFor } from './claims'
import { goalClaimFor } from '@/lib/results/goal-claims'
import { needClaimFor, patternClaimFor } from '@/lib/results/consult-claims'
import { GOAL_TO_QUIZ } from './adapter'
import { getPricingConfig } from '@/lib/stack-blueprint/pricing'
import { circuitOutcome, type Ingredient } from './circuit'
import { pharmacistNoteFor } from './exclusions'
import { PHARMACIST_HANDOFF_NOTE, WEIGHT_MEDS_NOTES } from './pharmacist-note'
import {
  GOAL_NEEDS,
  GOAL_WEIGHT,
  NEEDS,
  SHELF_CAFFEINE,
  SHELF_COVERS,
  familyOf,
  ingredientsOf,
  kindOf,
  type NeedId,
} from './knowledge'
import { caffeineCount, sleepHours } from './reactions'
import { countsByType, sessionsPerWeek } from './training'
import { readPlate } from './plate'
import { measuredProtein, proteinEvidence } from './protein'
import { GOAL_LABEL, SHELF_LABEL } from './summary'
import type { ConsultAnswers, ConsultGoal } from './types'

export const ENGINE_VERSION = 'engine-4'

/** Caffeinated drinks a day at which nothing with caffeine goes in the stack. */
export const CAFFEINE_CEILING = 4
/** A product has to meet a real need to be picked at all. */
export const MIN_SCORE = 1

/**
 * Where a reason came from (plan Phase 5, claims-aware matching). An answer
 * restated may be said beside any product; a goal, a need or a pattern only
 * where the claims maps back the claim the product carries
 * (`goal-claims.ts`, `consult-claims.ts`).
 */
export type ReasonOrigin =
  | { kind: 'answer' }
  | { kind: 'goal'; goal: ConsultGoal }
  | { kind: 'need' }
  | { kind: 'pattern'; pattern: PatternId }

const ANSWER: ReasonOrigin = { kind: 'answer' }
const NEED: ReasonOrigin = { kind: 'need' }

/** Said when no reason passes the maps: true, and about nothing but their answers. */
export const NEUTRAL_REASON = 'Picked from your answers'

export interface NeedScore {
  total: number
  /** Where the weight came from, in the member's terms — the strongest allowed one becomes the reason. */
  sources: { why: string; weight: number; origin?: ReasonOrigin }[]
}

export type Needs = Record<NeedId, NeedScore>

export interface RankedProduct {
  id: string
  title: string
  score: number
  /** The need it's mainly there for. */
  need: NeedId
  /** Why, restating an answer, or naming a goal, need or pattern the claims maps back. Never a health claim of its own. */
  reason: string
  /** The register claim that backs the reason, to show beside it verbatim; null when it needs none. */
  reasonClaim: string | null
  /** Register claim IDs its kind may carry (see `claims.ts`). */
  claims: string[]
}

export interface ExcludedEntry {
  /** A product id, or an ingredient family like `fish-oil`. */
  what: string
  why: string
}

export interface EngineResult {
  version: typeof ENGINE_VERSION
  ranked: RankedProduct[]
  tiers: { essentials: string[]; standard: string[]; complete: string[] }
  /** Ingredient families ruled out — carried into extras and checkout (H9). */
  excludedIngredients: Ingredient[]
  /** Individual products ruled out, and why. */
  excluded: ExcludedEntry[]
  /** Lines for the handoff screen: what was kept out and skipped. */
  notes: string[]
  flags: { pharmacistNote: boolean; tailored: boolean }
  needs: Needs
  /** Goals nothing in the stack meets. */
  unmetGoals: ConsultGoal[]
  /** What Pinpoint found (plan v5 §6): empty on the other routes. */
  patterns: PinpointOutcome
  /** For each product in Complete, the patterns it's there for. Only products that have one. */
  because: Record<string, PatternId[]>
}

export interface PinpointOutcome {
  pinpointed: PatternId[]
  partly: PatternId[]
  ruled_out: PatternId[]
}

/** What the round settled, in the order the person would read it. */
export function pinpointOutcome(a: ConsultAnswers): PinpointOutcome {
  if (a.route !== 'pinpoint' || !a.pinpoint) return { pinpointed: [], partly: [], ruled_out: [] }
  const all = leads(a)
  const ids = (f: (l: (typeof all)[number]) => boolean) => all.filter(f).map((l) => l.pattern.id)
  return {
    pinpointed: ids((l) => l.state === 'yes'),
    partly: ids((l) => l.state === 'partly'),
    ruled_out: ids((l) => isOut(l) && l.tested > 0),
  }
}

/* ── 1. Needs ───────────────────────────────────────────────────────────── */

/** On weight-loss medication, and opted in to having it shape the stack. */
export function isTailored(a: Pick<ConsultAnswers, 'circuit' | 'tailorConsent'>): boolean {
  return Boolean(a.circuit?.flags.includes('weight-meds') && a.tailorConsent?.accepted)
}

/**
 * Needs that take the first places in Essentials, in this order, for someone
 * tailored on weight-loss medication: protein and a multivitamin, then the
 * product for the symptom that matters most.
 */
export interface Pin {
  need: NeedId
  /** Kinds tried first, in order, before anything else meeting the need. */
  prefer: string[]
}

export function pinnedNeeds(a: ConsultAnswers): Pin[] {
  if (!isTailored(a)) return []
  const symptoms = a.symptoms ?? []
  const gentle = symptoms.includes('nausea') || symptoms.includes('low-appetite')
  const pins: Pin[] = [
    // Nausea or a small appetite: clear whey (or a bar) before a milky shake.
    { need: 'protein', prefer: gentle ? ['protein-clear', 'protein-bar', 'protein-plant'] : [] },
    { need: 'basics', prefer: ['multivitamin'] },
  ]
  if (symptoms.includes('constipation')) pins.push({ need: 'gut', prefer: ['fibre'] })
  if (symptoms.includes('nausea')) pins.push({ need: 'hydration', prefer: ['electrolytes'] })
  return pins
}

/**
 * Protein that suits a queasy stomach or a small appetite: clear whey over a
 * milky shake, and never a mass gainer. Returns why a kind is out, or null.
 */
function proteinOut(a: ConsultAnswers, group: string): string | null {
  if (!isTailored(a)) return null
  const symptoms = a.symptoms ?? []
  if (symptoms.includes('nausea') && (group === 'protein-whey' || group === 'protein-mass')) return 'clear whey sits easier than a milky shake when you feel queasy'
  if (symptoms.includes('low-appetite') && group === 'protein-mass') return 'a mass gainer is too much when your appetite is low'
  return null
}

export function scoreNeeds(a: ConsultAnswers): Needs {
  const needs = Object.fromEntries(NEEDS.map((n) => [n, { total: 0, sources: [] }])) as unknown as Needs
  const add = (need: NeedId, weight: number, why: string, origin: ReasonOrigin = ANSWER) => {
    if (weight <= 0) return
    needs[need].total += weight
    needs[need].sources.push({ why, weight, origin })
  }

  a.goals.slice(0, 3).forEach((goal, i) => {
    const w = GOAL_WEIGHT[i]
    const why = i === 0 ? `${GOAL_LABEL[goal]} is your top goal` : `${GOAL_LABEL[goal]} is one of your goals`
    for (const [need, base] of Object.entries(GOAL_NEEDS[goal]) as [NeedId, number][]) add(need, base * w, why, { kind: 'goal', goal })
  })

  // Training.
  const by = countsByType(a.training)
  const gym = by.gym
  const endurance = by.cardio + by.sport
  const sessions = sessionsPerWeek(a.training)
  if (gym >= 2) {
    add('protein', 2 + (gym - 2), `You're in the gym ${gym} days a week`)
    add('strength', gym >= 3 ? 2 : 1, `You're in the gym ${gym} days a week`)
  }
  if (sessions >= 4) {
    add('recovery', 2, `You train ${sessions} days a week`)
    add('hydration', 1, `You train ${sessions} days a week`)
  }
  if (endurance >= 2) add('hydration', 2, `${endurance} cardio or sport days a week`)
  if (a.intensity === 'hard' && sessions > 0) {
    add('recovery', 1, 'Most sessions are flat out')
    add('hydration', 1, 'Most sessions are flat out')
  }

  // What the training is for (builders only, batch 5). Ignored if the goals
  // or age have since changed and the question no longer applies.
  const journey = journeyOf(a)
  if (journey === 'builder' && a.aim) {
    if (a.aim === 'muscle') {
      add('protein', 3, 'You’re training to build muscle')
      add('strength', 2, 'You’re training to build muscle')
    } else if (a.aim === 'strength') {
      add('strength', 3, 'You’re training to get stronger')
      add('protein', 1, 'You’re training to get stronger')
    } else if (a.aim === 'sport') {
      add('recovery', 2, 'You’re training for your sport')
      add('hydration', 1, 'You’re training for your sport')
    } else if (a.aim === 'fitness') {
      // Staying fit (the clarity pass): nothing on top of what their week already says.
    } else {
      add('hydration', 2, 'You’re training to go further')
      add('recovery', 1, 'You’re training to go further')
      add('energy', 1, 'You’re training to go further')
    }
  }

  // What's got harder lately (active agers only, batch 5).
  if (journey === 'ager' && a.changes) {
    const changes = a.changes
    if (changes.includes('getting-about')) add('joints', 3, 'Getting about is harder than it was', NEED)
    if (changes.includes('strength')) {
      add('protein', 2, 'Keeping your strength up', NEED)
      add('strength', 1, 'Keeping your strength up', NEED)
    }
    if (changes.includes('staying-sharp')) {
      add('focus', 2, 'Staying sharp matters to you', NEED)
      add('omega', 1, 'Staying sharp matters to you', NEED)
    }
    if (changes.includes('energy')) {
      add('energy', 2, 'Your energy flags through the day', NEED)
      add('b12-iron', 1, 'Your energy flags through the day', NEED)
    }
    if (changes.includes('sleeping-through')) add('sleep', 2, 'You’re waking in the night', NEED)
  }

  // Pinpoint (plan v5): what the person confirmed, in its own words.
  for (const { lead, factor } of pinpointEffects(a)) {
    for (const { need, weight } of lead.pattern.effects) add(need, weight * factor, lead.pattern.because, { kind: 'pattern', pattern: lead.pattern.id })
  }

  // The pattern-led consult (phase 4): what Amp's round found, each in its own
  // words. Said only where the need it meets has an approved claim, like any need.
  for (const { pattern, factor } of patternEffects(a)) {
    for (const [need, weight] of Object.entries(pattern.needs) as [NeedId, number][]) add(need, weight * factor, pattern.because ?? NEUTRAL_REASON, NEED)
  }

  // Weight-loss medication, with the tailoring opt-in (plan v4, A4). The
  // reasons never name the medication: they're kept with the stack.
  if (isTailored(a)) {
    add('protein', 8, 'To keep your protein up while you’re eating less', NEED)
    add('basics', 6, 'To cover the basics while you’re eating less', NEED)
    const symptoms = a.symptoms ?? []
    if (symptoms.includes('constipation')) add('gut', 6, 'To help keep things moving', NEED)
    if (symptoms.includes('nausea')) add('hydration', 5, 'To keep your fluids and salts up when you feel queasy', NEED)
    if (symptoms.includes('tiredness')) add('b12-iron', 4, 'For the tiredness you mentioned', NEED)
    if (sessions >= 3) add('strength', 4, `You train ${sessions} times a week`)
  }

  // Energy.
  if (a.energy !== null && a.energy <= 4) {
    add('energy', a.energy <= 2 ? 3 : 2, `Afternoon energy at ${a.energy}/10`, NEED)
    add('basics', 1, `Afternoon energy at ${a.energy}/10`, NEED)
  }

  // Sleep.
  if (a.sleep) {
    const h = sleepHours(a.sleep)
    if (h < 7) add('sleep', h < 6 ? 3 : 2, `About ${h} hours a night`, NEED)
    if (a.sleep.quality === 'broken') {
      add('sleep', 2, 'Your sleep is restless', NEED)
      add('stress', 1, 'Your sleep is restless', NEED)
    }
  }

  // Daylight.
  if (a.daylight === 'hardly') add('low-sun', 4, 'You hardly ever get daylight')
  else if (a.daylight === 'some') add('low-sun', 2, 'You only get daylight some days')
  if (a.age === '55-64' || a.age === '65-plus') {
    add('low-sun', 1, 'Vitamin D needs rise with age', NEED)
    add('joints', 1, 'Joints need more care with age', NEED)
  }

  // Caffeine.
  if (caffeineCount(a.caffeine) >= CAFFEINE_CEILING) add('sleep', 1, `${caffeineCount(a.caffeine)} caffeinated drinks a day`, NEED)

  // Food.
  if (a.plate && a.plate.length > 0) {
    const plate = readPlate(a.plate)
    if (plate.noOilyFish) add('omega', 3, 'No oily fish most weeks')
    if (plate.plantBased) {
      add('b12-iron', 3, 'Your plate is fully plant-based')
      add('protein', 1, 'Your plate is fully plant-based')
    }
    if (a.plate.length < 4) add('basics', 2, 'A narrow plate most weeks')
    if (!a.plate.includes('greens') && !a.plate.includes('fruit')) {
      add('basics', 1, 'Not much fruit or veg most weeks')
      add('gut', 1, 'Not much fruit or veg most weeks')
    }
  }

  // The protein check (Phase 5 proposal 2): a measured gap is the protein
  // need's source, their own answer restated. A met target adds nothing.
  const measured = measuredProtein(a)
  if (measured?.verdict === 'big-gap') add('protein', 4, proteinEvidence(measured))
  else if (measured?.verdict === 'small-gap') add('protein', 2, proteinEvidence(measured))

  // Body.
  const spots = a.body ?? []
  if (spots.length) {
    add('joints', Math.min(6, spots.length * 1.5), `Stiff or sore ${spots.length === 1 ? 'spot' : 'spots'} to look after`, NEED)
    add('collagen', 1, 'Stiff or sore spots to look after', NEED)
  }

  return needs
}

/* ── 2–4. Exclusions, duplicates, doses ─────────────────────────────────── */

interface Candidate {
  product: CatalogueProduct
  score: number
  need: NeedId
  reason: string
  reasonClaim: string | null
  ingredients: Set<Ingredient>
}

/** How well a product meets this person's needs (0 when it meets none of them). For the offer's hero and bonus. */
export function needsFit(product: CatalogueProduct, needs: Needs): number {
  return score(product, needs)?.score ?? 0
}

function score(product: CatalogueProduct, needs: Needs): Omit<Candidate, 'ingredients'> | null {
  const kind = kindOf(product)
  if (!kind) return null
  let total = 0
  let top: { need: NeedId; value: number } | null = null
  for (const [need, affinity] of Object.entries(kind.meets) as [NeedId, number][]) {
    const value = needs[need].total * affinity
    total += value
    if (value > 0 && (!top || value > top.value)) top = { need, value }
  }
  if (!top || total < MIN_SCORE) return null
  const { reason, reasonClaim } = reasonFor(product, needs, top.need)
  return { product, score: Math.round(total * 100) / 100, need: top.need, reason, reasonClaim }
}

/**
 * The reason a product is in the stack, claims-aware (plan Phase 5): the
 * strongest source behind the need it's there for, then behind the other
 * needs it meets, that may be said beside it. An answer restated always may;
 * a goal, a need or a pattern only where the claims maps back the claim this
 * product carries, and that claim goes with it. None: `NEUTRAL_REASON`.
 */
export function reasonFor(product: CatalogueProduct, needs: Needs, first: NeedId): { reason: string; reasonClaim: string | null } {
  const kind = kindOf(product)
  const order = [first, ...(Object.keys(kind?.meets ?? {}) as NeedId[]).filter((n) => n !== first).sort((x, y) => needs[y].total * (kind?.meets[y] ?? 0) - needs[x].total * (kind?.meets[x] ?? 0))]
  for (const need of order) {
    const sources = [...needs[need].sources].sort((x, y) => y.weight - x.weight || x.why.localeCompare(y.why))
    for (const source of sources) {
      const claim = claimForReason(source.origin ?? ANSWER, need, product)
      if (claim !== undefined) return { reason: source.why, reasonClaim: claim }
    }
  }
  return { reason: NEUTRAL_REASON, reasonClaim: null }
}

/** The claim a reason needs beside it: a claim id, null for "none needed", undefined for "may not be said". */
function claimForReason(origin: ReasonOrigin, need: NeedId, product: CatalogueProduct): string | null | undefined {
  if (origin.kind === 'answer') return claimsFor(product.swapGroup)[0] ?? null
  if (origin.kind === 'goal') return goalClaimFor(GOAL_TO_QUIZ[origin.goal], product)?.id ?? undefined
  if (origin.kind === 'pattern') return patternClaimFor(origin.pattern, product)?.id ?? undefined
  return needClaimFor(need, product)?.id ?? undefined
}

/**
 * Everything that keeps a product out for this person, in one place: the
 * circuit check's families, the lifestyle keep-outs (caffeine with a sleep
 * goal, at the caffeine ceiling, at 65 and over), what a confirmed pattern keeps out, a
 * non-vegan product on a plant-based plate, the tailoring swaps, and what they
 * already take. The engine ranks only what clears it, and the offer's hero and
 * bonus (`lib/offer`) are held to the same gate, so the two can never disagree.
 *
 * Call only after the circuit check has passed (the engine checks).
 */
export interface ConsultGate {
  /** Ingredient families kept out. */
  exclude: Set<Ingredient>
  /** Why each family is out, in the member's terms. */
  why: Partial<Record<Ingredient, string>>
  /** Why this product is kept out, or null when it may be offered. Family limits (one caffeine source) are the engine's walk, not this. */
  keepOut(product: CatalogueProduct): string | null
}

export function consultGate(a: ConsultAnswers): ConsultGate {
  const outcome = circuitOutcome(a)
  if (outcome.kind === 'stop') throw new Error(`Consult gate asked for after a circuit stop (${outcome.reason})`)
  const exclude = new Set<Ingredient>(outcome.exclude)
  const why: Partial<Record<Ingredient, string>> = { ...outcome.reasons }

  const drinks = caffeineCount(a.caffeine)
  const shelf = a.shelf ?? []
  if (drinks >= CAFFEINE_CEILING) {
    exclude.add('caffeine')
    exclude.add('stimulant')
    why.caffeine ??= `you already have ${drinks} caffeinated drinks a day`
  }
  if (a.goals.includes('sleep')) {
    exclude.add('caffeine')
    why.caffeine ??= 'sleep is one of your goals'
  }
  if (a.age === '65-plus') {
    exclude.add('stimulant')
    exclude.add('caffeine')
    why.stimulant ??= 'stimulants are best avoided at 65 and over'
    why.caffeine ??= 'stimulants are best avoided at 65 and over'
  }

  // A pattern the person said was them can keep things out (plan v5): being
  // wired and tired keeps caffeine out, whatever the goals.
  for (const { lead } of pinpointEffects(a)) {
    if (lead.state !== 'yes' || !lead.pattern.keepOut) continue
    for (const i of lead.pattern.keepOut.ingredients) {
      exclude.add(i)
      why[i] ??= lead.pattern.keepOut.why
    }
  }
  // And in the pattern-led consult, a finding they didn't say "Not quite" to.
  for (const { pattern, found } of patternEffects(a)) {
    if (!found || !pattern.keepOut) continue
    for (const i of pattern.keepOut) {
      exclude.add(i)
      if (pattern.keepOutWhy) why[i] ??= pattern.keepOutWhy
    }
  }


  const plantBased = a.plate ? readPlate(a.plate).plantBased : false
  const trains = whoOf(a).trains === true
  return {
    exclude,
    why,
    keepOut(product) {
      const hit = [...ingredientsOf(product)].find((i) => exclude.has(i))
      if (hit) return why[hit] ?? 'ruled out by your circuit check'
      if (plantBased && !product.dietaryTags.includes('vegan')) return 'it isn’t vegan and your plate is fully plant-based'
      // A pre-workout is for training: wanting more energy isn't a reason for one on its own.
      if (familyOf(product) === 'pre-workout' && !(trains && a.goals.includes('performance'))) return trains ? 'performance isn’t one of your goals' : 'it’s made for training'
      const unsuited = proteinOut(a, product.swapGroup)
      if (unsuited) return unsuited
      const covered = shelf.find((s) => SHELF_COVERS[s].includes(product.swapGroup))
      if (covered) return `you already take ${SHELF_LABEL[covered].toLowerCase()}`
      return null
    },
  }
}

export function runStackEngine(a: ConsultAnswers, catalogue: CatalogueProduct[]): EngineResult {
  if (a.age === 'under-18') throw new Error('Stack engine called for an under-18 consult')
  const outcome = circuitOutcome(a)
  if (outcome.kind === 'stop') {
    // Belt and braces: the flow never calls the engine after a stop.
    throw new Error(`Stack engine called after a circuit stop (${outcome.reason})`)
  }

  const needs = scoreNeeds(a)
  const excluded: ExcludedEntry[] = []
  const notes: string[] = []
  const gate = consultGate(a)
  const { exclude } = gate
  const shelf = a.shelf ?? []
  const shelfCaffeine = shelf.some((s) => SHELF_CAFFEINE.includes(s))
  const minLinePrice = getPricingConfig().minQuizProductPrice

  const pool = inStockOnly(catalogue).filter((p) => !p.isSubscriptionOnly && (minLinePrice <= 0 || p.basePrice >= minLinePrice))

  const candidates: Candidate[] = []
  for (const product of pool) {
    const scored = score(product, needs)
    if (!scored) continue
    const ingredients = ingredientsOf(product)
    const out = gate.keepOut(product)
    if (out) {
      excluded.push({ what: product.id, why: out })
      continue
    }
    candidates.push({ ...scored, ingredients })
  }

  // Rank: score, then cheaper first, then id — fully deterministic.
  candidates.sort((x, y) => y.score - x.score || x.product.basePrice - y.product.basePrice || x.product.id.localeCompare(y.product.id))

  // Walk the ranking, keeping one per family and one caffeine source at most.
  const picked: Candidate[] = []
  const families = new Set<string>()
  let caffeineSources = shelfCaffeine ? 1 : 0

  // Pinned needs first (weight-loss medication): the best product for each,
  // in order, so they lead Essentials. Nothing pinned is caffeinated.
  for (const { need, prefer } of pinnedNeeds(a)) {
    const free = (c: Candidate) => !picked.some((p) => p.product.id === c.product.id) && !families.has(familyOf(c.product)) && !c.ingredients.has('caffeine')
    const meets = (c: Candidate) => c.need === need || (kindOf(c.product)?.meets[need] ?? 0) >= 0.5
    const best =
      prefer.map((group) => candidates.find((c) => free(c) && c.product.swapGroup === group)).find(Boolean) ??
      candidates.find((c) => free(c) && meets(c))
    if (!best) continue
    families.add(familyOf(best.product))
    picked.push({ ...best, need, ...reasonFor(best.product, needs, need) })
  }

  for (const c of candidates) {
    if (picked.some((p) => p.product.id === c.product.id)) continue
    const family = familyOf(c.product)
    if (families.has(family)) continue
    if (c.ingredients.has('caffeine')) {
      if (caffeineSources >= 1) {
        excluded.push({ what: c.product.id, why: shelfCaffeine ? 'your pre-workout is already a caffeine source' : 'one caffeine source is enough' })
        continue
      }
      caffeineSources++
    }
    families.add(family)
    picked.push(c)
    if (picked.length === 8) break
  }

  // Complete is 7, or 8 when the eighth still clearly earns its place.
  const completeSize = picked.length >= 8 && picked[7].score >= picked[0].score * 0.25 ? 8 : Math.min(7, picked.length)
  const ids = picked.map((c) => c.product.id)
  const tiers = {
    essentials: ids.slice(0, Math.min(3, ids.length)),
    standard: ids.slice(0, Math.min(5, ids.length)),
    complete: ids.slice(0, completeSize),
  }
  const ranked: RankedProduct[] = picked.slice(0, completeSize).map((c) => ({
    id: c.product.id,
    title: c.product.title,
    score: c.score,
    need: c.need,
    reason: c.reason,
    reasonClaim: c.reasonClaim,
    claims: claimsFor(c.product.swapGroup),
  }))

  // Notes for the handoff screen, in the member's terms: what was kept out or
  // skipped, by name, and why. Only products that would otherwise have made
  // the stack are worth a line — everything else was never in the running.
  const excludedIngredients = [...exclude].sort()
  const titleOf = new Map(pool.map((p) => [p.id, p.shortName || p.title]))
  const cutoff = picked.length ? picked[Math.min(picked.length, completeSize) - 1].score : 0
  const scoreOf = new Map(pool.map((p) => [p.id, score(p, needs)?.score ?? 0]))
  const byReason = new Map<string, string[]>()
  for (const e of excluded) {
    if ((scoreOf.get(e.what) ?? 0) < cutoff) continue
    const list = byReason.get(e.why) ?? []
    list.push(titleOf.get(e.what) ?? e.what)
    byReason.set(e.why, list)
  }
  for (const [reason, titles] of byReason) {
    const names = [...new Set(titles)].join(', ')
    notes.push(reason.startsWith('you already take') ? `Skipped: ${names}, because ${reason}` : `Kept out: ${names}, because ${reason}`)
  }
  if (outcome.pharmacistNote) {
    // Worded for the medicine they told us about (`pharmacist-note.ts`).
    notes.push(PHARMACIST_HANDOFF_NOTE[pharmacistNoteFor(outcome.exclude)])
  }
  if (a.circuit?.flags.includes('weight-meds')) {
    // Plan v4, A4: both need pharmacist sign-off before launch (`pharmacist-note.ts`).
    notes.push(...WEIGHT_MEDS_NOTES)
  }

  const unmetGoals = a.goals.filter((goal) => {
    const wanted = Object.keys(GOAL_NEEDS[goal]) as NeedId[]
    return !ranked.some((r) => wanted.includes(r.need))
  })

  return {
    version: ENGINE_VERSION,
    ranked,
    tiers,
    excludedIngredients,
    excluded,
    notes,
    flags: { pharmacistNote: outcome.pharmacistNote, tailored: isTailored(a) },
    needs,
    unmetGoals,
    patterns: pinpointOutcome(a),
    because: becauseOf(a, ranked),
  }
}

/** Which of the patterns that shaped the stack each product answers: the ones whose needs it meets. */
function becauseOf(a: ConsultAnswers, ranked: RankedProduct[]): Record<string, PatternId[]> {
  const effects = pinpointEffects(a)
  const out: Record<string, PatternId[]> = {}
  for (const r of ranked) {
    const ids = effects.filter(({ lead }) => lead.pattern.effects.some((e) => e.need === r.need)).map(({ lead }) => lead.pattern.id)
    if (ids.length) out[r.id] = ids
  }
  return out
}

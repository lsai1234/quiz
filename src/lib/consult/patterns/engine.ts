/**
 * Amp's pattern engine, phase 3: scoring, narrowing in, and knowing when to stop.
 *
 * ── Traits ───────────────────────────────────────────────────────────────────
 * Every answer adds evidence to one or more traits: +w towards the trait being
 * there, −w away from it. A trait's score is the sum; its value is that score
 * squashed into −1…1 (tanh(score / 3)): one clear answer (w 2) reads 0.58, two
 * agreeing ones 0.87, two that disagree cancel out. Answers the consult already
 * has (sleep hours, the plate, the training week…) come in as measured
 * evidence the same way.
 *
 * Each trait also keeps its evidence beyond chance ("lift"): what each answer
 * said, minus what a random pick of that question's options would have said.
 * It's what stops a run of lucky taps from adding up to a finding.
 *
 * ── Patterns ─────────────────────────────────────────────────────────────────
 * A pattern is read from its signature: must-haves, "one of" must-haves,
 * backing clues and rule-outs. It is
 *
 *   ruled out  a must-have firmly against, every "one of" firmly against, or a
 *              rule-out firmly there
 *   likely     nothing missing (see `Missing`): each must-have clearly there,
 *              on separate answers (or one measured) and not contradicted;
 *              enough of the wider signature showing; enough evidence beyond
 *              chance in all (a higher bar when the person's answers have
 *              pulled both ways); and for a cause, two areas of life or two
 *              kinds of question
 *   possible   a must-have or "one of" leaning its way
 *   unknown    otherwise
 *
 * A likely pattern is confirmed once its answers come from two different
 * angles (direct, indirect, flipped or measured).
 *
 * ── Choosing the next question ───────────────────────────────────────────────
 * Sweep: broad openers, one per area (two for the busiest), varied per
 * consult, plus the mood check every consult gets. Then focus: the strongest
 * open lead, asking whatever best settles it against its lookalikes, until it
 * is likely, set aside, or nothing more would move it; then the next lead.
 * With nothing open it looks around a little for anything not yet screened,
 * then stops. Never more than 35 questions.
 *
 * Checked against simulated people in `__tests__/engine.test.ts`: honest people
 * with planted patterns, people with nothing going on, people who agree with
 * everything, and people tapping at random.
 *
 * Deterministic: the same answers and seed always give the same questions.
 * Pure: no React, no storage.
 */

import { QUESTIONS, QUESTION_BY_ID, type Evidence, type QuestionDef, type QuestionKind } from './questions'
import { TRAITS, TRAIT_BY_ID, type TraitId } from './traits'
import { PATTERNS, type PatternId } from './patterns'
import { COMPLAINTS } from './complaints'
import { AREAS } from './sources'
import type { AreaId, Cue, PatternDef, TraitDef } from './types'
import type { AgeBand } from '../types'

export const LIMITS = {
  /** The most anyone is asked. */
  maxAnswers: 35,
  /** "See my results" from here. */
  resultsFrom: 8,
  /** With a lead still open: below this expected movement, another question isn't worth asking. */
  stopGain: 0.35,
  /** With nothing open: only a question that could turn something up is worth asking. */
  exploreGain: 1.2,
  /** With nothing open, looking around stops here; an open lead can still go on to the most. */
  lookAroundUntil: 24,
  /** At least this many after the sweep before stopping early. */
  minAfterSweep: 4,
} as const

/** How sure a trait has to be to count, and to lean. */
export const KNOWN = 0.5
export const LEANS = 0.3
/**
 * A must-have needs more than "known": about one clear answer and another that
 * agrees (a score of 3, which reads 0.76). Two faint hints don't get there.
 */
export const FIRM = 0.7
/** And more than chance would give: see `TraitReading.lift`. */
export const LIFT = 2

export interface Answer {
  /** Question id. */
  q: string
  /** Option id. */
  o: string
}

export interface Who {
  trains: boolean
  female: boolean
  age: AgeBand | null
}

/** Evidence read from the consult's own answers. */
export interface Measured extends Evidence {
  /** What it was read from, in words: "your sleep window". */
  from: string
}

export interface EngineInput {
  measured: Measured[]
  answers: Answer[]
  who: Who
  /** Shuffles the sweep; the consult id, so a refresh doesn't reshuffle. */
  seed: string
}

export type Angle = QuestionKind | 'measured'

/** One piece of evidence, and where it came from. */
export interface Support {
  trait: TraitId
  high: boolean
  w: number
  angle: Angle
  /** A question and option, or what a measured trait was read from. */
  questionId?: string
  optionId?: string
  from?: string
  /** A plain "Me" from someone who has said "Me" to nearly everything: shown, but not relied on. */
  discounted?: boolean
}

export interface TraitReading {
  id: TraitId
  score: number
  value: number
  support: Support[]
  /**
   * The evidence beyond chance, towards the trait being there: for each answered
   * question that could have said something about it, what the answer said
   * minus what a random pick of its options says on average. Tapping at random,
   * or picking the busiest-sounding option every time, adds up to about nothing.
   */
  lift: number
  /** How many answered questions could have said something about it. */
  asked: number
}

export type Traits = Record<TraitId, TraitReading>

/* ── Traits ─────────────────────────────────────────────────────────────── */

const squash = (score: number) => Math.tanh(score / 3)

const signed = (e: Evidence) => (e.high ? e.w : -e.w)

/** For each question, what a random pick of its (answerable) options says about each trait it touches. */
const CHANCE = new Map<string, Map<TraitId, number>>(
  QUESTIONS.map((q) => {
    const answerable = q.options.filter((o) => o.evidence.length > 0)
    const mean = new Map<TraitId, number>()
    for (const o of answerable) for (const e of o.evidence) mean.set(e.trait, (mean.get(e.trait) ?? 0) + signed(e) / answerable.length)
    return [q.id, mean]
  }),
)

/**
 * Saying "Me" to nearly every statement says more about answering than about
 * the person. Honest runs top out around two in three, even with several
 * things going on.
 */
const AGREEING = { statements: 4, share: 0.8 }
const acquiescent = new WeakMap<Traits, true>()

export function readTraits(input: Pick<EngineInput, 'measured' | 'answers'>): Traits {
  const out = Object.fromEntries(TRAITS.map((t) => [t.id, { id: t.id, score: 0, value: 0, support: [] as Support[], lift: 0, asked: 0 }])) as Traits
  const add = (s: Support) => {
    const r = out[s.trait]
    if (!r) return
    r.score += s.high ? s.w : -s.w
    r.support.push(s)
  }
  for (const m of input.measured) {
    add({ trait: m.trait, high: m.high, w: m.w, angle: 'measured', from: m.from })
    if (out[m.trait]) out[m.trait].lift += signed(m)
  }
  const statements = input.answers.filter((a) => QUESTION_BY_ID[a.q]?.format === 'statement')
  const agreeing = statements.length >= AGREEING.statements && statements.filter((a) => a.o === 'me').length >= AGREEING.share * statements.length
  for (const a of input.answers) {
    const q = QUESTION_BY_ID[a.q]
    const o = q?.options.find((x) => x.id === a.o)
    if (!q || !o) continue
    const discounted = agreeing && q.format === 'statement' && q.kind !== 'flipped' && o.id === 'me'
    for (const e of o.evidence) add({ trait: e.trait, high: e.high, w: e.w, angle: q.kind, questionId: q.id, optionId: o.id, ...(discounted ? { discounted } : {}) })
    // "Rather not say" tells nothing, so it moves nothing, chance included.
    if (!o.evidence.length || discounted) continue
    for (const [trait, mean] of CHANCE.get(q.id) ?? []) {
      const said = o.evidence.filter((e) => e.trait === trait).reduce((n, e) => n + signed(e), 0)
      if (!out[trait]) continue
      out[trait].lift += said - mean
      out[trait].asked++
    }
  }
  for (const r of Object.values(out)) r.value = squash(r.score)
  if (agreeing) acquiescent.set(out, true)
  return out
}

/* ── Patterns ───────────────────────────────────────────────────────────── */

export type PatternState = 'likely' | 'possible' | 'ruled-out' | 'unknown'

export interface Clue {
  trait: TraitId
  high: boolean
  /** How strongly the answers point this way, 0–1. */
  strength: number
  /** The answers behind it, only those pointing this way. */
  support: Support[]
}

export interface PatternReading {
  id: PatternId
  state: PatternState
  /** A rough strength, for ranking and for the head-to-head. */
  score: number
  confirmed: boolean
  /** Signature cues the answers point towards. */
  clues: Clue[]
  /** Signature cues the answers point against, and rule-outs that are there. */
  against: Clue[]
  angles: Angle[]
  areas: AreaId[]
  /** Separate answers behind the clues. */
  answers: number
  /** What it still needs before Amp would call it (empty once likely, or when ruled out). */
  missing: Missing[]
}

/**
 * What a pattern still needs, in the order a person would fix it:
 *   unasked       a must-have nobody has asked about yet
 *   faint         a must-have leaning its way, but not clearly
 *   one-answer    a must-have resting on one answer (or on plain agreeing)
 *   contradicted  a must-have the answers point both ways on
 *   backing       too little of the wider signature showing, or too much of it absent
 *   evidence      not enough beyond chance in all, for this person's answers
 *   one-angle     a cause seen from one area of life and one kind of question only
 */
export type Missing = 'unasked' | 'faint' | 'one-answer' | 'contradicted' | 'backing' | 'evidence' | 'one-angle'

const PATTERN_DEF = new Map((PATTERNS as PatternDef[]).map((p) => [p.id as PatternId, p]))

const align = (c: Cue, traits: Traits) => (c.high ? 1 : -1) * (traits[c.trait as TraitId]?.value ?? 0)

/** "Me" to a plain statement: the one answer an agree-with-everything run gives every time. */
function plainAgreement(s: Support): boolean {
  if (!s.questionId) return false
  const q = QUESTION_BY_ID[s.questionId]
  return q?.format === 'statement' && q.kind !== 'flipped' && s.optionId === 'me'
}

/**
 * A must-have has to stand on its own feet: a measured answer, or two
 * separate answers pointing its way with little pointing the other, at least
 * one of them more than a plain "Me" (a choice, or a flipped statement answered
 * the telling way). One answer, however strong, isn't a finding, and nor is a
 * run of agreeing.
 */
export function solid(c: Cue, traits: Traits): boolean {
  const t = traits[c.trait as TraitId]
  const toward = t.support.filter((s) => s.high === c.high && !s.discounted)
  if (toward.some((s) => s.angle === 'measured')) return true
  if ((c.high ? t.lift : -t.lift) < LIFT) return false
  const answers = new Set(toward.map((s) => s.questionId)).size
  const forW = toward.reduce((n, s) => n + s.w, 0)
  const againstW = t.support.filter((s) => s.high !== c.high).reduce((n, s) => n + s.w, 0)
  return answers >= 2 && forW >= 3 && toward.some((s) => s.w >= 2) && forW >= 3 * againstW && toward.some((s) => !plainAgreement(s))
}

/**
 * A backing clue that counts: clearly there, and more than chance would say
 * (or measured). Two of these, from the pattern's wider signature, are what
 * make a finding more than its must-haves.
 */
function backs(c: Cue, traits: Traits): boolean {
  const t = traits[c.trait as TraitId]
  if (align(c, traits) < KNOWN) return false
  if (t.support.some((s) => s.angle === 'measured' && s.high === c.high)) return true
  return (c.high ? t.lift : -t.lift) >= 1
}
const BACKING = 2
/**
 * All the evidence beyond chance across the signature, for and against: a real
 * pattern keeps adding up as Amp asks around it; a run of lucky answers doesn't.
 */
export const NET = 10
const liftFor = (c: Cue, traits: Traits) => (c.high ? 1 : -1) * traits[c.trait as TraitId].lift
export function netLift(p: PatternDef, traits: Traits): number {
  let n = 0
  for (const c of p.must) n += liftFor(c, traits)
  if (p.mustAny?.length) n += Math.max(...p.mustAny.map((c) => liftFor(c, traits)))
  // Not every backing clue is there for everyone: one that isn't costs a little, not a lot.
  for (const c of p.backedBy) n += Math.max(-1, liftFor(c, traits))
  return n
}
function backingOf(p: PatternDef, traits: Traits) {
  const yes = p.backedBy.filter((c) => backs(c, traits)).length
  const no = p.backedBy.filter((c) => align(c, traits) <= -KNOWN).length
  // A signpost's must-haves already say "see someone"; one backing clue will do.
  const need = p.backedBy.length >= 4 && p.kind !== 'signpost' ? BACKING : 1
  const enough = yes >= need && no <= yes + 1
  return { yes, no, enough, ok: enough && netLift(p, traits) >= netNeeded(traits) }
}

/* ── Answers that pull both ways ────────────────────────────────────────── */

const MUST_TRAITS = [...new Set((PATTERNS as PatternDef[]).flatMap((p) => [...p.must, ...(p.mustAny ?? [])].map((c) => c.trait as TraitId)))]

/**
 * How many must-haves the person's own answers point both ways on. Everyone
 * has a few (a "sometimes" here, a change of mind there); honest runs
 * almost never pass three, while tapping at random passes it most of the
 * time. Like a questionnaire's consistency check, it doesn't accuse anyone of
 * anything: it just raises the bar for calling a pattern.
 */
export function mixedSignals(traits: Traits): number {
  let n = 0
  for (const id of MUST_TRAITS) {
    const answered = traits[id].support.filter((s) => s.questionId && !s.discounted)
    const forW = answered.filter((s) => s.high).reduce((x, s) => x + s.w, 0)
    const againstW = answered.filter((s) => !s.high).reduce((x, s) => x + s.w, 0)
    if (forW >= 1 && againstW >= 1) n++
  }
  return n
}
export const MIXED = { allowed: 2, perExtra: 2, stopAt: 5 }
const netCache = new WeakMap<Traits, number>()
/** The evidence a finding needs, raised when answers have pulled both ways. */
export function netNeeded(traits: Traits): number {
  let n = netCache.get(traits)
  if (n === undefined) {
    n = NET + MIXED.perExtra * Math.max(0, mixedSignals(traits) - MIXED.allowed)
    netCache.set(traits, n)
  }
  return n
}

function clueOf(c: Cue, traits: Traits, strength: number): Clue {
  const t = traits[c.trait as TraitId]
  // Only the answers that point the way the clue reads.
  const pointing = (s: Support) => (c.high ? s.high : !s.high) === (strength >= 0)
  return { trait: c.trait as TraitId, high: c.high, strength: Math.abs(strength), support: t.support.filter(pointing) }
}

/** The score alone: cheap, for weighing questions. */
export function patternScore(p: PatternDef, traits: Traits): number {
  let score = 0
  for (const c of p.must) score += 2 * align(c, traits)
  if (p.mustAny?.length) score += 2 * Math.max(...p.mustAny.map((c) => align(c, traits)))
  for (const c of p.backedBy) score += 0.75 * align(c, traits)
  for (const c of p.ruledOutBy) if (align(c, traits) >= KNOWN) score -= 4
  return score
}

/** Clearly so: one strong answer (≥ 0.75), or a known lean that stands on its own feet. */
function firm(c: Cue, traits: Traits): boolean {
  const a = align(c, traits)
  return a >= 0.75 || (a >= KNOWN && solid(c, traits))
}
const flip = (c: Cue): Cue => ({ ...c, high: !c.high })

export function readPattern(p: PatternDef, traits: Traits): PatternReading {
  const must = p.must.map((c) => align(c, traits))
  const any = (p.mustAny ?? []).map((c) => align(c, traits))
  // Ruling out takes the same care as finding: no single stray answer does it.
  const ruledBy = p.ruledOutBy.filter((c) => firm(c, traits))
  const signature = [...p.must, ...(p.mustAny ?? []), ...p.backedBy]
  const clues = signature.filter((c) => align(c, traits) >= LEANS).map((c) => clueOf(c, traits, align(c, traits)))
  const against = [
    ...signature.filter((c) => align(c, traits) <= -LEANS).map((c) => clueOf(c, traits, align(c, traits))),
    ...ruledBy.map((c) => clueOf(c, traits, align(c, traits))),
  ]
  const support = clues.flatMap((c) => c.support)
  const answers = new Set(support.map((s) => s.questionId ?? `measured:${s.trait}`)).size
  const angles = [...new Set(support.map((s) => s.angle))]
  const areas = [...new Set(clues.map((c) => (TRAIT_BY_ID[c.trait] as TraitDef).area))]

  const ruled =
    p.must.some((c) => firm(flip(c), traits)) ||
    (any.length > 0 && (p.mustAny ?? []).every((c) => firm(flip(c), traits))) ||
    ruledBy.length > 0
  const gaps: Missing[] = []
  const worst = p.must.map((c) => standing(c, traits)).filter((x): x is Missing => x !== null)
  const anyStanding = (p.mustAny ?? []).map((c) => standing(c, traits))
  if (anyStanding.length && !anyStanding.includes(null)) worst.push(closest(anyStanding as Missing[]))
  gaps.push(...new Set(worst))
  const backing = backingOf(p, traits)
  if (!backing.enough) gaps.push('backing')
  if (netLift(p, traits) < netNeeded(traits) || answers < 3) gaps.push('evidence')
  if (p.kind === 'cause' && areas.length < 2 && angles.length < 2) gaps.push('one-angle')
  const likely = !ruled && gaps.length === 0
  const leaning = [...must, ...any].some((a) => a >= LEANS)
  const state: PatternState = ruled ? 'ruled-out' : likely ? 'likely' : leaning ? 'possible' : 'unknown'
  return {
    id: p.id as PatternId,
    state,
    score: patternScore(p, traits),
    confirmed: likely && angles.length >= 2,
    clues: clues.sort((a, b) => b.strength - a.strength),
    against,
    angles,
    areas,
    answers,
    missing: ruled || likely ? [] : gaps,
  }
}

const ORDER: Missing[] = ['unasked', 'faint', 'one-answer', 'contradicted', 'backing', 'evidence', 'one-angle']
/** Of a "one of" list, the one nearest to standing. */
const closest = (list: Missing[]): Missing => list.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a))

/**
 * Where a must-have stands, or null when it stands: clearly there (≥ 0.7), on
 * its own feet (see `solid`), and not contradicted (or, with three or more
 * answers for it, contradicted once and well outvoted: everyone mis-taps).
 */
function standing(c: Cue, traits: Traits): Missing | null {
  const t = traits[c.trait as TraitId]
  const counted = t.support.filter((s) => !s.discounted)
  if (!counted.length) return 'unasked'
  if (align(c, traits) < FIRM) return 'faint'
  if (!solid(c, traits)) return 'one-answer'
  const toward = counted.filter((s) => s.high === c.high)
  const away = counted.filter((s) => s.high !== c.high)
  if (away.length) {
    const forW = toward.reduce((n, s) => n + s.w, 0)
    const againstW = away.reduce((n, s) => n + s.w, 0)
    const outvoted = new Set(away.map((s) => s.questionId)).size === 1 && new Set(toward.map((s) => s.questionId)).size >= 3 && forW >= 4 * againstW
    if (!outvoted) return 'contradicted'
  }
  return null
}

export function readPatterns(traits: Traits): PatternReading[] {
  return (PATTERNS as PatternDef[]).map((p) => readPattern(p, traits))
}

/* ── Who a question is for ──────────────────────────────────────────────── */

const OLDER: AgeBand[] = ['45-54', '55-64', '65-plus']

export function eligible(q: QuestionDef, who: Who): boolean {
  switch (q.askIf) {
    case 'trains':
      return who.trains
    case 'female-under-55':
      return who.female && who.age !== '55-64' && who.age !== '65-plus' && who.age !== 'under-18'
    case 'female-40-plus':
      return who.female && who.age !== null && OLDER.includes(who.age)
    default:
      return true
  }
}

/* ── The sweep ──────────────────────────────────────────────────────────── */

/** A small seeded generator, so a consult always sees the same order. */
function seeded(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  let t = h >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The areas with the most patterns in them get more than one opener. */
const SWEEP_DEPTH: Partial<Record<AreaId, number>> = { 'energy-sleep': 2, 'mood-stress': 2 }
/**
 * Asked in every consult: low mood is the one thing Amp always checks, so it can
 * always point to proper help. Counts as one of its area's openers.
 */
export const ALWAYS_ASK = ['ms-flat'] as const

/** How many patterns an opener screens (touches a must-have of): a broad opener screens more at once. */
const REACH = new Map<string, number>(
  QUESTIONS.map((q) => {
    const touched = new Set(q.options.flatMap((o) => o.evidence.map((e) => e.trait as string)))
    const reached = (PATTERNS as PatternDef[]).filter((p) => [...p.must, ...(p.mustAny ?? [])].some((c) => touched.has(c.trait)))
    return [q.id, reached.length]
  }),
)

/**
 * The opening questions: one per area this person can be asked about (two for
 * the busiest), chosen from the area's openers that reach the most patterns,
 * varied per consult and in a shuffled order.
 */
export function sweepFor(who: Who, seed: string): QuestionDef[] {
  const rand = seeded(`sweep:${seed}`)
  const picks: QuestionDef[] = []
  for (const area of AREAS) {
    const always = QUESTIONS.filter((q) => (ALWAYS_ASK as readonly string[]).includes(q.id) && q.area === area.id && eligible(q, who))
    picks.push(...always)
    let options = QUESTIONS.filter((q) => q.sweep && q.area === area.id && eligible(q, who) && !always.includes(q))
    for (let i = always.length; i < (SWEEP_DEPTH[area.id] ?? 1) && options.length; i++) {
      const top = Math.max(...options.map((q) => REACH.get(q.id) ?? 0))
      const broad = options.filter((q) => (REACH.get(q.id) ?? 0) >= 0.6 * top)
      const pick = broad[Math.floor(rand() * broad.length)]
      picks.push(pick)
      options = options.filter((q) => q !== pick)
    }
  }
  // Gentle first: anything sensitive comes after the rest of the openers.
  return [...shuffle(picks.filter((q) => !q.sensitive), rand), ...picks.filter((q) => q.sensitive)]
}

/* ── Weighing a question ────────────────────────────────────────────────── */

/** In play: a lead, or likely but not yet checked from another angle. */
const live = (r: PatternReading | undefined) => r !== undefined && (r.state === 'possible' || (r.state === 'likely' && !r.confirmed))

function leansAway(p: PatternDef, traits: Traits): boolean {
  const against = (c: Cue) => align(c, traits) <= -LEANS
  return p.must.some(against) || (!!p.mustAny?.length && p.mustAny.every(against))
}

/** Not in play, but not set aside either: worth checking when a lookalike is in play. */
function checkable(r: PatternReading | undefined, traits: Traits): boolean {
  return r !== undefined && r.state === 'unknown' && !leansAway(PATTERN_DEF.get(r.id)!, traits)
}

/**
 * How much each pattern's movement matters right now. A pattern nobody has
 * asked about yet still matters: that's what keeps Amp looking beyond the
 * first thing it noticed.
 */
function leadWeight(r: PatternReading, traits: Traits, byId: Map<PatternId, PatternReading>): number {
  if (r.state === 'ruled-out') return 0
  const p = PATTERN_DEF.get(r.id)!
  if (r.state === 'likely') return r.confirmed ? 0.15 : 1
  if (r.state === 'possible') return stuck(p, traits) ? 0.15 : 1
  // Unexplored, or not clearly against yet: still worth a look, but a lead comes first.
  // More so when its wider signature is already showing, or when a lookalike is in
  // play: "this, not that" means checking that too.
  if (leansAway(p, traits)) return 0.05
  const showing = p.backedBy.filter((c) => backs(c, traits)).length
  const rivalInPlay = lookalikesOf(r.id).some((id) => live(byId.get(id)))
  // Never screened: nothing has asked about what it must have.
  const unscreened = [...p.must, ...(p.mustAny ?? [])].every((c) => traits[c.trait as TraitId].support.length === 0)
  return Math.min(1, (unscreened ? 0.45 : 0.25) + 0.35 * showing + (rivalInPlay ? 0.35 : 0))
}

/** Not asked about directly yet, but its wider signature is clearly showing: worth asking. */
function suspected(p: PatternDef, traits: Traits): boolean {
  return !leansAway(p, traits) && p.backedBy.filter((c) => backs(c, traits)).length >= 2
}

/** Asked about enough times without settling: stop chasing it, or chance will eventually agree. */
const TRIES = 3
function stuck(p: PatternDef, traits: Traits): boolean {
  const unsettled = (c: Cue) => {
    const t = traits[c.trait as TraitId]
    if (t.asked < TRIES || solid(c, traits)) return false
    // Agreeing (bar a stray answer), just not enough yet: a couple more tries.
    const forW = t.support.filter((s) => s.high === c.high).reduce((n, s) => n + s.w, 0)
    const againstW = t.support.filter((s) => s.high !== c.high).reduce((n, s) => n + s.w, 0)
    const mixed = againstW > 0 && againstW * 2 >= forW
    // Pulling both ways: one tie-breaker, then let it go.
    return (mixed && t.asked >= TRIES + 1) || t.asked >= TRIES + 2
  }
  if (p.must.some(unsettled)) return true
  return !!p.mustAny?.length && p.mustAny.every(unsettled)
}

/** The pairs of lookalikes that are both in play, and the traits that split them. */
function liveTells(readings: Map<PatternId, PatternReading>, traits: Traits): Set<TraitId> {
  const get = (id: string) => readings.get(id as PatternId)
  const inPlay = (id: string) => live(get(id)) || checkable(get(id), traits)
  const out = new Set<TraitId>()
  for (const c of COMPLAINTS) for (const pair of c.pairs) {
    if (!(live(get(pair.a)) || live(get(pair.b))) || !inPlay(pair.a) || !inPlay(pair.b)) continue
    for (const t of pair.tells) out.add(t.trait as TraitId)
  }
  return out
}

function withEvidence(traits: Traits, evidence: Evidence[]): Traits {
  if (!evidence.length) return traits
  const out = { ...traits }
  for (const e of evidence) {
    const r = out[e.trait]
    const score = r.score + (e.high ? e.w : -e.w)
    out[e.trait] = { ...r, score, value: squash(score) }
  }
  return out
}

/** How likely each answer is, given what the traits already say: agreeing answers a bit likelier. */
function optionOdds(q: QuestionDef, traits: Traits): number[] {
  const lean = q.options.map((o) => o.evidence.reduce((s, e) => s + e.w * (e.high ? 1 : -1) * traits[e.trait].value, 0))
  const raw = lean.map((l) => Math.exp(0.5 * l))
  const total = raw.reduce((a, b) => a + b, 0)
  return raw.map((r) => r / total)
}

export interface Weighed {
  question: QuestionDef
  gain: number
  /** What it's mostly for: splitting lookalikes, checking a likely pattern, or general narrowing. */
  reason: 'split' | 'confirm' | 'narrow'
}

/**
 * Expected movement in the patterns that matter, over this question's
 * answers. `focus` narrows it to one pattern and its lookalikes (Settle it).
 */
export function weigh(q: QuestionDef, traits: Traits, readings: PatternReading[], focus?: PatternId): Weighed {
  const byId = new Map(readings.map((r) => [r.id, r]))
  const rivals = focus ? new Set<PatternId>([focus, ...lookalikesOf(focus)]) : null
  const weights = readings.map((r) => (rivals ? (rivals.has(r.id) ? (r.id === focus ? 1 : 0.5) : 0) : leadWeight(r, traits, byId)))
  const defs = readings.map((r) => PATTERN_DEF.get(r.id)!)
  const now = defs.map((p, j) => (weights[j] > 0 ? patternScore(p, traits) : 0))
  const odds = optionOdds(q, traits)
  let gain = 0
  q.options.forEach((o, i) => {
    if (!o.evidence.length) return
    const after = withEvidence(traits, o.evidence)
    let move = 0
    defs.forEach((p, j) => {
      if (weights[j] > 0) move += weights[j] * Math.abs(patternScore(p, after) - now[j])
    })
    gain += odds[i] * move
  })
  const touched = new Set(q.options.flatMap((o) => o.evidence.map((e) => e.trait)))
  // A must-have leaning the right way but resting on one answer: a second,
  // separate answer is what turns a lead into a finding (or drops it).
  readings.forEach((r, j) => {
    if (weights[j] < 1) return
    const p = defs[j]
    // A plain "Me" can only do that once something more telling is already in.
    const plain = q.format === 'statement' && q.kind !== 'flipped'
    if (plain && acquiescent.has(traits)) return
    for (const c of [...p.must, ...(p.mustAny ?? [])]) {
      if (!touched.has(c.trait as TraitId) || align(c, traits) < LEANS || solid(c, traits)) continue
      if (plain && !traits[c.trait as TraitId].support.some((s) => s.high === c.high && !plainAgreement(s))) continue
      gain += 1.2 * weights[j]
    }
    // No "one of" showing yet: go and look for one.
    const any = p.mustAny ?? []
    if (any.length && !any.some((c) => align(c, traits) >= LEANS)) {
      if (any.some((c) => touched.has(c.trait as TraitId) && align(c, traits) > -KNOWN)) gain += 0.8 * weights[j]
    }
    // Must-haves standing, the rest short: ask around the pattern's wider
    // signature until it adds up (or doesn't). Fresh ground first, then more on
    // what's already showing, each time a little less.
    const mustIn = r.missing.length > 0 && r.missing.every((m) => m === 'backing' || m === 'evidence' || m === 'one-angle')
    if (mustIn) {
      for (const c of [...p.must, ...(p.mustAny ?? []), ...p.backedBy]) {
        const t = traits[c.trait as TraitId]
        if (!touched.has(c.trait as TraitId) || align(c, traits) <= -KNOWN) continue
        gain += ((backs(c, traits) ? 0.5 : 0.8) / (1 + t.asked / 2)) * weights[j]
      }
    }
    // Seen from one angle only: a different kind of question about it.
    if (r.missing.includes('one-angle') && !r.angles.includes(q.kind)) {
      const sig = [...p.must, ...(p.mustAny ?? []), ...p.backedBy]
      if (sig.some((c) => touched.has(c.trait as TraitId) && align(c, traits) > -KNOWN)) gain += 1 * weights[j]
    }
  })
  const tells = liveTells(byId, traits)
  const splits = [...touched].some((t) => tells.has(t))
  const confirms = readings.some((r) => {
    if (r.state !== 'likely' || r.confirmed) return false
    const p = PATTERN_DEF.get(r.id)!
    const sig = [...p.must, ...(p.mustAny ?? []), ...p.backedBy].map((c) => c.trait as TraitId)
    return !r.angles.includes(q.kind) && sig.some((t) => touched.has(t))
  })
  if (splits) gain *= 1.6
  if (confirms) gain *= 1.5
  return { question: q, gain, reason: splits ? 'split' : confirms ? 'confirm' : 'narrow' }
}

export function lookalikesOf(id: PatternId): PatternId[] {
  const out = new Set<PatternId>()
  for (const c of COMPLAINTS) for (const pair of c.pairs) {
    if (pair.a === id) out.add(pair.b as PatternId)
    if (pair.b === id) out.add(pair.a as PatternId)
  }
  return [...out]
}

/* ── The run ────────────────────────────────────────────────────────────── */

export type Stage = 'sweep' | 'focus' | 'confirm' | 'done'
export type Depth = 'early' | 'quick' | 'good' | 'full'

export interface Step {
  stage: Stage
  /** The next question, or null when done. */
  next: QuestionDef | null
  reason: Weighed['reason'] | 'sweep' | null
  /** How much the next question is expected to move things (0 in the sweep and when done). */
  gain: number
  traits: Traits
  patterns: PatternReading[]
  /** Patterns in play, strongest first: likely, then possible. */
  leads: PatternReading[]
  answered: number
  depth: Depth
  canShowResults: boolean
}

function depthOf(answered: number, done: boolean): Depth {
  if (done || answered >= 28) return 'full'
  if (answered >= 18) return 'good'
  if (answered >= LIMITS.resultsFrom) return 'quick'
  return 'early'
}

export function step(input: EngineInput): Step {
  const traits = readTraits(input)
  const patterns = readPatterns(traits)
  const leads = patterns
    .filter((r) => r.state === 'likely' || r.state === 'possible')
    .sort((a, b) => (a.state === b.state ? b.score - a.score : a.state === 'likely' ? -1 : 1))
  const asked = new Set(input.answers.map((a) => a.q))
  const answered = input.answers.length
  const base = { traits, patterns, leads, answered, canShowResults: answered >= LIMITS.resultsFrom }
  const finish = (): Step => ({ ...base, stage: 'done', next: null, reason: null, gain: 0, depth: depthOf(answered, true) })

  if (answered >= LIMITS.maxAnswers) return finish()

  const sweep = sweepFor(input.who, input.seed).filter((q) => !asked.has(q.id))
  if (sweep.length) return { ...base, stage: 'sweep', next: sweep[0], reason: 'sweep', gain: 0, depth: depthOf(answered, false) }

  const sweepSize = sweepFor(input.who, input.seed).length
  const afterSweep = answered - sweepSize

  // Answers pulling both ways on this many must-haves won't be settled by more
  // questions: stop, and let the results offer what's worth settling.
  if (afterSweep >= LIMITS.minAfterSweep && mixedSignals(traits) >= MIXED.stopAt) return finish()

  // Three in a row from one area reads like a form: prefer a change.
  const recent = input.answers.slice(-2).map((a) => QUESTION_BY_ID[a.q]?.area)
  const sameArea = recent.length === 2 && recent[0] === recent[1] ? recent[0] : null

  const candidates = QUESTIONS.filter((q) => !asked.has(q.id) && eligible(q, input.who))
  const bestFor = (focus?: PatternId): Weighed | null => {
    let best: Weighed | null = null
    for (const q of candidates) {
      const w = weigh(q, traits, patterns, focus)
      if (q.area === sameArea) w.gain *= 0.8
      if (!best || w.gain > best.gain + 1e-9) best = w
    }
    return best
  }

  // Focus: one lead at a time, strongest first (a likely one waiting for its
  // check from another angle before anything else), asking whatever best
  // settles it against its lookalikes. A lead nothing more would move is left
  // for the next.
  const rank: Record<PatternState, number> = { likely: 0, possible: 1, unknown: 2, 'ruled-out': 3 }
  const open = patterns
    .filter(
      (r) =>
        (r.state === 'likely' && !r.confirmed) ||
        (r.state === 'possible' && r.score >= 1 && !stuck(PATTERN_DEF.get(r.id)!, traits)) ||
        (r.state === 'unknown' && r.score >= 1 && suspected(PATTERN_DEF.get(r.id)!, traits)),
    )
    .sort((a, b) => (a.state === b.state ? b.score - a.score : rank[a.state] - rank[b.state]))
  let best: Weighed | null = null
  for (const lead of open) {
    const w = bestFor(lead.id)
    if (w && w.gain >= LIMITS.stopGain) {
      best = w
      break
    }
  }
  // Nothing open worth a question: look around, while a question could turn
  // something up, and not for ever.
  if (!best) {
    if (answered >= LIMITS.lookAroundUntil) return finish()
    best = bestFor()
    if (!best || (afterSweep >= LIMITS.minAfterSweep && best.gain < LIMITS.exploreGain)) return finish()
  }
  return {
    ...base,
    stage: best.reason === 'confirm' ? 'confirm' : 'focus',
    next: best.question,
    reason: best.reason,
    gain: best.gain,
    depth: depthOf(answered, false),
  }
}

/** Up to `n` questions that would best settle one pattern: "Settle it in 3". */
export function settleQuestions(input: EngineInput, id: PatternId, n = 3): QuestionDef[] {
  const traits = readTraits(input)
  const patterns = readPatterns(traits)
  const asked = new Set(input.answers.map((a) => a.q))
  return QUESTIONS.filter((q) => !asked.has(q.id) && eligible(q, input.who))
    .map((q) => weigh(q, traits, patterns, id))
    .filter((w) => w.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, n)
    .map((w) => w.question)
}

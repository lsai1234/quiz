/**
 * Amp's pattern engine: weighing up the answers, choosing the next question,
 * and knowing when to stop.
 *
 * It works like a good "guess what I'm thinking" game: every question is the
 * one expected to narrow things down the most. But it's built for health, not
 * trivia, so two things differ:
 *
 *   - Nobody has exactly one answer. Each pattern has its own chance of being
 *     there, from almost none to near certain, and "nothing stands out" is a
 *     proper ending.
 *   - Answers aren't facts. Each is read as "this is more likely from someone
 *     with that going on than from someone without", with room for a stray
 *     tap, so no single answer rules anything in or out.
 *
 * ── Traits ───────────────────────────────────────────────────────────────────
 * Each option leans towards or away from traits (see questions.ts). For each
 * trait a question touches, Amp works out how likely each option is from
 * someone with the trait and from someone without it. An answer's weight is
 * the ratio of the two, allowing 1 answer in 7 to be a stray tap. Chance is
 * built in: on a question where most options lean one way, picking one of
 * them says less. Answers the consult already has (sleep hours, the plate,
 * the training week…) come in as measured evidence, worth more.
 *
 * ── Patterns ─────────────────────────────────────────────────────────────────
 * A pattern's chance starts from how common it is and moves with its
 * signature: its must-haves have to be there (so one clearly absent all but
 * rules it out), one of its "one of"s has to be, its backing clues are there
 * for most people who have it, and a rule-out makes it unlikely. It is
 *
 *   likely     at least 85% and nothing missing (see `Missing`): each
 *              must-have on separate answers and not contradicted, and for a
 *              cause, two areas or two angles
 *
 * …as long as the answers hang together: answers no more predictable than
 * tapping at random don't make findings at all (see `answerFit`).
 *   possible   at least 25%
 *   ruled out  under 2%, with something clearly against it
 *   unknown    otherwise
 *
 * A likely pattern is confirmed once its answers come from two different
 * angles (direct, indirect, flipped or measured).
 *
 * ── Choosing the next question ───────────────────────────────────────────────
 * Whichever is expected to take the most uncertainty out of the patterns
 * (information gain, in bits), over the answers this person is likely to
 * give. Lookalikes get told apart because the questions that split them are
 * the ones that settle both. Gentle questions first, then the mood check every
 * consult gets; it stops when no question is worth asking, never past 18: the rest of a
 * long run changed the picture for very few people (the scorecard).
 *
 * Checked against simulated people in `__tests__/engine.test.ts`.
 *
 * Deterministic: the same answers and seed always give the same questions.
 * Pure: no React, no storage.
 */

import { QUESTIONS, QUESTION_BY_ID, TRAINS_GATE, type Evidence, type QuestionDef, type QuestionKind } from './questions'
import { TRAITS, TRAIT_BY_ID, type TraitId } from './traits'
import { PATTERNS, type PatternId } from './patterns'
import { COMPLAINTS } from './complaints'
import type { AreaId, ComplaintId, Cue, PatternDef, PatternKind, TraitDef } from './types'
import type { AgeBand } from '../types'

export const LIMITS = {
  /** The most anyone is asked. */
  maxAnswers: 18,
  /** "See my results" from here. */
  resultsFrom: 12,
  /**
   * Gentle questions only before this many answers; then the mood check, so
   * anyone who stops at "See my results" has had it.
   */
  gentleFirst: 7,
  /** Never stop before this many. */
  minAnswers: 12,
  /**
   * With nothing in play (no lead to settle, nothing nearly there), looking
   * around for something new stops here: a quiet run shouldn't drag on.
   */
  quietAfter: 16,
  /** Stop once no question is expected to narrow things by this much, in bits. */
  stopBits: 0.06,
} as const

/** How clearly a trait's answers point one way to count (`TraitReading.value`), and to lean. */
export const KNOWN = 0.5
export const LEANS = 0.3

/** The chances that make a pattern likely, possible, or set aside. */
export const CHANCE = { likely: 0.85, possible: 0.25, ruledOut: 0.02 } as const

/** How answers are read. */
const MODEL = {
  /** How strongly people pick the options that fit them. */
  fit: 0.8,
  /** Room for a stray tap: a share of answers picked as if at random. */
  stray: 0.15,
  /** What a measured answer at full weight (w 3) is worth, as a ratio. */
  measured: 20,
}
/** How common each trait is before any answers. */
const traitPrior = (t: TraitDef) => (t.fixes ? 0.3 : 0.2)
/**
 * How sure Amp is of a pattern when its must-haves are certainly there and
 * nothing else is known: more likely than not, but the backing clues decide.
 * Each pattern's starting chance is set from this (see `PATTERN_PRIOR`).
 */
const GIVEN_MUSTS: Record<PatternKind, number> = { cause: 0.6, signpost: 0.6, reassurance: 0.8 }
/** How often a backing clue fits someone who has the pattern: a "yes" clue is there, a "no" clue isn't. */
const BACKED = { yes: 0.7, no: 0.95 }
/** How often a rule-out is there in someone who has the pattern anyway. */
const RULE_OUT = 0.05
/** How much it matters to settle each kind: signposts point to proper help, so a little more. */
const WEIGHT: Record<PatternKind, number> = { cause: 1, signpost: 1.3, reassurance: 0.5 }

export interface Answer {
  /** Question id. */
  q: string
  /** Option id. */
  o: string
}

export interface Who {
  /** Null until known: in the pattern-led consult, the round asks (`TRAINS_GATE`). */
  trains: boolean | null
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
  /** Varies close calls between questions; the consult id, so a refresh doesn't change them. */
  seed: string
  /**
   * What the person came for, as complaints (see `goalFocus` in round.ts):
   * patterns behind those count for more, so their questions come first.
   */
  focus?: ComplaintId[]
}

/** How much more settling a pattern behind what the person came for is worth. */
const FOCUS_WEIGHT = 1.5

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
  /** What the answers say, as a log ratio: how much likelier they are if the trait is there than if not. */
  weight: number
  /** The same, squashed into −1…1: 0 is no idea, ±0.5 clearly one way. */
  value: number
  support: Support[]
  /** How many answered questions could have said something about it. */
  asked: number
}

export type Traits = Record<TraitId, TraitReading>

const traitDef = (id: TraitId) => TRAIT_BY_ID[id] as TraitDef
const PRIOR = new Map((TRAITS as readonly TraitDef[]).map((t) => [t.id as TraitId, traitPrior(t)]))
const logit = (p: number) => Math.log(p / (1 - p))
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))
/** log(e^a + e^b), without overflow. */
const lse = (a: number, b: number) => (a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b))))
const entropy = (p: number) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)))
const signed = (e: Evidence) => (e.high ? e.w : -e.w)

/* ── Reading answers ────────────────────────────────────────────────────── */

/** For one trait on one question: how likely each option is, with and without the trait (null: says nothing). */
interface OptionOdds {
  present: (number | null)[]
  absent: (number | null)[]
}

/**
 * How a person answers a question, given which of its traits they have: each
 * option fits them by how its leans match (a "yes" trait they have, a "no"
 * trait they don't), and they pick the better fits more often, with room for
 * a stray tap. Worked out once for every combination of the question's traits
 * (`table[state][option]`, a state's bit k set when trait k is there).
 */
interface AnswerModel {
  traits: TraitId[]
  table: number[][]
}
const MODELS = new Map<string, AnswerModel>(
  QUESTIONS.map((q) => {
    const answerable = q.options.map((o) => o.evidence.length > 0)
    const n = answerable.filter(Boolean).length
    const traits = [...new Set(q.options.flatMap((o) => o.evidence.map((e) => e.trait)))] as TraitId[]
    const lean = q.options.map((o) => traits.map((t) => o.evidence.filter((e) => e.trait === t).reduce((s, e) => s + signed(e), 0)))
    const table: number[][] = []
    for (let state = 0; state < 1 << traits.length; state++) {
      const raw = lean.map((ls, i) => (answerable[i] ? Math.exp(MODEL.fit * ls.reduce((acc, l, k) => acc + (state & (1 << k) ? l : -l), 0)) : 0))
      const total = raw.reduce((a, b) => a + b, 0)
      table.push(raw.map((r, i) => (answerable[i] ? (1 - MODEL.stray) * (r / total) + MODEL.stray / n : 0)))
    }
    return [q.id, { traits, table }]
  }),
)

/** How likely each option is, given each trait's chance of being there (by the question's own trait order). */
function answerChances(model: AnswerModel, chances: number[]): number[] {
  const out = new Array(model.table[0].length).fill(0)
  model.table.forEach((row, state) => {
    let w = 1
    for (let k = 0; k < chances.length; k++) w *= state & (1 << k) ? chances[k] : 1 - chances[k]
    if (w === 0) return
    for (let i = 0; i < row.length; i++) out[i] += w * row[i]
  })
  return out
}

/**
 * Per trait, how likely each option is with and without it, taking the
 * question's other traits at how common they are: so on "You often wake in
 * the small hours" (mostly broken sleep, a little a busy mind), "Not me" from
 * someone with a busy mind but good sleep reads as only a faint "no" to a
 * busy mind.
 */
const ODDS = new Map<string, Map<TraitId, OptionOdds>>(
  QUESTIONS.map((q) => {
    const model = MODELS.get(q.id)!
    const priors = model.traits.map((t) => PRIOR.get(t) ?? 0.2)
    const byTrait = new Map<TraitId, OptionOdds>()
    model.traits.forEach((t, k) => {
      const given = (there: boolean) => {
        const chances = priors.map((p, j) => (j === k ? (there ? 1 : 0) : p))
        const out = answerChances(model, chances)
        return out.map((x, i) => (q.options[i].evidence.length ? x : null))
      }
      byTrait.set(t, { present: given(true), absent: given(false) })
    })
    return [q.id, byTrait]
  }),
)

/** For tests: a question's per-trait answer odds. */
export const ODDS_FOR_TESTS = (questionId: string) => ODDS.get(questionId)!

/**
 * Saying "Me" to nearly every statement says more about answering than about
 * the person. Honest runs top out around two in three, even with several
 * things going on.
 */
const AGREEING = { statements: 4, share: 0.8 }
const acquiescent = new WeakMap<Traits, true>()

export function readTraits(input: Pick<EngineInput, 'measured' | 'answers'>): Traits {
  const out = Object.fromEntries(TRAITS.map((t) => [t.id, { id: t.id, weight: 0, value: 0, support: [] as Support[], asked: 0 }])) as Traits
  for (const m of input.measured) {
    const r = out[m.trait]
    if (!r) continue
    r.weight += (m.high ? 1 : -1) * Math.log(MODEL.measured) * (m.w / 3)
    r.support.push({ trait: m.trait, high: m.high, w: m.w, angle: 'measured', from: m.from })
  }
  const statements = input.answers.filter((a) => QUESTION_BY_ID[a.q]?.format === 'statement')
  const agreeing = statements.length >= AGREEING.statements && statements.filter((a) => a.o === 'me').length >= AGREEING.share * statements.length
  let fit = 0
  let fitted = 0
  for (const a of input.answers) {
    const q = QUESTION_BY_ID[a.q]
    const i = q?.options.findIndex((x) => x.id === a.o) ?? -1
    if (!q || i < 0) continue
    const o = q.options[i]
    if (o.evidence.length) {
      const chances = predict(q, (t) => traitChance(t, out[t]?.weight ?? 0))
      fit += Math.log((chances.get(i) ?? 0) * chances.size)
      fitted++
    }
    const discounted = agreeing && q.format === 'statement' && q.kind !== 'flipped' && o.id === 'me'
    for (const e of o.evidence) {
      out[e.trait]?.support.push({ trait: e.trait, high: e.high, w: e.w, angle: q.kind, questionId: q.id, optionId: o.id, ...(discounted ? { discounted } : {}) })
    }
    // "Rather not say" tells nothing, and nor does agreeing with everything.
    if (!o.evidence.length || discounted) continue
    for (const [t, odds] of ODDS.get(q.id) ?? []) {
      const r = out[t]
      if (!r) continue
      r.weight += Math.log(odds.present[i]! / odds.absent[i]!)
      r.asked++
    }
  }
  for (const r of Object.values(out)) r.value = Math.tanh(r.weight / 2)
  if (agreeing) acquiescent.set(out, true)
  FIT.set(out, { perAnswer: fitted ? fit / fitted : 0, answers: fitted })
  return out
}

/** The chance a trait is there, from how common it is and what the answers say. */
const traitChance = (id: TraitId, weight: number) => sigmoid(logit(PRIOR.get(id) ?? 0.2) + weight)

/** How likely each answerable option of a question is, from what's known about the traits it touches. */
function predict(q: QuestionDef, chanceOf: (t: TraitId) => number): Map<number, number> {
  const model = MODELS.get(q.id)!
  const chances = answerChances(model, model.traits.map(chanceOf))
  const out = new Map<number, number>()
  q.options.forEach((o, i) => {
    if (o.evidence.length) out.set(i, chances[i])
  })
  return out
}

/**
 * How well the answers hang together: each answer's chance given everything
 * said before it, against the chance of picking it at random, averaged per
 * answer (a log ratio). Honest answers become predictable as a picture forms,
 * even with several things going on; answers tapped at random, or "Me" to
 * everything, stay no more predictable than chance. A person-fit check, as
 * questionnaires use.
 */
export interface AnswerFit {
  /** Average log ratio per answer: above 0 hangs together, below 0 no better than chance. */
  perAnswer: number
  answers: number
}
const FIT = new WeakMap<Traits, AnswerFit>()
export const answerFit = (traits: Traits): AnswerFit => FIT.get(traits) ?? { perAnswer: 0, answers: 0 }

/**
 * From this many answers, how well they hang together sets the bar: at `full`
 * or better, the usual bar; below `block`, nothing is called; in between, the
 * bar rises. Honest runs in the simulation stay above `block` 99 times in 100;
 * tapping at random sits well below it.
 */
export const CAREFUL = { from: 8, block: -0.1, full: 0.05 } as const
/** Answers that, so far, are no more predictable than tapping at random. */
export const careless = (traits: Traits) => {
  const f = answerFit(traits)
  return f.answers >= CAREFUL.from && f.perAnswer < CAREFUL.block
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

/**
 * What a pattern still needs, in the order a person would fix it:
 *   unasked       a must-have nobody has asked about yet
 *   faint         a must-have leaning its way, but not clearly
 *   one-answer    a must-have resting on one answer (or on plain agreeing)
 *   contradicted  a must-have the answers point both ways on
 *   evidence      not sure enough yet, all told
 *   one-angle     a cause seen from one area of life and one kind of question only
 */
export type Missing = 'unasked' | 'faint' | 'one-answer' | 'contradicted' | 'evidence' | 'one-angle'

export interface PatternReading {
  id: PatternId
  state: PatternState
  /** The chance it's there, 0–1. */
  chance: number
  /** The same as log odds: for ranking, and for how close two lookalikes are. */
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

const PATTERN_DEF = new Map((PATTERNS as PatternDef[]).map((p) => [p.id as PatternId, p]))

/**
 * Each pattern's starting log odds: whatever makes it `GIVEN_MUSTS` once its
 * must-haves are certainly there. So a pattern built on common traits starts
 * likelier than one that needs two rarer ones together.
 */
const PATTERN_PRIOR = new Map(
  (PATTERNS as PatternDef[]).map((p) => {
    const fits = (c: Cue) => {
      const prior = PRIOR.get(c.trait as TraitId) ?? 0.2
      return c.high ? prior : 1 - prior
    }
    let odds = logit(GIVEN_MUSTS[p.kind])
    for (const c of p.must) odds += Math.log(fits(c))
    if (p.mustAny?.length) odds -= Math.log(p.mustAny.reduce((n, c) => n + 1 / fits(c), 0) / p.mustAny.length)
    return [p.id as PatternId, odds]
  }),
)
const signatureOf = (p: PatternDef) => [...p.must, ...(p.mustAny ?? []), ...p.backedBy]

/** Which patterns each trait could move: so a question only re-reads the patterns it touches. */
const PATTERNS_BY_TRAIT = new Map<TraitId, PatternDef[]>()
for (const p of PATTERNS as PatternDef[]) {
  for (const c of [...signatureOf(p), ...p.ruledOutBy]) {
    const list = PATTERNS_BY_TRAIT.get(c.trait as TraitId) ?? []
    if (!list.includes(p)) list.push(p)
    PATTERNS_BY_TRAIT.set(c.trait as TraitId, list)
  }
}

/** How clearly the answers fit a cue (the trait's value, flipped for a "no" cue). */
const align = (c: Cue, traits: Traits) => (c.high ? 1 : -1) * (traits[c.trait as TraitId]?.value ?? 0)

/**
 * A pattern's log odds, from its signature and what the answers say about
 * each trait in it (`weightOf`, as in `TraitReading.weight`).
 */
// For a cue, l is what the answers say about it fitting; a is how often it fits anyone.
// A must-have fits for sure if the pattern's there; a backing clue or rule-out, a share q of the time.
const sure = (c: CompiledCue, weight: number) => -Math.log(c.a + (1 - c.a) * Math.exp(-c.sign * weight))
const share = (c: CompiledCue, weight: number) => {
  const l = c.sign * weight
  return lse(c.lq + l, c.l1q) - lse(c.la + l, c.l1a)
}
const oneOf = (cues: CompiledCue[], weightOf: (t: TraitId) => number) => {
  let acc = -Infinity
  for (const c of cues) acc = lse(acc, sure(c, weightOf(c.t)))
  return acc - Math.log(cues.length)
}

export function patternOdds(p: PatternDef, weightOf: (t: TraitId) => number): number {
  const k = COMPILED.get(p.id as PatternId)!
  let odds = k.prior
  for (const c of k.must) odds += sure(c, weightOf(c.t))
  if (k.any.length) odds += oneOf(k.any, weightOf)
  for (const c of k.share) odds += share(c, weightOf(c.t))
  return odds
}

/** A pattern's log odds after an answer that shifts a few traits: only the cues it touches are worked out again. */
function oddsAfter(p: PatternDef, odds: number, weightOf: (t: TraitId) => number, shift: Map<TraitId, number>): number {
  const k = COMPILED.get(p.id as PatternId)!
  const after = (t: TraitId) => weightOf(t) + (shift.get(t) ?? 0)
  for (const c of k.must) if (shift.has(c.t)) odds += sure(c, after(c.t)) - sure(c, weightOf(c.t))
  if (k.any.some((c) => shift.has(c.t))) odds += oneOf(k.any, after) - oneOf(k.any, weightOf)
  for (const c of k.share) if (shift.has(c.t)) odds += share(c, after(c.t)) - share(c, weightOf(c.t))
  return odds
}

interface CompiledCue {
  t: TraitId
  sign: 1 | -1
  /** How often the cue fits anyone, and its logs. */
  a: number
  la: number
  l1a: number
  /** Logs of how often it fits someone with the pattern (backing clues and rule-outs). */
  lq: number
  l1q: number
}
/** Each pattern's signature with its numbers worked out once. */
const COMPILED = new Map(
  (PATTERNS as PatternDef[]).map((p) => {
    const cue = (c: Cue, q = 1): CompiledCue => {
      const prior = PRIOR.get(c.trait as TraitId) ?? 0.2
      const a = c.high ? prior : 1 - prior
      return { t: c.trait as TraitId, sign: c.high ? 1 : -1, a, la: Math.log(a), l1a: Math.log(1 - a), lq: Math.log(q), l1q: Math.log(1 - q) }
    }
    return [
      p.id as PatternId,
      {
        prior: PATTERN_PRIOR.get(p.id as PatternId)!,
        must: p.must.map((c) => cue(c)),
        any: (p.mustAny ?? []).map((c) => cue(c)),
        share: [...p.backedBy.map((c) => cue(c, c.high ? BACKED.yes : BACKED.no)), ...p.ruledOutBy.map((c) => cue(c, RULE_OUT))],
      },
    ]
  }),
)

function clueOf(c: Cue, traits: Traits, strength: number): Clue {
  const t = traits[c.trait as TraitId]
  // Only the answers that point the way the clue reads.
  const pointing = (s: Support) => (c.high ? s.high : !s.high) === (strength >= 0)
  return { trait: c.trait as TraitId, high: c.high, strength: Math.abs(strength), support: t.support.filter(pointing) }
}

/* ── The bar for a finding ─────────────────────────────────────────────── */

/** The chance a finding needs: higher as the answers hang together less well, out of reach when they don't (see `answerFit`). */
export function likelyBar(traits: Traits): number {
  const f = answerFit(traits)
  if (f.answers < CAREFUL.from || f.perAnswer >= CAREFUL.full) return CHANCE.likely
  if (f.perAnswer < CAREFUL.block) return Infinity
  const shaky = (CAREFUL.full - f.perAnswer) / (CAREFUL.full - CAREFUL.block)
  return CHANCE.likely + shaky * (0.99 - CHANCE.likely)
}

/** "Me" to a plain statement: the one answer an agree-with-everything run gives every time. */
function plainAgreement(s: Support): boolean {
  if (!s.questionId) return false
  const q = QUESTION_BY_ID[s.questionId]
  return q?.format === 'statement' && q.kind !== 'flipped' && s.optionId === 'me'
}

/**
 * Where a must-have stands, or null when it stands: clearly there, on two or
 * more separate answers (or one measured), not all of them plain "Me"s, and
 * not contradicted (or, with three or more answers for it, contradicted once
 * and well outvoted: everyone mis-taps).
 */
function standing(c: Cue, traits: Traits): Missing | null {
  const t = traits[c.trait as TraitId]
  const counted = t.support.filter((s) => !s.discounted)
  if (!counted.length) return 'unasked'
  if (align(c, traits) < KNOWN) return 'faint'
  const toward = counted.filter((s) => s.high === c.high)
  const away = counted.filter((s) => s.high !== c.high)
  const measured = toward.some((s) => s.angle === 'measured')
  const separate = new Set(toward.map((s) => s.questionId)).size
  if (!measured && (separate < 2 || toward.every(plainAgreement))) return 'one-answer'
  if (away.length) {
    const forW = toward.reduce((n, s) => n + s.w, 0)
    const againstW = away.reduce((n, s) => n + s.w, 0)
    const outvoted = new Set(away.map((s) => s.questionId)).size === 1 && separate >= 3 && forW >= 4 * againstW
    if (!outvoted) return 'contradicted'
  }
  return null
}

const ORDER: Missing[] = ['unasked', 'faint', 'one-answer', 'contradicted', 'evidence', 'one-angle']
/** Of a "one of" list, the one nearest to standing. */
const closest = (list: Missing[]): Missing => list.reduce((a, b) => (ORDER.indexOf(b) > ORDER.indexOf(a) ? b : a))

function gapsOf(p: PatternDef, traits: Traits): Missing[] {
  const gaps = p.must.map((c) => standing(c, traits)).filter((x): x is Missing => x !== null)
  const any = (p.mustAny ?? []).map((c) => standing(c, traits))
  if (any.length && !any.includes(null)) gaps.push(closest(any as Missing[]))
  return [...new Set(gaps)]
}

export function readPattern(p: PatternDef, traits: Traits, bar = likelyBar(traits)): PatternReading {
  const score = patternOdds(p, (t) => traits[t].weight)
  const chance = sigmoid(score)
  const signature = signatureOf(p)
  const ruledBy = p.ruledOutBy.filter((c) => align(c, traits) >= KNOWN)
  const clues = signature.filter((c) => align(c, traits) >= LEANS).map((c) => clueOf(c, traits, align(c, traits)))
  const against = [
    ...signature.filter((c) => align(c, traits) <= -LEANS).map((c) => clueOf(c, traits, align(c, traits))),
    ...ruledBy.map((c) => clueOf(c, traits, align(c, traits))),
  ]
  const support = clues.flatMap((c) => c.support)
  const answers = new Set(support.map((s) => s.questionId ?? `measured:${s.trait}`)).size
  const angles = [...new Set(support.map((s) => s.angle))]
  const areas = [...new Set(clues.map((c) => traitDef(c.trait).area))]

  const gaps = gapsOf(p, traits)
  if (chance < bar) gaps.push('evidence')
  if (p.kind === 'cause' && areas.length < 2 && angles.length < 2) gaps.push('one-angle')
  // Clearly against, on two separate answers or a measured one: no single stray answer sets a pattern aside.
  const firmly = (c: Cue) => {
    if (align(c, traits) > -KNOWN) return false
    const away = traits[c.trait as TraitId].support.filter((s) => s.high !== c.high && !s.discounted)
    return away.some((s) => s.angle === 'measured') || new Set(away.map((s) => s.questionId)).size >= 2
  }
  const clearlyAgainst =
    p.must.some(firmly) || (!!p.mustAny?.length && p.mustAny.every(firmly)) || p.ruledOutBy.some((c) => firmly({ ...c, high: !c.high }))
  const ruled = chance < CHANCE.ruledOut && clearlyAgainst
  const likely = !ruled && gaps.length === 0
  const state: PatternState = ruled ? 'ruled-out' : likely ? 'likely' : chance >= CHANCE.possible ? 'possible' : 'unknown'
  return {
    id: p.id as PatternId,
    state,
    chance,
    score,
    confirmed: likely && angles.length >= 2,
    clues: clues.sort((a, b) => b.strength - a.strength),
    against,
    angles,
    areas,
    answers,
    missing: ruled || likely ? [] : gaps,
  }
}

export function readPatterns(traits: Traits): PatternReading[] {
  const bar = likelyBar(traits)
  return (PATTERNS as PatternDef[]).map((p) => readPattern(p, traits, bar))
}

/* ── Who a question is for ──────────────────────────────────────────────── */

const OLDER: AgeBand[] = ['45-54', '55-64', '65-plus']

export function eligible(q: QuestionDef, who: Who): boolean {
  switch (q.askIf) {
    case 'trains':
      return who.trains === true
    case 'female-under-55':
      return who.female && who.age !== '55-64' && who.age !== '65-plus' && who.age !== 'under-18'
    case 'female-40-plus':
      return who.female && who.age !== null && OLDER.includes(who.age)
    default:
      return true
  }
}

/**
 * Asked in every consult, as soon as the gentle opening is done: low mood is
 * the one thing Amp always checks, so it can always point to proper help.
 */
export const ALWAYS_ASK = ['ms-flat'] as const

/* ── Weighing a question ────────────────────────────────────────────────── */

export interface Weighed {
  question: QuestionDef
  /** Expected uncertainty taken out of the patterns, in bits. */
  gain: number
  /** What it's mostly for: splitting lookalikes, checking a likely pattern, or general narrowing. */
  reason: 'split' | 'confirm' | 'narrow'
}

/** A small seeded generator, so a consult always sees the same questions. */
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

export function lookalikesOf(id: PatternId): PatternId[] {
  const out = new Set<PatternId>()
  for (const c of COMPLAINTS) for (const pair of c.pairs) {
    if (pair.a === id) out.add(pair.b as PatternId)
    if (pair.b === id) out.add(pair.a as PatternId)
  }
  return [...out]
}

/** Where things stand, for weighing questions. */
interface Now {
  traits: Traits
  patterns: PatternReading[]
  byId: Map<PatternId, PatternReading>
  /** How much settling each pattern matters (0 to leave it out). */
  weights: Map<PatternId, number>
  /** The chance a finding needs, for this person's answers. */
  bar: number
  /**
   * Each trait's chance, from its own answers and the patterns it belongs to:
   * a pattern that's very likely makes its must-haves very likely too.
   */
  traitChance: Map<TraitId, number>
  /** Patterns nearly there but held back by a hurdle a question could clear. */
  hurdles: { weight: number; stuckOn: Set<TraitId>; needsAngle: boolean; angles: Angle[]; signature: Set<TraitId> }[]
  /** Likely patterns not yet seen from a second angle. */
  unconfirmed: { angles: Angle[]; signature: Set<TraitId> }[]
  /** For each lookalike pair worth telling apart, its tells not yet settled. */
  splitting: Set<TraitId>[]
  /** Patterns none of whose must-haves has been answered clearly, and the must-haves that would screen them. */
  unscreened: Map<PatternId, Set<TraitId>>
  /** Whether this person says "Me" to nearly everything. */
  agreeing: boolean
}

/** What asking whether they exercise at all is worth when it isn't known: it decides a whole area. */
const GATE_BITS = 1

/** What clearing a nearly-there pattern's last hurdle (a second answer, another angle) is worth, in bits. */
const SETTLE_BITS = 0.3
/**
 * What deciding an undecided lead is worth, in bits: an answer that would take
 * it over the bar for a finding, or below the line for being worth a mention.
 * Uncertainty alone undervalues the last push: 83% to 90% is few bits, but it's
 * the difference between "possible" and "found".
 */
const DECIDE_BITS = 0.5
/**
 * What telling two lookalikes apart is worth, in bits, when one is in play and
 * the other hasn't been set aside: "this, not that" is the point of the
 * consult, and the chances alone don't see it (each pattern is weighed on its
 * own, so evidence they share lifts both).
 */
const SPLIT_BITS = 0.2
/**
 * What a first look at a pattern nobody has asked about is worth, in bits: a
 * pattern built on rarer traits starts unlikely, and would otherwise never get
 * a question unless something hinted at it.
 */
const SCREEN_BITS = 0.08

/**
 * The expected uncertainty a question takes out of the patterns, over the
 * answers this person is likely to give, in bits: the "guess what I'm
 * thinking" rule, with each pattern weighed by how much settling it matters.
 */
/** Per question, worked out once: the traits it touches, the patterns it could move, and each answer's shift. */
interface QuestionInfo {
  traits: TraitId[]
  affected: PatternDef[]
  /** Options that say something, by index. */
  options: number[]
  /** For each of those options, the shift it makes to each touched trait. */
  shifts: Map<TraitId, number>[]
}
const QUESTION_INFO = new Map<string, QuestionInfo>(
  QUESTIONS.map((q) => {
    const odds = ODDS.get(q.id)!
    const traits = [...odds.keys()]
    const affected = [...new Set(traits.flatMap((t) => PATTERNS_BY_TRAIT.get(t) ?? []))]
    const options = q.options.map((_, i) => i).filter((i) => q.options[i].evidence.length > 0)
    const shifts = options.map((i) => new Map(traits.map((t) => [t, Math.log(odds.get(t)!.present[i]! / odds.get(t)!.absent[i]!)])))
    return [q.id, { traits, affected, options, shifts }]
  }),
)

function gainOf(q: QuestionDef, now: Now): Weighed {
  const info = QUESTION_INFO.get(q.id)!
  const affected = info.affected.filter((p) => (now.weights.get(p.id as PatternId) ?? 0) > 0)

  // How likely each answer is, from what's known about each trait it touches
  // (including what the patterns it belongs to say about it).
  const model = MODELS.get(q.id)!
  const all = answerChances(model, model.traits.map((t) => now.traitChance.get(t)!))
  const likelihood = info.options.map((i) => all[i])
  const total = likelihood.reduce((a, b) => a + b, 0)

  let gain = 0
  if (affected.length && total > 0) {
    const readings = affected.map((p) => now.byId.get(p.id as PatternId)!)
    const chances = readings.map((r) => r.chance)
    const undecided = chances.map((c) => c >= CHANCE.possible && c < now.bar)
    const weightOf = (t: TraitId) => now.traits[t].weight
    info.shifts.forEach((shift, k) => {
      const share = likelihood[k] / total
      affected.forEach((p, j) => {
        const w = now.weights.get(p.id as PatternId)!
        const after = sigmoid(oddsAfter(p, readings[j].score, weightOf, shift))
        gain += share * w * (entropy(chances[j]) - entropy(after))
        if (undecided[j] && (after >= now.bar || after < CHANCE.possible)) gain += share * w * DECIDE_BITS
      })
    })
    // An exact reckoning never expects to know less after an answer; the shortcuts here
    // occasionally do, which shouldn't count against a question.
    gain = Math.max(0, gain)
  }

  // A pattern that's nearly there but can't yet be called: the question that
  // clears its last hurdle (a second answer for a must-have, a fresh angle).
  const touches = (set: Set<TraitId>) => info.traits.some((t) => set.has(t))
  const plain = q.format === 'statement' && q.kind !== 'flipped'
  let confirms = false
  for (const h of now.hurdles) {
    const clears = (touches(h.stuckOn) && !(plain && now.agreeing)) || (h.needsAngle && !h.angles.includes(q.kind) && touches(h.signature))
    if (clears) {
      gain += SETTLE_BITS * h.weight
      confirms = true
    }
  }
  if (now.unconfirmed.some((u) => !u.angles.includes(q.kind) && touches(u.signature))) confirms = true

  // Telling lookalikes apart: one in play, the other not set aside.
  let splits = false
  for (const tells of now.splitting) {
    if (!touches(tells)) continue
    gain += SPLIT_BITS
    splits = true
  }

  // A first look at patterns nobody has asked about.
  for (const p of affected) {
    const screen = now.unscreened.get(p.id as PatternId)
    if (screen && touches(screen)) gain += SCREEN_BITS * now.weights.get(p.id as PatternId)!
  }
  return { question: q, gain, reason: splits ? 'split' : confirms ? 'confirm' : 'narrow' }
}

function nowFrom(traits: Traits, patterns: PatternReading[], focus?: PatternId, cameFor: ComplaintId[] = []): Now {
  const byId = new Map(patterns.map((r) => [r.id, r]))
  const rivals = focus ? new Set<PatternId>([focus, ...lookalikesOf(focus)]) : null
  const weights = new Map<PatternId, number>(
    patterns.map((r) => {
      if (rivals) return [r.id, rivals.has(r.id) ? (r.id === focus ? 1 : 0.5) : 0]
      const p = PATTERN_DEF.get(r.id)!
      // Behind what they came for: worth settling first.
      const wanted = p.complaints.some((c) => cameFor.includes(c)) ? FOCUS_WEIGHT : 1
      // Set aside still counts: if later answers point back its way, that's worth knowing.
      return [r.id, WEIGHT[p.kind] * wanted]
    }),
  )
  const chance = new Map<TraitId, number>()
  for (const t of TRAITS as readonly TraitDef[]) {
    const id = t.id as TraitId
    let absent = 1 - traitChance(id, traits[id].weight)
    for (const p of PATTERNS_BY_TRAIT.get(id) ?? []) {
      const pc = byId.get(p.id as PatternId)?.chance ?? 0
      const must = p.must.find((c) => c.trait === id)
      const any = p.mustAny?.find((c) => c.trait === id)
      const back = p.backedBy.find((c) => c.trait === id)
      // How likely the trait is there, given the pattern is.
      const given = must ? (must.high ? 1 : 0) : any ? (any.high ? 1 / p.mustAny!.length : 0) : back ? (back.high ? BACKED.yes : 1 - BACKED.no) : null
      if (given !== null && given > 0) absent *= 1 - pc * given
    }
    chance.set(id, 1 - absent)
  }
  const traitSet = (cues: Cue[]) => new Set(cues.map((c) => c.trait as TraitId))
  const hurdles: Now['hurdles'] = []
  const unconfirmed: Now['unconfirmed'] = []
  for (const r of patterns) {
    const w = weights.get(r.id) ?? 0
    const p = PATTERN_DEF.get(r.id)!
    if (r.state === 'likely' && !r.confirmed) unconfirmed.push({ angles: r.angles, signature: traitSet(signatureOf(p)) })
    if (!w || r.state === 'likely' || r.chance < 0.5) continue
    const held = r.missing.filter((m) => m !== 'evidence')
    if (!held.length) continue
    const stuckOn = traitSet([...p.must, ...(p.mustAny ?? [])].filter((c) => standing(c, traits) !== null))
    hurdles.push({ weight: w, stuckOn, needsAngle: held.includes('one-angle'), angles: r.angles, signature: traitSet(signatureOf(p)) })
  }
  const inPlay = (id: string) => {
    const r = byId.get(id as PatternId)
    return !!r && r.chance >= CHANCE.possible && !(r.state === 'likely' && r.confirmed)
  }
  const open = (id: string) => {
    const r = byId.get(id as PatternId)
    return !!r && r.state !== 'ruled-out' && (weights.get(r.id) ?? 0) > 0
  }
  const splitting: Set<TraitId>[] = []
  for (const c of COMPLAINTS) for (const pair of c.pairs) {
    if (!(inPlay(pair.a) || inPlay(pair.b)) || !open(pair.a) || !open(pair.b)) continue
    const tells = new Set(pair.tells.map((t) => t.trait as TraitId).filter((t) => Math.abs(traits[t].value) < KNOWN))
    if (tells.size) splitting.push(tells)
  }
  // Screened once a must-have has been answered clearly either way: a faint touch doesn't count.
  const unscreened = new Map<PatternId, Set<TraitId>>()
  for (const p of PATTERNS as PatternDef[]) {
    const musts = [...p.must, ...(p.mustAny ?? [])]
    if (!musts.some((c) => Math.abs(traits[c.trait as TraitId].value) >= LEANS)) unscreened.set(p.id as PatternId, traitSet(musts))
  }
  return { traits, patterns, byId, weights, bar: likelyBar(traits), traitChance: chance, hurdles, unconfirmed, splitting, unscreened, agreeing: acquiescent.has(traits) }
}

/** Expected uncertainty a question would take out, overall or (with `focus`) for one pattern and its lookalikes. */
export function weigh(q: QuestionDef, traits: Traits, patterns: PatternReading[], focus?: PatternId): Weighed {
  return gainOf(q, nowFrom(traits, patterns, focus))
}

/* ── The run ────────────────────────────────────────────────────────────── */

export type Stage = 'opening' | 'focus' | 'confirm' | 'done'
export type Depth = 'early' | 'quick' | 'good' | 'full'

export interface Step {
  stage: Stage
  /** The next question, or null when done. */
  next: QuestionDef | null
  reason: Weighed['reason'] | 'opening' | 'mood' | null
  /** How much the next question is expected to settle, in bits (0 when done). */
  gain: number
  /**
   * How far along, 0–1, for a bar that fills as Amp gets surer: never goes
   * backwards, and full when done.
   */
  progress: number
  traits: Traits
  patterns: PatternReading[]
  /** Patterns in play, strongest first: likely, then possible. */
  leads: PatternReading[]
  answered: number
  depth: Depth
  canShowResults: boolean
}

function depthOf(answered: number, done: boolean): Depth {
  if (done) return 'full'
  if (answered >= 15) return 'good'
  if (answered >= LIMITS.resultsFrom) return 'quick'
  return 'early'
}

/**
 * How far along: the larger of how much of this person's starting uncertainty
 * has gone and how many of the most questions have been asked, at its highest
 * so far, so the bar never goes backwards. One pass over the answers.
 */
export function progressOf(input: EngineInput): number {
  const weight = new Map<TraitId, number>()
  for (const m of input.measured) weight.set(m.trait, (weight.get(m.trait) ?? 0) + (m.high ? 1 : -1) * Math.log(MODEL.measured) * (m.w / 3))
  const weightOf = (t: TraitId) => weight.get(t) ?? 0
  const odds = new Map((PATTERNS as PatternDef[]).map((p) => [p, patternOdds(p, weightOf)]))
  const bits = (p: PatternDef) => WEIGHT[p.kind] * entropy(sigmoid(odds.get(p)!))
  const start = [...odds.keys()].reduce((n, p) => n + bits(p), 0)
  let left = start
  let best = 0
  input.answers.forEach((a, k) => {
    const q = QUESTION_BY_ID[a.q]
    const i = q?.options.findIndex((x) => x.id === a.o) ?? -1
    if (q && i >= 0 && q.options[i].evidence.length) {
      const info = QUESTION_INFO.get(q.id)!
      const shift = info.shifts[info.options.indexOf(i)]
      // Only the patterns this answer touches change.
      for (const p of info.affected) {
        left -= bits(p)
        odds.set(p, oddsAfter(p, odds.get(p)!, weightOf, shift))
        left += bits(p)
      }
      for (const [t, d] of shift) weight.set(t, weightOf(t) + d)
    }
    const settled = start > 0 ? Math.max(0, Math.min(0.95, 1 - left / start)) : 0
    best = Math.max(best, settled, (k + 1) / LIMITS.maxAnswers)
  })
  return Math.min(best, 0.99)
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
  const finish = (): Step => ({ ...base, stage: 'done', next: null, reason: null, gain: 0, progress: 1, depth: depthOf(answered, true) })
  const ask = (next: QuestionDef, stage: Stage, reason: Step['reason'], gain: number): Step => ({
    ...base,
    stage,
    next,
    reason,
    gain,
    progress: progressOf(input),
    depth: depthOf(answered, false),
  })

  if (answered >= LIMITS.maxAnswers) return finish()

  // Answers that don't hang together won't be settled by more questions: stop,
  // and let the results offer what's worth settling.
  if (answered >= LIMITS.minAnswers && careless(traits)) return finish()

  // The mood check, once the gentle opening is done.
  if (answered >= LIMITS.gentleFirst) {
    const mood = ALWAYS_ASK.map((id) => QUESTION_BY_ID[id]).find((q) => q && !asked.has(q.id) && eligible(q, input.who))
    if (mood) return ask(mood, 'focus', 'mood', 0)
  }

  // Three in a row from one area reads like a form: prefer a change.
  const recent = input.answers.slice(-2).map((a) => QUESTION_BY_ID[a.q]?.area)
  const sameArea = recent.length === 2 && recent[0] === recent[1] ? recent[0] : null
  const gentle = answered < LIMITS.gentleFirst
  const now = nowFrom(traits, patterns, undefined, input.focus)
  let best: Weighed | null = null
  for (const q of QUESTIONS) {
    if (asked.has(q.id) || !eligible(q, input.who) || (gentle && q.sensitive)) continue
    const w = gainOf(q, now)
    // Whether they exercise at all opens or closes a whole area of questions:
    // worth more than what its own answer narrows, so it comes early.
    if (q.id === TRAINS_GATE && input.who.trains === null) w.gain += GATE_BITS
    // Close calls go a different way per consult, so nobody gets quite the same run.
    w.gain *= (q.area === sameArea ? 0.85 : 1) * (1 + 0.06 * (seeded(`${input.seed}:${q.id}`)() - 0.5))
    if (!best || w.gain > best.gain + 1e-12) best = w
  }

  if (!best) return finish()
  if (answered >= LIMITS.minAnswers && best.gain < LIMITS.stopBits) return finish()
  // Nothing in play after a good look around: done.
  const inPlay = patterns.some((r) => (r.state === 'possible' && r.chance >= CHANCE.possible) || (r.state === 'likely' && !r.confirmed))
  if (answered >= LIMITS.quietAfter && !inPlay) return finish()
  const stage: Stage = gentle ? 'opening' : best.reason === 'confirm' ? 'confirm' : 'focus'
  return ask(best.question, stage, gentle ? 'opening' : best.reason, best.gain)
}

/** Up to `n` questions that would best settle one pattern: "Settle it in 3". */
export function settleQuestions(input: EngineInput, id: PatternId, n = 3): QuestionDef[] {
  const traits = readTraits(input)
  const patterns = readPatterns(traits)
  const asked = new Set(input.answers.map((a) => a.q))
  const now = nowFrom(traits, patterns, id)
  return QUESTIONS.filter((q) => !asked.has(q.id) && eligible(q, input.who))
    .map((q) => gainOf(q, now))
    .filter((w) => w.gain > 0.01)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, n)
    .map((w) => w.question)
}

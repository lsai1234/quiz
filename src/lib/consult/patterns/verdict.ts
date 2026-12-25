/**
 * Amp's pattern engine, phase 3: what it says at the end.
 *
 *   findings   what it's found, each as "this, not that, because…": the clues
 *              that say so, and for each lookalike it beat, the tells that
 *              decided it
 *   possible   leads it can't yet stand behind, each with the up-to-3
 *              questions that would settle it
 *   unsure     two lookalikes the answers can't separate, with a two-week test
 *              to find out
 *   ruledOut   what it checked and set aside, for the complaints it found
 *   signposts  professional help first; low mood always, whatever else
 *   stack      what the stack does about it (causes only), and what it keeps out
 *
 * Pure. The words here are structured; the screens (phase 4) set them.
 */

import { PATTERN_BY_ID, type PatternId } from './patterns'
import { COMPLAINTS } from './complaints'
import { QUESTION_BY_ID } from './questions'
import { SIGNPOSTS } from './sources'
import { TRAIT_BY_ID, type TraitId } from './traits'
import type { NeedId } from '../knowledge'
import type { Ingredient } from '../circuit'
import type { ComplaintId, PatternDef, TraitDef } from './types'
import { CAREFUL, KNOWN, LEANS, answerFit, settleQuestions, step, type Clue, type EngineInput, type Missing, type PatternReading, type Step, type Support } from './engine'

/** A clue as a person reads it: "A lie-in doesn’t fix it", and the answers behind it. */
export interface Reason {
  trait: TraitId
  text: string
  /** The answers it rests on: the question and what they said, or what it was read from. */
  from: { question?: string; answer?: string; measured?: string }[]
}

export interface Contrast {
  rival: PatternId
  rivalName: string
  /** The tells that pointed this way. */
  because: Reason[]
  /** The rival's own tells, which the answers went against. */
  notBecause: Reason[]
}

export interface Finding {
  id: PatternId
  name: string
  line: string
  kind: PatternDef['kind']
  /** "Measured" when everything it must have came from measured answers; otherwise "Likely". */
  sureness: 'Measured' | 'Likely'
  confirmed: boolean
  because: Reason[]
  /** How many separate answers, and from how many areas of life. */
  clues: number
  areas: number
  contrasts: Contrast[]
  habits: string[]
  feeds: PatternId[]
}

export interface Possible {
  id: PatternId
  name: string
  line: string
  because: Reason[]
  /** What it still needs before Amp would call it. */
  missing: Missing[]
  settle: string[]
}

export interface Unsure {
  a: PatternId
  b: PatternId
  /** A habit to try for two weeks: if things lift, it was `a`. */
  test: string
}

export interface Verdict {
  step: Step
  findings: Finding[]
  possible: Possible[]
  unsure: Unsure[]
  ruledOut: { id: PatternId; name: string }[]
  signposts: string[]
  needs: Partial<Record<NeedId, number>>
  keepOut: Ingredient[]
  /** Nothing to act on: said plainly, never padded. */
  nothingFound: boolean
  /**
   * Whether the answers hung together well enough to call anything: when they
   * didn't, the results say so plainly, and offer what's worth settling.
   */
  hungTogether: boolean
}

const def = (id: string) => (PATTERN_BY_ID as Record<string, PatternDef>)[id]
const traitDef = (id: string) => (TRAIT_BY_ID as Record<string, TraitDef>)[id]

function reasonOf(trait: TraitId, high: boolean, support: Support[]): Reason {
  const t = traitDef(trait)
  return {
    trait,
    text: high ? t.label : t.no,
    from: support.map((s) => {
      if (s.from) return { measured: s.from }
      const q = s.questionId ? QUESTION_BY_ID[s.questionId] : undefined
      return { question: q?.text, answer: q?.options.find((o) => o.id === s.optionId)?.label }
    }),
  }
}

const fromClue = (c: Clue) => reasonOf(c.trait, c.high, c.support)

/** What someone said that points to a pattern, in words, strongest first. */
export function reasonsFor(r: PatternReading): string[] {
  return dedupe(r.clues.map(fromClue)).map((x) => x.text)
}

/** The answers behind a trait pointing one way. */
function supportFor(step: Step, trait: TraitId, high: boolean): Support[] {
  return step.traits[trait].support.filter((s) => s.high === high)
}

function contrastsFor(step: Step, winner: PatternReading): Contrast[] {
  const byId = new Map(step.patterns.map((r) => [r.id, r]))
  const out: Contrast[] = []
  const seen = new Set<string>()
  for (const complaint of COMPLAINTS) for (const pair of complaint.pairs) {
    if (pair.a !== winner.id && pair.b !== winner.id) continue
    const rival = (pair.a === winner.id ? pair.b : pair.a) as PatternId
    const r = byId.get(rival)
    if (!r || r.state === 'likely' || seen.has(rival)) continue
    const value = (t: string) => step.traits[t as TraitId].value
    const because = pair.tells
      .filter((t) => t.points === winner.id && (t.high ? value(t.trait) : -value(t.trait)) >= LEANS)
      .map((t) => reasonOf(t.trait as TraitId, t.high, supportFor(step, t.trait as TraitId, t.high)))
    const notBecause = pair.tells
      .filter((t) => t.points === rival && (t.high ? value(t.trait) : -value(t.trait)) <= -LEANS)
      .map((t) => reasonOf(t.trait as TraitId, !t.high, supportFor(step, t.trait as TraitId, !t.high)))
    if (!because.length && !notBecause.length) continue
    seen.add(rival)
    out.push({ rival, rivalName: def(rival).name, because: dedupe(because), notBecause: dedupe(notBecause) })
  }
  // The closest lookalike first: it's the one the heading names.
  const chance = (id: PatternId) => byId.get(id)?.chance ?? 0
  return out.sort((x, y) => chance(y.rival) - chance(x.rival))
}

function dedupe(list: Reason[]): Reason[] {
  const seen = new Set<string>()
  return list.filter((r) => (seen.has(r.text) ? false : (seen.add(r.text), true)))
}

function unsurePairs(step: Step): Unsure[] {
  const byId = new Map(step.patterns.map((r) => [r.id, r]))
  const open = (id: string) => {
    const r = byId.get(id as PatternId)
    return r && (r.state === 'possible' || (r.state === 'likely' && !r.confirmed))
  }
  const out: Unsure[] = []
  for (const complaint of COMPLAINTS) for (const pair of complaint.pairs) {
    if (!open(pair.a) || !open(pair.b)) continue
    const a = byId.get(pair.a as PatternId)!
    const b = byId.get(pair.b as PatternId)!
    // Within about three times as likely as each other.
    if (Math.abs(a.score - b.score) > 1.1) continue
    const settled = pair.tells.some((t) => Math.abs(step.traits[t.trait as TraitId].value) >= KNOWN)
    if (settled) continue
    if (out.some((u) => (u.a === pair.a && u.b === pair.b) || (u.a === pair.b && u.b === pair.a))) continue
    const test = def(pair.a).habits[0] ?? def(pair.b).habits[0]
    if (test) out.push({ a: pair.a as PatternId, b: pair.b as PatternId, test })
  }
  return out
}

export function verdict(input: EngineInput): Verdict {
  const s = step(input)
  const fit = answerFit(s.traits)
  const likely = s.patterns.filter((r) => r.state === 'likely').sort((a, b) => b.score - a.score)

  const findings: Finding[] = likely.map((r) => {
    const p = def(r.id)
    const mustTraits = [...p.must, ...(p.mustAny ?? [])].map((c) => c.trait as TraitId)
    const measuredOnly = mustTraits.length > 0 && r.clues
      .filter((c) => mustTraits.includes(c.trait))
      .every((c) => c.support.length > 0 && c.support.every((x) => x.angle === 'measured'))
    return {
      id: r.id,
      name: p.name,
      line: p.line,
      kind: p.kind,
      sureness: measuredOnly ? 'Measured' : 'Likely',
      confirmed: r.confirmed,
      because: dedupe(r.clues.map(fromClue)).slice(0, 4),
      clues: r.answers,
      areas: r.areas.length,
      contrasts: contrastsFor(s, r),
      habits: p.habits,
      feeds: ((p.feeds ?? []) as PatternId[]).filter((f) => likely.some((l) => l.id === f)),
    }
  })

  const possible: Possible[] = s.patterns
    .filter((r) => r.state === 'possible')
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((r) => {
      const p = def(r.id)
      return { id: r.id, name: p.name, line: p.line, because: dedupe(r.clues.map(fromClue)).slice(0, 3), missing: r.missing, settle: settleQuestions(input, r.id).map((q) => q.id) }
    })

  const found = new Set<ComplaintId>(likely.flatMap((r) => def(r.id).complaints))
  const ruledOut = s.patterns
    .filter((r) => r.state === 'ruled-out' && def(r.id).kind !== 'reassurance' && def(r.id).complaints.some((c) => found.has(c)))
    .map((r) => ({ id: r.id, name: def(r.id).name }))

  // Professional help first. Low mood is always shown, whatever else was found.
  const signposts = new Set<string>()
  if (s.traits['low-days'].value >= 0.75) signposts.add('nhs-mood')
  for (const r of likely) if (def(r.id).kind === 'signpost') for (const id of def(r.id).signposts ?? []) signposts.add(id)

  const needs: Partial<Record<NeedId, number>> = {}
  const keepOut = new Set<Ingredient>()
  for (const r of likely) {
    const p = def(r.id)
    if (p.kind !== 'cause') continue
    for (const [n, w] of Object.entries(p.needs) as [NeedId, number][]) needs[n] = Math.max(needs[n] ?? 0, w)
    for (const i of p.keepOut ?? []) keepOut.add(i)
  }

  return {
    step: s,
    findings,
    possible,
    unsure: unsurePairs(s),
    ruledOut,
    signposts: SIGNPOSTS.map((x) => x.id).filter((id) => signposts.has(id)),
    needs,
    keepOut: [...keepOut],
    nothingFound: !findings.some((f) => f.kind !== 'reassurance'),
    hungTogether: fit.answers < CAREFUL.from || fit.perAnswer >= CAREFUL.block,
  }
}

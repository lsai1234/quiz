/**
 * Simulated people for checking the pattern engine: used by its tests and by
 * the review page's scorecard. Not part of the consult itself.
 *
 * A person is a set of true traits: there (+1), clearly not (−1) or neither
 * (0). Someone with nothing going on has every problem trait at −1 and every
 * "what fixes it" trait at 0 (nothing much to fix), except that things do help.
 * Planting a pattern sets its must-haves and one "one of", and most of what
 * backs it up.
 *
 * Answering: the option whose evidence best fits their true traits, with one
 * answer in ten picked at random. A yes-sayer says "Me" to every statement and
 * picks choices at random; a random tapper picks everything at random.
 */

import { PATTERN_BY_ID, PATTERNS, type PatternId } from './patterns'
import { TRAITS, type TraitId } from './traits'
import { TRAINS_GATE, type QuestionDef } from './questions'
import { step, type EngineInput, type Measured, type Who } from './engine'
import { verdict, type Verdict } from './verdict'
import type { PatternDef, TraitDef } from './types'

export function rng(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export type Truth = Record<TraitId, -1 | 0 | 1>

export function healthy(): Truth {
  const t = {} as Truth
  for (const trait of TRAITS as readonly TraitDef[]) t[trait.id as TraitId] = trait.fixes ? 0 : -1
  t['fixed-by-nothing'] = -1
  return t
}

export function plant(ids: PatternId[], rand: () => number): Truth {
  const t = healthy()
  for (const id of ids) {
    const p = PATTERN_BY_ID[id] as PatternDef
    for (const c of p.must) t[c.trait as TraitId] = c.high ? 1 : -1
    if (p.mustAny?.length) {
      const c = p.mustAny[Math.floor(rand() * p.mustAny.length)]
      t[c.trait as TraitId] = c.high ? 1 : -1
    }
    for (const c of p.backedBy) if (rand() < 0.7) t[c.trait as TraitId] = c.high ? 1 : -1
  }
  return t
}

/** What the consult's own scenes would have measured, from the truth. */
export function measuredFrom(truth: Truth): Measured[] {
  return (TRAITS as readonly TraitDef[])
    .filter((t) => t.source === 'measured' && truth[t.id as TraitId] !== 0)
    .map((t) => ({ trait: t.id as TraitId, high: truth[t.id as TraitId] === 1, w: 3 as const, from: t.measuredFrom ?? 'measured' }))
}

export type Answerer = (q: QuestionDef, rand: () => number) => string

/**
 * Whether someone exercises at all. In the simulation everyone does, at least
 * lightly, as most people buying supplements do; how hard is `training-load`,
 * which is what the gate's answers say about it.
 */
export const trainsOf = (truth: Truth): boolean => Object.keys(truth).length > 0

export function honest(truth: Truth, noise = 0.1): Answerer {
  return (q, rand) => {
    if (rand() < noise) return q.options[Math.floor(rand() * q.options.length)].id
    let best = q.options[0]
    let bestFit = -Infinity
    // The training gate: someone who exercises at all doesn't say "Not at the moment".
    const trains = trainsOf(truth)
    for (const o of q.options) {
      if (/rather not say|doesn’t apply/i.test(o.label)) continue
      if (q.id === TRAINS_GATE && trains && o.id === 'not-at-the-moment') continue
      const fit = o.evidence.reduce((s, e) => s + e.w * (e.high ? 1 : -1) * truth[e.trait], 0)
      // Between equal fits, the gentler answer: people rarely pick the extreme without reason.
      const strength = o.evidence.reduce((s, e) => s + e.w, 0)
      const score = fit - strength * 0.01
      if (score > bestFit) {
        bestFit = score
        best = o
      }
    }
    return best.id
  }
}

export const yesSayer: Answerer = (q, rand) => (q.format === 'statement' ? 'me' : q.options[Math.floor(rand() * q.options.length)].id)
export const randomTapper: Answerer = (q, rand) => q.options[Math.floor(rand() * q.options.length)].id

export interface Run {
  verdict: Verdict
  asked: string[]
  answers: EngineInput['answers']
}

/** Who a simulated person is: female if the truth says so, and they train. */
export function whoFor(truth?: Truth): Who {
  const female = truth ? truth['periods-heavy'] === 1 || truth['menopause'] === 1 : false
  return { trains: true, female, age: truth?.['menopause'] === 1 ? '45-54' : '35-44' }
}

/** A finding the person's truth doesn't support: its must-haves aren't really there. */
export function wrong(truth: Truth, id: PatternId): boolean {
  const p = PATTERN_BY_ID[id] as PatternDef
  const holds = (c: { trait: string; high: boolean }) => truth[c.trait as TraitId] === (c.high ? 1 : -1)
  return !p.must.every(holds) || (!!p.mustAny?.length && !p.mustAny.some(holds))
}

export function run(answer: Answerer, opts: { seed: number; measured?: Measured[]; who?: Who; led?: boolean }): Run {
  const rand = rng(opts.seed)
  const who = opts.who ?? { trains: true, female: false, age: '35-44' }
  const input: EngineInput = {
    // Pattern-led: only what "About you" tells the engine, and training unknown until the round asks.
    measured: opts.led ? (opts.measured ?? []).filter((m) => m.trait === 'age-older') : (opts.measured ?? []),
    answers: [],
    who: opts.led ? { ...who, trains: null } : who,
    seed: `person-${opts.seed}`,
  }
  for (let i = 0; i < 60; i++) {
    const s = step(input)
    if (!s.next) break
    input.answers = [...input.answers, { q: s.next.id, o: answer(s.next, rand) }]
    if (opts.led && s.next.id === TRAINS_GATE) input.who = { ...input.who, trains: input.answers[input.answers.length - 1].o !== 'not-at-the-moment' }
  }
  return { verdict: verdict(input), asked: input.answers.map((a) => a.q), answers: input.answers }
}

/* ── The scorecard ──────────────────────────────────────────────────────── */

export interface Scorecard {
  people: { perPattern: number; others: number }
  /** Shares are 0–1. */
  perPattern: { id: PatternId; name: string; found: number; flagged: number; wrong: number; avgQuestions: number }[]
  planted: { found: number; seen: number; wrong: number; medianQuestions: number }
  /** If people stop early at "See my results": what they'd have been shown by then. */
  stoppingAt: { answers: number; found: number; seen: number }[]
  healthy: { anyFinding: number; avgQuestions: number }
  yesSayer: { anyFinding: number; avgQuestions: number }
  random: { anyFinding: number; avgQuestions: number }
}

/** How the engine does with simulated people: deterministic, so the same every time for the same library. */
/** Whether they train, from the round's own question: unknown until it's asked. */
const trainsFrom = (answers: { q: string; o: string }[]) => {
  const gate = answers.find((a) => a.q === TRAINS_GATE)
  return gate ? gate.o !== 'not-at-the-moment' : null
}

export const STOP_POINTS = [8, 12, 18] as const

export function scorecard(perPattern = 20, others = 60, led = false): Scorecard {
  const rows: Scorecard['perPattern'] = []
  const lengths: number[] = []
  const early = STOP_POINTS.map((answers) => ({ answers, found: 0, seen: 0 }))
  let found = 0
  let seen = 0
  let wrongs = 0
  for (const p of PATTERNS as PatternDef[]) {
    let f = 0
    let fl = 0
    let w = 0
    let q = 0
    for (let s = 1; s <= perPattern; s++) {
      const truth = plant([p.id as PatternId], rng(s * 7))
      const measured = measuredFrom(truth)
      const who = whoFor(truth)
      const r = run(honest(truth), { seed: s, measured, who, led })
      for (const e of early) {
        const v = r.answers.length > e.answers ? verdict({ measured: led ? measured.filter((m) => m.trait === 'age-older') : measured, answers: r.answers.slice(0, e.answers), who: led ? { ...who, trains: trainsFrom(r.answers.slice(0, e.answers)) } : who, seed: `person-${s}` }) : r.verdict
        if (v.findings.some((x) => x.id === p.id)) e.found++
        else if (v.possible.some((x) => x.id === p.id)) e.seen++
      }
      const isFound = r.verdict.findings.some((x) => x.id === p.id)
      if (isFound) f++
      else if (r.verdict.possible.some((x) => x.id === p.id)) fl++
      if (r.verdict.findings.some((x) => wrong(truth, x.id))) w++
      q += r.asked.length
      lengths.push(r.asked.length)
    }
    rows.push({ id: p.id as PatternId, name: p.name, found: f / perPattern, flagged: fl / perPattern, wrong: w / perPattern, avgQuestions: q / perPattern })
    found += f
    seen += f + fl
    wrongs += w
  }
  const total = perPattern * rows.length
  lengths.sort((a, b) => a - b)
  const group = (answer: (s: number) => Run) => {
    let any = 0
    let q = 0
    for (let s = 1; s <= others; s++) {
      const r = answer(s)
      if (r.verdict.findings.some((f) => f.kind !== 'reassurance')) any++
      q += r.asked.length
    }
    return { anyFinding: any / others, avgQuestions: q / others }
  }
  return {
    people: { perPattern, others },
    perPattern: rows,
    planted: { found: found / total, seen: seen / total, wrong: wrongs / total, medianQuestions: lengths[Math.floor(lengths.length / 2)] },
    stoppingAt: early.map((e) => ({ answers: e.answers, found: e.found / total, seen: (e.found + e.seen) / total })),
    healthy: group((s) => {
      const truth = healthy()
      return run(honest(truth), { seed: s, measured: measuredFrom(truth), led })
    }),
    yesSayer: group((s) => run(yesSayer, { seed: s, led })),
    random: group((s) => run(randomTapper, { seed: s, led })),
  }
}

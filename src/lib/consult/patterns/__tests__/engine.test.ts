/**
 * The pattern engine against simulated people (see `../simulate.ts`).
 *
 * Every run is seeded, so these numbers are exact, not samples that wobble:
 * a change that moves them is a real change. The bars sit a little under what
 * the engine does today, so they catch a regression without pinning every
 * detail. What the engine does with these people:
 *
 *   a planted pattern is found           about 4 times in 5 (with 1 answer in
 *                                        10 picked at random), and 9 in 10 at
 *                                        least flagged to settle
 *   nothing going on                     no findings
 *   agree with everything / tap at random  no findings, and a short consult
 *   lookalikes                           low sunlight and short sleep never
 *                                        mistaken for each other, and the
 *                                        finding says why it's not the other
 *   length                               never over 18 questions
 */

import { ALWAYS_ASK, LIMITS, PATTERNS, QUESTION_BY_ID, readTraits, step, verdict, type EngineInput, type PatternId } from '..'
import { ODDS_FOR_TESTS } from '../engine'
import type { PatternDef } from '../types'
import { healthy, honest, measuredFrom, plant, randomTapper, rng, run, whoFor, wrong, yesSayer, type Run } from '../simulate'

const PER_PATTERN = 8
const OTHERS = 40
/** What it does today with these people, less a little. */
const FOUND = 0.74
const SEEN = 0.88

interface Planted {
  id: PatternId
  run: Run
  found: boolean
  flagged: boolean
  wrong: boolean
}

let planted: Planted[] = []
let healthyRuns: Run[] = []
let yesRuns: Run[] = []
let randomRuns: Run[] = []

const plantedRun = (id: PatternId, seed: number) => {
  const truth = plant([id], rng(seed * 7))
  const r = run(honest(truth), { seed, measured: measuredFrom(truth), who: whoFor(truth) })
  return { truth, r }
}

beforeAll(() => {
  planted = []
  for (const p of PATTERNS as PatternDef[]) {
    for (let s = 1; s <= PER_PATTERN; s++) {
      const { truth, r } = plantedRun(p.id as PatternId, s)
      planted.push({
        id: p.id as PatternId,
        run: r,
        found: r.verdict.findings.some((f) => f.id === p.id),
        flagged: r.verdict.possible.some((x) => x.id === p.id),
        wrong: r.verdict.findings.some((f) => wrong(truth, f.id)),
      })
    }
  }
  healthyRuns = []
  yesRuns = []
  randomRuns = []
  for (let s = 1; s <= OTHERS; s++) {
    const truth = healthy()
    healthyRuns.push(run(honest(truth), { seed: s, measured: measuredFrom(truth) }))
    yesRuns.push(run(yesSayer, { seed: s }))
    randomRuns.push(run(randomTapper, { seed: s }))
  }
}, 120_000)

const share = (n: number, of: number) => n / of
const anyFinding = (r: Run) => r.verdict.findings.some((f) => f.kind !== 'reassurance')

describe('simulated people', () => {
  it('finds a planted pattern most of the time, and nearly always at least flags it', () => {
    const found = planted.filter((p) => p.found).length
    const seen = planted.filter((p) => p.found || p.flagged).length
    expect(share(found, planted.length)).toBeGreaterThanOrEqual(FOUND)
    expect(share(seen, planted.length)).toBeGreaterThanOrEqual(SEEN)
  })

  // Within 18 questions some are only ever a "fairly sure": flagged counts, as it shows on the page.
  it('can find or flag every pattern in the library', () => {
    const rarely = (PATTERNS as PatternDef[])
      .map((p) => ({ id: p.id, found: planted.filter((x) => x.id === p.id && (x.found || x.flagged)).length }))
      .filter((x) => x.found < 4)
    expect(rarely).toEqual([])
  })

  it('rarely calls something the person doesn’t have', () => {
    expect(share(planted.filter((p) => p.wrong).length, planted.length)).toBeLessThanOrEqual(0.03)
  })

  it('finds nothing in someone with nothing going on', () => {
    expect(healthyRuns.filter(anyFinding)).toHaveLength(0)
  })

  it('isn’t fooled by agreeing with everything, and doesn’t drag it out', () => {
    expect(share(yesRuns.filter(anyFinding).length, OTHERS)).toBeLessThanOrEqual(0.05)
    expect(yesRuns.reduce((n, r) => n + r.asked.length, 0) / OTHERS).toBeLessThanOrEqual(LIMITS.minAnswers + 6)
  })

  it('isn’t fooled by tapping at random, and doesn’t drag it out', () => {
    expect(share(randomRuns.filter(anyFinding).length, OTHERS)).toBeLessThanOrEqual(0.08)
    expect(randomRuns.reduce((n, r) => n + r.asked.length, 0) / OTHERS).toBeLessThanOrEqual(LIMITS.minAnswers + 6)
  })

  it('keeps the consult a sensible length, and never over the most', () => {
    const lengths = planted.map((p) => p.run.asked.length).sort((a, b) => a - b)
    const median = lengths[Math.floor(lengths.length / 2)]
    expect(median).toBeGreaterThanOrEqual(16)
    expect(median).toBeLessThanOrEqual(LIMITS.maxAnswers)
    const healthyAverage = healthyRuns.reduce((n, r) => n + r.asked.length, 0) / OTHERS
    expect(healthyAverage).toBeLessThanOrEqual(17.5)
    for (const r of [...planted.map((p) => p.run), ...healthyRuns, ...yesRuns, ...randomRuns]) {
      expect(r.asked.length).toBeLessThanOrEqual(LIMITS.maxAnswers)
      expect(new Set(r.asked).size).toBe(r.asked.length)
    }
  })
})

describe('lookalikes', () => {
  it.each([
    ['low-sunlight', 'short-on-sleep'],
    ['short-on-sleep', 'low-sunlight'],
  ] as const)('a planted %s is never called %s, and says why not', (mine, rival) => {
    let found = 0
    let explained = 0
    for (let s = 1; s <= 20; s++) {
      const { r } = plantedRun(mine, s)
      expect(r.verdict.findings.map((f) => f.id)).not.toContain(rival)
      const f = r.verdict.findings.find((x) => x.id === mine)
      if (!f) continue
      found++
      if (f.contrasts.some((c) => c.rival === rival && (c.because.length > 0 || c.notBecause.length > 0))) explained++
    }
    expect(found).toBeGreaterThanOrEqual(14)
    expect(explained / found).toBeGreaterThanOrEqual(0.8)
  }, 30_000)
})

describe('the run', () => {
  it('is deterministic: the same answers and seed give the same questions and verdict', () => {
    const a = run(randomTapper, { seed: 11 })
    const b = run(randomTapper, { seed: 11 })
    expect(b.asked).toEqual(a.asked)
    expect(b.verdict.findings).toEqual(a.verdict.findings)
    expect(b.verdict.possible).toEqual(a.verdict.possible)
  })

  it('always asks the mood check, straight after the gentle opening, so it’s in by “See my results”', () => {
    for (const r of [...healthyRuns.slice(0, 10), ...randomRuns.slice(0, 10), ...planted.slice(0, 20).map((p) => p.run)]) {
      expect(r.asked[LIMITS.gentleFirst]).toBe(ALWAYS_ASK[0])
      expect(LIMITS.gentleFirst).toBeLessThan(LIMITS.resultsFrom)
      const firstSensitive = r.asked.findIndex((id) => QUESTION_BY_ID[id].sensitive)
      expect(firstSensitive).toBeGreaterThanOrEqual(LIMITS.gentleFirst)
    }
  })

  it('fills the progress bar as it goes: never backwards, and full when done', () => {
    const r = planted[3].run
    const input: EngineInput = { measured: measuredFrom(plant([planted[3].id], rng(4 * 7))), answers: [], who: whoFor(plant([planted[3].id], rng(4 * 7))), seed: 'person-4' }
    let last = -1
    for (const a of r.answers) {
      const s = step(input)
      expect(s.progress).toBeGreaterThanOrEqual(last)
      expect(s.progress).toBeLessThan(1)
      last = s.progress
      input.answers = [...input.answers, a]
    }
    const done = step(input)
    if (!done.next) expect(done.progress).toBe(1)
  })

  it('reads a multi-trait answer fairly: “Not me” to waking in the small hours is mostly about sleep', () => {
    const odds = ODDS_FOR_TESTS('es-small-hours')
    const q = QUESTION_BY_ID['es-small-hours']
    const notMe = q.options.findIndex((o) => o.id === 'not-me')
    const ratio = (t: string) => Math.abs(Math.log(odds.get(t as never)!.present[notMe]! / odds.get(t as never)!.absent[notMe]!))
    expect(ratio('mental-load')).toBeLessThan(ratio('sleep-broken') / 2)
  })

  it('offers results from the twelfth answer', () => {
    const input: EngineInput = { measured: [], answers: [], who: { trains: true, female: false, age: '35-44' }, seed: 'x' }
    for (let i = 0; i <= LIMITS.resultsFrom; i++) {
      const s = step(input)
      expect(s.canShowResults).toBe(i >= LIMITS.resultsFrom)
      input.answers = [...input.answers, { q: s.next!.id, o: s.next!.options[0].id }]
    }
    expect(step(input).canShowResults).toBe(true)
  })

  it('doesn’t lean on plain “Me” from someone who says it to everything', () => {
    const long = yesRuns.find((r) => r.answers.filter((a) => QUESTION_BY_ID[a.q].format === 'statement').length >= 4)!
    const traits = readTraits({ measured: [], answers: long.answers })
    const plain = Object.values(traits).flatMap((t) => t.support).filter((s) => s.optionId === 'me' && s.questionId && QUESTION_BY_ID[s.questionId].kind !== 'flipped')
    expect(plain.length).toBeGreaterThan(0)
    expect(plain.every((s) => s.discounted)).toBe(true)
  })
})

describe('the verdict', () => {
  it('always points to help for low mood, whatever else it finds', () => {
    const input: EngineInput = {
      measured: [],
      answers: [{ q: 'ms-flat', o: 'most-days' }, { q: 'ms-mood-lately', o: 'mostly-low' }],
      who: { trains: false, female: false, age: '35-44' },
      seed: 'mood',
    }
    expect(verdict(input).signposts).toContain('nhs-mood')
  })

  it('says plainly when nothing stands out', () => {
    const v = healthyRuns[0].verdict
    expect(v.nothingFound).toBe(true)
    expect(v.findings.filter((f) => f.kind !== 'reassurance')).toHaveLength(0)
  })

  it('gives each possible lead what it still needs and up to three questions to settle it', () => {
    const withLeads = [...planted.map((p) => p.run), ...randomRuns].map((r) => r.verdict).filter((v) => v.possible.length > 0)
    expect(withLeads.length).toBeGreaterThan(0)
    for (const v of withLeads) for (const p of v.possible) {
      expect(p.missing.length).toBeGreaterThan(0)
      expect(p.settle.length).toBeLessThanOrEqual(3)
    }
  })

  it('says when answers didn’t hang together: nearly always for tapping at random, hardly ever for honest answers', () => {
    expect(share(randomRuns.filter((r) => !r.verdict.hungTogether).length, OTHERS)).toBeGreaterThan(0.75)
    expect(share(yesRuns.filter((r) => !r.verdict.hungTogether).length, OTHERS)).toBeGreaterThan(0.75)
    expect(share(planted.filter((p) => !p.run.verdict.hungTogether).length, planted.length)).toBeLessThanOrEqual(0.01)
    expect(healthyRuns.every((r) => r.verdict.hungTogether)).toBe(true)
  })

  it('only builds a stack from causes', () => {
    for (const p of planted) {
      const v = p.run.verdict
      if (v.findings.every((f) => f.kind !== 'cause')) expect(v.needs).toEqual({})
    }
  })
})

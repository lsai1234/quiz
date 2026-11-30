/**
 * The pattern engine against simulated people (see `../simulate.ts`).
 *
 * Every run is seeded, so these numbers are exact, not samples that wobble:
 * a change that moves them is a real change. The bars sit a little under what
 * the engine does today, so they catch a regression without pinning every
 * detail. The targets the engine was tuned to:
 *
 *   a planted pattern is found           most of the time (about 3 in 4, with
 *                                        1 answer in 10 picked at random), and
 *                                        nearly always at least flagged
 *   nothing going on                     no findings
 *   agree with everything / tap at random  a finding under 1 time in 10
 *   lookalikes                           low sunlight and short sleep never
 *                                        mistaken for each other, and the
 *                                        finding says why it's not the other
 *   length                               about 20–28 questions, never over 35
 */

import { ALWAYS_ASK, LIMITS, PATTERNS, QUESTION_BY_ID, readTraits, step, verdict, type EngineInput, type PatternId } from '..'
import type { PatternDef } from '../types'
import { healthy, honest, measuredFrom, plant, randomTapper, rng, run, whoFor, wrong, yesSayer, type Run } from '../simulate'

const PER_PATTERN = 8
const OTHERS = 40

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
    expect(share(found, planted.length)).toBeGreaterThanOrEqual(0.72)
    expect(share(seen, planted.length)).toBeGreaterThanOrEqual(0.85)
  })

  it('can find every pattern in the library', () => {
    const rarely = (PATTERNS as PatternDef[])
      .map((p) => ({ id: p.id, found: planted.filter((x) => x.id === p.id && x.found).length }))
      .filter((x) => x.found < 3)
    expect(rarely).toEqual([])
  })

  it('rarely calls something the person doesn’t have', () => {
    expect(share(planted.filter((p) => p.wrong).length, planted.length)).toBeLessThanOrEqual(0.03)
  })

  it('finds nothing in someone with nothing going on', () => {
    expect(healthyRuns.filter(anyFinding)).toHaveLength(0)
  })

  it('isn’t fooled by agreeing with everything', () => {
    expect(share(yesRuns.filter(anyFinding).length, OTHERS)).toBeLessThan(0.1)
  })

  it('isn’t fooled by tapping at random', () => {
    expect(share(randomRuns.filter(anyFinding).length, OTHERS)).toBeLessThan(0.1)
  })

  it('keeps the consult a sensible length, and never over the most', () => {
    const lengths = planted.map((p) => p.run.asked.length).sort((a, b) => a - b)
    const median = lengths[Math.floor(lengths.length / 2)]
    expect(median).toBeGreaterThanOrEqual(18)
    expect(median).toBeLessThanOrEqual(28)
    const healthyAverage = healthyRuns.reduce((n, r) => n + r.asked.length, 0) / OTHERS
    expect(healthyAverage).toBeLessThanOrEqual(24)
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

  it('always asks the mood check, after the gentler openers', () => {
    for (const r of [...healthyRuns.slice(0, 10), ...randomRuns.slice(0, 10)]) {
      for (const id of ALWAYS_ASK) expect(r.asked).toContain(id)
      const first = r.asked.findIndex((id) => QUESTION_BY_ID[id].sensitive)
      expect(first).toBeGreaterThanOrEqual(8)
    }
  })

  it('offers results from the eighth answer', () => {
    const input: EngineInput = { measured: [], answers: [], who: { trains: true, female: false, age: '35-44' }, seed: 'x' }
    for (let i = 0; i < 8; i++) {
      const s = step(input)
      expect(s.canShowResults).toBe(i >= LIMITS.resultsFrom)
      input.answers = [...input.answers, { q: s.next!.id, o: s.next!.options[0].id }]
    }
    expect(step(input).canShowResults).toBe(true)
  })

  it('doesn’t lean on plain “Me” from someone who says it to everything', () => {
    const traits = readTraits({ measured: [], answers: yesRuns[0].answers })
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

  it('reports when answers pulled both ways and the bar went up', () => {
    const raised = randomRuns.filter((r) => r.verdict.pulledBothWays.barRaised).length
    const honestRaised = planted.filter((p) => p.run.verdict.pulledBothWays.barRaised).length
    expect(share(raised, OTHERS)).toBeGreaterThan(0.5)
    expect(share(honestRaised, planted.length)).toBeLessThan(0.4)
  })

  it('only builds a stack from causes', () => {
    for (const p of planted) {
      const v = p.run.verdict
      if (v.findings.every((f) => f.kind !== 'cause')) expect(v.needs).toEqual({})
    }
  })
})

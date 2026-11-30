import { AREAS, COMPLAINTS, HABITS, PATTERNS, PATTERN_BY_ID, QUESTIONS, QUESTION_BY_ID, SIGNPOSTS, TRAINS_GATE, TRAITS, checkLibrary, checkQuestions, lookalikesFor } from '..'

/**
 * Amp's pattern engine, phase 1: the library holds together. These are the
 * approved proposal's rules, checked on every pattern, trait and lookalike
 * pair, so a later addition can't quietly break one.
 */
describe('the pattern library', () => {
  it('passes every rule', () => {
    expect(checkLibrary()).toEqual([])
  })

  it('is the size the proposal set out', () => {
    expect(AREAS).toHaveLength(12)
    expect(TRAITS.length).toBeGreaterThanOrEqual(60)
    expect(PATTERNS.length).toBeGreaterThanOrEqual(25)
    expect(COMPLAINTS.length).toBeGreaterThanOrEqual(8)
  })

  it('uses every area', () => {
    const used = new Set(TRAITS.map((t) => t.area))
    for (const a of AREAS) expect([a.id, used.has(a.id)]).toEqual([a.id, true])
  })

  it('tells low sunlight from short sleep by what fixes it and the season', () => {
    const pair = COMPLAINTS.find((c) => c.id === 'tired')!.pairs.find((p) => p.a === 'low-sunlight' && p.b === 'short-on-sleep')!
    expect(pair.tells).toEqual(expect.arrayContaining([
      { trait: 'fixed-by-lie-in', high: true, points: 'short-on-sleep' },
      { trait: 'fixed-by-lie-in', high: false, points: 'low-sunlight' },
      { trait: 'winter-worse', high: true, points: 'low-sunlight' },
    ]))
  })

  it('puts tiredness down to many possible causes, including an honest "nothing to fix"', () => {
    const tired = lookalikesFor('tired')
    expect(tired).toEqual(expect.arrayContaining(['short-on-sleep', 'low-sunlight', 'running-on-empty', 'always-on', 'overreaching', 'iron-check', 'after-lunch-dip']))
    expect(PATTERN_BY_ID['after-lunch-dip'].kind).toBe('reassurance')
  })

  it('never sells on mood, a hunch about iron, or tiredness nothing explains', () => {
    for (const id of ['flat-patch', 'iron-check', 'tired-unexplained'] as const) {
      expect(PATTERN_BY_ID[id].kind).toBe('signpost')
      expect(Object.keys(PATTERN_BY_ID[id].needs)).toEqual([])
      expect(PATTERN_BY_ID[id].signposts?.length).toBeGreaterThan(0)
    }
    expect(SIGNPOSTS.find((s) => s.id === 'nhs-mood')!.text).toMatch(/Samaritans are on 116 123/)
  })

  it('marks new habits as needing approval', () => {
    expect(HABITS.filter((h) => h.status === 'proposed').map((h) => h.id)).toEqual(expect.arrayContaining(['steady-wake-time', 'easy-week']))
  })
})

describe('the question bank', () => {
  it('passes every rule: clean wording, real coverage, every tell askable, every area in the sweep', () => {
    expect(checkQuestions()).toEqual([])
  })

  it('is big enough to narrow in, with a real mix of kinds', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(160)
    for (const kind of ['direct', 'indirect', 'flipped'] as const) expect(QUESTIONS.filter((q) => q.kind === kind).length).toBeGreaterThanOrEqual(25)
  })

  it('answers a flipped statement the other way round', () => {
    const q = QUESTION_BY_ID['es-wake-before-alarm']
    expect(q.options.find((o) => o.id === 'me')!.evidence).toEqual([{ trait: 'sleep-debt', high: false, w: 2 }])
    expect(q.options.find((o) => o.id === 'not-me')!.evidence).toEqual([{ trait: 'sleep-debt', high: true, w: 1 }])
  })

  it('asks the questions that split low sunlight from short sleep', () => {
    const lieIn = QUESTION_BY_ID['es-two-good-nights']
    expect(lieIn.options.map((o) => o.evidence)).toEqual([
      [{ trait: 'fixed-by-lie-in', high: true, w: 3 }],
      [{ trait: 'fixed-by-lie-in', high: true, w: 1 }],
      [{ trait: 'fixed-by-lie-in', high: false, w: 3 }],
    ])
    expect(QUESTION_BY_ID['dl-season'].splits).toEqual(expect.arrayContaining(['tired', 'mood']))
  })

  it('gives every personal question a way not to answer, and keeps training questions to people who train', () => {
    for (const q of QUESTIONS.filter((x) => x.sensitive && x.format === 'choice')) expect([q.id, q.options.some((o) => /rather not say/i.test(o.label))]).toEqual([q.id, true])
    // All but the gate, which asks whether they train at all.
    for (const q of QUESTIONS.filter((x) => x.area === 'training' && x.id !== TRAINS_GATE)) expect([q.id, q.askIf]).toEqual([q.id, 'trains'])
    expect(QUESTION_BY_ID[TRAINS_GATE].askIf).toBeUndefined()
  })
})

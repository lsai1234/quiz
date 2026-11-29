import { AREAS, COMPLAINTS, HABITS, PATTERNS, PATTERN_BY_ID, SIGNPOSTS, TRAITS, checkLibrary, lookalikesFor } from '..'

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

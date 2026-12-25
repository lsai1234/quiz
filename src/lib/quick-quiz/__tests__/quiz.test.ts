import { MOCK_CATALOGUE } from '@/lib/catalogue/mock-catalogue'
import type { CatalogueProduct, DietaryTag } from '@/lib/catalogue/types'
import type { CircuitFlag } from '@/lib/consult/types'
import { defaultAnswers } from '@/lib/quiz-answers'
import { buildStackBlueprint } from '@/lib/stack-blueprint/factory'
import type { HealthDataConsent } from '@/lib/types'
import { AGES, QUICK_COPY, QUICK_STOP } from '../copy'
import { NO_HEALTH, NO_QUICK, avoidOptions, healthReady, healthResult, quickPatch, quickSteps, thinGoals, toggleOrNothing, toggleQuickGoal, toggleWeek } from '../quiz'

const YES: HealthDataConsent = { accepted: true, version: 1, at: '2026-12-25T10:00:00.000Z' } as unknown as HealthDataConsent
const some = (flags: CircuitFlag[], consent: HealthDataConsent | null = YES) => ({ answer: 'some' as const, flags, consent })
const products = MOCK_CATALOGUE as CatalogueProduct[]

describe('the screens', () => {
  it('is seven at most, and drops the follow-up when it wouldn’t change anything', () => {
    expect(quickSteps(['muscle', 'sleep-better'])).toHaveLength(7)
    expect(quickSteps(['muscle'])).not.toContain('follow-up')
  })
  it('keeps the health check last', () => expect(quickSteps(['sleep-better']).at(-1)).toBe('safety'))
  it('takes three goals, in the order they were tapped', () => {
    const three = (['energy', 'muscle', 'focus'] as const).reduce((g, x) => toggleQuickGoal(g, x), [] as ReturnType<typeof toggleQuickGoal>)
    expect(three).toEqual(['energy', 'muscle', 'focus'])
    expect(toggleQuickGoal(three, 'recovery')).toEqual(three)
    expect(toggleQuickGoal(three, 'energy')).toEqual(['muscle', 'focus'])
  })
  it('never holds “nothing” beside something', () => {
    expect(toggleWeek(['gym'], 'none')).toEqual(['none'])
    expect(toggleWeek(['none'], 'gym')).toEqual(['gym'])
    expect(toggleOrNothing(['dairy'], null)).toEqual([])
    expect(toggleOrNothing([] as string[], 'dairy')).toEqual(['dairy'])
  })
})

describe('the stops', () => {
  it.each([['pregnancy', 'pregnancy'], ['kidney-liver', 'kidney-liver']] as const)('%s ends the quiz without a box', (flag, stop) => {
    expect(healthResult(some([flag]))).toEqual({ stop })
  })
  it('asks under 18s first of all the ages, and has words for them', () => {
    expect(AGES[0].id).toBe('under-18')
    expect(AGES.map((a) => a.label)).toContain('18 to 24')
    expect(QUICK_STOP['under-18'].body).toMatch(/adults/)
  })
  it('says who to ask at every stop', () => {
    for (const s of Object.values(QUICK_STOP)) expect(s.who).toMatch(/pharmacist|GP/)
  })
  it('won’t carry on until they say yes or no to us using it', () => {
    expect(healthReady(NO_HEALTH)).toBe(false)
    expect(healthReady(some(['blood-thinners'], null))).toBe(false)
    expect(healthReady(some(['blood-thinners']))).toBe(true)
    expect(healthReady({ ...NO_HEALTH, answer: 'none' })).toBe(true)
  })
})

describe('what the answers keep out', () => {
  const box = (quick: Parameters<typeof quickPatch>[0], extra = {}) => {
    const answers = { ...defaultAnswers, goals: ['muscle' as const, 'energy' as const], primaryGoal: 'muscle' as const, ageBracket: '25-34' as const, ...quickPatch(quick), ...extra }
    return buildStackBlueprint(answers, products).slots.map((s) => products.find((p) => p.id === s.selectedProductId)!)
  }
  const tagged = (tag: DietaryTag) => (p: CatalogueProduct) => p.dietaryTags.includes(tag) || p.dietaryTags.includes('vegan')

  it('sends nobody a thing they avoid, or that nobody has checked', () => {
    expect(box({ ...NO_QUICK, avoid: ['dairy'] }).every(tagged('dairy-free'))).toBe(true)
    expect(box({ ...NO_QUICK, avoid: ['meat'] }).every(tagged('vegetarian'))).toBe(true)
    expect(box({ ...NO_QUICK, avoid: ['animal'] }).every((p) => p.dietaryTags.includes('vegan'))).toBe(true)
    expect(box({ ...NO_QUICK, avoid: ['gluten'] }).every((p) => p.dietaryTags.includes('gluten-free'))).toBe(true)
    expect(box({ ...NO_QUICK, avoid: ['caffeine'] }).some((p) => p.hasStimulants)).toBe(false)
  })
  it('never sends a second one of what they take', () => {
    expect(box({ ...NO_QUICK, takes: ['creatine'] }).some((p) => p.swapGroup === 'creatine')).toBe(false)
  })
  it('keeps what the health check rules out of the box, and only what it rules out on file', () => {
    const r = healthResult(some(['blood-thinners']))
    if ('stop' in r) throw new Error('should not stop')
    expect(box(NO_QUICK, r.patch).some((p) => p.swapGroup === 'omega-3')).toBe(false)
    expect(JSON.stringify(r.patch)).not.toContain('blood-thinners')
  })
})

describe('what we can’t fill, we don’t offer', () => {
  it('hides a goal fewer than three products are for', () => {
    const two = products.map((p, i) => ({ ...p, goals: i < 2 ? (['menopause'] as CatalogueProduct['goals']) : p.goals.filter((g) => g !== 'menopause') }))
    expect(thinGoals(['menopause'], two)).toEqual(['menopause'])
    expect(thinGoals(['menopause'], [])).toEqual([])
  })
  it('says so when too few products are marked for something', () => {
    const none = products.map((p) => ({ ...p, dietaryTags: [] }))
    expect(avoidOptions(none)).toEqual({ offer: ['caffeine'], cannot: ['dairy', 'gluten', 'meat', 'animal'] })
    expect(QUICK_COPY.cantCheck(['gluten'])).toMatch(/read each label/)
  })
})

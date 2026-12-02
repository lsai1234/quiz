import { allowedTakes, buildSubscriptionPlan, defaultTake, servingsEachTime, sizeConsumption, takeSteps } from '../pricing'
import { servingsCheck } from '@/lib/pricing/servings-check'
import { takeWords } from '@/lib/catalogue/take-words'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { QuizAnswers } from '@/lib/types'
import type { StackBlueprint } from '../types'

/**
 * How much each time is the founders' to set, per product, and nothing
 * multiplies it behind their back: a protein bar is one bar, whatever someone
 * weighs. Members choose in the steps the product comes in.
 */

const product = (over: Partial<CatalogueProduct> = {}): CatalogueProduct => ({
  id: 'bar', title: 'Protein Bars', handle: 'bar', description: '', imageUrl: null, category: 'Protein bar',
  stackSlots: ['protein'], goals: ['muscle'], dietaryTags: [], formats: ['bar'],
  variants: [{ id: 'v', title: 'Box of 12', flavour: null, size: null, price: 24, compareAtPrice: null, available: true }],
  basePrice: 24, compareAtPrice: null, cost: 10, subscriptionEligible: true, servings: 12,
  consumption: { cadence: 'daily', servingsPerUnit: 12 },
  ...over,
} as CatalogueProduct)

const heavy = { weightBand: '105-plus' } as QuizAnswers

describe('servings each time', () => {
  it('is one when the founders set nothing, whatever someone weighs', () => {
    const bar = product()
    expect(servingsEachTime(bar, undefined, heavy)).toBe(1)
    expect(defaultTake(bar, heavy)).toBe(1)
  })

  it('is the founders’ amount, and follows weight only where they tick it', () => {
    const whey = product({ id: 'whey', formats: ['powder'], consumption: { cadence: 'daily', servingsPerUnit: 30, perTake: 1, scalesWithWeight: true } })
    expect(servingsEachTime(whey, undefined, heavy)).toBe(2) // 1.75, to the nearest half scoop
    expect(servingsEachTime(whey, undefined, { weightBand: '75-90' } as QuizAnswers)).toBe(1)
    const caps = product({ id: 'caps', formats: ['capsules'], consumption: { cadence: 'daily', servingsPerUnit: 60, perTake: 2 } })
    expect(servingsEachTime(caps, undefined, heavy)).toBe(2)
  })

  it('offers halves for a powder, whole ones for a bar, up to the founders’ maximum', () => {
    expect(takeSteps(product())).toEqual([1, 2])
    expect(takeSteps(product({ consumption: { cadence: 'daily', servingsPerUnit: 12, maxPerTake: 3 } }))).toEqual([1, 2, 3])
    expect(takeSteps(product({ formats: ['powder'], consumption: { cadence: 'daily', servingsPerUnit: 30 } }))).toEqual([0.5, 1, 1.5, 2])
  })

  it('keeps an older plan’s level meaning what it did, within the maximum', () => {
    const bar = product()
    expect(servingsEachTime(bar, 'standard')).toBe(1)
    expect(servingsEachTime(bar, 'heavy')).toBe(2)
    // Half a bar is nobody's dose: "a little" is one.
    expect(servingsEachTime(bar, 'light')).toBe(1)
    const whey = product({ formats: ['powder'], consumption: { cadence: 'daily', servingsPerUnit: 30 } })
    expect(servingsEachTime(whey, 'light')).toBe(0.5)
  })

  it('takes a member’s own number, never past the maximum', () => {
    const bar = product()
    expect(servingsEachTime(bar, 2)).toBe(2)
    expect(servingsEachTime(bar, 9)).toBe(2)
    expect(servingsEachTime(bar, 1.4)).toBe(1)
  })
})

describe('a protein bar, sized', () => {
  it('no longer fills a box for a heavier person on the heavy setting', () => {
    // Before: one a day × 1.75 for weight × 2 for heavy = 105 bars, nine boxes a month.
    const sized = sizeConsumption(product(), heavy, undefined, 'heavy')
    expect(sized.occasionsPerMonth * servingsEachTime(product(), 'heavy', heavy)).toBe(60)
    expect(sized.monthlyUnits).toBeLessThanOrEqual(5)
  })

  it('at the founders’ "4 days a week, one at a time", is a box and a half a month', () => {
    const bar = product({ consumption: { cadence: 'daily', servingsPerUnit: 12, daysPerWeek: 4 } })
    const sized = sizeConsumption(bar, heavy)
    expect(Math.round(sized.occasionsPerMonth)).toBe(17)
    expect(sized.monthlyUnits).toBeCloseTo(1.45, 1)
  })
})

describe('the servings check', () => {
  it('flags a product that would fill a box, and lists the rest under it', () => {
    const bar = product()
    const capsules = product({ id: 'mv', title: 'Multivitamin', formats: ['capsules'], stackSlots: ['health'], servings: 60, consumption: { cadence: 'daily', servingsPerUnit: 60 } })
    const rows = servingsCheck([capsules, bar])
    expect(rows[0]).toMatchObject({ id: 'bar', flagged: true, eachTime: '1 bar', often: 'every day', perMonth: '30 bars', href: '/founderhub/products/item/bar' })
    expect(rows[0].packs).toBe(2.5)
    expect(rows[1]).toMatchObject({ id: 'mv', flagged: false })
  })

  it('clears it once the founders set the bar to four days a week', () => {
    const bar = product({ consumption: { cadence: 'daily', servingsPerUnit: 12, daysPerWeek: 4 } })
    expect(servingsCheck([bar])[0].flagged).toBe(false)
  })
})

describe('the amount a member can choose on the results page', () => {
  it('is the product’s steps, never one that drops the plan below the monthly minimum, and always the founders’ amount', () => {
    const bar = product({ basePrice: 40, variants: [{ id: 'v', title: 'Box', flavour: null, size: null, price: 40, compareAtPrice: null, available: true }] })
    const blueprint = { slots: [{ slotId: 's1', slot: 'protein', selectedProductId: 'bar', tier: 'core', alternatives: [] }], level: 'performance' } as unknown as StackBlueprint
    const allowed = allowedTakes(blueprint, [bar], null, 'bar', {})
    expect(allowed).toContain(1)
    expect(allowed.every((n) => takeSteps(bar).includes(n))).toBe(true)
    expect(buildSubscriptionPlan(blueprint, [bar], null, undefined, { usageByProductId: { bar: 2 } })[0]?.usageLevel ?? 2).toBe(2)
  })
})

describe('the words', () => {
  it('names an amount the way people say it', () => {
    expect(takeWords(product(), 1)).toBe('1 bar')
    expect(takeWords(product(), 2)).toBe('2 bars')
    expect(takeWords(product({ formats: ['powder'] }), 0.5)).toBe('½ scoop')
    expect(takeWords(product({ formats: ['capsules'] }), 2)).toBe('2 capsules')
    expect(takeWords(product({ formats: [] }), 1)).toBe('1 serving')
  })
})

import { BANNER_SEED, BANNER_WEEKS, DAY_COUNTS, HUB_SHOW_COPY, showcaseDay, showcasePrefs } from '../showcase'
import { sessionMinutes, strengthWeek } from '@/lib/training/generate'
import { DEFAULT_OFFER } from '@/lib/offer/settings'
import { MOCK_CATALOGUE } from '@/lib/catalogue/mock-catalogue'
import { priceOneOffLines, getPricingConfig } from '@/lib/stack-blueprint/pricing'
import { memberQuote } from '@/lib/deals/box'
import { dealExamples } from '../show-view'

describe('the hub, shown', () => {
  it('the banner’s weeks are the ones the plan builder makes', () => {
    const built = Object.fromEntries(
      DAY_COUNTS.map((n) => [n, strengthWeek(showcasePrefs(n, 'muscle', 'gym'), BANNER_SEED).map((s) => ({ day: s.day, template: s.template, minutes: sessionMinutes(s), moves: s.exercises.length }))]),
    )
    expect(BANNER_WEEKS).toEqual(built)
  })

  it('has no training in the day while training is off', () => {
    expect(showcaseDay(false).some((i) => i.training)).toBe(false)
  })

  it('says what the hub shows from what’s switched on', () => {
    expect(HUB_SHOW_COPY.explain(true, true)).toBe('Your own private area that shows you what to take, how to train and when to save.')
    expect(HUB_SHOW_COPY.explain(false, true)).toBe('Your own private area that shows you what to take and when to save.')
    expect(HUB_SHOW_COPY.explain(false, false)).toBe('Your own private area that shows you what to take.')
  })

  it('shows only a shop price that’s on the product’s own card and charged at checkout', () => {
    const settings = { ...DEFAULT_OFFER, services: { ...DEFAULT_OFFER.services, deals: true } }
    const examples = dealExamples(MOCK_CATALOGUE, settings)
    expect(examples.length).toBeGreaterThan(0)
    for (const e of examples) {
      const product = MOCK_CATALOGUE.find((p) => p.id === e.id)!
      const cheapest = Math.min(...product.variants.filter((v) => v.available).map((v) => v.price))
      expect(e.shop).toBe(cheapest)
      expect(priceOneOffLines([{ price: e.shop, cost: 0, quantity: 1 }], getPricingConfig(), 0).total).toBe(e.shop)
      const variant = product.variants.find((v) => v.price === cheapest && v.available)!
      expect(e.member).toBe(memberQuote(product, variant, settings.memberDeals).offerPrice)
      expect(e.member).toBeLessThan(e.shop)
    }
    expect(dealExamples(MOCK_CATALOGUE, DEFAULT_OFFER)).toEqual([])
  })

  it('leaves out a product whose basket would get the £50 saving anyway', () => {
    const settings = { ...DEFAULT_OFFER, services: { ...DEFAULT_OFFER.services, deals: true } }
    const base = MOCK_CATALOGUE[0]
    const dear = { ...base, variants: base.variants.map((v) => ({ ...v, price: 86.99 })) }
    expect(dealExamples([dear], settings)).toEqual([])
  })

  it('says nothing that presses or claims', () => {
    const words = Object.values(HUB_SHOW_COPY)
      .map((v) => (typeof v === 'function' ? (v as (...a: unknown[]) => string)(...(v.length === 1 && String(v).includes('join') ? [[3, 6]] : [3, 3, 3])) : v))
      .join(' ')
      .toLowerCase()
    for (const bad of ['hurry', 'last chance', 'limited', 'now or', 'boost', 'improve', 'prevent', 'cure', 'better sleep', 'guarantee']) expect(words).not.toContain(bad)
  })
})

/**
 * A shaker as the free bonus: nothing in it to take, so it goes to anyone
 * whose stack qualifies, and the money rules still apply. Never the hero.
 */
import { MOCK_CATALOGUE } from '@/lib/catalogue/mock-catalogue'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import { NO_CONSTRAINTS } from '@/lib/changes/safety'
import { costedItem, exampleStacks } from '../bonus-economics'
import { chooseBonus, chooseHero, giftable, offerable, type PersonFit } from '../select'
import { checkBonusClaim } from '../server-check'
import { TODAY, allOn, approved } from './fixtures'

const base = MOCK_CATALOGUE[0]
const shaker = {
  ...base, id: 'shaker', title: 'Shaker 600ml', shortName: 'Shaker', swapGroup: 'accessory', category: 'Accessories', stackSlots: [], dietaryTags: [], contraindications: [],
  hasStimulants: false, subscriptionEligible: false, defaultVariantId: 'shaker-1', cost: 2, recommendationPriority: 999,
  variants: [{ ...base.variants[0], id: 'shaker-1', price: 5.99, cost: 2, available: true }],
} as CatalogueProduct
const catalogue = [...MOCK_CATALOGUE, shaker]
const BIG = ['chrgd-whey-protein', 'chrgd-creatine', 'chrgd-pre-workout', 'chrgd-bcaa', 'chrgd-clear-whey'].map((id) => MOCK_CATALOGUE.find((p) => p.id === id)!)
const tier = { level: 'complete' as const, items: BIG.map((p) => costedItem(p)!) }
// As the engines see it: not vegan, meets no need.
const strict: PersonFit = { keepOut: () => 'not vegan', fit: () => 0 }
const pick = (settings = allOn({ pool: ['shaker'] }), person = strict) => chooseBonus({ settings, catalogue, today: TODAY }, person, tier)
const claim = (over = {}) =>
  checkBonusClaim({
    claim: { productId: 'shaker', level: 'complete' }, settings: allOn({ pool: ['shaker'] }), catalogue,
    lines: BIG.map((product) => ({ product, price: product.variants[0].price, cost: null, quantity: 1 })),
    constraints: { ...NO_CONSTRAINTS, dietaryTags: ['vegan'], noStimulants: true }, isStack: true, codeApplied: false, atCheckout: true, ...over,
  })

it('goes to anyone whose stack qualifies, on the page and at the checkout', () => {
  expect(pick().choice?.product.id).toBe('shaker')
  expect(claim()).toMatchObject({ ok: true })
})

it('still keeps the minimum and the margin floor', () => {
  expect(pick(allOn({ pool: ['shaker'], minSubtotal: 10_000 })).blocked).toBe('minimum')
  expect(pick(allOn({ pool: ['shaker'], floorPounds: 1_000 })).blocked).toBe('margin')
  expect(claim({ settings: allOn({ pool: ['shaker'], floorPounds: 1_000 }) })).toMatchObject({ ok: false, reason: 'margin' })
})

it('comes after a supplement in the pool that fits', () => {
  const fits: PersonFit = { keepOut: () => null, fit: (p) => (p.id === 'shaker' ? 0 : 1) }
  expect(pick(allOn({ pool: ['shaker', 'chrgd-electrolytes'] }), fits).choice?.product.id).toBe('chrgd-electrolytes')
})

it('judges an accessory with something in it like any other product', () => {
  for (const p of [{ ...shaker, hasStimulants: true }, { ...shaker, title: 'Shaker with caffeine sachet' }, { ...shaker, contraindications: ['medication'] }] as CatalogueProduct[]) expect(giftable(p)).toBe(false)
})

it('is never the hero, and never in the example stacks', () => {
  expect(offerable(shaker)).toBe(false)
  const settings = { ...allOn(), heroes: { shaker: { ...approved('chrgd-creatine'), productId: 'shaker', claimId: 'none' } } }
  expect(chooseHero({ settings, catalogue, today: TODAY }, { keepOut: () => null, fit: () => 1 })).toBeNull()
  expect(exampleStacks(catalogue).flatMap((s) => s.items.map((i) => i.id))).not.toContain('shaker')
})

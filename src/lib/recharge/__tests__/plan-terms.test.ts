/** A cost-price plan over its life: still at cost, and still nothing else off. */
import { MOCK_CATALOGUE } from '@/lib/catalogue/mock-catalogue'
import { extraPrice } from '@/lib/hub/extra-price'
import { planExtra } from '@/lib/hub/next-box'
import { thankYouFor } from '@/lib/hub/thank-you'
import { tryOffer } from '@/lib/hub/try-new'
import { recurringDeliveryOption } from '@/lib/pricing/delivery'
import { getPricingConfig } from '@/lib/stack-blueprint/pricing'
import { addLine, createMockSubscription } from '../mock'
import { withPlanRate } from '../plan-rate'
import { atCostPrice, costDeliveryFor, costUnitOf, planDelivery, planTermsOf, variantOfLine } from '../plan-terms'
import { normaliseIncomingSubscription } from '../reprice'
import { nextChargeBreakdown } from '../schedule'
import type { MemberSubscription } from '../types'

const catalogue = MOCK_CATALOGUE
const mark = { code: 'FH-COST-AAAAAAAA', since: '2026-12-01T00:00:00.000Z' }
const ordinary = () => createMockSubscription(catalogue, 'cost@example.com')
const plan = () => atCostPrice(ordinary(), catalogue, mark)!
const atCost = (sub: MemberSubscription) => {
  for (const line of sub.lines) {
    const product = catalogue.find((p) => p.id === line.productId)!
    expect(line.pricePerDelivery).toBeCloseTo(costUnitOf(product, variantOfLine(line, product)) * line.quantity, 2)
  }
  expect(sub.costPrice?.delivery).toBe(costDeliveryFor(sub.lines, catalogue))
}
const spare = (sub: MemberSubscription) =>
  catalogue.find((p) => p.subscriptionEligible && p.variants.some((v) => v.available) && !sub.lines.some((l) => l.productId === p.id))!

describe('a cost-price plan', () => {
  it('is at cost, with delivery at cost however much is on it', () => {
    const sub = plan()
    atCost(sub)
    expect(planTermsOf(sub)).toBe('cost')
    expect(planDelivery(sub)?.price).toBe(sub.costPrice!.delivery)
    expect(planDelivery({ ...sub, flatMonthly: 500 })?.price).toBe(sub.costPrice!.delivery)
    expect(nextChargeBreakdown(sub, []).delivery).toBe(sub.costPrice!.delivery)
  })

  it('never charges less than a parcel costs, even one too heavy for any service', () => {
    const line = plan().lines[0]
    expect(costDeliveryFor([{ ...line, quantity: 500 }], catalogue)).toBeGreaterThan(0)
  })

  it('leaves every other plan’s delivery as it was', () => {
    const sub = ordinary()
    expect(planDelivery(sub)).toEqual(recurringDeliveryOption(sub.flatMonthly, getPricingConfig()))
  })

  it('adds products at cost, and never takes on a plan saving', () => {
    const before = plan()
    const after = withPlanRate(before, addLine(before, spare(before), catalogue), catalogue)
    expect(after.lines.length).toBeGreaterThan(before.lines.length)
    expect(after.subscriptionDiscountRate).toBe(0)
    atCost(after)
  })

  it('keeps the stored mark on a save from the hub, whatever it says', () => {
    const previous = plan()
    const save = (costPrice: MemberSubscription['costPrice']) => {
      const r = normaliseIncomingSubscription(previous, { ...previous, costPrice, flatMonthly: 0.01 }, catalogue)
      if (!r.ok) throw new Error(r.reason)
      return r.subscription
    }
    expect(save(null).costPrice).toEqual(previous.costPrice)
    expect(save({ ...mark, delivery: 0 }).costPrice).toEqual(previous.costPrice)
    expect(save(null).flatMonthly).toBe(previous.flatMonthly)
    const faked = normaliseIncomingSubscription(ordinary(), { ...ordinary(), costPrice: { ...mark, delivery: 0 } }, catalogue)
    if (!faked.ok) throw new Error(faked.reason)
    expect(faked.subscription.costPrice ?? null).toBeNull()
  })

  it('charges a different size what that size costs', () => {
    const previous = plan()
    const dearer = catalogue.map((p) =>
      p.id === previous.lines[0].productId ? { ...p, variants: [...p.variants, { ...p.variants[0], id: 'big', sku: 'BIG', price: 200, cost: 90 }] } : p,
    )
    const r = normaliseIncomingSubscription(
      previous,
      { ...previous, lines: previous.lines.map((l, i) => (i === 0 ? { ...l, variantId: 'big', sku: 'BIG' } : l)) },
      dearer,
    )
    if (!r.ok) throw new Error(r.reason)
    expect(r.subscription.lines[0].pricePerDelivery).toBeGreaterThanOrEqual(90 * r.subscription.lines[0].quantity)
  })

  it('puts extras in the box at cost', () => {
    const sub = plan()
    const product = spare(sub)
    const variant = product.variants.find((v) => v.available)!
    const planned = planExtra({ sub, catalogue, productId: product.id, variantId: variant.id })
    if (!planned.ok) throw new Error(planned.reason)
    expect(planned.extra.price).toBe(costUnitOf(product, variant))
    expect(extraPrice(product, variant, getPricingConfig(), 'cost')).toBe(costUnitOf(product, variant))
  })

  it('gets no thank-you gift and no first-time price', () => {
    const gifts = { on: true, milestones: [{ box: 3, productId: spare(plan()).id }] }
    expect(thankYouFor(ordinary(), 3, gifts as never, catalogue)).not.toBeNull()
    expect(thankYouFor(plan(), 3, gifts as never, catalogue)).toBeNull()
    expect(tryOffer(ordinary(), catalogue, { on: true, maxPct: 0.25 })).not.toBeNull()
    expect(tryOffer(plan(), catalogue, { on: true, maxPct: 0.25 })).toBeNull()
  })
})

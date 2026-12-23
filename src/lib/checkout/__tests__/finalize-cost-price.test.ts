/**
 * A founder's cost-price code on a monthly plan: what it costs us, every month,
 * and nothing else off it. In-memory DB, mock payments, like `finalize-shop`.
 */
import { finalizeCheckout, BonusUnavailable, FounderCodeRefused } from '../finalize'
import { buildShopPlan } from '../shop-plan'
import type { CheckoutPayload } from '../types'
import { createUser } from '@/lib/db/users'
import { getSubscription, saveSubscription } from '@/lib/db/hub-data'
import { getResolvedCatalogue } from '@/lib/catalogue/resolve'
import { createFounderCode, getFounderCode, revokeFounderCode } from '@/lib/founder-codes/repo'
import { planRedemptionId } from '@/lib/founder-codes/redeem'
import type { FounderCodeKind } from '@/lib/founder-codes/types'
import { TERMS_VERSION, DISCLAIMER_VERSION } from '@/lib/legal/content'
import { buildMemberSubscription } from '@/lib/recharge/mock'
import { costDeliveryFor, costUnitOf, variantOfLine } from '@/lib/recharge/plan-terms'
import type { MemberSubscription } from '@/lib/recharge/types'
import { MOCK_BLUEPRINT } from '@/lib/stack-blueprint/mock-blueprint'
import { calculatePricing } from '@/lib/stack-blueprint/pricing'

const mockCreateSubscriptionSession = jest.fn()
jest.mock('@/lib/payments/stripe', () => ({
  createSubscriptionSession: (...args: unknown[]) => mockCreateSubscriptionSession(...args),
}))

const consent = { accepted: true, termsVersion: TERMS_VERSION, disclaimerVersion: DISCLAIMER_VERSION }
const env = { PAYMENTS_SOURCE: process.env.PAYMENTS_SOURCE, STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY }
afterEach(() => {
  process.env.PAYMENTS_SOURCE = env.PAYMENTS_SOURCE
  process.env.STRIPE_SECRET_KEY = env.STRIPE_SECRET_KEY
  mockCreateSubscriptionSession.mockReset()
})

let n = 0
const member = () => createUser({ email: `cost-${++n}@example.com`, passwordHash: 'h' })
const codeOf = async (kind: FounderCodeKind = 'cost') => (await createFounderCode({ kind })).code
const products = async () => (await getResolvedCatalogue()).products

async function shopLines(count = 2) {
  return (await products())
    .filter((p) => p.variants.some((v) => v.available))
    .slice(0, count)
    .map((p) => ({ productId: p.id, variantId: p.variants.find((v) => v.available)!.id, quantity: 1 }))
}
const shop = async (partnerCode: string | null, over = {}) =>
  ({ subscription: { lines: [] } as unknown as MemberSubscription, shop: { lines: await shopLines() }, partnerCode, consent, ...over }) as CheckoutPayload
const quizPlan = async () => buildMemberSubscription(MOCK_BLUEPRINT, await products(), '', null, { id: 'sub-quiz' })

async function expectAtCost(sub: MemberSubscription | null, code: string) {
  const catalogue = await products()
  expect(sub?.lines.length).toBeGreaterThan(0)
  for (const line of sub!.lines) {
    const product = catalogue.find((p) => p.id === line.productId)!
    expect(line.pricePerDelivery).toBeCloseTo(costUnitOf(product, variantOfLine(line, product)) * line.quantity, 2)
  }
  expect(sub).toMatchObject({ subscriptionDiscountRate: 0, introDiscountRate: 0, partnerCode: null, firstMonth: sub!.flatMonthly })
  expect(sub!.bonus ?? null).toBeNull()
  expect(sub!.costPrice).toMatchObject({ code, delivery: costDeliveryFor(sub!.lines, catalogue) })
  expect(sub!.costPrice!.delivery).toBeGreaterThan(0)
}

describe('a cost-price code on a monthly plan', () => {
  it('puts a shop basket at cost, products and delivery, and uses the code', async () => {
    const user = await member()
    const code = await codeOf()
    await finalizeCheckout(user.id, user.email, await shop(code))
    const stored = await getSubscription(user.id)
    await expectAtCost(stored, code)
    expect((await getFounderCode(code))?.orderId).toBe(planRedemptionId(user.id))
    // The basket showed this exact figure, and it is below any plan saving.
    const shown = buildShopPlan(await shopLines(), await products(), undefined, undefined, undefined, code)
    const ordinary = buildShopPlan(await shopLines(), await products())
    if (!shown.ok || !ordinary.ok) throw new Error('expected plans')
    expect(shown.monthly).toBe(stored!.flatMonthly)
    expect(shown.delivery?.price).toBe(stored!.costPrice!.delivery)
    expect(shown.monthly).toBeLessThan(ordinary.monthly)
  })

  it('puts a quiz plan at cost, whatever prices, first month or mark the browser sent', async () => {
    const user = await member()
    const code = await codeOf()
    const plan = await quizPlan()
    await finalizeCheckout(user.id, user.email, {
      subscription: {
        ...plan,
        flatMonthly: 0.01,
        firstMonth: 0.01,
        introDiscountRate: 0.25,
        lines: plan.lines.map((l) => ({ ...l, pricePerDelivery: 0.01 })),
        costPrice: { code: 'x', since: '', delivery: 0 },
      },
      partnerCode: code.toLowerCase(),
      consent,
    })
    const stored = await getSubscription(user.id)
    await expectAtCost(stored, code)
    const page = calculatePricing(MOCK_BLUEPRINT, await products(), null, undefined, { costPrice: true, introDiscountOverride: 0.25 })
    expect(Math.abs(page.subscriptionTotal - stored!.flatMonthly)).toBeLessThan(0.05)
    expect(page.subscriptionFirstMonth).toBe(page.subscriptionTotal)
  })

  it('charges Stripe the plan and the delivery at cost, with nothing off the first month', async () => {
    process.env.PAYMENTS_SOURCE = 'stripe'
    process.env.STRIPE_SECRET_KEY = 'sk_test_x'
    mockCreateSubscriptionSession.mockResolvedValueOnce({ id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' })
    const user = await member()
    const code = await codeOf()
    await finalizeCheckout(user.id, user.email, await shop(code))
    const stored = await getSubscription(user.id)
    const sent = JSON.stringify(mockCreateSubscriptionSession.mock.calls[0])
    expect(sent).toContain(`"price":${stored!.costPrice!.delivery}`)
    expect(sent).toContain(String(stored!.flatMonthly))
  })

  it('works once: a second member is refused, and nothing is stored', async () => {
    const [first, second] = [await member(), await member()]
    const code = await codeOf()
    await finalizeCheckout(first.id, first.email, await shop(code))
    await expect(finalizeCheckout(second.id, second.email, await shop(code))).rejects.toBeInstanceOf(FounderCodeRefused)
    expect(await getSubscription(second.id)).toBeNull()
  })

  it('refuses a cancelled, unknown, free or minimum code rather than charging full price', async () => {
    const user = await member()
    const cancelled = await codeOf()
    await revokeFounderCode(cancelled)
    for (const code of [cancelled, 'FH-COST-ZZZZZZZZ', await codeOf('free'), await codeOf('unlock')]) {
      await expect(finalizeCheckout(user.id, user.email, await shop(code))).rejects.toBeInstanceOf(FounderCodeRefused)
    }
    expect(await getSubscription(user.id)).toBeNull()
  })

  it('refuses the free gift beside it, and the code is still good', async () => {
    const user = await member()
    const code = await codeOf()
    await expect(
      finalizeCheckout(user.id, user.email, { subscription: await quizPlan(), partnerCode: code, bonus: { productId: 'x', level: 'performance' }, consent }),
    ).rejects.toBeInstanceOf(BonusUnavailable)
    expect(await getFounderCode(code)).toMatchObject({ claimedAt: null, orderId: null })
  })

  it('gives the code back when the payment page can’t be made', async () => {
    process.env.PAYMENTS_SOURCE = 'stripe'
    process.env.STRIPE_SECRET_KEY = 'sk_test_x'
    mockCreateSubscriptionSession.mockRejectedValueOnce(new Error('Stripe is down'))
    const user = await member()
    const code = await codeOf()
    await expect(finalizeCheckout(user.id, user.email, await shop(code))).rejects.toThrow()
    expect((await getFounderCode(code))?.orderId ?? null).toBeNull()
    await finalizeCheckout(user.id, user.email, await shop(code)).catch(() => null)
  })

  it('lets the same member start again until the plan is paid for', async () => {
    const user = await member()
    const code = await codeOf()
    process.env.PAYMENTS_SOURCE = 'stripe'
    process.env.STRIPE_SECRET_KEY = 'sk_test_x'
    mockCreateSubscriptionSession.mockResolvedValue({ id: 'cs_2', url: 'https://checkout.stripe.test/cs_2' })
    await finalizeCheckout(user.id, user.email, await shop(code))
    await finalizeCheckout(user.id, user.email, await shop(code))
    const stored = await getSubscription(user.id)
    await expectAtCost(stored, code)
    // Paid for, then cancelled: that code is spent.
    await saveSubscription(user.id, { ...stored!, status: 'cancelled', stripeSubscriptionId: 'sub_x', boxesSent: 1 })
    await expect(finalizeCheckout(user.id, user.email, await shop(code))).rejects.toBeInstanceOf(FounderCodeRefused)
  })

  it('never marks an ordinary plan as cost price because the browser said so', async () => {
    const user = await member()
    const plan = await quizPlan()
    await finalizeCheckout(user.id, user.email, { subscription: { ...plan, costPrice: { code: 'FH-COST-AAAAAAAA', since: '', delivery: 0 } }, consent })
    expect((await getSubscription(user.id))?.costPrice ?? null).toBeNull()
  })
})

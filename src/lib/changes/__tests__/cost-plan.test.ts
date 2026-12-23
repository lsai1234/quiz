/** A cost-price plan follows what PowerBody charge us; nobody decides, and nothing is absorbed. */
import { applyDueChanges, runChangeDetection } from '@/lib/changes/service'
import type { FeedEntry } from '@/lib/changes/detect'
import { createUser } from '@/lib/db/users'
import { getSubscription, saveSubscription } from '@/lib/db/hub-data'
import { costFromSupplierPrice } from '@/lib/pricing/vat'
import { getPricingConfig } from '@/lib/stack-blueprint/pricing'
import type { MemberSubscription } from '@/lib/recharge/types'
import { line, product, subscriptionWith } from './fixtures'

process.env.NOTIFY_TEST_ALLOWLIST = '@example.com'
const NOW = new Date('2026-07-29T09:00:00.000Z')
const DAY = 86_400_000
const config = getPricingConfig()
const at = (cost: number) => Math.round(costFromSupplierPrice(cost, config) * 100) / 100
const catalogue = ['whey-a', 'other'].map((id) => {
  const p = product({ id, cost: 10, swapGroup: id === 'other' ? 'creatine' : 'protein-whey' })
  return { ...p, variants: [{ ...p.variants[0], sku: `SKU-${id}`, cost: 10 }] }
})
const entry = (sku: string, wholesalePrice = 10): FeedEntry => ({ sku, stock: 10, inStock: true, wholesalePrice, rrp: 30 })

async function seed(email: string, costPlan = true) {
  const user = await createUser({ email })
  const sub: MemberSubscription = subscriptionWith(
    [line({ id: 'l1', productId: 'whey-a', pricePerDelivery: at(10) }), line({ id: 'l2', productId: 'other', swapGroup: 'creatine', pricePerDelivery: at(10) })],
    { customerEmail: email, ...(costPlan ? { subscriptionDiscountRate: 0, costPrice: { code: 'FH-COST-AAAAAAAA', since: NOW.toISOString(), delivery: 3.9 } } : {}) },
  )
  await saveSubscription(user.id, sub)
  return { userId: user.id, subscription: sub }
}
const run = (member: Awaited<ReturnType<typeof seed>>, from: number, to: number, now = NOW) =>
  runChangeDetection({
    feed: [entry('SKU-whey-a', to), entry('SKU-other')],
    previousSnapshots: [entry('SKU-whey-a', from), entry('SKU-other')].map((e) => ({ ...e, missedSyncs: 0, lastSeenAt: now.toISOString(), updatedAt: now.toISOString() })),
    subscriptions: [member],
    catalogue,
    now,
    config,
  })
const price = async (userId: string) => (await getSubscription(userId))!.lines[0].pricePerDelivery

describe('PowerBody change a price on a cost-price plan', () => {
  it('passes a drop on straight away', async () => {
    const m = await seed('drop@example.com')
    await run(m, 10, 8)
    expect(await price(m.userId)).toBeCloseTo(at(8), 2)
  })

  it('passes a rise on in full, but only once its notice has run', async () => {
    const m = await seed('rise@example.com')
    const { events } = await run(m, 10, 12)
    expect(events.filter((e) => e.userId === m.userId)).toMatchObject([{ status: 'scheduled', resolution: { type: 'pass-on', newCost: 12 } }])
    expect(await price(m.userId)).toBeCloseTo(at(10), 2)
    await applyDueChanges({ now: new Date(NOW.getTime() + (config.priceChangeNoticeDays - 1) * DAY), catalogue })
    expect(await price(m.userId)).toBeCloseTo(at(10), 2)
    await applyDueChanges({ now: new Date(NOW.getTime() + 75 * DAY), catalogue })
    expect(await price(m.userId)).toBeCloseTo(at(12), 2)
  })

  it('follows a move too small to bother an ordinary plan with', async () => {
    const cost = await seed('small@example.com')
    const usual = await seed('small-usual@example.com', false)
    await run(cost, 10, 9.9)
    expect(await price(cost.userId)).toBeCloseTo(at(9.9), 2)
    expect((await run(usual, 10, 9.9)).events).toEqual([])
  })

  it('ends at the latest cost when it moves again before the first rise applied', async () => {
    const m = await seed('twice@example.com')
    await run(m, 10, 14)
    await run(m, 14, 11, new Date(NOW.getTime() + DAY))
    await applyDueChanges({ now: new Date(NOW.getTime() + 90 * DAY), catalogue })
    expect(await price(m.userId)).toBeCloseTo(at(11), 2)
  })
})

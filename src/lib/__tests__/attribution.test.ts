import {
  attributionMetadata,
  entryRouteFor,
  joinCampaign,
  landingGoalOf,
  sanitiseAttribution,
  splitCampaign,
} from '@/lib/attribution'
import { buildVisitContext, classifySource, sanitiseVisitContext } from '@/lib/analytics/visit'
import { adOrdersReport } from '@/lib/analytics/ad-orders'
import { valueOf } from '@/lib/analytics/report'
import type { SessionRow } from '@/lib/analytics/sessions'
import type { Order } from '@/lib/orders/types'
import { GOAL_SETUP, goalSetupFor, goalSlugOf } from '@/lib/goals/setup'

/**
 * The ads brief, section 7: every order traceable to the ad that started it.
 * The "done" line is `utm_content=test-123` through the quick quiz and a test
 * purchase giving an order with test-123, route quick-quiz and goal muscle;
 * the end-to-end half of that is in e2e/specs/ads-landing.spec.ts.
 */
describe('goal setup', () => {
  it('has all fifteen goals, each with its own slug and the existing slugs kept', () => {
    expect(GOAL_SETUP).toHaveLength(15)
    expect(new Set(GOAL_SETUP.map((g) => g.slug)).size).toBe(15)
    for (const slug of ['muscle', 'lean', 'energy', 'performance', 'recovery', 'mass', 'hydration', 'health']) {
      expect(goalSetupFor(slug)?.track).toBe('performance')
    }
    for (const slug of ['sleep', 'stress', 'focus', 'immune', 'skin-hair-nails', 'gut', 'menopause']) {
      expect(goalSetupFor(slug)?.track).toBe('wellbeing')
    }
  })

  it('accepts the quiz’s own ids as well as the public slugs', () => {
    expect(goalSetupFor('cutting')?.slug).toBe('lean')
    expect(goalSetupFor('sleep-better')?.slug).toBe('sleep')
    expect(goalSlugOf('gut-health')).toBe('gut')
    expect(goalSetupFor('nonsense')).toBeNull()
    expect(goalSetupFor(null)).toBeNull()
  })

  it('names the goal only: no symptoms, no questions', () => {
    for (const g of GOAL_SETUP) {
      expect(g.name).not.toMatch(/\?|fog|tired|anxious|insomnia|bloat|hot flush|are you/i)
    }
  })
})

describe('attribution', () => {
  it('keeps the tags, the route and a known goal, and drops anything else', () => {
    expect(
      sanitiseAttribution({
        utm_source: 'META',
        utm_medium: 'paid',
        utm_campaign: 'New year',
        utm_content: 'test-123',
        utm_term: 'x',
        route: 'quick-quiz',
        goal: 'muscle',
        sneaky: 'no',
      }),
    ).toEqual({ utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'New year', utm_content: 'test-123', utm_term: 'x', route: 'quick-quiz', goal: 'muscle' })
    expect(sanitiseAttribution({ route: 'checkout', goal: 'world-peace' })).toBeNull()
    expect(sanitiseAttribution('nope')).toBeNull()
    expect(sanitiseAttribution({ goal: 'cutting' })).toEqual({ goal: 'lean' })
  })

  it('flattens to Stripe metadata with nothing empty', () => {
    expect(attributionMetadata({ utm_content: 'test-123', route: 'quick-quiz', goal: 'muscle' })).toEqual({
      utm_content: 'test-123',
      entry_route: 'quick-quiz',
      goal: 'muscle',
    })
    expect(attributionMetadata(null)).toEqual({})
  })

  it('works out the way in from the landing page and the first quiz started', () => {
    expect(entryRouteFor('/quiz?goal=muscle')).toBe('quick-quiz')
    expect(entryRouteFor('/quiz', 'consult')).toBe('amp-consult')
    expect(entryRouteFor('/quiz')).toBe('quick-quiz')
    expect(entryRouteFor('/consult?goal=sleep')).toBe('amp-consult')
    expect(entryRouteFor('/shop/duel')).toBe('shop')
    expect(entryRouteFor('/product/whey-1kg')).toBe('shop')
    expect(entryRouteFor('/')).toBe('shop')
    expect(entryRouteFor('/bundles/leg-day-loading')).toBe('bundle')
    expect(entryRouteFor('/hub')).toBe('hub')
    expect(entryRouteFor('/legal/privacy')).toBe('direct')
    expect(entryRouteFor(null)).toBe('direct')
  })

  it('reads the goal off a goal link', () => {
    expect(landingGoalOf('/quiz?goal=muscle')).toBe('muscle')
    expect(landingGoalOf('/quiz?goal=cutting')).toBe('lean')
    expect(landingGoalOf('/quiz')).toBeNull()
  })

  it('keeps the ad beside its campaign and splits them again', () => {
    expect(joinCampaign('New year', 'C4 Pick your goal')).toBe('New year › C4 Pick your goal')
    expect(splitCampaign('New year › C4 Pick your goal')).toEqual({ campaign: 'New year', ad: 'C4 Pick your goal' })
    expect(joinCampaign(null, 'test-123')).toBe('(no campaign) › test-123')
    expect(splitCampaign('(no campaign) › test-123')).toEqual({ campaign: null, ad: 'test-123' })
    expect(joinCampaign('Only campaign', null)).toBe('Only campaign')
    expect(splitCampaign('Only campaign')).toEqual({ campaign: 'Only campaign', ad: null })
  })
})

describe('the visit record', () => {
  it('reads utm_content and utm_term, and keeps a goal link’s goal on the landing path', () => {
    const ctx = buildVisitContext({
      href: 'https://getchrgd.co.uk/quiz?goal=muscle&utm_source=meta&utm_medium=paid&utm_campaign=Jan&utm_content=test-123&utm_term=t&fbclid=abc',
      referrer: '',
    })
    expect(ctx).toMatchObject({ land: '/quiz?goal=muscle', utm_source: 'meta', utm_content: 'test-123', utm_term: 't', click: 'meta' })
    expect(classifySource(ctx, null)).toEqual({ source: 'Facebook', channel: 'Paid', campaign: 'Jan › test-123' })
  })

  it('keeps nothing else from the query', () => {
    expect(buildVisitContext({ href: 'https://x.test/shop?email=a@b.c&goal=sleep', referrer: '' }).land).toBe('/shop?goal=sleep')
    expect(buildVisitContext({ href: 'https://x.test/legal?goal=sleep', referrer: '' }).land).toBe('/legal')
    expect(buildVisitContext({ href: 'https://x.test/quiz?goal=bogus', referrer: '' }).land).toBe('/quiz')
  })

  it('takes the new fields from a beacon only in the shapes it expects', () => {
    expect(sanitiseVisitContext({ utm_content: 'ad', door: 'consult', goal: 'sleep-better' })).toEqual({ utm_content: 'ad', door: 'consult', goal: 'sleep' })
    expect(sanitiseVisitContext({ door: 'checkout', goal: 'nope' })).toEqual({})
  })
})

describe('the funnel’s ad, way-in and goal breakdowns', () => {
  const row = (over: Partial<SessionRow>): SessionRow =>
    ({ session_id: 's', first_seen: '2026-12-27T10:00:00Z', source: 'Facebook', campaign: null, landing_path: null, door: null, primary_goal: null, ...over }) as SessionRow

  it('reads each from the columns the visit already has', () => {
    const r = row({ campaign: 'Jan › test-123', landing_path: '/quiz?goal=muscle', door: 'quiz' })
    expect(valueOf(r, 'ad')).toBe('test-123')
    expect(valueOf(r, 'campaign')).toBe('Jan')
    expect(valueOf(r, 'entry')).toBe('quick-quiz')
    expect(valueOf(r, 'goal')).toBe('muscle')
  })

  it('falls back to the quiz’s main goal, and says "no ad" for a recorded visit with none', () => {
    const r = row({ landing_path: '/quiz', door: 'consult', primary_goal: 'cutting' })
    expect(valueOf(r, 'goal')).toBe('lean')
    expect(valueOf(r, 'entry')).toBe('amp-consult')
    expect(valueOf(r, 'ad')).toBe('__none__')
  })
})

describe('orders by ad', () => {
  const NOW = Date.parse('2027-01-10T12:00:00Z')
  const DAY = 86_400_000
  let n = 0
  const order = (over: Partial<Order> & { daysAgo: number }): Order => {
    const { daysAgo, ...rest } = over
    return {
      id: `ord_${n++}`,
      channel: 'quiz',
      status: 'paid',
      total: 40,
      createdAt: new Date(NOW - daysAgo * DAY).toISOString(),
      attribution: null,
      ...rest,
    } as Order
  }

  it('counts plans once on their first box and one-offs at their total, over 7 and 28 days', () => {
    const report = adOrdersReport(
      [
        order({ daysAgo: 1, attribution: { utm_content: 'test-123', route: 'quick-quiz', goal: 'muscle' } }),
        order({ daysAgo: 2, channel: 'subscription', billedAmount: 30, total: 55, subscription: { cycle: 0 } as Order['subscription'], attribution: { utm_content: 'test-123' } }),
        // A renewal: not a sale an ad made.
        order({ daysAgo: 3, channel: 'subscription', billedAmount: 30, subscription: { cycle: 1 } as Order['subscription'] }),
        order({ daysAgo: 20, attribution: { utm_content: 'C7 Leg day' }, total: 25 }),
        order({ daysAgo: 40, attribution: { utm_content: 'too-old' } }),
        // Ours, not a sale.
        order({ daysAgo: 1, founderCode: 'FH-FREE-1', total: 0 }),
        order({ daysAgo: 5 }),
      ],
      NOW,
    )
    expect(report.rows.map((r) => r.ad)).toEqual(['test-123', 'C7 Leg day', null])
    expect(report.rows[0].d7).toEqual({ plans: 1, oneOffs: 1, planPence: 3000, oneOffPence: 4000 })
    expect(report.rows[1].d7.oneOffs).toBe(0)
    expect(report.rows[1].d28).toEqual({ plans: 0, oneOffs: 1, planPence: 0, oneOffPence: 2500 })
    expect(report.total.d28).toEqual({ plans: 1, oneOffs: 3, planPence: 3000, oneOffPence: 10500 })
  })

  it('narrows by the ad, way-in and goal filters, and names the ones it cannot apply', () => {
    const orders = [
      order({ daysAgo: 1, attribution: { utm_content: 'a', route: 'quick-quiz', goal: 'muscle' } }),
      order({ daysAgo: 1, attribution: { utm_content: 'b', route: 'shop' } }),
    ]
    const byRoute = adOrdersReport(orders, NOW, [{ dim: 'entry', value: 'quick-quiz' }, { dim: 'device', value: 'mobile' }], (f) => f.dim)
    expect(byRoute.rows.map((r) => r.ad)).toEqual(['a'])
    expect(byRoute.ignoredFilters).toEqual(['device'])
    expect(adOrdersReport(orders, NOW, [{ dim: 'goal', value: 'muscle' }]).rows).toHaveLength(1)
    expect(adOrdersReport(orders, NOW, [{ dim: 'ad', value: 'b' }]).rows[0].ad).toBe('b')
  })

  it('narrows by which quiz built the order, apart from the way in', () => {
    const orders = [
      order({ daysAgo: 1, attribution: { utm_content: 'test-shop', route: 'shop', goal: 'muscle', built: 'amp-consult' } }),
      order({ daysAgo: 1, attribution: { utm_content: 'test-shop', route: 'shop', goal: 'muscle', built: 'quick-quiz' } }),
      order({ daysAgo: 1, attribution: { utm_content: 'other', route: 'shop', built: 'none' } }),
      order({ daysAgo: 1, attribution: { utm_content: 'old', route: 'shop' } }),
    ]
    const consult = adOrdersReport(orders, NOW, [{ dim: 'built', value: 'amp-consult' }, { dim: 'entry', value: 'shop' }])
    expect(consult.total.d7.oneOffs).toBe(1)
    expect(consult.ignoredFilters).toEqual([])
    expect(adOrdersReport(orders, NOW, [{ dim: 'built', value: 'none' }]).rows.map((r) => r.ad)).toEqual(['other'])
  })
})

describe('the goal screens’ addresses', () => {
  it('proxy rewrites exactly the goals in setup.ts', async () => {
    const { GOAL_SLUG_LIST } = await import('@/lib/goals/slugs')
    expect([...GOAL_SLUG_LIST].sort()).toEqual(GOAL_SETUP.map((g) => g.slug).sort())
  })
})

describe('built with', () => {
  it('keeps only the three values, and goes to Stripe as built_with', () => {
    expect(sanitiseAttribution({ built: 'amp-consult' })).toEqual({ built: 'amp-consult' })
    expect(sanitiseAttribution({ built: 'quick-quiz', route: 'shop' })).toEqual({ built: 'quick-quiz', route: 'shop' })
    expect(sanitiseAttribution({ built: 'something-else' })).toBeNull()
    expect(attributionMetadata({ utm_content: 'test-shop', route: 'shop', goal: 'muscle', built: 'amp-consult' })).toEqual({
      utm_content: 'test-shop',
      entry_route: 'shop',
      goal: 'muscle',
      built_with: 'amp-consult',
    })
  })

  it('stays apart from the way in: landing on the shop and taking a quiz is still the shop', () => {
    expect(entryRouteFor('/shop?goal=muscle', 'consult')).toBe('shop')
    expect(entryRouteFor('/', 'quiz')).toBe('shop')
  })

  it('reads on a visit from the quiz it started', () => {
    const row = (door: string | null) => ({ landing_path: '/shop', source: 'meta', door }) as unknown as SessionRow
    expect(valueOf(row('consult'), 'built')).toBe('amp-consult')
    expect(valueOf(row('quiz'), 'built')).toBe('quick-quiz')
    expect(valueOf(row(null), 'built')).toBe('none')
  })
})

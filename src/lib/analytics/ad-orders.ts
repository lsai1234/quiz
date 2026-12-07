import type { Order } from '@/lib/orders/types'
import type { SegmentFilter } from './report'
import { entryRouteFor } from '@/lib/attribution'

/**
 * Orders and revenue by ad, for the last 7 and 28 days.
 *
 * Ads are judged here, on orders we took, rather than on Meta's own figures:
 * most visitors never accept ad cookies, so Meta sees a fraction of them. The
 * ad is the `utm_content` the visit landed with (Meta fills it from
 * `{{ad.name}}`), saved on the order at checkout (`Order.attribution`).
 *
 * Plans and one-offs are counted apart. A plan counts once, on its first box,
 * at what that first month billed: an ad is credited with the plan it started,
 * not with every renewal after it. One-offs count at their order total.
 * Orders bought on a founder or partner-starter code are left out: they are
 * ours, not sales.
 *
 * Pure: the caller passes the orders and the clock.
 */
export interface AdOrderCell {
  plans: number
  oneOffs: number
  planPence: number
  oneOffPence: number
}

export interface AdOrderRow {
  /** The ad's name; null for orders that came with no ad. */
  ad: string | null
  d7: AdOrderCell
  d28: AdOrderCell
}

export interface AdOrdersReport {
  rows: AdOrderRow[]
  total: { d7: AdOrderCell; d28: AdOrderCell }
  /** Filters on the page that orders can't be narrowed by (device, age…), by label. */
  ignoredFilters: string[]
}

const DAY = 86_400_000
const empty = (): AdOrderCell => ({ plans: 0, oneOffs: 0, planPence: 0, oneOffPence: 0 })

/** The order's value for this table, in pence. */
function pence(o: Order): number {
  const value = o.channel === 'subscription' ? o.billedAmount ?? o.total : o.total
  return Math.max(0, Math.round((value ?? 0) * 100))
}

/** A plan's first box, or a one-off. Renewals are not sales an ad made. */
function kindOf(o: Order): 'plan' | 'oneOff' | null {
  if (o.channel === 'subscription') return (o.subscription?.cycle ?? 0) === 0 ? 'plan' : null
  return 'oneOff'
}

/** Filters on the analytics page that an order can answer: the ad, the way in, the goal, which quiz built it. */
const ORDER_DIMS = new Set(['ad', 'entry', 'goal', 'built'])

function matches(o: Order, filters: SegmentFilter[]): boolean {
  const a = o.attribution ?? null
  return filters.every((f) => {
    if (f.dim === 'ad') return f.value === '__none__' ? !a?.utm_content : a?.utm_content === f.value
    if (f.dim === 'entry') return (a?.route ?? entryRouteFor(null)) === f.value
    if (f.dim === 'goal') return a?.goal === f.value
    // Orders from before it was recorded say nothing: they match no value.
    if (f.dim === 'built') return a?.built === f.value
    return true
  })
}

export function adOrdersReport(orders: Order[], now: number, filters: SegmentFilter[] = [], labelOf: (f: SegmentFilter) => string = (f) => f.dim): AdOrdersReport {
  const since7 = now - 7 * DAY
  const since28 = now - 28 * DAY
  const byAd = new Map<string | null, AdOrderRow>()
  const total = { d7: empty(), d28: empty() }

  for (const o of orders) {
    if (o.founderCode || o.starterCode) continue
    const kind = kindOf(o)
    if (!kind) continue
    const at = Date.parse(o.createdAt)
    if (!Number.isFinite(at) || at < since28 || at > now) continue
    if (!matches(o, filters)) continue
    const ad = o.attribution?.utm_content ?? null
    let row = byAd.get(ad)
    if (!row) byAd.set(ad, (row = { ad, d7: empty(), d28: empty() }))
    const value = pence(o)
    const cells = at >= since7 ? [row.d7, row.d28, total.d7, total.d28] : [row.d28, total.d28]
    for (const c of cells) {
      if (kind === 'plan') {
        c.plans++
        c.planPence += value
      } else {
        c.oneOffs++
        c.oneOffPence += value
      }
    }
  }

  const revenue = (c: AdOrderCell) => c.planPence + c.oneOffPence
  const rows = [...byAd.values()].sort((a, b) => {
    // Orders with no ad go last, whatever they took: the table is about ads.
    if (a.ad === null) return 1
    if (b.ad === null) return -1
    return revenue(b.d28) - revenue(a.d28) || (a.ad < b.ad ? -1 : 1)
  })

  return {
    rows,
    total,
    ignoredFilters: filters.filter((f) => !ORDER_DIMS.has(f.dim)).map(labelOf),
  }
}

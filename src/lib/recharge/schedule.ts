/**
 * Delivery schedule — projects the flat-monthly subscription into discrete,
 * dated deliveries (the HelloFresh-style calendar) and supports per-box edits.
 *
 * Billing stays flat monthly: this only governs WHAT ships WHEN. Skipping a box
 * banks a credit; adding to a box is a full-price one-off. So none of these
 * edits change the recurring price — they're shipping, not billing.
 */

import type { CatalogueProduct } from '@/lib/catalogue/types'
import { SLOT_LABELS } from '@/lib/catalogue/types'
import type { MemberSubscription, MemberSubscriptionLine, DeliveryOverride } from './types'
import { effectiveNextDispatch, type PlanChangeImpact } from './mock'
import { getPricingConfig, unitCostOf, type PricingConfig } from '@/lib/stack-blueprint/pricing'
import { planDelivery, unitAtTerms, type PlanTerms } from './plan-terms'
import { nextBoxCycle, shipsAtCycle } from './clock'
import { dayInMonth } from './billing-day'

const round = (n: number) => Math.round(n * 100) / 100

export interface DeliveryItem {
  /** Recurring line id, or null for a one-off product added to this box only. */
  lineId: string | null
  productId: string
  productTitle: string
  slotTitle: string
  units: number
  price: number
  /** True for a one-off addition (charged in full, not part of the recurring plan). */
  oneOff?: boolean
  /** The extra this is (`BoxExtra.id`), for one added through `/api/hub/next-box`. */
  extraId?: string
}

export interface Delivery {
  /** Stable id for this delivery slot — `YYYY-MM`. */
  id: string
  date: string // ISO
  items: DeliveryItem[]
  /** Value of everything in the box (recurring + one-offs). */
  total: number
  /** Of which, charged as one-offs now. */
  oneOffTotal: number
  status: 'scheduled' | 'skipped' | 'shipped'
  /** The next box that will actually ship (first non-skipped scheduled). */
  isNext: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function deliveryId(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`
}

/**
 * The calendar month a billing cycle falls in, as a `deliveryOverrides` key.
 *
 * Dispatch counts in CYCLES (0 = signup, 1 = first renewal); the member's
 * calendar — and therefore every skip they make — is keyed by calendar month.
 * This is the join between the two, so a box the member skipped is a box that
 * does not ship.
 *
 * Derived from `startedAt` rather than from today, because a cycle's month is a
 * fact about when the plan began, not about when the question is asked.
 */
/**
 * The billing cycle a calendar month belongs to.
 *
 * The inverse of `deliveryIdForCycle`, and the join the schedule needs: the
 * calendar walks months from today, dispatch counts cycles from signup, and the
 * two have to agree about which box is which.
 *
 * Null before the plan began — there is no cycle 0 in a month that predates it.
 */
export function cycleForMonth(
  sub: Pick<MemberSubscription, 'startedAt'>,
  year: number,
  monthIndex0: number,
  now: Date = new Date(),
): number | null {
  const start = new Date(sub.startedAt)
  const from = Number.isNaN(start.getTime()) ? now : start
  const cycle = (year - from.getFullYear()) * 12 + (monthIndex0 - from.getMonth())
  return cycle >= 0 ? cycle : null
}

export function deliveryIdForCycle(sub: Pick<MemberSubscription, 'startedAt'>, cycle: number): string | null {
  const start = new Date(sub.startedAt)
  if (Number.isNaN(start.getTime())) return null
  const at = new Date(start.getFullYear(), start.getMonth() + Math.max(0, cycle), 1)
  return deliveryId(at.getFullYear(), at.getMonth())
}

/** Whether the member skipped the box for this billing cycle. */
export function cycleIsSkipped(sub: MemberSubscription, cycle: number): boolean {
  const id = deliveryIdForCycle(sub, cycle)
  return id != null && sub.deliveryOverrides?.[id]?.skipped === true
}

/**
 * Lines the member pulled out of the box for this billing cycle.
 *
 * The twin of `cycleIsSkipped`, and it exists for the same reason: dispatch
 * counts cycles, the member's overrides are keyed by calendar month, and a
 * removal only means anything if both ends agree about which box is which.
 *
 * Until this existed, `removedLineIds` was read by the hub's own calendar and by
 * nothing else — so pulling an item out of a box removed it from the picture of
 * the box, and the supplier shipped it anyway. `subscriptionOrderLines` is the
 * side that actually packs it.
 */
export function removedLinesAtCycle(sub: MemberSubscription, cycle: number): string[] {
  const id = deliveryIdForCycle(sub, cycle)
  return (id != null ? sub.deliveryOverrides?.[id]?.removedLineIds : undefined) ?? []
}

/** The plan's day in a month, or that month's last day (`billing-day`). */
const dispatchDateInMonth = dayInMonth

/**
 * What one of a product costs added to a box: at the plan's own saving (pass
 * `terms`, the member's: `planTermsOf`), never below the margin floor; as `hub/extra-price`
 * charges it.
 */
export function oneOffUnitPrice(product: CatalogueProduct, config = getPricingConfig(), terms: PlanTerms = config.subscriptionDiscount): number {
  const variant = product.variants.find((v) => v.available) ?? product.variants[0]
  const unitPrice = variant?.price ?? product.basePrice
  const cost = variant?.cost ?? unitCostOf(product, unitPrice, config)
  return round(unitAtTerms(unitPrice, cost, terms, config, product.vatRate))
}

// ─── Schedule ─────────────────────────────────────────────────────────────────

/**
 * Build the upcoming delivery calendar. `catalogue` is used to render any
 * one-off products added to a box.
 */
export function buildDeliverySchedule(
  sub: MemberSubscription,
  catalogue: CatalogueProduct[] = [],
  monthsAhead = 6,
  now: Date = new Date(),
): Delivery[] {
  const overrides = sub.deliveryOverrides ?? {}
  const deliveries: Delivery[] = []
  let nextAssigned = false

  /*
    The calendar starts at the next box that hasn't gone yet, not at this
    calendar month. It used to start at this month and date that first entry
    with the next dispatch, so once a month's day had passed (the second half
    of most months) its first box was the one that had already shipped, wearing
    next month's date. "Your next box", skipping it and adding extras to it all
    landed on that box, so a skip did nothing and the box that actually came
    next shipped as normal.
  */
  const first = effectiveNextDispatch(sub, now)

  for (let m = 0; m < monthsAhead; m++) {
    const monthDate = new Date(first.getFullYear(), first.getMonth() + m, 1)
    const year = monthDate.getFullYear()
    const monthIndex0 = monthDate.getMonth()
    const id = deliveryId(year, monthIndex0)
    const ov: DeliveryOverride = overrides[id] ?? {}

    let date = m === 0 ? first : dispatchDateInMonth(sub.dispatchDayOfMonth, year, monthIndex0)
    if (ov.dateOverride) {
      const d = new Date(ov.dateOverride)
      if (!Number.isNaN(d.getTime())) date = d
    }

    const items: DeliveryItem[] = []

    /**
     * Recurring lines due this month — read from the SAME function dispatch uses.
     *
     * This used to run its own cadence, staggering multi-month items across
     * boxes by a hash of the line id so a member with three quarterly tubs did
     * not get all three at once. A nice idea, and a fiction: nothing in dispatch
     * implemented it, so the calendar said a tub was coming in April while the
     * fulfilment order shipped it in March. Two answers to "when does this
     * arrive", and the exit settlement bills against the other one.
     *
     * The calendar is a promise about what will actually turn up, so it defers
     * to whatever actually ships. Staggering can come back if it is built in
     * `shipsAtCycle`, where both sides would read it.
     */
    const cycle = cycleForMonth(sub, year, monthIndex0, now)
    for (const line of sub.lines) {
      if (cycle == null || !shipsAtCycle(line, cycle)) continue
      if (ov.removedLineIds?.includes(line.id)) continue
      items.push({
        lineId: line.id,
        productId: line.productId,
        productTitle: line.productTitle,
        slotTitle: line.slotTitle,
        units: line.quantity,
        price: line.pricePerDelivery,
      })
    }

    // Extras added to this box (`hub/next-box`), as charged: their own price
    // and variant, whatever the catalogue says now.
    let oneOffTotal = 0
    for (const extra of ov.addedItems ?? []) {
      oneOffTotal = round(oneOffTotal + extra.price)
      const product = catalogue.find((p) => p.id === extra.productId)
      items.push({
        lineId: null,
        productId: extra.productId,
        productTitle: extra.variantTitle ? `${extra.title} · ${extra.variantTitle}` : extra.title,
        slotTitle: product ? SLOT_LABELS[product.stackSlots[0]] ?? product.category : 'Extra',
        units: 1,
        price: extra.price,
        oneOff: true,
        extraId: extra.id,
      })
    }

    // One-off products added the old way (`addedProductIds`): shown as they always were.
    for (const pid of ov.addedProductIds ?? []) {
      const product = catalogue.find((p) => p.id === pid)
      if (!product) continue
      const price = oneOffUnitPrice(product)
      oneOffTotal = round(oneOffTotal + price)
      items.push({
        lineId: null,
        productId: product.id,
        productTitle: product.title,
        slotTitle: SLOT_LABELS[product.stackSlots[0]] ?? product.category,
        units: 1,
        price,
        oneOff: true,
      })
    }

    const skipped = !!ov.skipped
    const isNext = !skipped && !nextAssigned && items.length > 0
    if (isNext) nextAssigned = true

    deliveries.push({
      id,
      date: date.toISOString(),
      items,
      total: round(items.reduce((s, it) => s + it.price, 0)),
      oneOffTotal,
      status: skipped ? 'skipped' : 'scheduled',
      isNext,
    })
  }

  return deliveries
}

/** The next box that will actually ship. */
export function nextDelivery(deliveries: Delivery[]): Delivery | null {
  return deliveries.find((d) => d.isNext) ?? null
}

/** The credit banked by skipping a box (the value of its recurring items). */
export function skipCredit(delivery: Delivery): number {
  return round(delivery.items.filter((it) => !it.oneOff).reduce((s, it) => s + it.price, 0))
}

/** What the member is actually charged next: the flat monthly, plus this box's one-offs, less credits. */
export interface ChargeBreakdown {
  /** Date of the next charge (the next box that ships), or null. */
  date: string | null
  /** The flat monthly membership amount (what's billed every cycle). */
  plan: number
  /**
   * Postage billed alongside the plan, every cycle (£). Zero when the plan
   * clears the free-delivery threshold.
   *
   * This is a real line on the member's invoice — `createSubscriptionSession`
   * adds it as a second recurring item, because Stripe refuses shipping options
   * in subscription mode. It was missing here, so the hub told a member on a
   * £47.50 plan that their next charge was £47.50 while Stripe took £50.45, on
   * the one screen in the app whose entire job is answering "what am I actually
   * charged?".
   */
  delivery: number
  /** One-off extras riding on the next box (charged on top). */
  extras: number
  /** Banked credits applied to the next charge (e.g. from skips). */
  credits: number
  /** Net charged next = max(0, plan + delivery + extras − credits). */
  net: number
  /** Upcoming boxes that are skipped (no charge those cycles). */
  skippedUpcoming: number
}

export function nextChargeBreakdown(
  sub: MemberSubscription,
  deliveries: Delivery[],
  config: PricingConfig = getPricingConfig(),
): ChargeBreakdown {
  const next = nextDelivery(deliveries)
  const plan = sub.flatMonthly
  // Derived from the plan's own monthly, which is exactly how the rate on the
  // Stripe line was chosen at signup — so the two cannot drift apart by being
  // computed from different inputs.
  const delivery = planDelivery(sub, config)?.price ?? 0
  const extras = next?.oneOffTotal ?? 0
  const credits = round(sub.lines.reduce((s, l) => s + (l.pendingCredit ?? 0), 0))
  return {
    date: next?.date ?? null,
    plan,
    delivery,
    extras,
    credits,
    net: round(Math.max(0, plan + delivery + extras - credits)),
    skippedUpcoming: deliveries.filter((d) => d.status === 'skipped').length,
  }
}

// ─── Per-box mutations (pure) ─────────────────────────────────────────────────

function withOverride(sub: MemberSubscription, id: string, patch: Partial<DeliveryOverride>): MemberSubscription {
  const cur = sub.deliveryOverrides?.[id] ?? {}
  return { ...sub, deliveryOverrides: { ...sub.deliveryOverrides, [id]: { ...cur, ...patch } } }
}

/**
 * What a skipped box was worth — the credit the member is owed for it.
 *
 * The Terms say plainly: *"Skipping a box does not cost you a payment — the
 * value of the skipped box is credited against your next one."* Nothing kept
 * that. `skipDelivery` set a flag, dispatch (since the cadence fix) sends
 * nothing, and Stripe billed the full monthly regardless — so a member who
 * skipped paid in full and received an empty month.
 *
 * Priced from the lines actually due in that cycle, using the same `shipsAtCycle`
 * dispatch reads. A box with nothing in it is worth nothing, which is the right
 * answer for a plan of quarterly items skipping a month that was empty anyway.
 */
export function creditForSkippedBox(sub: MemberSubscription, id: string, now: Date = new Date()): number {
  const [year, month] = id.split('-').map(Number)
  if (!year || !month) return 0
  const cycle = cycleForMonth(sub, year, month - 1, now)
  if (cycle == null) return 0
  const removed = sub.deliveryOverrides?.[id]?.removedLineIds ?? []
  return round(
    sub.lines
      .filter((line) => shipsAtCycle(line, cycle) && !removed.includes(line.id))
      .reduce((total, line) => total + line.pricePerDelivery, 0),
  )
}

export function skipDelivery(sub: MemberSubscription, id: string): MemberSubscription {
  return withOverride(sub, id, { skipped: true })
}

export function unskipDelivery(sub: MemberSubscription, id: string): MemberSubscription {
  return withOverride(sub, id, { skipped: false })
}

export function rescheduleDelivery(sub: MemberSubscription, id: string, date: Date): MemberSubscription {
  return withOverride(sub, id, { dateOverride: date.toISOString() })
}

/** Add a one-off of a product to this box only. Stacks — call again for a 2nd extra. */
export function addItemToDelivery(sub: MemberSubscription, id: string, product: CatalogueProduct): MemberSubscription {
  const cur = sub.deliveryOverrides?.[id]?.addedProductIds ?? []
  return withOverride(sub, id, { addedProductIds: [...cur, product.id] })
}

/**
 * Remove an item from one box: a recurring line is pulled for that box; one
 * one-off is undone.
 *
 * Pulling a recurring line banks its value as a credit against the next
 * payment, exactly as "Skip next" does one sheet away — the two controls are
 * the same act described twice, and only one of them used to be worth anything.
 * Without it the member paid the same flat monthly for a box with less in it,
 * which is the opposite of what the Terms promise about a box that doesn't come.
 *
 * Undoing a one-off takes nothing back: it was charged on top of the plan and
 * the charge simply doesn't happen.
 */
export function removeItemFromDelivery(sub: MemberSubscription, id: string, item: DeliveryItem): MemberSubscription {
  if (item.oneOff || item.lineId == null) {
    const cur = sub.deliveryOverrides?.[id]?.addedProductIds ?? []
    const idx = cur.indexOf(item.productId)
    const next = idx >= 0 ? [...cur.slice(0, idx), ...cur.slice(idx + 1)] : cur
    return withOverride(sub, id, { addedProductIds: next })
  }
  const cur = sub.deliveryOverrides?.[id]?.removedLineIds ?? []
  if (cur.includes(item.lineId)) return sub
  const lineId = item.lineId
  const withCredit = {
    ...sub,
    lines: sub.lines.map((l) =>
      l.id === lineId ? { ...l, pendingCredit: round((l.pendingCredit ?? 0) + l.pricePerDelivery) } : l,
    ),
  }
  return withOverride(withCredit, id, { removedLineIds: [...cur, lineId] })
}

// ─── One product's next box ──────────────────────────────────────────────────

/** A box a line is in: its id (`YYYY-MM`), its billing cycle and its date (ISO). */
export interface LineBox {
  id: string
  cycle: number
  date: string
}

/** The date of the box for a cycle: the plan's day that month, or that box's own moved date. */
function boxDate(sub: MemberSubscription, cycle: number, now: Date): string {
  const id = deliveryIdForCycle(sub, cycle)
  const moved = id ? sub.deliveryOverrides?.[id]?.dateOverride : undefined
  if (moved && !Number.isNaN(new Date(moved).getTime())) return new Date(moved).toISOString()
  if (cycle === nextBoxCycle(sub, now)) return effectiveNextDispatch(sub, now).toISOString()
  const start = new Date(sub.startedAt)
  return dispatchDateInMonth(sub.dispatchDayOfMonth, start.getFullYear(), start.getMonth() + cycle).toISOString()
}

/**
 * The boxes still to come that this line will really be in: due by its cadence
 * (`shipsAtCycle`), the box not skipped, the line not taken out of it. The same
 * three things dispatch checks (`subscriptionOrderLines`), so a date shown here
 * is a date it arrives.
 */
export function upcomingBoxesForLine(sub: MemberSubscription, lineId: string, count = 2, now: Date = new Date(), horizon = 24): LineBox[] {
  const line = sub.lines.find((l) => l.id === lineId)
  if (!line) return []
  const out: LineBox[] = []
  const from = nextBoxCycle(sub, now)
  for (let cycle = from; cycle < from + horizon && out.length < count; cycle++) {
    if (!shipsAtCycle(line, cycle) || cycleIsSkipped(sub, cycle) || removedLinesAtCycle(sub, cycle).includes(lineId)) continue
    const id = deliveryIdForCycle(sub, cycle)
    if (id) out.push({ id, cycle, date: boxDate(sub, cycle, now) })
  }
  return out
}

/**
 * About how many days of a product they have left: from the last box it came
 * in, for as long as that many last them. Null when none has come yet or how
 * long one lasts isn't known.
 */
export function daysLeftOf(sub: MemberSubscription, lineId: string, now: Date = new Date()): number | null {
  const line = sub.lines.find((l) => l.id === lineId)
  if (!line || typeof line.lastsMonths !== 'number' || !(line.lastsMonths > 0)) return null
  for (let cycle = nextBoxCycle(sub, now) - 1; cycle >= 0; cycle--) {
    if (!shipsAtCycle(line, cycle) || cycleIsSkipped(sub, cycle) || removedLinesAtCycle(sub, cycle).includes(lineId)) continue
    const since = (now.getTime() - Date.parse(boxDate(sub, cycle, now))) / 86_400_000
    return Math.max(0, Math.round(line.lastsMonths * line.quantity * 30.44 - since))
  }
  return null
}

/**
 * Skip a product's next delivery: take it out of the next box it's in, and
 * bank its value against the next payment.
 *
 * It used to push the line's `nextShipAt` out a cadence and bank the credit,
 * and nothing that ships read `nextShipAt`: the member was credited and the
 * product came anyway. The founders' out-of-stock hold (`changes/apply`) went
 * the same way, so a product held for being out of stock was ordered from the
 * supplier regardless. Now it's the same act as taking the item out of that
 * box from the box's own sheet (`removeItemFromDelivery`), which dispatch does
 * leave out, and the following one comes as normal.
 */
export function skipNextDelivery(sub: MemberSubscription, lineId: string, now: Date = new Date()): MemberSubscription {
  const [box] = upcomingBoxesForLine(sub, lineId, 1, now)
  const line = sub.lines.find((l) => l.id === lineId)
  if (!box || !line) return sub
  return removeItemFromDelivery(sub, box.id, {
    lineId,
    productId: line.productId,
    productTitle: line.productTitle,
    slotTitle: line.slotTitle,
    units: line.quantity,
    price: line.pricePerDelivery,
  })
}

/** What skipping a product's next delivery does: the credit, and the box it comes out of. */
export function computeSkipImpact(sub: MemberSubscription, lineId: string, now: Date = new Date()): PlanChangeImpact & { skipped: LineBox | null; following: LineBox | null } {
  const line = sub.lines.find((l) => l.id === lineId)
  const [skipped = null, following = null] = upcomingBoxesForLine(sub, lineId, 2, now)
  return {
    currentMonthly: sub.flatMonthly,
    newMonthly: sub.flatMonthly,
    monthlyDelta: 0,
    oneOffNow: 0,
    settlement: 0,
    credit: line && skipped ? round(line.pricePerDelivery) : 0,
    effectiveFrom: skipped?.date ?? effectiveNextDispatch(sub, now).toISOString(),
    skipped,
    following,
  }
}

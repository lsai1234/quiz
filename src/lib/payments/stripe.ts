/**
 * Stripe payment layer.
 *
 * Server-only. Every checkout entry point goes through the payments resolver
 * (`./index.ts`) and only reaches here when Stripe is the effective source;
 * mock mode never touches the SDK. Prices are always passed in from the
 * catalogue server-side — the client's numbers are never trusted.
 */
import Stripe from 'stripe'
import type { DeliveryOption } from '@/lib/pricing/delivery'
import { activeStripeKeys, getStripeEnvironment, stripeKeysFor, STRIPE_ENVIRONMENTS } from './keys'

/**
 * Pinned deliberately. Left unset, Stripe applies whatever default version the
 * ACCOUNT is on, which can be changed from the dashboard or moved by Stripe
 * itself — so the shape of the webhook payloads we parse could shift without a
 * deploy. The defensive shape-juggling in `webhook.ts` (`addressFromSession`,
 * `idOf`) exists precisely because that has bitten before. Upgrade this
 * intentionally, with the changelog open, not by accident.
 */
const STRIPE_API_VERSION = '2025-09-30.clover'

/** One currency for the whole app. Every amount we send Stripe is in minor units of this. */
export const DEFAULT_CURRENCY = 'gbp'

/**
 * Which recurring line is which, stamped on the product when the subscription
 * Session is created.
 *
 * A subscription now bills TWO recurring lines — the stack and the postage —
 * and `items.data[0]` is not promised to be either one in particular. Anything
 * that later rewrites the plan's price has to find the right line by name;
 * guessing at a position would eventually bill someone £52 of postage and 30p
 * of supplements. See `updateSubscriptionAmount`.
 */
const LINE_TAG_KEY = 'chrgdLine'
const STACK_LINE = 'stack'
const DELIVERY_LINE = 'delivery'

/**
 * Cached against the key it was built with, not just "one client".
 *
 * The test/live switch is a runtime setting now (`./keys.ts`), so the secret
 * this module should be using can change between two requests served by the
 * same warm instance. A client cached on first use alone would keep talking to
 * the world the process happened to start in — which, on the wrong side of that
 * switch, means charging real cards after a founder has moved back to test.
 */
let _client: Stripe | null = null
let _clientKey: string | null = null

export function getStripeClient(): Stripe {
  const key = activeStripeKeys().secretKey
  if (!key) {
    const env = getStripeEnvironment()
    throw new Error(
      `No Stripe secret key for the selected ${env} environment — set ` +
        `STRIPE_${env.toUpperCase()}_SECRET_KEY (or switch environments in Settings → Payments).`,
    )
  }
  if (!_client || _clientKey !== key) {
    _client = new Stripe(key, { apiVersion: STRIPE_API_VERSION as Stripe.LatestApiVersion })
    _clientKey = key
  }
  return _client
}

/**
 * Identify the buyer to Stripe: an existing Customer if we know one, otherwise
 * just their email so Checkout can create one.
 *
 * Stripe rejects `customer` and `customer_email` together, so this is
 * deliberately either/or rather than two independent options a caller could get
 * wrong.
 */
function customerFields(opts: { customerId?: string | null; customerEmail?: string | null }):
  | { customer: string }
  | { customer_email: string }
  | Record<string, never> {
  if (opts.customerId) return { customer: opts.customerId }
  if (opts.customerEmail) return { customer_email: opts.customerEmail }
  return {}
}

export interface StripeLineInput {
  name: string
  /** Price per unit in major units (e.g. pounds); converted to minor units here. */
  unitPrice: number
  quantity: number
  /** Product metadata, e.g. `{ line: 'bonus' }` on the free bonus's £0.00 line. */
  metadata?: Record<string, string>
}

/**
 * Create a session that carries £0.00 lines (the free bonus, plan Phase 4),
 * and still create it if Stripe won't take them.
 *
 * Stripe Checkout accepts zero-amount line items alongside paid ones, so the
 * bonus normally shows on the payment page as "Free: …  £0.00". Should an
 * account or API version refuse them, the session is created again without
 * those lines and with the same words under the pay button instead, so a
 * customer is never turned away over a line that costs nothing. Our order
 * carries the bonus either way; what is charged is identical.
 */
async function createWithFreeLines(
  stripe: Stripe,
  params: Stripe.Checkout.SessionCreateParams,
): Promise<Stripe.Checkout.Session> {
  const items = params.line_items ?? []
  const free = items.filter((i) => i.price_data?.unit_amount === 0)
  try {
    return await stripe.checkout.sessions.create(params)
  } catch (err) {
    const invalid = (err as { type?: string })?.type === 'StripeInvalidRequestError'
    if (free.length === 0 || !invalid) throw err
    console.warn('[stripe] £0 lines refused; naming the free bonus under the button instead:', (err as Error).message)
    const names = free.map((i) => i.price_data?.product_data?.name).filter(Boolean).join(', ')
    return stripe.checkout.sessions.create({
      ...params,
      line_items: items.filter((i) => i.price_data?.unit_amount !== 0),
      custom_text: { ...params.custom_text, submit: { message: `Includes ${names} (£0.00).` } },
    })
  }
}

export interface CreateSessionOptions {
  lines: StripeLineInput[]
  /** Our order id — echoed back on the webhook to reconcile. */
  clientReferenceId: string
  /**
   * An existing Stripe Customer to bill against, when we know the buyer. Wins
   * over `customerEmail` — Stripe rejects both together — and keeps a returning
   * member's payments, cards and invoices on ONE customer record instead of
   * minting a fresh one per checkout.
   */
  customerId?: string | null
  customerEmail?: string | null
  currency?: string
  successUrl: string
  cancelUrl: string
  metadata?: Record<string, string>
  /**
   * Delivery choices to show. Fixed when the session is created — Stripe cannot
   * vary a rate by the address the customer is about to type — so the customer
   * picks their zone and the fulfilment queue checks the pick against their
   * postcode. See `deliveryOptions`.
   */
  shippingOptions?: DeliveryOption[]
}

/** Delivery choices as Stripe's `shipping_options`, or undefined when there are
 *  none to offer (which leaves the session with no shipping line at all). */
function shippingOptionsFor(
  options: DeliveryOption[] | undefined,
  currency: string,
): Stripe.Checkout.SessionCreateParams.ShippingOption[] | undefined {
  if (!options || options.length === 0) return undefined
  return options.map((option) => ({
    shipping_rate_data: {
      type: 'fixed_amount',
      // The id rides along in the display name so the webhook can map the
      // customer's choice back to a zone without a second Stripe lookup.
      display_name: option.label,
      fixed_amount: { amount: Math.round(option.price * 100), currency },
      metadata: { optionId: option.id, zone: option.zone },
    },
  }))
}

/** Create a one-off Checkout Session and return its hosted URL. Guest-friendly:
 *  no account required; Stripe collects the email. */
export async function createCheckoutSession(opts: CreateSessionOptions): Promise<{ id: string; url: string | null }> {
  const stripe = getStripeClient()
  const currency = (opts.currency ?? DEFAULT_CURRENCY).toLowerCase()
  const session = await createWithFreeLines(stripe, {
    mode: 'payment',
    line_items: opts.lines.map((l) => ({
      quantity: l.quantity,
      price_data: {
        currency,
        unit_amount: Math.round(l.unitPrice * 100),
        product_data: { name: l.name, ...(l.metadata ? { metadata: l.metadata } : {}) },
      },
    })),
    client_reference_id: opts.clientReferenceId,
    ...customerFields(opts),
    // Collect a delivery address so the order can be dropshipped by the supplier.
    shipping_address_collection: { allowed_countries: ['GB'] },
    shipping_options: shippingOptionsFor(opts.shippingOptions, currency),
    phone_number_collection: { enabled: true },
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata: opts.metadata,
  })
  return { id: session.id, url: session.url }
}

export interface CreateSubscriptionSessionOptions {
  /** The bundle's flat monthly total, in major units — billed as one recurring price. */
  monthlyTotal: number
  /** Our reference (the member's user id) — echoed back on the webhook. */
  clientReferenceId: string
  /** Reuse an existing Stripe Customer when we have one. See `CreateSessionOptions`. */
  customerId?: string | null
  customerEmail?: string | null
  currency?: string
  successUrl: string
  cancelUrl: string
  metadata?: Record<string, string>
  /**
   * First-month intro discount (0–1) the member claimed at checkout. Applied as
   * a one-cycle Stripe coupon, so month one is discounted and every month after
   * bills at `monthlyTotal`. Omit or 0 for no intro.
   */
  introDiscountRate?: number
  /**
   * The postage to bill alongside the stack, every month, or null when this
   * plan ships free. ONE rate rather than the pair a one-off basket offers —
   * Stripe has no shipping options in subscription mode, so it rides as a
   * second recurring line item instead. See `recurringDeliveryOption`.
   */
  delivery?: DeliveryOption | null
  /**
   * One-time lines on the first invoice only — the free bonus, at £0.00 (plan
   * Phase 4). In subscription mode Stripe bills a line without `recurring` once,
   * on the first invoice, which is exactly "first box only".
   */
  firstInvoiceLines?: StripeLineInput[]
}

/**
 * Get (or lazily create) the one-cycle coupon for a whole-percent discount.
 *
 * Coupons are reused by deterministic id — `duration: 'once'` means Stripe
 * applies them to the first invoice of a subscription only, which is exactly
 * the intro-offer shape, and one coupon per rate serves every member who lands
 * on that rate. Rates are rounded to whole percents because that's the
 * granularity `percent_off` accepts.
 */
async function getOrCreateFirstMonthCoupon(rate: number): Promise<string | null> {
  const percent = Math.round(rate * 100)
  if (percent <= 0 || percent > 100) return null
  const stripe = getStripeClient()
  const id = `chrgd-first-month-${percent}`
  try {
    await stripe.coupons.retrieve(id)
    return id
  } catch {
    // Not there yet (or not readable) — create it. A concurrent create losing
    // the race throws "already exists", which means the coupon is there anyway.
    try {
      await stripe.coupons.create({
        id,
        percent_off: percent,
        duration: 'once',
        name: `First month ${percent}% off`,
      })
      return id
    } catch (err) {
      console.error(`[stripe] could not create coupon ${id}:`, err)
      return null
    }
  }
}

/**
 * Create a subscription Checkout Session billing the bundle's flat monthly
 * total, plus postage where it is charged. The bundle's contents live in our
 * `MemberSubscription` document (the source of truth); Stripe only holds the
 * billing schedule + payment method.
 *
 * ── Why postage is a LINE ITEM here and a shipping option on a one-off ──
 * `shipping_options` is a payment-mode parameter. Stripe refuses a
 * subscription-mode Session that carries one, and it refuses it before doing
 * anything else — so from the day delivery started being charged, EVERY
 * subscription checkout failed with "we couldn't start your payment", while
 * one-off baskets (payment mode) went through untouched. Delivery recurs as a
 * second monthly line instead, which is what Stripe's own guidance says to do
 * for a recurring charge that isn't the plan.
 *
 * The cost of that: no mainland-or-Highlands pick on the Stripe page, so the
 * member is billed the mainland rate `PlanReceipt` already quoted them. See
 * `recurringDeliveryOption`.
 *
 * A claimed first-month discount rides along as a one-cycle coupon. Session
 * discounts apply to the whole first invoice, postage included — a few pence on
 * a £2.95 line, and not worth a second billing mechanism to carve out. If the
 * coupon can't be resolved the session is still created at full price rather
 * than dead-ending the member — they'd be owed the difference, so this logs
 * loudly.
 */
export async function createSubscriptionSession(opts: CreateSubscriptionSessionOptions): Promise<{ id: string; url: string | null }> {
  const stripe = getStripeClient()
  const currency = (opts.currency ?? DEFAULT_CURRENCY).toLowerCase()
  const rate = opts.introDiscountRate ?? 0
  const coupon = rate > 0 ? await getOrCreateFirstMonthCoupon(rate) : null
  if (rate > 0 && !coupon) {
    console.error(`[stripe] intro discount of ${Math.round(rate * 100)}% could not be applied — billing at full price.`)
  }

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [
    {
      quantity: 1,
      price_data: {
        currency,
        unit_amount: Math.round(opts.monthlyTotal * 100),
        recurring: { interval: 'month' },
        product_data: { name: 'CHRGD Monthly Stack', metadata: { [LINE_TAG_KEY]: STACK_LINE } },
      },
    },
  ]
  // Postage, when this plan is under the free line. Its own line so the member
  // can see what they are paying for it, every month, rather than finding it
  // folded into a monthly total that no longer matches the receipt they agreed to.
  if (opts.delivery && opts.delivery.price > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency,
        unit_amount: Math.round(opts.delivery.price * 100),
        recurring: { interval: 'month' },
        product_data: {
          name: `Delivery — ${opts.delivery.label}`,
          metadata: { [LINE_TAG_KEY]: DELIVERY_LINE, optionId: opts.delivery.id, zone: opts.delivery.zone },
        },
      },
    })
  }

  for (const l of opts.firstInvoiceLines ?? []) {
    lineItems.push({
      quantity: l.quantity,
      price_data: {
        currency,
        unit_amount: Math.round(l.unitPrice * 100),
        product_data: { name: l.name, ...(l.metadata ? { metadata: l.metadata } : {}) },
      },
    })
  }

  const session = await createWithFreeLines(stripe, {
    mode: 'subscription',
    line_items: lineItems,
    client_reference_id: opts.clientReferenceId,
    ...customerFields(opts),
    discounts: coupon ? [{ coupon }] : undefined,
    // A subscription ships a physical box every month, so it needs a delivery
    // address just as much as a one-off does. Without this the webhook has no
    // address to put on the order, and `submitOrderToSupplier` now refuses an
    // order that has none — i.e. every box stuck in the queue, undeliverable.
    // Address COLLECTION is supported in subscription mode; shipping RATES are
    // not, which is the whole reason postage is a line item above.
    shipping_address_collection: { allowed_countries: ['GB'] },
    phone_number_collection: { enabled: true },
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata: opts.metadata,
    subscription_data: opts.metadata ? { metadata: opts.metadata } : undefined,
  })
  return { id: session.id, url: session.url }
}

/** Stamped on a hub plan's session and subscription, so its events never reach the box handlers. */
export const HUB_PLAN_TAG = 'hub'
const HUB_LINE = 'hub'

export interface CreateHubPlanSessionOptions {
  /** The hub's monthly price, in major units. */
  monthly: number
  /** Which ad it came from, as flat metadata (`attributionMetadata`). */
  attribution?: Record<string, string>
  /** The member's user id, echoed back on the webhook. */
  clientReferenceId: string
  customerId?: string | null
  customerEmail?: string | null
  currency?: string
  /**
   * Take the first payment then (ISO) rather than today: the free days a stack
   * gave them are still running. At least two days ahead, or Stripe refuses it.
   */
  firstChargeAt?: string | null
  successUrl: string
  cancelUrl: string
}

/**
 * The member hub on its own, £X a month (`lib/hub-plan`). Priced in the
 * session like the box plans, so nothing is set up in Stripe first. No
 * delivery address and no phone: nothing ships. Tagged on the session AND the
 * subscription, so its invoices and changes are told apart from a box plan's
 * — a box plan's invoice raises a delivery, and a hub payment must never.
 */
export async function createHubPlanSession(opts: CreateHubPlanSessionOptions): Promise<{ id: string; url: string | null }> {
  const stripe = getStripeClient()
  const currency = (opts.currency ?? DEFAULT_CURRENCY).toLowerCase()
  // The ad's tags first, so they can never overwrite the two keys routing reads.
  const metadata = { ...(opts.attribution ?? {}), userId: opts.clientReferenceId, plan: HUB_PLAN_TAG }
  const trialEnd = opts.firstChargeAt && Number.isFinite(Date.parse(opts.firstChargeAt)) ? Math.floor(Date.parse(opts.firstChargeAt) / 1000) : null
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency,
          unit_amount: Math.round(opts.monthly * 100),
          recurring: { interval: 'month' },
          product_data: { name: 'CHRGD Member Hub', metadata: { [LINE_TAG_KEY]: HUB_LINE } },
        },
      },
    ],
    client_reference_id: opts.clientReferenceId,
    ...customerFields(opts),
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata,
    subscription_data: { metadata, ...(trialEnd ? { trial_end: trialEnd } : {}) },
  })
  return { id: session.id, url: session.url }
}

/**
 * Move a hub plan's next payment to `chargeAt` (ISO): a stack's free days are
 * running. Done as a free period on the subscription, without proration, so
 * nothing is charged or credited for the move itself.
 */
export async function moveHubPlanCharge(stripeSubscriptionId: string, chargeAt: string): Promise<void> {
  const stripe = getStripeClient()
  await stripe.subscriptions.update(stripeSubscriptionId, {
    trial_end: Math.floor(Date.parse(chargeAt) / 1000),
    proration_behavior: 'none',
  })
}

/**
 * Stop (or restart) a hub plan's payments at the end of what's paid. Returns
 * when it ends, from Stripe, when Stripe says.
 */
export async function setHubPlanCancelAtPeriodEnd(stripeSubscriptionId: string, cancel: boolean): Promise<{ endsAt: string | null }> {
  const stripe = getStripeClient()
  const s = (await stripe.subscriptions.update(stripeSubscriptionId, { cancel_at_period_end: cancel })) as Stripe.Subscription & {
    current_period_end?: number | null
  }
  // During free days the period ends when they do, so this covers both.
  const end = s.cancel_at ?? s.items?.data?.[0]?.current_period_end ?? s.current_period_end ?? null
  return { endsAt: cancel && end ? new Date(end * 1000).toISOString() : null }
}

/** The product a subscription item is priced against, when it was expanded. */
function productMetadataOf(item: Stripe.SubscriptionItem): Stripe.Metadata | null {
  const product = item.price.product
  if (!product || typeof product === 'string' || product.deleted) return null
  return product.metadata ?? null
}

/**
 * The item carrying the PLAN's price, among however many the subscription has.
 *
 * Since postage became its own recurring line there are two, and Stripe makes no
 * promise about their order — writing the new monthly onto the delivery line
 * would bill a member £52 of postage and 30p of supplements. The line is found
 * by the tag stamped on its product at checkout; a subscription created before
 * that tag existed has a single untagged item, which is the plan by definition.
 */
function stackItemOf(subscription: Stripe.Subscription): Stripe.SubscriptionItem | undefined {
  const items = subscription.items.data
  return (
    items.find((i) => productMetadataOf(i)?.[LINE_TAG_KEY] === STACK_LINE) ??
    items.find((i) => productMetadataOf(i)?.[LINE_TAG_KEY] !== DELIVERY_LINE)
  )
}

/**
 * Change what a live subscription bills each month.
 *
 * Stripe holds the schedule and the amount; our `MemberSubscription` holds what
 * the amount is FOR. When a product change moves the flat monthly, both have to
 * move, and Stripe is the one that actually takes the money — so it goes first.
 * A failure here must leave the local price alone rather than produce a plan
 * that says one thing and a card charge that says another.
 *
 * Replaces the PLAN line's price in place, keeping the billing anchor so the
 * member's payment date doesn't jump. `proration_behavior: 'none'` because the
 * new price is deliberately effective from the next cycle — a reduction is never
 * backdated and an increase has already served its notice.
 *
 * A postage line, if there is one, is left exactly as it was: omitting an item
 * from `items` updates nothing about it (unlike a Checkout Session's
 * `line_items`, where omission removes). So a plan whose price crosses the
 * free-delivery line keeps paying the postage it signed up at until someone
 * changes it deliberately — the conservative direction, and visible in the
 * member's own invoice rather than quietly re-rated underneath them.
 */
export async function updateSubscriptionAmount(
  stripeSubscriptionId: string,
  monthlyTotal: number,
  opts: { currency?: string } = {},
): Promise<void> {
  const stripe = getStripeClient()
  // Expanded, because which item is the plan is written on its PRODUCT — see
  // `stackItemOf`. Unexpanded, `price.product` is a bare id and every item looks
  // alike.
  const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
    expand: ['items.data.price.product'],
  })
  const item = stackItemOf(subscription)
  if (!item) throw new Error(`Stripe subscription ${stripeSubscriptionId} has no billable item`)

  // A subscription item's `price_data` takes a product ID, not inline product
  // data — so reuse the product the current price already points at. That keeps
  // every price this member has ever been on under one Stripe product, which is
  // what makes their billing history readable in the dashboard.
  const currentPrice = item.price
  const productId = typeof currentPrice.product === 'string' ? currentPrice.product : currentPrice.product.id

  await stripe.subscriptions.update(stripeSubscriptionId, {
    items: [
      {
        id: item.id,
        price_data: {
          currency: (opts.currency ?? currentPrice.currency ?? DEFAULT_CURRENCY).toLowerCase(),
          product: productId,
          unit_amount: Math.round(monthlyTotal * 100),
          recurring: { interval: 'month' },
        },
      },
    ],
    proration_behavior: 'none',
  })
}

/**
 * Bring a live subscription's postage line into line with what its plan now costs.
 *
 * `updateSubscriptionAmount` deliberately leaves postage alone — omitting an item
 * from `items` updates nothing about it — which meant a plan that grew or shrank
 * kept billing whatever rate it signed up at, forever. Three ways that went
 * wrong, and they are not symmetrical:
 *
 *   £38 → £45   still billed £4.95, owes £2.95   — member overcharged
 *   £90 → £110  still billed £2.95, owes £0      — member overcharged
 *   £110 → £90  no postage line exists at all    — nothing ever billed
 *
 * The third is the one that could not be fixed by "updating": a plan that
 * qualified for free delivery at signup has no delivery item, and nothing
 * outside `createSubscriptionSession` ever created one. So this adds, updates
 * and removes.
 *
 * `proration_behavior: 'none'` throughout, matching the plan line: the new rate
 * is effective from the next cycle. A member is never back-billed for postage on
 * a cycle that has already been invoiced.
 *
 * Removing is `deleted: true` rather than a £0 price, so the member's invoice
 * stops showing a postage line at all rather than showing one for nothing.
 */
export async function updateSubscriptionDelivery(
  stripeSubscriptionId: string,
  delivery: DeliveryOption | null,
  opts: { currency?: string } = {},
): Promise<void> {
  const stripe = getStripeClient()
  const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
    expand: ['items.data.price.product'],
  })
  const existing = subscription.items.data.find(
    (i) => productMetadataOf(i)?.[LINE_TAG_KEY] === DELIVERY_LINE,
  )
  const currency = (opts.currency ?? subscription.items.data[0]?.price.currency ?? DEFAULT_CURRENCY).toLowerCase()
  const wanted = delivery && delivery.price > 0 ? Math.round(delivery.price * 100) : 0

  // Nothing owed and nothing billed — the common case for a plan that has always
  // been above the free line.
  if (!existing && wanted === 0) return

  if (existing && wanted === 0) {
    await stripe.subscriptions.update(stripeSubscriptionId, {
      items: [{ id: existing.id, deleted: true }],
      proration_behavior: 'none',
    })
    return
  }

  if (existing) {
    if (existing.price.unit_amount === wanted) return
    // Reuse the product the current postage price points at, so the member's
    // billing history keeps every postage rate under one product — the same
    // reasoning as the plan line.
    const product = existing.price.product
    const productId = typeof product === 'string' ? product : product.id
    await stripe.subscriptions.update(stripeSubscriptionId, {
      items: [
        {
          id: existing.id,
          price_data: { currency, product: productId, unit_amount: wanted, recurring: { interval: 'month' } },
        },
      ],
      proration_behavior: 'none',
    })
    return
  }

  // No line yet, and postage is now owed. A subscription item's `price_data`
  // takes a product ID and will not accept inline `product_data` the way a
  // Checkout Session's line items do — so the product has to exist first. It
  // carries the tag, because that is where `stackItemOf` and every future call
  // here look to tell the plan and the postage apart.
  const product = await stripe.products.create({
    name: `Delivery — ${delivery!.label}`,
    metadata: { [LINE_TAG_KEY]: DELIVERY_LINE, optionId: delivery!.id, zone: delivery!.zone },
  })

  await stripe.subscriptions.update(stripeSubscriptionId, {
    items: [
      {
        price_data: {
          currency,
          product: product.id,
          unit_amount: wanted,
          recurring: { interval: 'month' },
        },
      },
    ],
    proration_behavior: 'none',
  })
}

/**
 * End a subscription in Stripe, immediately.
 *
 * Immediate rather than `cancel_at_period_end` on purpose: the offer is "cancel
 * whenever you want, settle what we've already sent you", and the settlement —
 * not a final month's billing — is what squares us up. Leaving it to run to the
 * period end would take another payment from someone who has already left.
 *
 * Tolerates an already-cancelled subscription: a member cancelling from the
 * Stripe billing portal, and then again in the hub, must not error.
 */
export async function cancelStripeSubscription(stripeSubscriptionId: string): Promise<void> {
  const stripe = getStripeClient()
  try {
    await stripe.subscriptions.cancel(stripeSubscriptionId)
  } catch (err) {
    if (err instanceof Stripe.errors.StripeInvalidRequestError && err.statusCode === 404) return
    // Already cancelled is a success for our purposes — we wanted it stopped.
    if (err instanceof Stripe.errors.StripeInvalidRequestError && /no such subscription|already canceled/i.test(err.message)) return
    throw err
  }
}

/**
 * Pause billing without ending the subscription.
 *
 * `behavior: 'void'` means invoices raised while paused are voided rather than
 * banked as a debt — the member is not shipped to and must not be billed for the
 * gap, and the terms promise a pause costs nothing.
 */
export async function pauseStripeSubscription(stripeSubscriptionId: string): Promise<void> {
  const stripe = getStripeClient()
  await stripe.subscriptions.update(stripeSubscriptionId, {
    pause_collection: { behavior: 'void' },
  })
}

/** Resume a paused subscription — billing restarts on the existing anchor. */
export async function resumeStripeSubscription(stripeSubscriptionId: string): Promise<void> {
  const stripe = getStripeClient()
  await stripe.subscriptions.update(stripeSubscriptionId, { pause_collection: null })
}

/**
 * The card a subscription actually bills, for display in the hub.
 *
 * Best-effort: returns null rather than throwing, because not knowing the card
 * is a cosmetic problem and must never be able to fail a webhook that is also
 * activating someone's plan.
 */
export async function defaultCardFor(
  stripeSubscriptionId: string,
): Promise<{ brand: string; last4: string } | null> {
  return (await subscriptionFactsFor(stripeSubscriptionId)).card
}

/**
 * What the webhook reads off a subscription when it links it to a plan: the
 * card, and the day of the month Stripe bills it on (from its billing cycle
 * anchor, as a UK day; see `recharge/billing-day`). One request for both.
 *
 * The day is the plan's day from then on: Stripe charges on it and each renewal
 * box is raised by that charge, so the hub's dates are read from here rather
 * than assumed.
 *
 * Best-effort, like `defaultCardFor`: nulls rather than throwing, so it can
 * never fail the webhook that is activating someone's plan.
 */
export async function subscriptionFactsFor(
  stripeSubscriptionId: string,
): Promise<{ card: { brand: string; last4: string } | null; billingDay: number | null }> {
  try {
    const stripe = getStripeClient()
    const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
      expand: ['default_payment_method'],
    })
    const pm = subscription.default_payment_method
    const card = pm && typeof pm !== 'string' && pm.card ? { brand: pm.card.brand, last4: pm.card.last4 } : null
    const anchor = subscription.billing_cycle_anchor
    const { billingDayOfAnchor } = await import('@/lib/recharge/billing-day')
    return { card, billingDay: typeof anchor === 'number' && anchor > 0 ? billingDayOfAnchor(anchor) : null }
  } catch (err) {
    console.error('[stripe] could not read the subscription:', err)
    return { card: null, billingDay: null }
  }
}

/**
 * Put an extra on a subscription's next payment (`hub/next-box`).
 *
 * A pending invoice item on the subscription: Stripe adds it to the next invoice
 * it makes for that subscription, and the renewal box packs it
 * (`extrasFromInvoice`, by the metadata). Keyed so a retried request cannot
 * charge twice.
 */
export async function addInvoiceItem(input: {
  customerId: string
  subscriptionId: string
  amount: number
  description: string
  metadata: Record<string, string>
  idempotencyKey: string
}): Promise<string> {
  const stripe = getStripeClient()
  const item = await stripe.invoiceItems.create(
    {
      customer: input.customerId,
      subscription: input.subscriptionId,
      currency: 'gbp',
      amount: Math.round(input.amount * 100),
      description: input.description,
      metadata: input.metadata,
    },
    { idempotencyKey: input.idempotencyKey },
  )
  return item.id
}

/**
 * Take an extra off the next payment. False when it has already been invoiced
 * (and so can't be taken off; the box then still packs it, because it was paid
 * for), true when it came off.
 */
export async function removeInvoiceItem(invoiceItemId: string): Promise<boolean> {
  const stripe = getStripeClient()
  const item = await stripe.invoiceItems.retrieve(invoiceItemId)
  if (item.invoice) return false
  await stripe.invoiceItems.del(invoiceItemId)
  return true
}

/** Open the Stripe billing portal so a member can manage their card / cancel. */
export async function createBillingPortalSession(customerId: string, returnUrl: string): Promise<{ url: string }> {
  const stripe = getStripeClient()
  const session = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl })
  return { url: session.url }
}

/**
 * Verify + parse a webhook payload. Throws when the signature doesn't check out.
 *
 * Verified against the SELECTED environment's signing secret only. Test and live
 * endpoints have different ones, and an event signed by the other world is not
 * an event this deployment should act on: a test-mode `checkout.session.completed`
 * processed while live would mark a real order paid for money that never moved.
 *
 * When the other world's secret does verify it, that is said out loud in the
 * error rather than left as a bare "invalid signature" — it is the single most
 * likely thing to be wrong right after flipping the switch, and it looks
 * identical to a stale secret from the outside.
 */
export function constructWebhookEvent(rawBody: string, signature: string): Stripe.Event {
  const stripe = getStripeClient()
  const selected = getStripeEnvironment()
  const secret = stripeKeysFor(selected).webhookSecret
  if (!secret) {
    throw new Error(
      `No Stripe webhook signing secret for the selected ${selected} environment — set ` +
        `STRIPE_${selected.toUpperCase()}_WEBHOOK_SECRET. Nothing can be verified without it.`,
    )
  }

  try {
    return stripe.webhooks.constructEvent(rawBody, signature, secret)
  } catch (err) {
    for (const other of STRIPE_ENVIRONMENTS) {
      if (other === selected) continue
      const otherSecret = stripeKeysFor(other).webhookSecret
      if (!otherSecret) continue
      try {
        stripe.webhooks.constructEvent(rawBody, signature, otherSecret)
      } catch {
        continue
      }
      throw new Error(
        `This webhook was signed by the ${other}-mode endpoint, but payments are switched to ${selected}. ` +
          `Rejected rather than processed — a ${other}-mode event must not touch ${selected}-mode records. ` +
          `Point the ${selected} endpoint at this URL, or switch environments in Settings → Payments.`,
      )
    }
    throw err
  }
}

/** Refund a payment in full by its PaymentIntent id. */
export interface SettlementChargeResult {
  invoiceId: string
  /** True when the money actually moved. False means an open invoice they can pay. */
  paid: boolean
  /** Stripe's hosted invoice page, to link the member to when it did not. */
  hostedInvoiceUrl: string | null
  status: string | null
}

/**
 * Charge a member the balance they owe on goods already sent, at the exit.
 *
 * An INVOICE, not a bare PaymentIntent, and the difference matters three times
 * over: it is a document the member can see in their billing portal, it is the
 * right object for a taxable supply if VAT registration ever happens, and when
 * the card declines it survives as an **open invoice they can still pay** rather
 * than as a failed charge that leaves nothing behind.
 *
 * Off-session against the saved card, because nobody is at the keyboard by the
 * time this runs — the member has already confirmed and expects to be finished.
 *
 * NEVER throws on a decline. A refusal comes back as `paid: false` with the
 * invoice still there. The caller cancels the subscription either way: holding
 * someone's cancellation hostage to a card decline is the single worst thing
 * this feature could do, and the terms promise the opposite.
 *
 * `idempotencyKey` must be stable for a given exit — the subscription plus the
 * cycle it is leaving on — so a double-submit cannot bill twice.
 */
export async function chargeSettlement(opts: {
  customerId: string
  amount: number
  description: string
  idempotencyKey: string
  currency?: string
}): Promise<SettlementChargeResult> {
  const stripe = getStripeClient()
  const currency = (opts.currency ?? DEFAULT_CURRENCY).toLowerCase()

  await stripe.invoiceItems.create(
    {
      customer: opts.customerId,
      amount: Math.round(opts.amount * 100),
      currency,
      description: opts.description,
      // No VAT line while we are not registered — see `settlement.chargeVat`,
      // which is deliberately its own flag rather than a read of
      // `vat.registered`. The settlement is a taxable supply of goods already
      // delivered, so registration raises a tax-point question about balances
      // settled after the date on goods sent before it. That gets decided by a
      // person, not by a boolean flipping.
      tax_behavior: 'inclusive',
    },
    { idempotencyKey: `${opts.idempotencyKey}:item` },
  )

  const invoice = await stripe.invoices.create(
    {
      customer: opts.customerId,
      collection_method: 'charge_automatically',
      // Bill exactly what we just added and nothing else that happens to be
      // pending on the customer.
      pending_invoice_items_behavior: 'include',
      auto_advance: false,
      description: opts.description,
      metadata: { kind: 'exit-settlement' },
    },
    { idempotencyKey: `${opts.idempotencyKey}:invoice` },
  )
  if (!invoice.id) throw new Error('Stripe returned an invoice with no id')

  try {
    const paid = await stripe.invoices.pay(invoice.id, { off_session: true })
    return {
      invoiceId: invoice.id,
      paid: paid.status === 'paid',
      hostedInvoiceUrl: paid.hosted_invoice_url ?? null,
      status: paid.status ?? null,
    }
  } catch (err) {
    // A decline is an outcome, not an exception — the invoice stands and the
    // member can pay it from the portal.
    console.warn('[stripe] settlement invoice was not paid immediately:', err instanceof Error ? err.message : err)
    const open = await stripe.invoices.retrieve(invoice.id).catch(() => null)
    return {
      invoiceId: invoice.id,
      paid: false,
      hostedInvoiceUrl: open?.hosted_invoice_url ?? null,
      status: open?.status ?? null,
    }
  }
}

/**
 * Put a credit on the customer's Stripe balance.
 *
 * Stripe applies a customer credit balance to the NEXT invoice automatically,
 * which is exactly the shape the Terms promise for a skipped box: *"the value of
 * the skipped box is credited against your next one."* No coupon, no proration,
 * no bespoke schedule — one primitive that already does the thing.
 *
 * Stripe's sign convention is the opposite of the intuitive one: a NEGATIVE
 * balance is credit owed to the customer, positive is money they owe. Passing
 * this the wrong way round would silently bill people extra for skipping a box,
 * so `amount` here is a plain positive credit and the negation happens once,
 * here.
 *
 * `idempotencyKey` should identify the box being credited, so a repeated skip of
 * the same delivery cannot stack credits.
 */
export async function creditCustomerBalance(opts: {
  customerId: string
  amount: number
  description: string
  idempotencyKey: string
  currency?: string
}): Promise<void> {
  if (opts.amount <= 0) return
  const stripe = getStripeClient()
  await stripe.customers.createBalanceTransaction(
    opts.customerId,
    {
      amount: -Math.round(opts.amount * 100),
      currency: (opts.currency ?? DEFAULT_CURRENCY).toLowerCase(),
      description: opts.description,
    },
    { idempotencyKey: opts.idempotencyKey },
  )
}

/**
 * Take a credit back: a positive customer-balance entry, which the next invoice
 * collects. For a skipped box the member restores (`hub/skip-credits`): the box
 * ships again, so the credit given for skipping it no longer stands.
 */
export async function debitCustomerBalance(opts: {
  customerId: string
  amount: number
  description: string
  idempotencyKey: string
  currency?: string
}): Promise<void> {
  if (opts.amount <= 0) return
  const stripe = getStripeClient()
  await stripe.customers.createBalanceTransaction(
    opts.customerId,
    {
      amount: Math.round(opts.amount * 100),
      currency: (opts.currency ?? DEFAULT_CURRENCY).toLowerCase(),
      description: opts.description,
    },
    { idempotencyKey: opts.idempotencyKey },
  )
}

export async function refundPayment(paymentIntentId: string): Promise<void> {
  const stripe = getStripeClient()
  await stripe.refunds.create({ payment_intent: paymentIntentId })
}

/**
 * Refund PART of one payment — an item taken off an order, the difference on a
 * cheaper swap, or an order split off another that shares its payment.
 *
 * `idempotencyKey` must identify the THING being refunded (the order and the
 * line), not the attempt: a founder pressing twice on a slow connection must
 * not pay out twice.
 */
export async function refundPaymentAmount(
  paymentIntentId: string,
  amount: number,
  opts: { idempotencyKey: string; reason?: string },
): Promise<void> {
  const pence = Math.round(amount * 100)
  if (pence <= 0) return
  const stripe = getStripeClient()
  await stripe.refunds.create(
    {
      payment_intent: paymentIntentId,
      amount: pence,
      metadata: opts.reason ? { reason: opts.reason.slice(0, 450) } : undefined,
    },
    { idempotencyKey: opts.idempotencyKey },
  )
}

/**
 * Refund a set amount across the payments a member actually made, newest first.
 *
 * A returns refund is rarely one whole payment: it is a share of everything they
 * paid, apportioned to what came back unopened, and their money arrived as a
 * string of monthly charges. So it is spread rather than aimed — newest first,
 * because the most recent charge is the one most likely still inside Stripe's
 * refund window, and each intent takes at most what it was charged.
 *
 * `idempotencyKey` must identify the RETURN, not the attempt: a founder pressing
 * refund twice on a slow connection must not pay out twice. Stripe scopes it per
 * request, so each intent gets the key plus its own id.
 *
 * Returns what was actually put back and against which intents. A shortfall is
 * reported rather than thrown — the goods are already back, the member is owed
 * the money either way, and the honest outcome is "we refunded £30 of £46, here
 * is what is left" rather than an exception that loses the £30 too.
 */
export async function refundAcrossPayments(opts: {
  /** Newest first is applied here, not assumed of the caller. */
  payments: { paymentIntentId: string; amount: number }[]
  amount: number
  idempotencyKey: string
  reason?: string
}): Promise<{ refunded: number; refunds: { paymentIntentId: string; amount: number }[]; shortfall: number }> {
  const stripe = getStripeClient()
  const ordered = [...opts.payments].sort((a, b) => b.amount - a.amount)
  const refunds: { paymentIntentId: string; amount: number }[] = []
  let remaining = Math.round(opts.amount * 100)

  for (const payment of ordered) {
    if (remaining <= 0) break
    const available = Math.round(payment.amount * 100)
    if (available <= 0) continue
    const take = Math.min(remaining, available)
    try {
      await stripe.refunds.create(
        {
          payment_intent: payment.paymentIntentId,
          amount: take,
          metadata: opts.reason ? { reason: opts.reason } : undefined,
        },
        { idempotencyKey: `${opts.idempotencyKey}:${payment.paymentIntentId}` },
      )
      refunds.push({ paymentIntentId: payment.paymentIntentId, amount: take / 100 })
      remaining -= take
    } catch (err) {
      // One charge being un-refundable (too old, already refunded) must not stop
      // the others. Logged, skipped, and counted in the shortfall.
      console.error(`[stripe] could not refund ${take / 100} against ${payment.paymentIntentId}:`, err)
    }
  }

  return {
    refunded: Math.round((opts.amount * 100 - remaining)) / 100,
    refunds,
    shortfall: remaining / 100,
  }
}

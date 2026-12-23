/**
 * Persist a member's subscription to their account and start the payment.
 *
 * Shared by the two ways an account gets created before subscribing: the inline
 * email/password path (`POST /api/checkout/finalize`) and the OAuth path, which
 * stashes the order first and resumes at `/api/checkout/continue` after the
 * provider round-trip. Both land here so the bundle + quiz are stored the same
 * way and payment is started the same way.
 *
 * Payment goes through Stripe (a subscription Checkout Session billing the
 * bundle's flat monthly total). In mock mode there's no webhook, so we raise the
 * first subscription order immediately and return the `#mock-subscription`
 * placeholder — the whole flow stays demoable without Stripe keys.
 *
 * Server-only.
 */
import { attributionMetadata, sanitiseAttribution } from '@/lib/attribution'
import { normaliseGuideSeed } from '@/lib/guide/build'
import type { CheckoutPayload } from './types'
import type { MemberSubscription } from '@/lib/recharge/types'
import { billingDayOf } from '@/lib/recharge/billing-day'
import { roundInterval } from '@/lib/recharge/clock'
import { MAX_LINE_UNITS } from '@/lib/recharge/mock'
import { cleanRoutine, ESTIMATED_ROUTINE, routineFromAnswers } from '@/lib/recharge/routine'
import { getSubscription, saveSubscription, saveQuiz } from '@/lib/db/hub-data'
import { getPaymentSource } from '@/lib/payments'
import { syncPortalRuntime } from '@/lib/portal/store'
import { clampRate, discountWithFloor, firstMonthRate, formatGBP, getPricingConfig, resolveIntroDiscount, unitCostOf } from '@/lib/stack-blueprint/pricing'
import { recordIntroClaim } from '@/lib/stack-blueprint/intro-allocation'
import { atCostPrice, planDelivery } from '@/lib/recharge/plan-terms'
import { looksLikeFounderCode } from '@/lib/founder-codes/codes'
import {
  checkFounderCode,
  claimFounderCodeForCheckout,
  markFounderCodeUsed,
  planRedemptionId,
  releaseFounderCode,
  reusableOnUnpaidPlan,
} from '@/lib/founder-codes/redeem'
import { redeemPartnerCode, recordCodeUse } from '@/lib/partners/redeem'
import {
  consentErrorMessage,
  recordConsent,
  validateConsent,
  type ConsentError,
  type ConsentVersions,
} from '@/lib/legal/consent'
import { safetyConstraintsFrom } from '@/lib/changes/safety'
import type { SubscriptionBonus } from '@/lib/recharge/types'
import type { QuizAnswers } from '@/lib/types'
import { healthConsentIsCurrent, healthDataDocument, sanitiseHealthData } from '@/lib/legal/health-data'
import { supplierIdFor } from '@/lib/catalogue/master'

export const PENDING_COOKIE = 'pending_checkout'
export const PENDING_KEY_PREFIX = 'pending:'

export interface FinalizeResult {
  checkoutUrl: string
  mock: boolean
  /** Mock only: the stack guide's token, made with the confirmation. */
  guide?: string | null
}

/**
 * A checkout that can't proceed. Thrown rather than returned so no caller can
 * accidentally carry on and take a payment — the routes turn it into a 400 with
 * the member-facing message.
 *
 * It carries the machine-readable `code` and the versions we're serving as well
 * as the sentence, because "you haven't consented yet" is a thing the browser
 * can FIX — it opens the consent gate and asks — and matching on prose to work
 * that out would be a fix waiting to break on a copy edit.
 */
export class CheckoutRejected extends Error {
  constructor(
    message: string,
    readonly code: ConsentError,
    readonly versions: ConsentVersions,
  ) {
    super(message)
    this.name = 'CheckoutRejected'
  }
}

/**
 * Commit the member's first-month discount at the point of purchase.
 *
 * The scratch card is revealed in the browser, so the rate reaches us on a
 * payload the client controls. Nothing is claimed while someone is only
 * scratching and browsing — the rate is banked here, once, when the checkout is
 * actually finalized, and re-validated against the live configured outcomes on
 * the way in. A rate we don't recognise (a card revealed before the odds were
 * retuned, or a tampered payload) claims nothing rather than failing the
 * checkout, and `firstMonth` is always recomputed from our own `flatMonthly`
 * rather than trusted.
 *
 * `minMonths` is deliberately left alone: a per-product override can legitimately
 * raise it above the config floor, and re-deriving that needs the blueprint and
 * catalogue, which this payload doesn't carry.
 */
export function claimIntroDiscount(
  sub: MemberSubscription,
  config = getPricingConfig(),
  /**
   * A partner's code rate, 0–1, already validated. Its rate is off the LIST
   * price and REPLACES the subscribe-&-save rung for the first month rather
   * than compounding with it — see `firstMonthRate`, which does the restating,
   * and `docs/PARTNER_PROGRAMME_BUILD.md` §0 D2 for why.
   *
   * Stored here as the headline rate the partner advertises (25%), not the
   * smaller equivalent that comes off `flatMonthly` — that is what the order,
   * the founders' hub and the partner's own dashboard all mean by "their
   * discount", and `firstMonthDiscountOf` derives the billing rate from it.
   */
  partnerPct = 0,
): MemberSubscription {
  const rate = resolveIntroDiscount(sub.introDiscountRate ?? null, config)
  const partner = clampRate(partnerPct)
  const claimed = {
    ...sub,
    introDiscountRate: rate,
    partnerDiscountPct: partner > 0 ? partner : null,
  }
  return {
    ...claimed,
    firstMonth: Math.round(sub.flatMonthly * (1 - firstMonthDiscountOf(claimed)) * 100) / 100,
  }
}

/**
 * The whole first-month discount as a rate off `flatMonthly` — the intro offer
 * and the partner's code, whichever is deeper.
 *
 * Derived rather than stored so it can never disagree with the rates it comes
 * from. This is what Stripe's one-cycle coupon is created at, and what the
 * member is actually charged. It is deliberately NOT `partnerDiscountPct`: that
 * is the code's headline rate off list, and `flatMonthly` has already had the
 * subscribe-&-save rung taken off it.
 */
export function firstMonthDiscountOf(sub: MemberSubscription): number {
  return firstMonthRate(sub.introDiscountRate, sub.partnerDiscountPct, sub.subscriptionDiscountRate)
}

/**
 * Payment couldn't be started. Distinct from `CheckoutRejected` (the member's
 * to fix) — this one is ours, and it exists so the failure says WHERE it
 * happened. "Stripe said no" and "the database said no" are the same 500 to a
 * customer and completely different jobs to us.
 */
export class PaymentStartFailed extends Error {
  constructor(
    message: string,
    /** The underlying Stripe/network error, kept for the log. */
    readonly reason?: unknown,
  ) {
    super(message)
    this.name = 'PaymentStartFailed'
  }
}

/**
 * Create the Checkout Session, turning anything the SDK throws into a
 * `PaymentStartFailed` that names Stripe.
 *
 * Stripe's own errors carry the useful detail (an invalid coupon, a customer
 * from another account, a key in the wrong mode) — so it's carried through
 * rather than flattened, and the route decides who is allowed to read it.
 */
async function startStripeSession<T, A>(create: (args: A) => Promise<T>, args: A): Promise<T> {
  try {
    return await create(args)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    throw new PaymentStartFailed(`Stripe refused the checkout session: ${detail}`, err)
  }
}

export interface FinalizeOptions {
  origin?: string
  /** Request metadata recorded against the consent, for evidential weight. */
  ip?: string | null
  userAgent?: string | null
}

/**
 * The free bonus the page showed can't come with this plan (plan Phase 4): the
 * hub switched it off, it sold out, a code worth more, a repeat customer…
 * Thrown before anything is stored or charged, with the sentence to show.
 */
export class BonusUnavailable extends Error {
  constructor(
    message: string,
    readonly reason: string,
  ) {
    super(message)
    this.name = 'BonusUnavailable'
  }
}

/**
 * A shop basket that can't be a monthly plan: under the monthly minimum, or
 * holding something no longer sold. Thrown before anything is stored or
 * charged, with the sentence to show.
 */
export class ShopPlanRefused extends Error {
  constructor(
    message: string,
    readonly reason: 'empty' | 'unavailable' | 'minimum',
  ) {
    super(message)
    this.name = 'ShopPlanRefused'
  }
}

/** The payload with its plan rebuilt from the basket's products (see step 2b). */
async function withShopPlan(payload: CheckoutPayload, costCode: string | null): Promise<CheckoutPayload> {
  const [{ getResolvedCatalogue }, { buildShopPlan }] = await Promise.all([
    import('@/lib/catalogue/resolve'),
    import('./shop-plan'),
  ])
  const { products } = await getResolvedCatalogue()
  // Sized from the routine the basket carried (checked there), or our estimate.
  const plan = buildShopPlan(payload.shop?.lines ?? [], products, getPricingConfig(), new Date(), payload.shop?.routine, costCode)
  if (!plan.ok) throw new ShopPlanRefused(plan.message, plan.reason)
  return {
    ...payload,
    subscription: { ...plan.subscription, customerEmail: payload.subscription?.customerEmail ?? '' },
    quiz: null,
    bonus: null,
    guide: null,
  }
}

/**
 * A founder code that can't start this plan (used, expired, cancelled, or not
 * for monthly). Thrown before anything is stored or charged: carrying on would
 * quietly charge full price to someone who has just been shown cost price.
 */
export class FounderCodeRefused extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FounderCodeRefused'
  }
}

/**
 * A quiz or bundle plan at cost price. Its products, how many and how often come
 * from the browser as for any quiz plan, held to the hub's own limits; every
 * price is worked out here.
 */
async function quizPlanAtCost(sub: MemberSubscription, code: string): Promise<MemberSubscription> {
  const config = getPricingConfig()
  const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
  const { products } = await getResolvedCatalogue()
  const lines = (sub.lines ?? []).map((l) => ({
    ...l,
    quantity: Math.min(MAX_LINE_UNITS, Math.max(1, Math.round(Number(l.quantity) || 1))),
    deliveryIntervalMonths: Math.min(config.maxDeliveryMonths, roundInterval(Number(l.deliveryIntervalMonths) || 1)),
  }))
  const plan = lines.length > 0 ? atCostPrice({ ...sub, lines }, products, { code, since: new Date().toISOString() }, config) : null
  if (!plan) {
    throw new PlanPriceRefused('Something in your plan isn’t on sale any more, so we can’t price it. Go back to your stack and try again. You have not been charged.')
  }
  return plan
}

/**
 * They already have a plan that Stripe bills (active or paused).
 *
 * An account holds one plan (`subscriptions` is one row per member), and a
 * second checkout used to overwrite it: the new plan was stored, the old Stripe
 * subscription carried on billing, and nothing in the hub could see or stop it.
 * Refused before anything is stored or charged; the hub is where a plan grows
 * (add, swap, a one-off in the next box).
 *
 * A plan Stripe has never heard of (mock payments, the demo) is replaced as
 * before, and so is one that has ended.
 */
export class PlanAlreadyExists extends Error {
  constructor() {
    super('You already have a monthly plan. Add to it, swap products or put something in your next box from your hub.')
    this.name = 'PlanAlreadyExists'
  }
}

export function blocksNewPlan(existing: MemberSubscription | null): boolean {
  return Boolean(existing?.stripeSubscriptionId) && (existing!.status === 'active' || existing!.status === 'paused')
}

/**
 * A quiz or bundle plan priced below what we sell it for. Thrown before
 * anything is stored or charged.
 */
export class PlanPriceRefused extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PlanPriceRefused'
  }
}

/**
 * Check a browser-priced plan against our own prices (see step 2c).
 *
 * The browser works the monthly out (`calculatePricing`) with the plan's own
 * subscribe-&-save rate, tier and margin floor, and nothing here second-guesses
 * which of those it was entitled to. What it can't do is go below the floor:
 * every line at our catalogue price, taken down by the DEEPEST rate we offer
 * on any plan (`levelSubscriptionDiscount`, `subscriptionDiscount`,
 * `subscriptionTiers`) and no further than the margin floor allows. A real
 * plan is always at or above that; a tampered one is refused. Pennies of
 * rounding per line are allowed for.
 *
 * And the monthly minimum, as the shop plan has it: a plan under it is not
 * offered, so nobody gets a plan (or the hub that comes with one) for less.
 *
 * Lines whose product isn't in the catalogue are left to the checks that
 * already handle them (`assertPlanInStock` does the same); they can't ship,
 * and the minimum still applies to the plan as a whole.
 */
export async function assertPlanPrice(sub: MemberSubscription): Promise<void> {
  const config = getPricingConfig()
  const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
  const { products } = await getResolvedCatalogue()
  const deepest = Math.max(
    0,
    config.subscriptionDiscount,
    ...Object.values(config.levelSubscriptionDiscount),
    ...config.subscriptionTiers.map((t) => t.discountPct),
  )
  let floor = 0
  let priced = 0
  for (const line of sub.lines ?? []) {
    const product = products.find((p) => p.id === line.productId)
    if (!product) continue
    const variant =
      product.variants.find((v) => v.id === line.variantId) ??
      (line.sku ? product.variants.find((v) => v.sku === line.sku) : undefined) ??
      product.variants.find((v) => v.available) ??
      product.variants[0]
    const unitPrice = variant?.price ?? product.basePrice
    const units = Math.max(1, Math.floor(Number(line.quantity) || 1))
    const every = Math.min(config.maxDeliveryMonths, roundInterval(Number(line.deliveryIntervalMonths) || 1))
    const unit = discountWithFloor(unitPrice, deepest, unitCostOf(product, unitPrice, config), config)
    floor += Math.round((units / every) * unit * 100) / 100
    priced++
  }
  const monthly = Number(sub.flatMonthly)
  if (!Number.isFinite(monthly) || monthly + 0.01 * (priced + 1) < floor) {
    throw new PlanPriceRefused('Our prices have changed since your plan was put together. Go back to your stack to see the price now, then try again. You have not been charged.')
  }
  if (monthly + 0.005 < config.minSubscriptionMonthly) {
    throw new PlanPriceRefused(`Monthly plans start at ${formatGBP(config.minSubscriptionMonthly).replace(/\.00$/, '')} a month. You have not been charged.`)
  }
}

/**
 * Something in the plan has sold out. Thrown before anything is stored or
 * charged; the routes answer it with the sentence and the list.
 */
export class StockUnavailable extends Error {
  constructor(
    message: string,
    readonly unavailable: { productId: string; title: string; sku: string | null }[],
  ) {
    super(message)
    this.name = 'StockUnavailable'
  }
}

/**
 * Refuse a plan whose first box cannot be sent.
 *
 * Catalogue flag first (free), then PowerBody asked live about the rest. Lines
 * whose product is not in the catalogue are left to the checks that already
 * handle them; this only ever answers "is it in stock?".
 */
export async function assertPlanInStock(sub: MemberSubscription): Promise<void> {
  const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
  const { skuForLine } = await import('@/lib/changes/detect')
  const { checkLiveStock } = await import('@/lib/supplier/stock-check')
  const { products } = await getResolvedCatalogue()

  const unavailable: StockUnavailable['unavailable'] = []
  const toCheck: { productId: string; title: string; sku: string; quantity: number; supplierProductId: string | null }[] = []
  for (const line of sub.lines ?? []) {
    const product = products.find((p) => p.id === line.productId)
    if (!product) continue
    const sku = skuForLine(line, products)
    const variant = product.variants.find((v) => v.sku === sku) ?? null
    const title = line.variantTitle ? `${line.productTitle} (${line.variantTitle})` : line.productTitle
    if (variant && !variant.available) {
      unavailable.push({ productId: line.productId, title, sku })
    } else if (sku) {
      toCheck.push({ productId: line.productId, title, sku, quantity: line.quantity, supplierProductId: supplierIdFor(product, sku) })
    }
  }

  const live = await checkLiveStock(toCheck, { deadlineMs: 5_000 }).catch(() => null)
  for (const shortfall of live?.shortfalls ?? []) {
    const line = toCheck.find((l) => l.sku === shortfall.sku)
    if (line) unavailable.push({ productId: line.productId, title: line.title, sku: line.sku })
  }
  if (live && live.live.length > 0) {
    const { rememberLiveStock } = await import('@/lib/supplier/sync')
    const { runAfterResponse } = await import('@/lib/after-response')
    await runAfterResponse('plan stock', () => rememberLiveStock(live.live))
  }

  if (unavailable.length === 0) return
  const names = unavailable.map((u) => u.title).join(', ')
  throw new StockUnavailable(
    unavailable.length === 1
      ? `Sorry — ${names} has just sold out. Swap it in your plan and try again — you have not been charged.`
      : `Sorry — some of your plan has just sold out: ${names}. Swap them and try again — you have not been charged.`,
    unavailable,
  )
}

export async function finalizeCheckout(
  userId: string,
  email: string | null,
  incoming: CheckoutPayload,
  options: FinalizeOptions | string = {},
): Promise<FinalizeResult> {
  // A cost-price code is spent once the payment page (or the mock plan) exists,
  // and given back if anything fails before then.
  const hold: CodeHold = { claim: null }
  try {
    const result = await runCheckout(userId, email, incoming, options, hold)
    if (hold.claim?.token) await markFounderCodeUsed(hold.claim.code, hold.claim.token, planRedemptionId(userId))
    return result
  } catch (err) {
    if (hold.claim?.token) await releaseFounderCode(hold.claim.code, hold.claim.token)
    throw err
  }
}

interface CodeHold {
  claim: { code: string; token: string | null } | null
}

async function runCheckout(
  userId: string,
  email: string | null,
  incoming: CheckoutPayload,
  options: FinalizeOptions | string,
  hold: CodeHold,
): Promise<FinalizeResult> {
  const opts: FinalizeOptions = typeof options === 'string' ? { origin: options } : options
  const origin = opts.origin

  // 1. Hydrate the portal's pricing config FIRST — the intro-discount claim
  //    and the terms wording below are both derived from it, so it has to be
  //    the live one.
  await syncPortalRuntime()

  // 2. Consent, before anything is stored or charged. The documents recorded
  //    are the ones WE are currently serving, never what the payload claims.
  const consent = validateConsent(incoming.consent)
  if (!consent.ok) {
    throw new CheckoutRejected(consentErrorMessage(consent.error), consent.error, consent.versions)
  }

  // 2a. One plan per account: a live one is changed from the hub, never replaced here.
  const existing = await getSubscription(userId).catch(() => null)
  if (blocksNewPlan(existing)) throw new PlanAlreadyExists()

  // 2a-ii. A founder's cost-price code. The plan is priced at cost from here on,
  //     by us, and nothing else comes off it: no partner's code, first-month
  //     offer or free gift. The code itself is taken in step 3d, once nothing
  //     else can refuse the plan.
  const cost = await costCodeFor(userId, incoming.partnerCode, existing)

  // 2b. A shop basket bought monthly: the plan is built HERE, from our
  //     catalogue and our prices (`buildShopPlan`). The browser sent products
  //     and quantities; whatever plan it also sent was for showing in the
  //     account gate and is thrown away. No quiz, no gift, no guide: a shop
  //     plan carries none of them.
  const payload: CheckoutPayload = incoming.shop
    ? await withShopPlan(incoming, cost?.code ?? null)
    : cost
      ? { ...incoming, subscription: await quizPlanAtCost(incoming.subscription, cost.code) }
      : incoming
  const fromShop = Boolean(incoming.shop)

  // 2c. A quiz or bundle plan arrives priced by the browser. It is checked
  //     against what we sell those products for at the deepest saving we
  //     offer, and against the monthly minimum, before anything is stored.
  if (!fromShop && !cost) await assertPlanPrice(payload.subscription)

  // 3. The partner code, re-validated here against OUR monthly total. What the
  //    browser sent is a string; the discount is decided on this side. A code
  //    that no longer works does not fail the checkout — it takes nothing off
  //    and attributes nothing, which is the honest outcome for someone who is
  //    mid-purchase.
  // Health flags are dropped here unless a current consent came with them. The
  // safety screen already refuses to collect them without one, but a browser is
  // not where a lawful basis is decided — an old client, a replayed request or a
  // direct POST all arrive at this same line.
  const quiz = payload.quiz
    ? { ...payload.quiz, answers: sanitiseHealthData(payload.quiz.answers) }
    : payload.quiz
  const quizAnswers = quiz?.answers

  const redemption = payload.partnerCode && !cost
    ? await redeemPartnerCode(payload.partnerCode, {
        subtotal: payload.subscription.flatMonthly,
        email: email || payload.subscription.customerEmail || null,
        channel: 'subscription',
      })
    : null
  if (redemption && !redemption.ok) {
    console.warn(`[finalizeCheckout] partner code refused: ${redemption.reason}`)
  }

  // 3b. Stock, before anything is stored or charged. The first box ships every
  //     line, so a plan built on something that has sold out would start with a
  //     box we cannot send. Fails open, like the shop: PowerBody being slow is
  //     not a reason to turn a member away.
  await assertPlanInStock(payload.subscription)

  // 3c. The free bonus, re-checked here as `/api/cart` does for a one-off
  //     (`resolveCheckoutBonus`). It ships in the first box only. A partner's
  //     code it beats keeps the referral and loses its discount; a code worth
  //     more refuses it before anything is stored.
  let codePct = redemption?.ok ? redemption.discountPct : 0
  let gift: SubscriptionBonus | null = null
  if (payload.bonus != null && cost) {
    throw new BonusUnavailable('The free gift can’t come with a cost-price plan. Nothing has been charged.', 'set-price')
  }
  if (payload.bonus != null) {
    gift = await resolveSubscriptionBonus(userId, email, payload, quizAnswers, redemption?.ok ? { code: redemption.code.code, pct: codePct } : null)
    if (gift?.codeNotApplied) codePct = 0
  }

  // 3d. Take the code. Two checkouts racing for it both get here and one wins.
  //     Anything that fails after this gives it back (`finalizeCheckout`).
  if (cost) hold.claim = await claimCostCode(cost)

  // 4. Store the member's bundle + quiz answers on their account, banking the
  //    first-month discount they revealed as we go.
  const startedAt = new Date()
  const subscription = claimIntroDiscount(
    {
      ...payload.subscription,
      // Ours to set, whatever the browser's copy says.
      costPrice: cost ? payload.subscription.costPrice : null,
      customerEmail: email || payload.subscription.customerEmail,
      // It starts now, by our clock, and Stripe bills it on this day of the
      // month from here on (`billing-day`). The browser's copy said the 15th
      // whatever the date; the webhook confirms the day from Stripe's anchor.
      startedAt: startedAt.toISOString(),
      dispatchDayOfMonth: billingDayOf(startedAt),
      // Where it came from, for the hub's words: decided here for a shop basket.
      source: fromShop ? 'shop' : payload.source === 'bundle' ? 'bundle' : payload.source === 'answers' || quizAnswers ? 'answers' : 'bundle',
      // What every product's rhythm is worked out from: their answers where
      // they came with the order, else the plan's own (checked), else our estimate.
      routine: (fromShop ? cleanRoutine(payload.subscription.routine) : routineFromAnswers(quizAnswers) ?? cleanRoutine(payload.subscription.routine)) ?? ESTIMATED_ROUTINE,
      partnerCode: redemption?.ok ? redemption.code.code : null,
      // Which ad it came from: checked here, never taken as sent.
      attribution: sanitiseAttribution(payload.attribution),
      // Snapshot the hard dietary/stimulant exclusions now, so a substitution
      // months from now is judged against what they told us at the point of sale
      // rather than whatever their answers happen to say later.
      //
      // Re-derived here from the SANITISED answers whenever they came with the
      // order, rather than taking the browser's snapshot: the snapshot is built
      // from the same answers by the same function, so for an honest client the
      // two agree, and for anything else the health parts (safety flags, the
      // consult's exclusions) only survive with a current consent.
      safetyConstraints: quizAnswers
        ? safetyConstraintsFrom(quizAnswers)
        : payload.subscription.safetyConstraints ?? safetyConstraintsFrom(quizAnswers),
      bonus: gift,
      // The stack guide's seed, checked here; the guide is issued when the plan is confirmed.
      guideSeed: normaliseGuideSeed(payload.guide),
      guideToken: null,
    },
    getPricingConfig(),
    codePct,
  )
  await saveSubscription(userId, subscription)
  if (quiz) await saveQuiz(userId, quiz)

  // Evidence of what they agreed to. Written after the subscription exists but
  // before payment starts, so a stored plan always has a matching consent row.
  await recordConsent({
    userId,
    context: 'checkout',
    documents: consent.documents,
    ip: opts.ip,
    userAgent: opts.userAgent,
  })

  // The health-data consent is its own record, with its own context and its own
  // timestamp — the moment they ticked it on the safety screen, not the moment
  // they reached checkout. Separate because Article 9(2)(a) consent has to be
  // separable: rolled into the row above, there would be no way to show it was
  // given freely rather than as the price of subscribing, and no way to withdraw
  // it without unpicking the subscription agreement too.
  if (healthConsentIsCurrent(quizAnswers?.healthDataConsent)) {
    await recordConsent({
      userId,
      context: 'health-data',
      documents: [healthDataDocument()],
      acceptedAt: quizAnswers!.healthDataConsent!.at,
      ip: opts.ip,
      userAgent: opts.userAgent,
    })
  }

  // Bank the granted rate against the allocation ledger. This is the only place
  // the giveaway budget is spent — cards revealed by people who never got here
  // cost nothing, which is what lets the effective discount govern the average
  // across BUYERS rather than across browsers. Never fail a checkout over it.
  try {
    await recordIntroClaim(subscription.introDiscountRate ?? 0)
  } catch (err) {
    console.error('[finalizeCheckout] intro-discount ledger write failed:', err)
  }

  // Spend the code now the subscription exists, not while it was being typed.
  if (redemption?.ok) await recordCodeUse(redemption.code.code)

  // 5. Start payment.
  if (getPaymentSource() === 'stripe') {
    const base = origin || process.env.APP_URL || ''
    const { createSubscriptionSession } = await import('@/lib/payments/stripe')
    const { url } = await startStripeSession(createSubscriptionSession, {
      monthlyTotal: subscription.flatMonthly,
      // Intro offer and partner code as one coupon — Stripe applies a single
      // `duration: 'once'` discount, and two separate ones would compound in a
      // way neither rate describes. Both rates validated above, neither taken
      // from the browser.
      introDiscountRate: firstMonthDiscountOf(subscription),
      clientReferenceId: userId,
      // Reuse the Stripe customer if this member has subscribed before, so their
      // cards and billing history stay on one record.
      customerId: subscription.stripeCustomerId ?? null,
      customerEmail: subscription.customerEmail || email,
      successUrl: `${base}/order/confirmation?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${base}/myhub`,
      // A shop plan says so, for whoever reads the dashboard; routing reads `plan` only.
      // The ad's tags ride on the session and the subscription too, so Stripe
      // can answer "which ad?" without us.
      metadata: { userId, ...(fromShop ? { source: 'shop' } : {}), ...attributionMetadata(subscription.attribution) },
      // Delivery on the monthly total, recurring with the box. The margin model
      // already assumes a plan under the free line collects postage like any
      // other order. ONE rate, as its own monthly line: Stripe has no shipping
      // options in subscription mode, and passing them anyway is what made every
      // subscription checkout fail to start.
      delivery: planDelivery(subscription, getPricingConfig()),
      // The free bonus: £0.00 on the first invoice only.
      firstInvoiceLines: gift
        ? [{ name: `Free: ${gift.variantTitle ? `${gift.title} – ${gift.variantTitle}` : gift.title}`, unitPrice: 0, quantity: 1, metadata: { line: 'bonus', productId: gift.productId } }]
        : undefined,
    })
    if (url) return { checkoutUrl: url, mock: false }
    // No session URL under LIVE payments. This used to fall through to the mock
    // branch below, which raises a subscription order and shows a confirmation
    // — i.e. a Stripe outage would have handed out running subscriptions that
    // nothing ever charged for. Failing here is the safe direction: the member
    // sees "try again", and nobody gets a box we're not billing for.
    throw new PaymentStartFailed('Stripe returned no checkout URL.')
  }

  // 6. Mock mode: raise the first subscription order now so the hub + fulfilment
  //    flow can be exercised without Stripe, then show the confirmation.
  try {
    const { getResolvedCatalogue } = await import('@/lib/catalogue/resolve')
    const { createSubscriptionOrder } = await import('@/lib/orders/service')
    const { products } = await getResolvedCatalogue()
    // Cycle 0 — the box that ships at signup, which is every line.
    await createSubscriptionOrder({
      userId,
      email: subscription.customerEmail || email,
      sub: subscription,
      catalogue: products,
      cycle: 0,
      // Mock payments take no money, but the plan's own first-month figure is
      // what a real invoice would have charged — so the ledger has something
      // truthful to read in mock mode rather than a hole.
      billedAmount: subscription.firstMonth ?? subscription.flatMonthly,
    })
    // The first box has gone, for the thank-you count, as the webhook counts it live.
    const stored = await getSubscription(userId)
    if (stored) await saveSubscription(userId, { ...stored, boxesSent: Math.max(1, stored.boxesSent ?? 0) })
  } catch (err) {
    console.error('[finalizeCheckout] mock subscription order creation failed:', err)
  }

  // The confirmation email, which in live mode is sent from the
  // `checkout.session.completed` webhook. Mock mode has no webhook, so without
  // this the one journey you can actually demo end to end would be the one that
  // never emails anybody.
  try {
    const { queueSubscriptionConfirmation } = await import('@/lib/notify/commerce')
    await queueSubscriptionConfirmation(userId, subscription, {
      // No money moved, but this is what a real first invoice would have taken —
      // and it is what the receipt on screen prints, so the email must agree.
      firstPayment: Math.round((subscription.firstMonth ?? subscription.flatMonthly) * 100),
      email,
    })
  } catch (err) {
    console.error('[finalizeCheckout] subscription confirmation email failed:', err)
  }

  // The stack guide was made with the confirmation; the in-page receipt links to it.
  const guide = (await getSubscription(userId).catch(() => null))?.guideToken ?? null
  return { checkoutUrl: '#mock-subscription', mock: true, guide }
}

interface CostCode {
  code: string
  /** Already theirs, on a plan they never paid for: nothing to take again. */
  held: boolean
}

/** The cost-price code on this checkout, or null when there is no founder code on it. */
async function costCodeFor(userId: string, typed: string | null | undefined, existing: MemberSubscription | null): Promise<CostCode | null> {
  if (!looksLikeFounderCode(typed ?? '')) return null
  const own = await reusableOnUnpaidPlan(typed, userId, existing)
  if (own) return { code: own.code, held: true }
  const check = await checkFounderCode(typed, { channel: 'subscription' })
  if (!check) throw new FounderCodeRefused('We don’t recognise that code. Take it off to carry on. You have not been charged.')
  if (!check.ok) throw new FounderCodeRefused(`${check.reason} Take it off to carry on. You have not been charged.`)
  return { code: check.code.code, held: false }
}

async function claimCostCode(cost: CostCode): Promise<{ code: string; token: string | null }> {
  if (cost.held) return { code: cost.code, token: null }
  const claim = await claimFounderCodeForCheckout(cost.code, { channel: 'subscription' })
  if (!claim?.ok) throw new FounderCodeRefused(`${claim?.reason ?? 'That code has stopped working.'} Take it off to carry on. You have not been charged.`)
  return { code: claim.code.code, token: claim.token }
}

/**
 * The bonus for a subscription's first box, or a `BonusUnavailable` saying
 * why not. Judged on the plan's products at their shop prices (the minimum is
 * "before any discount"), against the same rules as a one-off.
 */
async function resolveSubscriptionBonus(
  userId: string,
  email: string | null,
  payload: CheckoutPayload,
  answers: QuizAnswers | undefined,
  code: { code: string; pct: number } | null,
): Promise<SubscriptionBonus | null> {
  const [{ getResolvedCatalogue }, { getOfferSettings }, { resolveCheckoutBonus }, { bonusAtCheckout }, { variantForLine }] = await Promise.all([
    import('@/lib/catalogue/resolve'),
    import('@/lib/offer/store'),
    import('@/lib/offer/checkout-bonus'),
    import('@/lib/offer/public'),
    import('@/lib/catalogue/line-variant'),
  ])
  const { products } = await getResolvedCatalogue()
  const lines = payload.subscription.lines.flatMap((line) => {
    const found = variantForLine(line, products)
    return found ? [{ product: found.product, price: found.variant.price, cost: found.variant.cost ?? found.product.cost ?? null, quantity: Math.max(1, line.quantity) }] : []
  })
  const config = getPricingConfig()
  const saving = code && code.pct > 0
    ? Math.max(0, (claimIntroDiscount(payload.subscription, config, 0).firstMonth ?? 0) - (claimIntroDiscount(payload.subscription, config, code.pct).firstMonth ?? 0))
    : 0
  const resolved = await resolveCheckoutBonus({
    claim: payload.bonus,
    settings: await getOfferSettings(),
    catalogue: products,
    lines,
    constraints: safetyConstraintsFrom(answers),
    isStack: true,
    code: code && saving > 0 ? { kind: 'partner', code: code.code, saving } : { kind: 'none' },
    customer: { userId, email: email || payload.subscription.customerEmail || null },
    atCheckout: bonusAtCheckout(),
    config,
  })
  if (!resolved.ok) throw new BonusUnavailable(resolved.message, resolved.reason)
  return {
    productId: resolved.product.id,
    variantId: resolved.variant.id,
    sku: resolved.line.sku,
    title: resolved.line.title,
    variantTitle: resolved.line.variantTitle ?? null,
    worth: resolved.record.worth,
    supplierCost: resolved.line.supplierCost ?? null,
    weightGrams: resolved.line.weightGrams ?? null,
    level: resolved.record.level,
    codeNotApplied: resolved.record.codeNotApplied ?? null,
  }
}

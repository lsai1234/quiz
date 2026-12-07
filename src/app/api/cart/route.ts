import { attributionMetadata, sanitiseAttribution } from '@/lib/attribution'
import { getOrder } from '@/lib/orders/repo'
import { normaliseGuideSeed } from '@/lib/guide/build'
import { NextResponse } from 'next/server'
import { runAfterResponse } from '@/lib/after-response'
import { getPaymentSource } from '@/lib/payments'
import { checkLiveStock } from '@/lib/supplier/stock-check'
import { rememberLiveStock } from '@/lib/supplier/sync'
import { getResolvedCatalogue } from '@/lib/catalogue/resolve'
import { getHubUser } from '@/lib/auth/session'
import { describeBox, priceBoxOrder, publicBox, quoteBox, type BoxQuote } from '@/lib/deals/box'
import { getSubscription } from '@/lib/db/hub-data'
import { createOrderFromCheckout, newOrderId, normaliseShippingAddress } from '@/lib/orders/service'
import { syncPortalRuntime } from '@/lib/portal/store'
import { formatGBP, getPricingConfig, priceOneOffLines, unitCostOf } from '@/lib/stack-blueprint/pricing'
import { redeemPartnerCode, recordCodeUse } from '@/lib/partners/redeem'
import { resolveCheckoutCode } from '@/lib/partners/referral'
import {
  claimFounderCodeForCheckout,
  markFounderCodeUsed,
  releaseFounderCode,
} from '@/lib/founder-codes/redeem'
import { founderDeliveryOptions, priceAtFounderTerms } from '@/lib/founder-codes/codes'
import {
  claimStarterForCheckout,
  markStarterUsed,
  releaseStarter,
  starterForSession,
} from '@/lib/partner-starter/redeem'
import { priceStarterOrder, starterDeliveryOptions } from '@/lib/partner-starter/rules'
import { basketGrams, deliveryOptions } from '@/lib/pricing/delivery'
import {
  describeDeal,
  offerDeliveryOptions,
  offerProductFor,
  priceOfferOrder,
  publicQuote,
  quoteOffer,
  type OfferQuote,
} from '@/lib/last-chance/economics'
import type { CatalogueProduct, CatalogueVariant } from '@/lib/catalogue/types'
import type { SupplierAddress } from '@/lib/supplier/types'
import type { LastChanceSnapshot, MemberDealSnapshot, OrderChannel, OrderLine } from '@/lib/orders/types'
import { supplierIdFor } from '@/lib/catalogue/master'
import { isAccessory } from '@/lib/catalogue/accessory'
import { claimsFor } from '@/lib/consult/claims'
import { INGREDIENTS, type Ingredient } from '@/lib/consult/circuit'
import { healthConsentIsCurrent, healthDataDocument } from '@/lib/legal/health-data'
import { recordConsent, requestMetadata } from '@/lib/legal/consent'
import type { SafetyConstraints } from '@/lib/recharge/types'
import { getOfferSettings } from '@/lib/offer/store'
import { heroStillApproved, refusalMessage } from '@/lib/offer/server-check'
import { resolveCheckoutBonus, type ResolvedBonus } from '@/lib/offer/checkout-bonus'
import { bonusAtCheckout } from '@/lib/offer/public'
import type { HealthDataConsent } from '@/lib/types'

/**
 * POST /api/cart
 *
 * Body: { lines: CheckoutLineItem[] }  (shop basket or quiz one-off stack)
 * Returns: { checkoutUrl, mock?, orderId? } | { error }
 *
 * Prices every line server-side from the catalogue (the client's numbers are
 * never trusted) and raises an order. In Stripe mode it pre-creates a pending
 * order and returns a hosted Checkout URL (the webhook marks it paid); in mock
 * mode it records the order as paid immediately and returns the `#mock-checkout`
 * placeholder so the existing success UI is unchanged. Guest checkout is allowed
 * — a signed-in hub user is attached when present.
 */
interface IncomingLine {
  variantId?: string
  quantity?: number
  attributes?: { key: string; value: string }[]
}

function channelFrom(lines: IncomingLine[]): OrderChannel {
  const source = lines[0]?.attributes?.find((a) => a.key === 'source')?.value ?? ''
  return source.includes('quiz') ? 'quiz' : 'shop'
}

const round = (n: number) => Math.round(n * 100) / 100

function originFrom(req: Request): string {
  return process.env.APP_URL || req.headers.get('origin') || new URL(req.url).origin
}

/** What a basket line is called, the way the customer saw it. */
function lineTitle(m: { product: CatalogueProduct; variant: CatalogueVariant }): string {
  const variant = m.variant.flavour || m.variant.size
  return variant ? `${m.product.title} (${variant})` : m.product.title
}

interface UnavailableLine {
  variantId: string
  sku: string | null
  title: string
  /** What PowerBody hold, when they said. */
  stock: number | null
}

/**
 * The basket lines that cannot be sold right now: sold out in the catalogue, or
 * short at PowerBody when asked live.
 */
async function unavailableLines(
  matched: { product: CatalogueProduct; variant: CatalogueVariant; quantity: number }[],
): Promise<UnavailableLine[]> {
  const out: UnavailableLine[] = []
  for (const m of matched) {
    if (!m.variant.available) {
      out.push({ variantId: m.variant.id, sku: m.variant.sku ?? null, title: lineTitle(m), stock: m.variant.inventory ?? 0 })
    }
  }

  const live = await checkLiveStock(
    matched
      .filter((m) => m.variant.available && m.variant.sku)
      .map((m) => ({
        sku: m.variant.sku!,
        quantity: m.quantity,
        title: lineTitle(m),
        supplierProductId: supplierIdFor(m.product, m.variant.sku),
      })),
    { deadlineMs: checkoutStockDeadlineMs() },
  ).catch(() => null)
  if (!live) return out

  // Keep what PowerBody said, after the response: the shop stops offering
  // what just sold out without this customer waiting on the write.
  if (live.live.length > 0) await runAfterResponse('cart stock', () => rememberLiveStock(live.live))

  for (const shortfall of live.shortfalls) {
    const m = matched.find((x) => x.variant.sku === shortfall.sku)
    if (!m) continue
    out.push({ variantId: m.variant.id, sku: shortfall.sku, title: lineTitle(m), stock: shortfall.stock })
  }
  return out
}

function checkoutStockDeadlineMs(): number {
  const raw = Number.parseInt(process.env.CHECKOUT_STOCK_DEADLINE_MS ?? '', 10)
  return Number.isFinite(raw) && raw > 0 ? raw : 5_000
}

/** The sentence, written for the screen the customer is looking at. */
function soldOutMessage(lines: UnavailableLine[], channel: OrderChannel): string {
  const fix = channel === 'quiz' ? 'Swap it in your stack' : 'Take it out of your basket'
  const short = lines.find((l) => (l.stock ?? 0) > 0)
  if (lines.length === 1) {
    return short
      ? `Sorry — there are only ${short.stock} of ${short.title} left. Lower the quantity and try again.`
      : `Sorry — ${lines[0].title} has just sold out. ${fix} and try again — you have not been charged.`
  }
  const names = lines.map((l) => l.title).join(', ')
  return `Sorry — some of this has just sold out: ${names}. ${channel === 'quiz' ? 'Swap them in your stack' : 'Take them out of your basket'} and try again — you have not been charged.`
}

/**
 * The Amp Consult's exclusions for a one-off order, as the browser sent them —
 * kept only with a current health-data consent (the circuit check's), and only
 * as known ingredient families. Anything else is dropped rather than refused:
 * an order without the snapshot is a quiz or shop order, which the order page
 * already handles by keeping whatever the original product promised.
 */
function orderSafetyFrom(raw: unknown): { safetyConstraints?: SafetyConstraints; healthDataConsent?: HealthDataConsent } {
  const value = (raw && typeof raw === 'object' ? raw : {}) as { excluded?: unknown; healthDataConsent?: unknown }
  const consent = value.healthDataConsent as HealthDataConsent | null | undefined
  if (!healthConsentIsCurrent(consent)) return {}
  const excluded = Array.isArray(value.excluded)
    ? [...new Set(value.excluded.filter((i): i is Ingredient => INGREDIENTS.includes(i as Ingredient)))].sort()
    : []
  if (excluded.length === 0) return {}
  return {
    safetyConstraints: { dietaryTags: [], noStimulants: false, safetyFlags: [], excludedIngredients: excluded },
    healthDataConsent: { accepted: true, version: consent!.version, at: typeof consent!.at === 'string' ? consent!.at : new Date().toISOString() },
  }
}

/**
 * The person's exclusions for the bonus check: what their answers rule out, as
 * the browser derived it (`safetyConstraintsFrom`) — only ever able to make the
 * check stricter, since a bonus refused is a gift not given — plus the
 * consult's exclusions, which are only kept with consent (`orderSafetyFrom`).
 * Used for this check and not stored.
 */
function bonusConstraintsFrom(raw: unknown, consult: SafetyConstraints | undefined): SafetyConstraints {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<SafetyConstraints>
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 20) : [])
  return {
    dietaryTags: list(r.dietaryTags) as SafetyConstraints['dietaryTags'],
    noStimulants: r.noStimulants === true,
    safetyFlags: list(r.safetyFlags) as SafetyConstraints['safetyFlags'],
    excludedIngredients: consult?.excludedIngredients ?? [],
  }
}

export async function POST(req: Request) {
  let body: {
    lines?: unknown
    partnerCode?: unknown
    claimStarter?: unknown
    shippingAddress?: unknown
    lastChance?: unknown
    memberDeal?: unknown
    safety?: unknown
    bonus?: unknown
    constraints?: unknown
    guide?: unknown
    attribution?: unknown
  }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    return NextResponse.json({ error: 'lines must be a non-empty array' }, { status: 400 })
  }
  const lines = body.lines as IncomingLine[]
  for (const line of lines) {
    if (!line.variantId || typeof line.quantity !== 'number' || line.quantity <= 0) {
      return NextResponse.json({ error: 'Each line must have variantId and a positive quantity' }, { status: 400 })
    }
  }

  await syncPortalRuntime()
  const { products } = await getResolvedCatalogue()

  // Resolve each variantId to a catalogue variant (by internal id, or the
  // catalogue variant id) so the price is authoritative.
  const byMerchId = new Map<string, { product: CatalogueProduct; variant: CatalogueVariant }>()
  for (const product of products) {
    for (const variant of product.variants) {
      byMerchId.set(variant.id, { product, variant })
    }
  }

  // Resolve every line to its catalogue price + cost first, then price the whole
  // order in ONE pass — the bundle tier depends on the order total, so a line
  // cannot be priced in isolation.
  const matched: { product: CatalogueProduct; variant: CatalogueVariant; quantity: number }[] = []
  for (const line of lines) {
    const match = byMerchId.get(line.variantId!)
    if (!match) continue // stale/unknown line — drop it
    matched.push({ ...match, quantity: line.quantity! })
  }

  const pricedLines = matched.map((m) => ({
    price: m.variant.price,
    cost: unitCostOf(m.product, m.variant.price),
    quantity: m.quantity,
  }))

  // Nothing in the basket resolved to a live product. Checked HERE, before any
  // code is claimed, so a stale basket can never spend a single-use code on an
  // order that was never going to exist.
  if (matched.length === 0) {
    return NextResponse.json({ error: 'None of the basket lines could be matched to a product.' }, { status: 400 })
  }

  /**
   * Stock, checked HERE — before a code is claimed and before Stripe is asked
   * for anything.
   *
   * The screens grey out a sold-out variant, but only from the catalogue's own
   * flag, which is as old as the last nightly sync and was never refreshed at
   * all for products past the end of PowerBody's feed. So the server asks
   * PowerBody directly about exactly what is in this basket. An order taken for
   * something that has sold out is a refund and an apology later; a sentence
   * now is neither. See `lib/supplier/stock-check`.
   *
   * Fails OPEN: if PowerBody are slow, the catalogue's word stands and the sale
   * goes ahead. A rare miss is caught before sending, on the order page.
   */
  const unavailable = await unavailableLines(matched)
  if (unavailable.length > 0) {
    return NextResponse.json(
      { error: soldOutMessage(unavailable, channelFrom(lines)), unavailable },
      { status: 409 },
    )
  }

  const user = await getHubUser().catch(() => null)
  // Test views (Settings → Test views): a sample member, or a browser with one open, can't pay.
  const { testCheckoutRefusal } = await import('@/lib/samples/registry')
  const testRefusal = await testCheckoutRefusal(user ? { userId: user.id, email: user.email } : null)
  if (testRefusal) return NextResponse.json({ error: testRefusal, code: 'test-view' }, { status: 403 })
  const safety = orderSafetyFrom(body.safety)
  // The stack guide's seed (their day, goals, first name), checked; the guide
  // itself is made when the order is paid (`lib/guide/issue`).
  const guideSeed = normaliseGuideSeed(body.guide)
  // Which ad, which way in, which goal: checked here, saved on the order and
  // passed to Stripe (`lib/attribution`). Never decides a price.
  const attribution = sanitiseAttribution(body.attribution)
  // A signed-in buyer's circuit-check consent gets its own record, the same
  // `health-data` row a subscription writes (finalize.ts). A guest has no
  // account to hang one on; their order keeps the consent next to the
  // exclusions it covers (`Order.healthDataConsent`).
  if (user && safety.healthDataConsent) {
    try {
      await recordConsent({
        userId: user.id,
        context: 'health-data',
        documents: [healthDataDocument()],
        acceptedAt: safety.healthDataConsent.at,
        ...requestMetadata(req),
      })
    } catch (err) {
      console.error('[/api/cart] health-data consent record failed:', err)
    }
  }

  /**
   * Re-validate the partner code HERE, against the undiscounted subtotal.
   *
   * `/api/partner-code` already checked it while they were typing, but that was
   * advisory: between then and now the code can be paused, capped out or its
   * partner suspended, and the browser is free to send whatever it likes. A bad
   * code is not a failed checkout — it silently bills full price would be worse,
   * so the response says so and the basket can show it.
   */
  const undiscountedSubtotal = pricedLines.reduce((s, l) => s + l.price * Math.max(1, l.quantity), 0)
  const typedCode = typeof body.partnerCode === 'string' ? body.partnerCode : null
  // What they typed, or failing that the code their link left in a cookie. The
  // server does this so no journey can lose a referral by not having rendered
  // the code box — "Buy now" goes straight to Stripe without one.
  /*
    The last-chance offer is sold without codes, typed or referred. Its deal is
    already the best the order can take at a profit (`quoteOffer`), so a code
    could only replace it with a discount the floor never checked — and a
    referral would add a partner's commission (up to 15% of the goods) the floor
    did not count either. The partner keeps the credit for the stack they
    referred somebody to; this is a separate, smaller sale.
  */
  const wantsOffer = body.lastChance != null || body.memberDeal != null
  const code = wantsOffer ? null : await resolveCheckoutCode(typedCode)
  // The channel decides eligibility as well as reporting: codes work on stacks
  // and bundles, not on single products off the shop shelf (`worksOn`). Read
  // from the line attributes, which the client sends — but a client claiming to
  // be the quiz can only reach a stack it also has to pay for at these prices,
  // so the worst it buys is the discount it could have had by using the quiz.
  const channel = channelFrom(lines)

  /**
   * Founder codes, before anything else, and only from what was TYPED.
   *
   * Never from the referral cookie. A partner's code arrives on a link and is
   * banked for thirty days on purpose; a founder code is an internal instrument
   * that can make an order cost nothing, and a cookie that could do that
   * silently — weeks later, on somebody else's basket — is not a thing worth
   * building. `resolveCheckoutCode` is for the partner path alone.
   *
   * The claim happens HERE rather than after the order is raised, and it is the
   * single-use lock: two tabs racing the same 100%-off code both reach this
   * line and exactly one of them gets a token. Everything after this point
   * either spends it (`markFounderCodeUsed`) or gives it back
   * (`releaseFounderCode`).
   */
  /**
   * A partner claiming their starter stack, before everything.
   *
   * ── There is no code here, and that is the design ─────────────────────────
   * The request carries an INTENT (`claimStarter`) and no identifier at all.
   * Who is claiming comes from the partner session cookie, which was set when
   * they signed their agreement and which a browser cannot forge. So the worst
   * a tampered request can do is claim the starter belonging to the person
   * already signed in — which is to say, ask for the thing we are giving them.
   *
   * It is tried first because it is the most specific instrument: checked
   * against a named partner, a signed agreement, a channel and a value cap, and
   * anything it refuses is refused with a reason that names the fix.
   */
  /**
   * Is there really a claim here?
   *
   * Asked BEFORE the address is demanded, and that order is the whole point.
   * The first version required an address the moment the request SAID it was a
   * claim — so an ordinary shopper carrying a stale flag, or a partner whose
   * session had lapsed, was refused for a delivery address they were never
   * asked for and had no form to give. A dead end, on a checkout that should
   * simply have charged them.
   *
   * `starterForSession` is advisory: it resolves who is asking from their
   * session cookie and takes nothing. Only once it says yes is an address
   * required, and only then is the claim actually taken.
   */
  const available = body.claimStarter === true && !wantsOffer ? await starterForSession({ channel }) : null
  if (available && !available.ok) {
    return NextResponse.json({ error: available.reason, codeRejected: true }, { status: 400 })
  }

  /**
   * Where a free stack is going — required once, and only for a real claim.
   *
   * ── Why it is required at all ─────────────────────────────────────────────
   * Every other journey collects the address at Stripe. A £0.00 order never
   * reaches Stripe, so nothing asks — and the first version of this shipped
   * that way: every claimed order was raised with `shippingAddress: null` and
   * `email: null`, which the fulfilment queue holds as unshippable
   * (`isBlocked`). The box had nowhere to go and the only way to send it was to
   * chase the partner by hand.
   *
   * ── Why the same function the hub uses ────────────────────────────────────
   * `normaliseShippingAddress` is what a founder's typed address goes through.
   * An address good enough for one entry point and not the other is an order
   * that looks fine until the day somebody tries to send it. It also enforces
   * the two rules that are easy to miss and expensive to discover: PowerBody
   * ship within the UK only, and a courier needs a phone or an email to send a
   * verification code to.
   */
  let starterAddress: SupplierAddress | null = null
  if (available?.ok) {
    try {
      starterAddress = normaliseShippingAddress((body.shippingAddress ?? {}) as SupplierAddress)
    } catch (err) {
      // The message names the missing field, so it is the one to show.
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'That delivery address will not work.' },
        { status: 400 },
      )
    }
  }

  const starterClaim = available?.ok
    ? await claimStarterForCheckout({
        channel,
        // The list value, not what is being charged — which is zero by
        // construction and therefore inside every ceiling ever set.
        goodsListSubtotal: undiscountedSubtotal,
        format: formatGBP,
      })
    : null
  if (starterClaim && !starterClaim.ok) {
    return NextResponse.json({ error: starterClaim.reason, codeRejected: true }, { status: 400 })
  }
  const starter = starterClaim?.ok ? starterClaim : null

  const founderClaim = starter || wantsOffer ? null : await claimFounderCodeForCheckout(typedCode, { channel })
  if (founderClaim && !founderClaim.ok) {
    return NextResponse.json({ error: founderClaim.reason, codeRejected: true }, { status: 400 })
  }
  const founder = founderClaim?.ok ? founderClaim : null

  /**
   * Give the code back when the order it was claimed for never gets raised.
   *
   * The claim is taken before the order exists, which is what makes it a lock;
   * the cost of that is every failure after it has to hand the code back or a
   * database hiccup burns a code nobody managed to spend.
   */
  const releaseClaim = async () => {
    if (founder) await releaseFounderCode(founder.code.code, founder.token)
    if (starter) await releaseStarter(starter.starter.code, starter.token)
  }

  /*
    Where a founder-code order goes, when the buyer typed it in.

    A free order never reaches Stripe, which is where everybody else gives an
    address — so after the quiz the page asks for one, as it does for a
    starter. Optional here because the shop's basket does not ask: a founder
    buying for themselves adds it in the hub. When it IS given it goes through
    the same check as every other typed address, for the reasons above.
  */
  let founderAddress: SupplierAddress | null = null
  if (founder && body.shippingAddress) {
    try {
      founderAddress = normaliseShippingAddress(body.shippingAddress as SupplierAddress)
    } catch (err) {
      await releaseClaim()
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'That delivery address will not work.' },
        { status: 400 },
      )
    }
  }

  /*
    A starter suppresses the partner path entirely, and that is a term of the
    programme rather than a shortcut: a partner's own purchases earn them no
    commission. Running the redemption anyway would attribute this order to the
    very person being given it and accrue 15% of a £0.00 net — a ledger row that
    is either meaningless or, once the net basis moves, wrong.
  */
  const redemption = founder || starter
    ? null
    : code
    ? await redeemPartnerCode(code, {
        subtotal: undiscountedSubtotal,
        email: user?.email ?? null,
        channel,
        /*
          A code the customer TYPED is a request for money off and is answered
          as one. A code that only exists because they followed a partner's
          link is attribution, and on a channel that cannot discount it now
          credits the partner rather than being dropped on the floor.

          That gap was a live leak: a referred customer who bought off the shop
          shelf earned their partner nothing, because a refused redemption
          stored no code on the order.
        */
        source: typedCode ? 'typed' : 'referral',
      })
    : null
  // A code somebody TYPED and got wrong is worth stopping for — that basket is
  // still on screen and can be fixed. A stale cookie they never typed is not:
  // failing the checkout over it would punish someone for a link they clicked
  // weeks ago, so it just attributes nothing.
  if (redemption && !redemption.ok && typedCode) {
    return NextResponse.json({ error: redemption.reason, codeRejected: true }, { status: 400 })
  }
  let partnerPct = redemption?.ok ? redemption.discountPct : 0

  /**
   * The discount, applied server-side, from the same function the storefront
   * displays (`priceOneOffLines`).
   *
   * This used to bill `variant.price` — the raw list price — so the quiz showed
   * a tier-discounted total and Stripe charged the undiscounted one, and the
   * shop never applied the configured tiers at all. Both the number on screen
   * and the number on the card now come from here.
   */
  const config = getPricingConfig()

  /**
   * The last-chance offer — one product, on a deal the SERVER works out.
   *
   * The browser says which variant it is buying and the price and delivery it
   * was shown; it never says what to charge. `quoteOffer` runs again here on
   * the catalogue's own price and cost, so a tampered request can at most ask
   * for the deal that already exists. It is a deal for one product bought on
   * its own, so any other basket shape is refused rather than discounted.
   *
   * Priced on its own (`priceOfferOrder`): no code, no stack deal, and its
   * own delivery (`offerDeliveryOptions`) — free or reduced on the mainland,
   * the Highlands surcharge still on top up there.
   */
  let lastChance: { quote: OfferQuote; note: string; snapshot: LastChanceSnapshot } | null = null
  if (body.lastChance != null) {
    const want = (typeof body.lastChance === 'object' ? body.lastChance : {}) as {
      variantId?: unknown
      expectedPrice?: unknown
      expectedDelivery?: unknown
      /** The page sold it as the hero ("Not the obvious pick"). */
      hero?: unknown
    }
    const only = matched.length === 1 && matched[0].quantity === 1 ? matched[0] : null
    // The same products the card would ever offer: nothing that cannot be
    // bought on its own (a subscription-only refill) or is not a supplement
    // (an accessory). The card filters these out; a hand-made request must
    // not get round it.
    const eligible = only && !only.product.isSubscriptionOnly && !isAccessory(only.product)
    if (!only || !eligible || only.variant.id !== want.variantId || founder || starter) {
      await releaseClaim()
      return NextResponse.json({ error: 'That offer is for one product on its own.' }, { status: 400 })
    }
    // Sold as the hero, it must still be one: approved, every check done, and
    // the switch on. Withdrawn while the page was open, it is said now.
    if (want.hero === true && !heroStillApproved(only.product.id, await getOfferSettings(), products)) {
      return NextResponse.json(
        { error: `${only.product.title} isn’t our pick on its own any more. Nothing has been charged.`, offerChanged: true, heroChanged: true },
        { status: 409 },
      )
    }
    const quote = quoteOffer(offerProductFor(only.product, only.variant), config)
    if (!quote.viable) {
      // The quote goes back too — not viable — so the card can stand down
      // rather than keep showing a deal the shop will no longer sell.
      return NextResponse.json(
        { error: 'This deal isn’t available any more.', offerChanged: true, quote: publicQuote(quote) },
        { status: 409 },
      )
    }
    // Shown one price and about to be charged a higher one — for the product
    // or for its delivery: stop and say so. Lower is only ever good news and
    // goes ahead. A request that never said what delivery it was shown is held
    // to what delivery would have been without the deal, so leaving the field
    // out can never loosen the check.
    const shownDelivery =
      typeof want.expectedDelivery === 'number' ? want.expectedDelivery : quote.standardDelivery
    const pricier = typeof want.expectedPrice === 'number' && quote.offerPrice > want.expectedPrice + 0.009
    const postage = quote.deliveryCharge > shownDelivery + 0.009
    if (pricier || postage) {
      return NextResponse.json(
        {
          error: `This deal has changed: it’s now ${formatGBP(quote.total)} delivered.`,
          offerChanged: true,
          quote: publicQuote(quote),
        },
        { status: 409 },
      )
    }
    // The register claim the card showed, kept with the order (OC-C-006) — but
    // only an id this product's kind actually carries, never free text.
    const shownClaim = lines[0]?.attributes?.find((a) => a.key === 'claim')?.value ?? null
    const claimId = shownClaim && claimsFor(only.product.swapGroup).includes(shownClaim) ? shownClaim : null
    lastChance = {
      quote,
      note:
        `last-chance offer: ${describeDeal(quote)} on ${only.product.title} (list ${formatGBP(quote.listPrice)}, ${formatGBP(quote.total)} delivered)` +
        (claimId ? `; claim shown: ${claimId}` : ''),
      snapshot: {
        claimId,
        listPrice: quote.listPrice,
        offerPrice: quote.offerPrice,
        discountPct: quote.discountPct,
        standardDelivery: quote.standardDelivery,
        deliveryCharge: quote.deliveryCharge,
        deliveryDeal: quote.deliveryDeal,
      },
    }
  }

  /**
   * A member's deal, or a top-up box of them, from their hub (`lib/deals`).
   *
   * Members only: the signed-in account's own deals, worked out again here
   * from their orders, so a request can only ask for a deal that is theirs and
   * open (or, in a box with an open one, due within 30 days). One each, no
   * codes, no gift, and priced by the server (`quoteBox`): each product at its
   * member price, delivery free over the founders' threshold, and the whole
   * box checked against the margin floor. Shown one price and about to charge
   * more: stop and say so. A deal in a checkout is held for half an hour, so
   * one deal can't be spent twice at once; once the order is paid, the
   * product's next deal follows the new pack.
   */
  let memberDeal: { box: BoxQuote; note: string; snapshot: MemberDealSnapshot; claims: { productId: string; boughtOn: string }[] } | null = null
  if (body.memberDeal != null) {
    const want = (typeof body.memberDeal === 'object' ? body.memberDeal : {}) as { expectedTotal?: unknown }
    if (!user) return NextResponse.json({ error: 'Sign in to use your member prices.' }, { status: 401 })
    if (body.lastChance != null || founder || starter || body.bonus != null) {
      await releaseClaim()
      return NextResponse.json({ error: 'Member prices are bought on their own.' }, { status: 400 })
    }
    const ids = new Set(matched.map((m) => m.product.id))
    if (matched.some((m) => m.quantity !== 1) || ids.size !== matched.length) {
      return NextResponse.json({ error: 'One of each product, please.' }, { status: 400 })
    }
    const { dealsFor } = await import('@/lib/deals/server')
    const state = await dealsFor(user)
    const picked = matched.map((m) => ({ m, deal: state.deals.find((d) => d.variantId === m.variant.id) }))
    if (!state.enabled || picked.some((p) => !p.deal || !p.deal.boxable) || !picked.some((p) => p.deal!.state === 'open')) {
      return NextResponse.json({ error: 'That member price isn’t open any more.', offerChanged: true }, { status: 409 })
    }
    const { kvGet } = await import('@/lib/db/kv')
    for (const p of picked) {
      const held = await kvGet<{ boughtOn: string; at: string }>(`deal-claim:${user.id}:${p.m.product.id}`)
      if (held && held.boughtOn === p.deal!.boughtOn && Date.now() - Date.parse(held.at) < 30 * 60_000) {
        return NextResponse.json({ error: `Your ${p.deal!.short} price is already in a checkout. Finish that one, or try again in half an hour.` }, { status: 409 })
      }
    }
    const offerSettings = await getOfferSettings()
    const box = quoteBox(matched.map((m) => ({ product: m.product, variant: m.variant })), offerSettings.memberDeals, config)
    if (!box.viable) {
      return NextResponse.json({ error: 'That box isn’t available at a member price any more.', offerChanged: true, box: publicBox(box) }, { status: 409 })
    }
    if (typeof want.expectedTotal === 'number' && box.total > want.expectedTotal + 0.009) {
      return NextResponse.json({ error: `Your box has changed: it’s now ${formatGBP(box.total)} delivered.`, offerChanged: true, box: publicBox(box) }, { status: 409 })
    }
    memberDeal = {
      box,
      note: describeBox(box),
      snapshot: {
        lines: box.lines.map((l, i) => ({ productId: l.productId, listPrice: l.listPrice, offerPrice: l.offerPrice, discountPct: l.discountPct, boughtOn: picked[i].deal!.boughtOn })),
        standardDelivery: box.standardDelivery,
        deliveryCharge: box.deliveryCharge,
        delivery: box.delivery,
        normalTotal: box.normalTotal,
        total: box.total,
      },
      claims: picked.map((p) => ({ productId: p.m.product.id, boughtOn: p.deal!.boughtOn })),
    }
  }

  /** Hold a member's deals while their checkout is open (see above). */
  const holdDealClaims = async () => {
    if (!memberDeal || !user) return
    const { kvSet } = await import('@/lib/db/kv')
    const at = new Date().toISOString()
    for (const c of memberDeal.claims) await kvSet(`deal-claim:${user.id}:${c.productId}`, { boughtOn: c.boughtOn, at })
  }

  /**
   * The free bonus, re-checked before any money moves (plan Phase 3, 5).
   *
   * The page chose it; the hub's settings and the catalogue as they are now
   * decide whether it still comes with this order — switched on, still in the
   * pool, on a stack depth that qualifies, in stock, not already in the
   * basket, suitable for them, over the minimum and leaving the order above the
   * margin floor. Anything that has changed is said here, with nothing charged.
   * Until the checkout can put it on the order and the parcel
   * (`bonusAtCheckout`, docs/offer-phase4-proposals.md) every claim is refused
   * here, so no order is ever taken that promises a gift it doesn't carry.
   */
  let bonus: Extract<ResolvedBonus, { ok: true }> | null = null
  if (body.bonus != null) {
    const offer = await getOfferSettings()
    const resolved = await resolveCheckoutBonus({
      claim: body.bonus,
      settings: offer,
      catalogue: products,
      lines: matched.map((m) => ({ product: m.product, price: m.variant.price, cost: unitCostOf(m.product, m.variant.price), quantity: m.quantity })),
      constraints: bonusConstraintsFrom(body.constraints, safety.safetyConstraints),
      isStack: channel === 'quiz' && !lastChance && !memberDeal,
      code:
        founder || starter
          ? { kind: 'set-price' }
          : redemption?.ok && partnerPct > 0
          ? {
              kind: 'partner',
              code: redemption.code.code,
              // What the code takes off this order, priced the way it would be billed.
              saving: round(priceOneOffLines(pricedLines, getPricingConfig(), 0).total - priceOneOffLines(pricedLines, getPricingConfig(), partnerPct).total),
            }
          : { kind: 'none' },
      customer: { userId: user?.id ?? null, email: user?.email ?? null },
      atCheckout: bonusAtCheckout(),
      config,
    })
    // The gift is a real parcel item, so PowerBody are asked about it too.
    const soldOut = resolved.ok ? await unavailableLines([{ product: resolved.product, variant: resolved.variant, quantity: 1 }]) : []
    if (!resolved.ok || soldOut.length > 0) {
      await releaseClaim()
      const refusal = resolved.ok
        ? { reason: 'stock' as const, message: refusalMessage(resolved.product.shortName || resolved.product.title, 'stock') }
        : resolved
      return NextResponse.json({ error: refusal.message, bonusChanged: true, bonus: null, reason: refusal.reason }, { status: 409 })
    }
    bonus = resolved
    // The gift was worth more than the partner's code: no discount, and the
    // partner keeps the referral (attribution only).
    if (bonus.dropCodeDiscount) partnerPct = 0
  }

  /**
   * A founder code REPLACES this pricing rather than discounting it.
   *
   * `priceOneOffLines` floors every line at the margin floor, which is exactly
   * right for a partner's 25% and exactly wrong here: these codes SET a price
   * rather than discount one, and the floor would clamp it — a free order can
   * never reach zero through it (that is what stops a partner's 100% doing the
   * same), and a cost price would be dragged up wherever the floor sits above
   * it. `priceAtFounderTerms` returns the same shape, so everything downstream
   * bills from one object either way.
   */
  const priced = starter
    ? priceStarterOrder(pricedLines, config)
    : founder
    ? priceAtFounderTerms(founder.kind, pricedLines, config)
    : lastChance
    ? priceOfferOrder(lastChance.quote)
    : memberDeal
    ? priceBoxOrder(memberDeal.box)
    : priceOneOffLines(pricedLines, config, partnerPct)

  const orderLines: OrderLine[] = matched.map((m, i) => ({
    sku: m.variant.sku ?? null,
    productId: m.product.id,
    title: m.product.title,
    variantTitle: m.variant.flavour || m.variant.size || null,
    quantity: m.quantity,
    unitPrice: priced.lines[i].discountedUnitPrice,
    // The variant's own cost where it has one — what the offer was quoted on,
    // and what PowerBody actually charge for that size.
    supplierCost: m.variant.cost ?? m.product.cost ?? null,
  }))
  // The free bonus rides as its own £0.00 line: in the parcel, on the receipt,
  // in Stripe, never in the price.
  if (bonus) orderLines.push(bonus.line)

  // The minimum order, enforced SERVER-SIDE.
  //
  // PowerBody charge us per parcel whatever is in it, so below this there is no
  // basket we can send without losing money — and a one-off has no renewal
  // behind it to make it back. The basket UI blocks it too, but a UI check is a
  // courtesy; this is the one that counts.
  //
  // Every founder code waives it, including the two that are not about the
  // minimum at all: the minimum exists because a small order loses money, and
  // each of these codes IS a decision to spend that money. A free code that
  // still demanded £15 of basket would refuse the £0.00 order it had just
  // built.
  // A starter waives it for the same reason every founder code does, plus one
  // of its own: the order it builds is £0.00 by construction, so a minimum
  // stated in pounds would refuse every single one of them.
  if (!founder && !starter && config.minOrderValue > 0 && priced.subtotal < config.minOrderValue) {
    return NextResponse.json(
      {
        error: `Orders start at ${formatGBP(config.minOrderValue)} — add ${formatGBP(
          Math.round((config.minOrderValue - priced.subtotal) * 100) / 100,
        )} more to check out.`,
        minimumOrderValue: config.minOrderValue,
        subtotal: priced.subtotal,
      },
      { status: 400 },
    )
  }

  // A signed-in member who already has a Stripe customer (from subscribing)
  // should buy one-offs against the SAME customer, so their orders, cards and
  // receipts live in one place rather than a new record per purchase. Guests
  // have none, and Stripe creates one for them.
  const stripeCustomerId = user ? (await getSubscription(user.id))?.stripeCustomerId ?? null : null

  /**
   * Delivery, charged rather than quietly absorbed.
   *
   * The basket has been telling people "spend £X more for free delivery" since
   * it was built, while no checkout path ever added a shipping line — so every
   * order shipped free and the margin model, which assumes postage is collected
   * below the free line, was overstating every sub-threshold order by the whole
   * parcel. `deliveryOptions` bands it on the retail total, the same number the
   * basket shows.
   *
   * A founder code moves this too, and for `cost` it moves it UPWARDS: the
   * parcel is charged at what PowerBody charge US to send it rather than at our
   * customer rate, which is often free. Selling the goods at cost and shipping
   * them on our own promotional postage would put the loss back in one line
   * below where it was just taken out.
   *
   * Banded on the SUBTOTAL — what the basket is worth before its discount —
   * because that is what every screen promises: the receipt, the basket and
   * the bundle pages all say free delivery qualifies "on what the basket is
   * worth" (`qualifiesForFreeDelivery`), so a basket cannot lose the perk by
   * earning a discount. Banding on the discounted total had a £103.96 stack
   * shown "Free delivery" at £95.64 and then charged £2.95 by Stripe.
   */
  const supplierValue = round(pricedLines.reduce((sum, l) => sum + l.cost * Math.max(1, l.quantity), 0))
  const options = starter
    ? starterDeliveryOptions(priced.total, config)
    : founder
    ? founderDeliveryOptions(founder.kind, { supplierValue, grams: basketGrams(matched, config), orderValue: priced.total }, config)
    : lastChance
    ? offerDeliveryOptions(lastChance.quote, config)
    : memberDeal
    ? offerDeliveryOptions({ listPrice: memberDeal.box.subtotal, deliveryCharge: memberDeal.box.deliveryCharge } as OfferQuote, config)
    : deliveryOptions(priced.subtotal, config)
  // Recorded on the order: what each zone was offered at, so the fulfilment
  // queue judges a Highlands order against the rate it was actually given.
  const deliveryDue = Object.fromEntries(
    options.filter((o) => o.zone === 'uk-1' || o.zone === 'uk-2').map((o) => [o.zone, o.price]),
  ) as Partial<Record<'uk-1' | 'uk-2', number>>
  // What we book against the order up front. Stripe's real figure — including a
  // Highlands surcharge if they pick it — replaces this on the webhook.
  const mainlandCharge = options[0]?.price ?? 0

  /** Written onto the order so a £0.00 row is explained where it is read. */
  const founderFields = founder
    ? {
        founderCode: founder.code.code,
        founderCodeKind: founder.kind,
        // The recipient's email too, for the same reason a starter's goes on:
        // a guest after the quiz has no account, and this is where the
        // confirmation is sent.
        ...(founderAddress
          ? { shippingAddress: founderAddress, email: user?.email ?? founderAddress.email ?? null }
          : {}),
      }
    : {}

  /**
   * The same, for a starter — and the partner id alongside the code.
   *
   * Two fields rather than one because the two questions asked of this order
   * are different: "why did this cost nothing" is answered by the code, and
   * "which partner have we already given a stack to" is a question about the
   * partner, asked across orders, and resolving it through a join on a spent
   * code would mean the answer disappeared the day the code was tidied up.
   */
  const starterFields = starter
    ? {
        starterCode: starter.starter.code,
        starterPartnerId: starter.starter.partnerId,
        shippingAddress: starterAddress,
        /*
          The recipient's email, onto the ORDER as well as the address.
          `order.email` is what the confirmation is sent to and what the hub
          searches by; without it a claimed order is a box with a destination
          and no way to tell anybody it is coming.
        */
        email: starterAddress?.email ?? null,
      }
    : {}

  /**
   * Nothing to pay — a `free` founder code or a partner's starter stack, which
   * are the only two ways to reach this.
   *
   * Stripe cannot take £0.00: Checkout refuses a session under its minimum
   * charge, so there is no payment path here to fall back on. The order is
   * raised as PAID because it is — there was nothing outstanding — and this is
   * the one place in the app that books a paid order nobody paid for.
   *
   * What authorises it is the claim taken above. For a founder code that is a
   * single-use code from an authenticated hub session that dies in a day; for a
   * starter it is a single-use code issued to a named partner, capped to a
   * stack, that does nothing at all until they have signed the agreement saying
   * what they will post. Neither of them is a discount that happened to reach
   * zero — a partner's 25% cannot get here, because the margin floor stops it.
   *
   * It still lands in the review queue like every other order. Free to the
   * buyer is not free to us, and nothing reaches PowerBody unreviewed.
   */
  if ((founder || starter) && round(priced.total + mainlandCharge) <= 0) {
    let order
    try {
      order = await createOrderFromCheckout({
        guideSeed,
        attribution,
        channel,
        lines: orderLines,
        userId: user?.id ?? null,
        email: user?.email ?? null,
        status: 'paid',
        shipping: 0,
        ...founderFields,
        ...starterFields,
        ...safety,
      })
    } catch (err) {
      console.error('[/api/cart] could not raise the free order:', err)
      await releaseClaim()
      return NextResponse.json({ error: 'Could not place that order. Please try again.' }, { status: 502 })
    }
    if (founder) await markFounderCodeUsed(founder.code.code, founder.token, order.id)
    if (starter) await markStarterUsed(starter.starter.code, starter.token, order.id)
    return NextResponse.json({
      checkoutUrl: starter ? '#partner-starter' : '#founder-code',
      founderCode: founder?.kind,
      starterCode: starter ? starter.starter.code : undefined,
      orderId: order.id,
    })
  }

  /**
   * A starter that did NOT come to zero has no business going any further.
   *
   * It cannot happen through the pricing — `priceStarterOrder` puts every line
   * at zero and `starterDeliveryOptions` charges nothing — so reaching here
   * means one of those two changed and this one did not. The safe direction is
   * obvious: hand the code back and refuse, rather than send a partner to Stripe
   * to pay for the stack they were told was free.
   */
  if (starter) {
    console.error('[/api/cart] a starter order priced above zero:', priced.total, mainlandCharge)
    await releaseClaim()
    return NextResponse.json({ error: 'Could not place that order. Please try again.' }, { status: 500 })
  }

  // ── Stripe ──
  if (getPaymentSource() === 'stripe') {
    const orderId = newOrderId()
    try {
      await createOrderFromCheckout({
        guideSeed,
        attribution,
        id: orderId,
        status: 'pending_payment',
        channel,
        lines: orderLines,
        shipping: mainlandCharge,
        userId: user?.id ?? null,
        email: user?.email ?? null,
        partnerCode: redemption?.ok ? redemption.code.code : null,
        partnerDiscountPct: redemption?.ok ? partnerPct : null,
        offer: lastChance?.note ?? memberDeal?.note ?? null,
        bonus: bonus?.record ?? null,
        lastChance: lastChance?.snapshot ?? null,
        memberDeal: memberDeal?.snapshot ?? null,
        deliveryDue,
        ...founderFields,
        ...safety,
      })
    } catch (err) {
      console.error('[/api/cart] could not raise the pending order:', err)
      await releaseClaim()
      return NextResponse.json({ error: 'Failed to start checkout. Please try again.' }, { status: 502 })
    }
    // The code is spent when an order exists, not when someone types it — a cap
    // that counted attempts would exhaust itself on people who never bought.
    if (redemption?.ok) await recordCodeUse(redemption.code.code)
    // Same rule for a founder code, and the same trade: abandoning at Stripe
    // spends it. For a code that can take 100% off, erring towards spent is the
    // right direction — reissuing one is two taps in the hub, and a code that
    // survived every abandoned checkout would be a code that never ran out.
    if (founder) await markFounderCodeUsed(founder.code.code, founder.token, orderId)
    try {
      const { createCheckoutSession } = await import('@/lib/payments/stripe')
      const origin = originFrom(req)
      const { url } = await createCheckoutSession({
        lines: orderLines.map((l) => {
          const name = l.variantTitle ? `${l.title} – ${l.variantTitle}` : l.title
          // The bonus: a £0.00 line named as free, tagged so it can be told apart.
          return l.bonus
            ? { name: `Free: ${name}`, unitPrice: 0, quantity: 1, metadata: { line: 'bonus', productId: l.productId } }
            : { name, unitPrice: l.unitPrice, quantity: l.quantity }
        }),
        clientReferenceId: orderId,
        customerId: stripeCustomerId,
        customerEmail: user?.email ?? null,
        // Stripe substitutes {CHECKOUT_SESSION_ID}; the confirmation endpoint then
        // verifies it server-side. Arrival here proves nothing on its own.
        successUrl: `${origin}/order/confirmation?session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/shop?checkout=cancelled`,
        metadata: { orderId, channel, ...attributionMetadata(attribution) },
        shippingOptions: options,
      })
      if (!url) {
        // The order exists but there is no way to pay for it, so the code was
        // never really spent. Give it back rather than burning it on a session
        // that does not exist.
        await releaseClaim()
        return NextResponse.json({ error: 'Stripe did not return a checkout URL.' }, { status: 502 })
      }
      await holdDealClaims()
      return NextResponse.json({ checkoutUrl: url, orderId })
    } catch (err) {
      console.error('[/api/cart] Stripe session creation failed:', err)
      await releaseClaim()
      return NextResponse.json({ error: 'Failed to start checkout. Please try again.' }, { status: 502 })
    }
  }

  // ── Mock ── record a paid order immediately so the hub + fulfilment flow can
  // be exercised without Stripe, and return the placeholder URL.
  let order
  try {
    order = await createOrderFromCheckout({
        guideSeed,
        attribution,
      channel,
      lines: orderLines,
      userId: user?.id ?? null,
      email: user?.email ?? null,
      status: 'paid',
      // Mock mode has no Stripe to pick a rate, so it books the mainland one.
      shipping: mainlandCharge,
      partnerCode: redemption?.ok ? redemption.code.code : null,
      partnerDiscountPct: redemption?.ok ? partnerPct : null,
      offer: lastChance?.note ?? memberDeal?.note ?? null,
      bonus: bonus?.record ?? null,
      lastChance: lastChance?.snapshot ?? null,
      memberDeal: memberDeal?.snapshot ?? null,
      deliveryDue,
      ...founderFields,
      ...safety,
    })
  } catch (err) {
    console.error('[/api/cart] could not raise the order:', err)
    await releaseClaim()
    return NextResponse.json({ error: 'Could not place that order. Please try again.' }, { status: 502 })
  }
  if (redemption?.ok) await recordCodeUse(redemption.code.code)
  if (founder) await markFounderCodeUsed(founder.code.code, founder.token, order.id)
  // The stack guide was made as the order was paid; the in-page receipt links to it.
  const guide = (await getOrder(order.id))?.guideToken ?? null
  await holdDealClaims()
  return NextResponse.json({ checkoutUrl: '#mock-checkout', mock: true, orderId: order.id, guide })
}

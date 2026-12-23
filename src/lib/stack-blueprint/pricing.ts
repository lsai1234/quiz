import { everyLabel } from '@/lib/hub/line-facts'
import { costFromSupplierPrice } from '@/lib/pricing/vat'
import type { StackBlueprint } from './types'
import type { CatalogueProduct, ConsumptionCadence } from '@/lib/catalogue/types'
import type { QuizAnswers, Budget, StackLevel, StackPreference } from '@/lib/types'
import { TIER_PRICE_BANDS, TIER_SIZE_BANDS } from '@/lib/quiz-core/tiers'

const DAYS_PER_MONTH = 30

// ─── Config ──────────────────────────────────────────────────────────────────
// All pricing rules live here so they can be changed without touching UI code.
// The portal (final phase) will edit these — they're written as data, not logic.

/**
 * Where a parcel is going, for the purposes of the delivery rate card.
 * PowerBody price UK mainland, the Scottish Highlands & Islands, and the EU
 * differently — and a UK-based dropship account can only ship within the UK.
 */
export type DeliveryZone = 'uk-1' | 'uk-2' | 'eu'

/** Which PowerBody service a rate-card line is: what `createOrder`'s
 *  `transport_code` asks for. */
export type DeliveryCarrier = 'royal-mail' | 'dpd' | 'ups'

/**
 * One line of the supplier's delivery rate card.
 *
 * Banded on the parcel's WEIGHT, per zone, as PowerBody's Dropshipping Guide
 * prices it: Royal Mail Tracked 48 up to 7 kg, DPD Two Day up to 30 kg. A
 * parcel goes with the cheapest service that can carry it, which in practice
 * is Royal Mail for almost every box we send.
 *
 * It used to be banded on what we spend with them per order, from their public
 * site. That card isn't the dropship one: the guide says free delivery isn't
 * available to dropshippers, and the value bands assumed £6.50–£7.80 a parcel
 * against a real £3.90.
 */
export interface DeliveryService {
  id: string
  name: string
  zone: DeliveryZone
  /** The heaviest parcel this service takes (g). null means no limit. */
  maxGrams: number | null
  /** What the supplier charges us, ex VAT (£). */
  price: number
  carrier: DeliveryCarrier
}

/**
 * One rung of the ladder WE charge the member — the mirror image of
 * `DeliveryService` above, and deliberately a separate shape.
 *
 * The two ladders band on different things and cannot be merged. The
 * supplier's bands on the parcel's weight; ours bands on the RETAIL total the
 * member can actually see (inc VAT).
 *
 * Read first-fit, tightest ceiling first: a £15 order fits under £20 and stops
 * there. Cheapest-qualifying would hand everything the free band, because "no
 * ceiling" qualifies everything.
 */
export interface CustomerDeliveryRate {
  /** Upper bound of the band — the member's order total (£, inc VAT, at our
   *  retail prices). null means "and above": the free band. */
  maxOrderValue: number | null
  /** What the member pays for delivery in this band (£, inc VAT). */
  price: number
}

/** A volume/value discount tier. Qualifies when the order meets every set threshold. */
export interface DiscountTier {
  id: string
  label: string
  /** Minimum order subtotal (£) to qualify. */
  minSubtotal?: number
  /** Minimum number of products to qualify. */
  minItems?: number
  /** Discount as a fraction, 0–1. */
  discountPct: number
}

export const PRICING_CONFIG = {
  /** Subscription discount applied to subscription products (0–1). The base
   *  "subscribe & save"; overridden by the per-bundle rate below and can be
   *  beaten by a subscriptionTier for bigger orders. */
  subscriptionDiscount: 0.15,
  /**
   * Fixed subscribe-&-save discount per bundle (stack level). This is the
   * headline selling point shown on each bundle: bigger bundle, better rate.
   * The resolved rate is still margin-floored per line and can be beaten by a
   * subscriptionTier. Falls back to `subscriptionDiscount` if a level is unset.
   */
  levelSubscriptionDiscount: {
    // 13 rather than a tidier 10 because the entry rung has to beat the flat 8%
    // one-off tier by enough to be a reason to commit. `lib/pricing/ladder.ts`
    // puts that bar at 5 points — roughly the smallest gap a shopper reliably
    // notices — and 13 − 8 = 5 exactly. See docs/PRICING_STRATEGY.md §5.
    essentials: 0.13,
    performance: 0.15,
    complete: 0.2,
  } as Record<StackLevel, number>,
  /** Label shown on the subscription saving line. */
  subscriptionPlanLabel: 'CHRGD Monthly Stack Plan',

  /**
   * What each depth is built to — the price it aims for and the number of
   * products it holds. The defaults, and the meaning of every field, live in
   * `@/lib/quiz-core` (`TIER_PRICE_BANDS`, `TIER_SIZE_BANDS`); this is the same
   * numbers made editable, so a founder can move them from the pricing page
   * without a deploy.
   *
   * `planTiers` already took bands and sizes as parameters — the seam was cut
   * and nothing flowed through it. This is what flows through it.
   */
  tierBands: TIER_PRICE_BANDS as Record<StackLevel, { min: number; target: number; max: number | null }>,
  tierSizes: TIER_SIZE_BANDS as Record<StackLevel, { min: number; max: number }>,

  /**
   * One-off bundle discount tiers (best-qualifying wins).
   *
   * ONE FLAT TIER, DELIBERATELY. This used to ladder 10/15/20 by basket value,
   * in parallel with the subscribe-&-save ladder — and the two collided. A
   * 5-item Performance stack lists at ~£126, which tripped the old £120+ tier at
   * 20% against a 15% subscription rate, so SUBSCRIBING COST THE MEMBER 5
   * POINTS. Essentials and Complete were level pegging. There was no ongoing
   * reason to subscribe at all; the whole recurring-revenue case rested on the
   * first-month scratch card.
   *
   * The ladder now belongs to the subscription alone, which is what it was
   * always for. One-off buyers get a flat 8% for clearing £50 — enough to be
   * worth having, shallow enough that every rung of the subscription ladder
   * beats it by a widening margin (+4.5 / +7 / +12 points). See
   * docs/PRICING_STRATEGY.md §7.1.
   *
   * Free delivery starts at £20, well below this, so a basket earns free
   * delivery first and 8% off at £50. Either order is fine as long as each step
   * up the ladder adds something.
   */
  bundleTiers: [
    { id: 'bundle-50', label: '£50+ bundle', minSubtotal: 50, discountPct: 0.08 },
  ] as DiscountTier[],
  // ── Extra subscription discount tiers, on top of the base rate (best wins) ──
  subscriptionTiers: [] as DiscountTier[],

  // ── Per-bundle hard price caps ──
  /**
   * The maximum discounted one-off total (£) a stack may reach for each budget
   * tier. The factory selects products up to (and as close as possible to) this
   * ceiling and never over it; the AI personaliser is gated to the same cap.
   * null = no upper cap (the open-ended top tier).
   */
  budgetCaps: {
    'under-30': 30,
    '30-50': 50,
    '50-80': 80,
    '80-plus': null,
  } as Record<Budget, number | null>,

  // ── Margin / profit guardrails ──
  /**
   * When a product has no explicit cost, estimate it as its NET price × this.
   *
   * 0.55, not the 0.35 this started at. PowerBody's own feed puts wholesale at
   * about 52% of their recommended retail across the catalogue, so 0.35 was
   * assuming a markup the market does not support and quietly made every
   * uncosted product look healthier than it is. Better to be slightly
   * pessimistic about a number we are guessing at.
   */
  defaultCostRatio: 0.55,
  /** Never discount a line below cost × (1 + this). */
  marginFloorPct: 0.15,
  /**
   * Minimum flat monthly value for the subscription to be offered (£).
   *
   * A safety floor, not a sales rule: nothing in the catalogue is cheap enough
   * to reach it. With Royal Mail at £3.90 a parcel and £2 postage under £20, a
   * plan pays its way across its whole life (scratch card included) from about
   * £7.75 a month, or £9.77 in the worst case, where rounding to .99 leaves
   * PowerBody's price just over half ours. `lib/pricing/thresholds.ts` computes
   * it and the hub flags this setting if it ever drops below. It was £25 while
   * the model assumed £6.60–£7.80 a parcel.
   */
  minSubscriptionMonthly: 10,

  /**
   * The exit settlement — the balance owed on goods already sent when a member
   * cancels early. See `docs/EXIT_JOURNEY_PROPOSAL.md` §9 for the modelling
   * these three numbers come from.
   */
  settlement: {
    /**
     * Balances at or below this are waived entirely (£).
     *
     * Commercially it is not worth collecting: below a fiver the support time,
     * the card fee and the chargeback risk all cost more than the balance.
     *
     * It is also load-bearing, which is less obvious. `flatMonthly` is rounded
     * to the penny while the goods it amortises are not — a plan billing £54.94
     * against £54.9433 of amortised product leaves the member a third of a penny
     * short every month, and that compounds. The balance therefore drifts
     * upwards by about 1p per cadence forever and NEVER reaches exactly zero.
     * Any logic testing `settlement > 0` is testing a condition that is
     * permanently true; the "pay it off, then stop" exit would never terminate.
     * This threshold is what makes "the balance has cleared" a decidable
     * question, so use `settlementIsClear()` rather than comparing to zero.
     */
    minimum: 5,
    /**
     * Whether an intro discount counts against the shortfall.
     *
     * FALSE, deliberately. The scratch card reduces what the member paid without
     * reducing what we sent, so counting it lifts the entire balance for the
     * whole life of the plan — the modelling found a 50% card means the balance
     * never returns to zero at any point, ever, and that in 12 of 48 modelled
     * cases it exceeds everything the member has ever paid us.
     *
     * The discount was a marketing cost we chose to bear to win the signup.
     * Reclaiming it at the exit charges it back to precisely the people most
     * likely to dispute it, and turns our best conversion tool into a debt
     * instrument. So the settlement is measured against what the plan COSTS, not
     * against what the card reduced month one to.
     */
    reclaimIntroDiscount: false,
    /**
     * Cap the balance at this multiple of what the member has actually paid.
     * `null` for no cap.
     *
     * Belt and braces on top of `reclaimIntroDiscount: false`. Modelled at
     * £0.00 written off on two of three representative plans and £4.34 on the
     * third, in exchange for "you owe us more than you have ever paid us" being
     * structurally impossible to say.
     */
    maxShareOfPaid: 1 as number | null,
    /**
     * Whether a settlement invoice carries a VAT line — decision D-3, stated
     * rather than assumed.
     *
     * FALSE while `vat.registered` is false, which is the position today: we
     * charge no VAT on anything, so a settlement invoice showing one would be
     * claiming tax we are not entitled to collect.
     *
     * It is a SEPARATE flag rather than a read of `vat.registered` on purpose.
     * The settlement is a taxable supply of goods already delivered, and the
     * moment registration happens someone has to decide whether balances settled
     * AFTER that date on goods sent BEFORE it carry VAT — a question about tax
     * points, not about a boolean. Leaving it derived would answer it silently
     * on the day the registration switch flips, which is exactly the wrong way
     * to answer it. Turn this on deliberately, with advice.
     */
    chargeVat: false,
  },

  /**
   * Smallest order we will take at all (£ inc VAT).
   *
   * A safety floor, not a sales rule. A one-off order has nothing behind it, so
   * it has to pay for its own parcel. With £2 postage under £20, a single
   * product pays its way from £5.95, or £7.49 in the worst case (rounding to .99
   * can leave PowerBody's price up to 50p over half ours). Our cheapest product
   * is £11.99, so no customer meets this; it stops a cheaper product added later
   * from going out alone at a loss. It was £15 while the model assumed £6.60–
   * £7.80 a parcel. `lib/pricing/thresholds.ts` checks it against the break-even.
   */
  minOrderValue: 8,

  /**
   * The last-chance offer at the foot of the results page: one product from the
   * stack, on a deal worked out for it (`lib/last-chance/economics.ts`).
   *
   * Priced on its own, never with a code or the stack's deal: the percentage
   * comes off what the product costs alone at the ordinary checkout. Free
   * delivery comes first, then a percentage off as far as these allow; where
   * free delivery would sell at a loss, delivery is reduced instead. Every deal
   * still keeps at least `minContribution`, and at least `minMarginPct` of what
   * we keep, after VAT, the goods, both sides of delivery, card fees and returns.
   */
  lastChance: {
    /** Least the order may make after every cost (£). */
    minContribution: 3,
    /** Least it may make as a share of net revenue (0–1). Protects dear products. */
    minMarginPct: 0.1,
    /** Deepest percentage off the product (0–1). */
    maxDiscountPct: 0.25,
    /** Smallest percentage worth offering on top of free delivery (0–1). Below it, free delivery alone. */
    minDiscountPct: 0.05,
    /** Deepest a product with no cost on file may go: its cost is a guess. */
    uncostedMaxDiscountPct: 0.1,
  },

  /**
   * Cheapest a product may be and still be offered as a stack line in the quiz
   * (£ inc VAT).
   *
   * Sharing a parcel three ways brings a product's postage share down to about
   * £2.60, and below roughly £8 of shelf price there isn't enough margin to
   * cover even that. Such products are still perfectly sellable — as an add-on
   * to a box already going out — they just can't carry a slot of their own.
   */
  minQuizProductPrice: 8,

  // ── Subscription cadence / commitment ──
  /** Products with more servings than this are candidates for a monthly refill SKU. */
  maxSubscriptionServings: 35,
  /** Never schedule a delivery more than this many months apart. */
  maxDeliveryMonths: 3,
  /** Bill one flat amount every month (smoothed average). */
  subscriptionFlatMonthly: true,
  /**
   * Minimum subscription commitment in months (per-product can override up).
   * 1 = no commitment — cancel or pause any time, which is what we sell on.
   *
   * NOTE: this NO LONGER gates cancelling or pausing. The offer is "cancel
   * whenever you want, and settle what we've already sent you", and the
   * pay-for-what-shipped buy-out (`cancelSettlement`) is what protects the
   * smoothed monthly instead — it recovers exactly what is owed rather than
   * binding the member. Raising this above 1 therefore only affects the
   * "N-month minimum" copy and the committed-margin projections; it will not
   * stop anyone leaving, and the terms now promise it won't.
   */
  minSubscriptionMonths: 1,

  // ── Fulfilment ──
  /**
   * OUR free-delivery offer: the total (£, inc VAT, at OUR retail prices) at or
   * above which the member pays nothing for postage. Advertised on the bundle
   * selector; 0 turns the offer off entirely.
   *
   * NOTHING TO DO WITH POWERBODY'S THRESHOLDS. Their wholesale terms carry their
   * own free-shipping figures on THEIR wholesale values (e.g. free over £300 for
   * a Zone 2 wholesale order), and dropshipping gets no free delivery at all.
   * The two are different numbers, on different price bases, in different
   * directions — ours is a marketing promise that costs us money; theirs is a
   * discount we don't qualify for. Crossing them is how a margin model quietly
   * starts believing postage is free.
   *
   * DERIVED, not independent: this must equal the ceiling of the last paid rung
   * of `delivery.customerRates`, because that ladder is what checkout actually
   * charges and this is what the storefront advertises. Two numbers that mean
   * "free above here" are one edit away from disagreeing, and the way you find
   * out is a basket that promises free delivery and then bills for it — so
   * `deriveFreeDeliveryThreshold()` computes it and a test holds them together.
   */
  freeDeliveryThreshold: 20,

  /**
   * Which delivery model saved Pricing settings were made under.
   *
   * The Pricing page saves the whole config, so settings saved before the
   * weight-based rate card would otherwise keep the old value bands, £4.95 and
   * £2.95 postage, the Highlands surcharge and the £15 and £25 minimums forever.
   * Settings older than 2 have those fields dropped where saved settings are
   * loaded (`withCurrentDeliveryModel`, `lib/portal/store.ts`); every save
   * writes 2.
   */
  deliveryModel: 2,

  /**
   * VAT. The single biggest thing a UK retail margin gets wrong.
   *
   * Our shelf prices are quoted INCLUSIVE of VAT, because that is what UK
   * consumer law requires a consumer-facing price to be. PowerBody quotes us
   * EXCLUSIVE of VAT (their guide prints "£4.75 (+ VAT = £5.70)"). Subtract one
   * from the other and you have overstated the margin by the whole VAT rate —
   * on a £30 sale that is £5 of someone else's money counted as profit.
   *
   * So every margin in `lib/pricing/*` is computed on NET revenue
   * (price ÷ 1 + rate) against NET costs. See `lib/pricing/vat.ts`.
   */
  vat: {
    /** UK standard rate. Most sports nutrition is standard-rated; a few foods
     *  (e.g. some flapjacks/shakes sold as food) are zero-rated — set those per
     *  product with `CatalogueProduct.vatRate`. */
    standardRate: 0.2,
    /**
     * Whether we are VAT-registered.
     *
     * Registered: we charge VAT on sales and hand it over, but reclaim the VAT
     * on what PowerBody charges us — so costs are net.
     * Not registered: we charge no VAT (keeping the whole shelf price) but
     * CANNOT reclaim, so any VAT PowerBody charge us is a real cost — see
     * `supplierChargesVat`. These are genuinely different businesses, not a
     * display toggle, which is why it lives here.
     *
     * Defaults to FALSE: a new business is below the threshold and not
     * registered, and that is the phase this is being built in. Flip it the day
     * registration takes effect and the whole hub reprices.
     */
    registered: false,
    /**
     * Whether PowerBody's invoices to us carry VAT that we cannot reclaim while
     * unregistered.
     *
     * On: their 20% on goods and delivery is a cost, so every supplier price is
     * grossed up by the standard rate (`costFromSupplierPrice`). Off: costs are
     * their prices as quoted, ex VAT. Irrelevant once `registered` is true —
     * registered, any VAT they charge is reclaimed either way.
     *
     * Defaults to TRUE, which is the position today: the supplier prices we
     * store are ex VAT, PowerBody add VAT to every invoice, and until we are
     * registered none of it comes back. Turn it off only if they stop charging
     * it; turned off while they still do, every margin, the last-chance offer
     * and cost-price codes are about a fifth of cost too generous. Registering
     * is `registered`, not this.
     */
    supplierChargesVat: true,
    /**
     * HMRC's compulsory registration threshold — taxable turnover over any
     * rolling 12 months (£). Public figure, £90,000 since April 2024.
     * `lib/pricing/vat-position.ts` tracks us against it.
     */
    registrationThreshold: 90_000,
    /** The threshold below which a registered business may deregister (£). */
    deregistrationThreshold: 88_000,
  },

  /**
   * PowerBody's dropship delivery rate card, from their Dropshipping Guide
   * (June 2026), ex VAT.
   *
   * Priced by WEIGHT and ZONE: Royal Mail Tracked 48 takes anything up to 7 kg
   * for £3.25, DPD Two Day anything up to 30 kg for £5.17. The charge covers
   * picking, packing, the invoice and the postage. Every order is sent with the
   * cheapest service that can carry it, by its code (`transport_code`), so it is
   * Royal Mail for almost every box and DPD only over 7 kg.
   *
   * Note what is NOT here: there is no free-shipping threshold, because
   * "Next Day Delivery and Free Delivery are not available to Dropshippers".
   * Every single order carries one of these. See `lib/pricing/delivery.ts`.
   */
  delivery: {
    /**
     * Every service we can be charged for. The cheapest one that can carry the
     * weight in the destination zone wins.
     */
    services: [
      // Zone 1: England, Wales and southern Scotland.
      { id: 'z1-rm48', name: 'Royal Mail Tracked 48', zone: 'uk-1', maxGrams: 7000, price: 3.25, carrier: 'royal-mail' },
      { id: 'z1-dpd-2kg', name: 'DPD Two Day', zone: 'uk-1', maxGrams: 1990, price: 4.75, carrier: 'dpd' },
      { id: 'z1-dpd', name: 'DPD Two Day', zone: 'uk-1', maxGrams: 30000, price: 5.17, carrier: 'dpd' },
      // Zone 2: the Highlands. No service over 7 kg; those orders are held.
      // The guide's with-VAT column prints £5.59, where 20% on £4.49 is £5.39:
      // one for PowerBody to confirm.
      { id: 'z2-rm48', name: 'Royal Mail Tracked 48', zone: 'uk-2', maxGrams: 7000, price: 4.49, carrier: 'royal-mail' },
      { id: 'eu', name: 'UPS International', zone: 'eu', maxGrams: 30000, price: 8.6, carrier: 'ups' },
    ] as DeliveryService[],
    /**
     * The zone to assume when we're pricing rather than shipping — i.e. on the
     * Pricing page and in the margin model. Zone 1 is the overwhelming majority
     * of UK addresses; Zone 2 is modelled by `zone2SharePct` below rather than
     * by pricing everything at the worst zone.
     */
    defaultZone: 'uk-1' as DeliveryZone,
    /** Share of orders going to a Highlands (Zone 2) address, 0–1.
     *  Used to blend a realistic average delivery cost. */
    zone2SharePct: 0.04,
    /**
     * What WE charge the member: £2 under £20, free from £20.
     *
     * A parcel costs us £3.90 with Royal Mail. The £2 is what lets a single
     * cheap product pay its own way, which is what lets the minimum order go;
     * from £20 the goods carry the parcel and delivery is free.
     *
     * Banded on the RETAIL total inc VAT — what the member sees in the basket.
     */
    customerRates: [
      { maxOrderValue: 20, price: 2 },
      { maxOrderValue: null, price: 0 },
    ] as CustomerDeliveryRate[],
    /**
     * Added to every Zone 2 order, free-delivery band included (£, inc VAT).
     *
     * 0: the Highlands get the same rule as everywhere else, so "free UK
     * delivery" is true wherever we deliver. A Highlands parcel costs us £5.59
     * rather than £3.90; at about 4% of orders that is roughly 8p across an
     * average order. A surcharge here shows as a second delivery choice at
     * checkout.
     */
    zone2Surcharge: 0,
    /** Assumed shipped weight when a product has neither a weight nor a size
     *  we can read (g). A 1 kg tub is the typical single-item parcel. */
    defaultProductGrams: 1000,
    /** Packaging on top of the size printed on the label, when that is all we
     *  know (0–1): a 1 kg tub ships as about 1.15 kg. */
    packagingAllowancePct: 0.15,
  },

  /**
   * What taking the money costs. Card fees are charged on the GROSS amount the
   * customer pays (VAT included), and are exempt from VAT themselves, so there
   * is nothing to reclaim — the whole fee is a cost. Small per order, but on a
   * £25 subscription it is most of a percentage point of margin.
   */
  paymentFees: {
    /** Percentage of the gross charge (0–1). Stripe UK standard is 1.5%. */
    percent: 0.015,
    /** Fixed fee per successful charge (£). */
    fixed: 0.2,
  },

  /**
   * Returns and failures. PowerBody refund the product value when an item comes
   * back — but never the shipping, which on their rate card is the bigger
   * number on a small order. Consumers have a 14-day right to return, so this
   * is a cost of doing business rather than an exception.
   */
  returns: {
    /** Share of orders returned or undelivered, 0–1. */
    ratePct: 0.02,
    /**
     * What one return costs us beyond the refunded goods: the outbound delivery
     * we never get back, plus getting it to the warehouse. Modelled as a
     * multiple of the outbound delivery charge — 2 = out and back.
     */
    costMultipleOfDelivery: 2,
  },

  /**
   * The influencer partner programme. See docs/INFLUENCER_PROGRAMME.md.
   *
   * Commission is a percentage of NET revenue (ex VAT, ex delivery) — never of
   * the gross, because up to a fifth of a gross price is HMRC's money and paying
   * partners out of the VAT account is not a mistake you notice quickly.
   */
  partners: {
    /**
     * Commission on a member's first order (0–1).
     *
     * 15%, down from 20%. A fifth of net revenue is a normal affiliate rate WHEN
     * A SUBSCRIPTION FOLLOWS AND PAYS IT BACK. On a one-off order there is
     * nothing to pay it back with, and at 20% every attributed one-off order
     * landed at or below break-even.
     */
    firstOrderPct: 0.15,
    /** Commission on each subsequent subscription renewal (0–1). */
    renewalPct: 0.05,
    /**
     * Months of renewals a partner earns on, from signup.
     *
     * 3, down from 6.
     *
     * At 6 this matched `orderMix.averageRetentionMonths` exactly, which sounded
     * tidy and was the problem: paying commission for every month a customer is
     * expected to exist is not a referral fee, it is revenue share. Measured on
     * a £90 plan over a 6-month life, renewal commission came to £18 — MORE than
     * the £14.28 lost on the discounted first month, and invisible because it
     * never appears on any single order.
     *
     * The whole picture, same basket: an attributed subscriber returned £10.42
     * against £51.24 unattributed. The channel was taking four fifths of a
     * customer's lifetime value. Three months moves that to £17.62 (34%).
     *
     * Three is also the honest shape of the thing being paid for: a partner
     * introduced someone. Whether that person is still subscribing in month six
     * is our job, not theirs.
     *
     * This is the DEFAULT a new partner's opening terms are seeded from.
     * Partners already on 6 keep 6 — their terms row is a statement made to a
     * counterparty, and it changes only through `changeTerms`, dated, with a
     * reason they can read.
     */
    renewalMonths: 3,
    /**
     * What a partner's code takes off, 0–1.
     *
     * 25%, and it REPLACES whatever discount the order would otherwise have
     * earned rather than compounding with it. It was 20% stacked on top, which
     * was the single most expensive thing in the programme: on the deepest rung
     * that came to 36% off AND a commission, and an attributed subscriber
     * returned a fifth of what an unattributed one did.
     *
     * Replacing rather than stacking is also the version a partner can state
     * honestly. "25% off" is what a follower gets, full stop — not "25% off,
     * compounded with a bundle rate you will have to work out from the
     * receipt".
     *
     * Every discount it replaces is shallower than this (bundle tier 8%,
     * subscription rungs 13/15/20%), so a code always leaves someone better
     * off. `applyPartnerRate` takes the deeper of the two anyway, so a founder
     * setting a tier above 25% cannot accidentally make a code a penalty.
     *
     * Named for what it does now. It used to be `introFloorPct` — "the floor a
     * partner's code puts under the scratch card" — and the scratch card has
     * been gone since phase 0.
     */
    codeDiscountPct: 0.25,
    /**
     * Whether partners are typically VAT-registered. A registered partner
     * invoices commission plus VAT, and while WE cannot reclaim, that makes
     * their commission cost 20% more than the rate suggests.
     */
    partnersChargeVat: false,
    /**
     * Payout terms.
     *
     * These were prose in `docs/INFLUENCER_PROGRAMME.md` until a partner could
     * read them. A `/partner` dashboard that states a cadence and a minimum has
     * to state the ones actually in force, not the ones a markdown file
     * remembers — and once a counterparty is relying on them they need to live
     * somewhere a founder can change deliberately.
     *
     * Seeded onto each partner's first terms row and overridable per partner
     * from there; this is the default a new partner starts on.
     */
    payout: {
      /** How often a payout run happens. Monthly in arrears. */
      cadence: 'monthly' as 'monthly' | 'quarterly',
      /** Below this, the balance carries forward rather than being paid (£). */
      minimum: 25,
      /** We raise the invoice on the partner's behalf rather than chasing one. */
      selfBilled: true,
    },
    /**
     * Days a commission sits unconfirmed before it can be paid.
     *
     * 14, matching the statutory distance-selling cancellation window. Paying
     * on the day an order lands means paying out on orders that come straight
     * back, and clawing money back from someone who has already been paid is a
     * conversation nobody wins. Waiting the window out means a reversal is a
     * ledger row, not a debt.
     */
    confirmAfterDays: 14,
    /**
     * The most of an order's own contribution that may go to a partner, 0–1.
     *
     * 0.95 — a partner can be paid up to 95% of what an order actually makes,
     * never more. Commission is a percentage of NET REVENUE, and on a deeply
     * discounted order net revenue and contribution come apart: 15% of net can
     * exceed the whole margin, and the difference comes out of our own pocket
     * without anything saying so. This floors it so an attributed order can be
     * thin but never turns into a loss THROUGH THE COMMISSION.
     *
     * It does not rescue an order that was already losing money before any
     * commission — see D2; the deepest stacked rung is a known acquisition
     * cost. What it stops is the commission being what pushed it under.
     */
    maxShareOfContribution: 0.95,
  },

  /**
   * What the average order actually looks like.
   *
   * Every figure above prices ONE order under ONE set of assumptions. This is
   * the mix those orders arrive in, and it is what decides whether the business
   * makes money — a single order that loses £2 because someone won the top
   * scratch card is a rationed promotional cost, not a problem, provided the
   * blend is healthy. `lib/pricing/blended.ts` does that arithmetic.
   *
   * These are assumptions until there are enough real orders to measure them
   * from, and the hub says which is which rather than quietly presenting a guess
   * as a fact.
   */
  orderMix: {
    /** Share of orders that start or continue a subscription (0–1). */
    subscriptionShare: 0.6,
    /** Share of orders credited to a partner (0–1). The great unknown — the
     *  blended model reports how high this could go before it matters. */
    attributedShare: 0.3,
    /** Months an average subscriber stays. Drives lifetime contribution. */
    averageRetentionMonths: 6,
    /**
     * Products in a typical order. The quiz builds a stack, so an order is
     * several products in ONE parcel — and since PowerBody charge per parcel,
     * that shared delivery is the difference between a product working on
     * subscription and not. Pricing a product as though it ships alone is the
     * worst case, not the normal one.
     */
    itemsPerOrder: 3,
    /** How orders spread across the bundle sizes. Normalised, so these are
     *  relative weights rather than percentages that must sum to 1. */
    levelMix: { essentials: 3, performance: 5, complete: 2 } as Record<StackLevel, number>,
  },

  /**
   * The supplier account itself. PowerBody require a minimum monthly spend to
   * keep a dropshipping account open — miss it and the account can be closed,
   * which is a pricing constraint as real as any margin floor.
   */
  supplierAccount: {
    /** Minimum wholesale spend per month to keep the account (£). */
    minimumMonthlySpend: 1000,
    /** Months from signup to reach it. */
    graceMonths: 2,
    /** The average order value PowerBody suggest aiming for (£). A benchmark,
     *  not a rule — shown next to ours so we can see how we compare. */
    targetOrderValue: 35,
  },

  /**
   * How we set the LIST price — the number shown next to a bundle.
   *
   * ONE RULE: DOUBLE WHAT WE PAY.
   * ─────────────────────────────
   *     list price = what PowerBody charge us × markupOnCost, rounded to .99
   *
   * That is the whole model, and it is deliberately something we own. The
   * previous version worked backwards from the supplier's RRP, which made every
   * price in the catalogue depend on a number that is only ever a *suggestion* —
   * one PowerBody can change, that varies by brand, and that some products don't
   * carry at all.
   *
   * Pricing from cost also happens to land in the same place. Across the
   * catalogue their RRP is about 1.94× their wholesale, so doubling what we pay
   * puts us within a few percent of the market anyway — we just get there by a
   * rule we can explain in a sentence instead of by inheriting theirs.
   *
   * The supplier's RRP plays no part at all — it is stored as a was-price and
   * nothing reads it. It was briefly kept as a cross-check, but a flag nobody
   * acts on is just another number on a screen.
   */
  listPricing: {
    /**
     * What we multiply the supplier's price by to get our shelf price.
     *
     * 2.0 keeps roughly a fifth of a subscriber's order as contribution after
     * postage, card fees, returns and — when PowerBody charge it — the VAT on
     * our costs (`vat.supplierChargesVat`). Below about 1.9 the margin
     * gets thin enough that a single bad delivery band wipes it out; much above
     * 2.1 and most of the catalogue prices above what the brands themselves
     * recommend, which is the thing customers can check in ten seconds.
     */
    markupOnCost: 2.0,
    /**
     * Round list prices DOWN to a .99 ending. Retail convention, and down rather
     * than to nearest because rounding up can quietly turn a saving into a
     * markup.
     */
    roundTo99: true,
  },

  /**
   * The Good-price model — how we turn a supplier asset price into a sell price.
   *
   * The model prices for the WORST case rather than the average one: a member
   * who lands on the biggest subscription bundle (so the deepest subscribe-&-save
   * rate), takes the average first-month discount, and cancels at the earliest
   * point. If a price makes money there it makes money everywhere.
   * See `lib/pricing/good-price.ts`.
   */
  goodPricing: {
    /**
     * Months of subscription revenue to judge a price over. null = how long a
     * customer actually stays (`orderMix.averageRetentionMonths`).
     *
     * This used to fall back to `minSubscriptionMonths` — the earliest anyone
     * could leave — and that produced prices roughly DOUBLE the market, because
     * it asked the first month alone to carry the full target margin after both
     * the deepest bundle discount and the intro offer. See `pricingHorizonMonths`.
     */
    horizonMonths: null as number | null,
    /**
     * Assume we eat the delivery rather than collect it. True is the honest
     * worst case: a subscription that clears `freeDeliveryThreshold` pays us
     * nothing for postage beyond the blended Highlands surcharge, and that is
     * the common outcome.
     */
    assumeFreeDelivery: true,
  },

  // ── Product changes (unavailability + supplier price moves) ──
  // See docs/PRODUCT_CHANGES_SPEC.md. Consumed by lib/changes/*.
  /** What happens by default when a product becomes unavailable. The member
   *  chooses at checkout; this is the option pre-selected for them. */
  defaultChangePolicy: 'auto-swap' as 'auto-swap' | 'remove',
  /**
   * How far a replacement's unit price may sit from the original's before it
   * stops counting as "the closest equivalent" (0–1). A swap never RAISES the
   * member's monthly (the price is capped at what they already pay), so this
   * bounds what we might absorb on their behalf.
   */
  substitutionPriceTolerancePct: 0.15,
  /** A supplier price move beyond this (0–1) raises a price-change event. */
  priceChangeThresholdPct: 0.02,
  /**
   * Days of notice before an increased price may bill. UK subscription rules
   * require clear advance notice and a free exit — see docs/PRODUCT_CHANGES_SPEC.md.
   */
  priceChangeNoticeDays: 30,
  /** Consecutive supplier syncs a SKU must be absent for before it counts as
   *  discontinued rather than temporarily out of stock. */
  discontinuedAfterMissedSyncs: 3,
  /**
   * How long a founder gets to override a change before the system applies the
   * member's own policy anyway. This is a review window, never a blocking gate:
   * an untouched event still resolves. 0 = apply immediately.
   */
  founderReviewHours: 24,

  /** First-cycle intro offer. */
  introOffer: {
    /**
     * Discount on the first month, 0–1 (e.g. 0.5 = 50% off). 0 disables it.
     * In force whenever the scratch-to-reveal card is off — which it now is.
     *
     * ZERO, and it has to be set deliberately alongside `scratchReveal.enabled`.
     * This was 0.5 while the card ran, where it was unreachable. Switching the
     * card off on its own would therefore not have removed the first-month
     * discount — it would have replaced a rationed ~15% average with a flat 50%
     * for everybody, and no check would have complained, because a loss-making
     * first month is promotional by design and the lifetime figure still pays.
     * Measured on a £90 three-item box: 15% card → we keep £5.78 on the first
     * month; a flat 50% → we LOSE £18.88.
     *
     * Zero rather than a flat 15% because a partner's code is now meant to be
     * the only extra discount on the site. That is a conversion change and not
     * just a mechanic change: every first order used to carry ~15% off, and
     * non-partner traffic no longer gets any of it. At 0% we keep £16.58 on that
     * same first month, £10.80 more than the card was costing.
     */
    firstMonthDiscount: 0,
    /**
     * The blended first-month discount we're willing to give away, 0–1 — the
     * single number the business actually controls.
     *
     * Scratch cards are allocated to land the average discount ACROSS MEMBERS
     * WHO ACTUALLY CHECK OUT on this figure: set 0.18 and the mix of 50/25/10%
     * cards granted will average ~18%, whatever the split ends up being. It
     * governs claims, not reveals — cards revealed by people who never buy cost
     * nothing and don't count. See `lib/stack-blueprint/intro-allocation.ts`.
     *
     * Raise it to hand out more of the headline 50% cards; lower it and 50%
     * becomes vanishingly rare. Setting it at or above the top outcome grants
     * that outcome to everyone; at or below the bottom one, likewise.
     */
    effectiveFirstMonthDiscount: 0.15,
    /**
     * Whether the first-month discount is capped by `marginFloorPct`.
     *
     * FALSE, deliberately. The floor exists to stop the ONGOING price drifting
     * below what a product costs; the intro offer is a different animal — a
     * rationed, one-month acquisition cost the business has explicitly signed
     * off as loss-making on the rare deep cards.
     *
     * Leaving the floor switched on here doesn't prevent the loss, it prevents
     * the OFFER: a 40% card on the biggest bundle asks for 52% off, the floor
     * allows 43%, and the member sees a smaller discount than the one they just
     * scratched. Advertising a number and quietly delivering a smaller one is
     * worse than either paying it or not offering it.
     *
     * What still has to hold is the WHOLE SUBSCRIPTION — see
     * `lib/pricing/scenarios.ts`, where month one is promotional and the
     * lifetime is the test.
     */
    respectMarginFloor: false,
    /**
     * Scratch-to-reveal intro: instead of one fixed first-month discount, the
     * member scratches a card to reveal theirs, drawn at random from these
     * weighted outcomes. Probability of an outcome = its weight ÷ the sum of all
     * weights. Set `enabled: false` to fall back to the flat
     * `firstMonthDiscount` above.
     *
     * 40% is the rare top prize — the everyday outcomes (20% / 10%) are 20×
     * more likely between them (weights 8 + 12 against 1, so 40% lands about
     * 1 draw in 21). Keep that ratio in mind when editing: the weights are
     * relative, so raising one lowers everything else's odds.
     *
     * WHY NOT 50/25/10. Under the old card, 52% OF FIRST MONTHS LOST MONEY —
     * the top prize and the 25% card, which was half of all draws. Expected
     * value was positive but carried entirely by the 10% outcome, and the 25%
     * card was what the old partner floor forced onto every attributed order.
     * A loss-making first month is fine when the subscription pays it back;
     * a loss-making MEDIAN first month is an acquisition cost nobody chose.
     * The shape is unchanged — rare big prize, two everyday outcomes — but the
     * middle rung now makes money and the worst case is ~£14 better on a
     * Complete stack.
     */
    scratchReveal: {
      /**
       * OFF. The partner programme replaces it: a partner's code is the only
       * extra discount on the site, so a site-wide intro giveaway sitting behind
       * it would both dilute what a partner can promise and stack on top of the
       * commission we pay them for the same order.
       *
       * The outcomes below are kept, not deleted — they are the tuned shape
       * (rare big prize, two everyday outcomes, profitable median) and rebuilding
       * that from memory would be worse than leaving it switched off. Turning
       * this back on restores exactly what ran before; check
       * `firstMonthDiscount` is what you want when you turn it off again.
       */
      enabled: false,
      outcomes: [
        { discount: 0.4, weight: 1 },
        { discount: 0.2, weight: 8 },
        { discount: 0.1, weight: 12 },
      ] as ScratchOutcome[],
    },
  },
}

/** One possible scratch-to-reveal first-month discount and its relative weight. */
export interface ScratchOutcome {
  /** Discount on the first month, 0–1 (e.g. 0.5 = 50% off). */
  discount: number
  /** Relative likelihood — probability is weight ÷ sum of all weights. */
  weight: number
}

// ─── Runtime config resolution (portal-overridable) ──────────────────────────
// PRICING_CONFIG holds the defaults. The portal can override any of it at
// runtime; getPricingConfig() returns the merged, current config. With no
// overrides it equals the defaults, so behaviour is unchanged until edited.

export type PricingConfig = typeof PRICING_CONFIG

/**
 * Portal overrides: any subset of the pricing config. `introOffer` may itself be
 * partial (e.g. change just the flat discount, or just the scratch outcomes) —
 * recomputeConfig shallow-merges it onto the defaults.
 */
type NestedKeys =
  | 'introOffer' | 'delivery' | 'goodPricing' | 'vat'
  | 'paymentFees' | 'returns' | 'supplierAccount' | 'partners' | 'orderMix' | 'listPricing'
  | 'lastChance'

export type PricingOverrides = Partial<Omit<PricingConfig, NestedKeys>> & {
  [K in NestedKeys]?: Partial<PricingConfig[K]>
}

let _overrides: PricingOverrides = {}
let _current: PricingConfig = PRICING_CONFIG

/** The delivery fields the weight-based model replaced (see `deliveryModel`). */
const DELIVERY_MODEL_1_FIELDS = ['freeDeliveryThreshold', 'minOrderValue', 'minSubscriptionMonthly'] as const
const DELIVERY_MODEL_1_DELIVERY_FIELDS = ['services', 'customerRates', 'zone2Surcharge'] as const

/**
 * Saved settings with the delivery fields of an older model taken out, so the
 * defaults apply. Anything else saved stays as it is.
 */
export function withCurrentDeliveryModel(overrides: PricingOverrides): PricingOverrides {
  if ((overrides.deliveryModel ?? 1) >= PRICING_CONFIG.deliveryModel) return overrides
  const next: PricingOverrides = { ...overrides }
  for (const k of DELIVERY_MODEL_1_FIELDS) delete next[k]
  if (next.delivery) {
    const delivery = { ...next.delivery }
    for (const k of DELIVERY_MODEL_1_DELIVERY_FIELDS) delete delivery[k]
    next.delivery = delivery
  }
  return next
}

/** A saved rate card is used only if every line is a weight-banded one. */
function savedServices(services: DeliveryService[] | undefined): DeliveryService[] | null {
  if (!Array.isArray(services) || services.length === 0) return null
  return services.every((s) => s && typeof s === 'object' && 'maxGrams' in s && typeof s.price === 'number') ? services : null
}

function recomputeConfig() {
  const overrides = _overrides
  _current = {
    ...PRICING_CONFIG,
    ...overrides,
    deliveryModel: PRICING_CONFIG.deliveryModel,
    introOffer: { ...PRICING_CONFIG.introOffer, ...(overrides.introOffer ?? {}) },
    delivery: {
      ...PRICING_CONFIG.delivery,
      ...(overrides.delivery ?? {}),
      // A rate card is replaced wholesale or not at all — merging two lists of
      // services by key would silently resurrect a carrier that was removed.
      services: savedServices(overrides.delivery?.services) ?? PRICING_CONFIG.delivery.services,
    },
    goodPricing: { ...PRICING_CONFIG.goodPricing, ...(overrides.goodPricing ?? {}) },
    vat: { ...PRICING_CONFIG.vat, ...(overrides.vat ?? {}) },
    paymentFees: { ...PRICING_CONFIG.paymentFees, ...(overrides.paymentFees ?? {}) },
    returns: { ...PRICING_CONFIG.returns, ...(overrides.returns ?? {}) },
    supplierAccount: { ...PRICING_CONFIG.supplierAccount, ...(overrides.supplierAccount ?? {}) },
    partners: { ...PRICING_CONFIG.partners, ...(overrides.partners ?? {}) },
    listPricing: { ...PRICING_CONFIG.listPricing, ...(overrides.listPricing ?? {}) },
    lastChance: { ...PRICING_CONFIG.lastChance, ...(overrides.lastChance ?? {}) },
    orderMix: {
      ...PRICING_CONFIG.orderMix,
      ...(overrides.orderMix ?? {}),
      levelMix: { ...PRICING_CONFIG.orderMix.levelMix, ...(overrides.orderMix?.levelMix ?? {}) },
    },
    bundleTiers: overrides.bundleTiers ?? PRICING_CONFIG.bundleTiers,
    subscriptionTiers: overrides.subscriptionTiers ?? PRICING_CONFIG.subscriptionTiers,
    budgetCaps: overrides.budgetCaps ?? PRICING_CONFIG.budgetCaps,
    levelSubscriptionDiscount: {
      ...PRICING_CONFIG.levelSubscriptionDiscount,
      ...(overrides.levelSubscriptionDiscount ?? {}),
    },
    // Per LEVEL, not per field. A band whose ceiling was overridden and whose
    // target was not is not a band, it is two settings from different eras
    // sitting in one object — and `min > target > max` is the invariant the
    // fill relies on.
    tierBands: { ...PRICING_CONFIG.tierBands, ...(overrides.tierBands ?? {}) },
    tierSizes: { ...PRICING_CONFIG.tierSizes, ...(overrides.tierSizes ?? {}) },
  }
}

/** Replace the current pricing overrides (portal save / client sync). */
export function setPricingOverrides(overrides: PricingOverrides): void {
  _overrides = overrides ?? {}
  recomputeConfig()
}

export function getPricingOverrides(): PricingOverrides {
  return _overrides
}

/** The current pricing config — defaults merged with any portal overrides. */
export function getPricingConfig(): PricingConfig {
  return _current
}

/** Clear all overrides (back to defaults). */
export function resetPricingOverrides(): void {
  _overrides = {}
  _current = PRICING_CONFIG
}

// ─── First-month intro / scratch-to-reveal ───────────────────────────────────
// The first-month discount is either a flat rate (`firstMonthDiscount`) or,
// when scratch-to-reveal is enabled, one the member reveals by scratching a
// card — drawn at random from `scratchReveal.outcomes` weighted by `weight`.

/** Whether the scratch-to-reveal intro is enabled and has at least one outcome. */
export function scratchRevealEnabled(config = getPricingConfig()): boolean {
  const sr = config.introOffer.scratchReveal
  return !!sr?.enabled && sr.outcomes.length > 0
}

/** The configured scratch outcomes (empty when scratch-to-reveal is off). */
export function scratchOutcomes(config = getPricingConfig()): ScratchOutcome[] {
  return scratchRevealEnabled(config) ? config.introOffer.scratchReveal.outcomes : []
}

/**
 * Draw one first-month discount from the weighted scratch outcomes. `rng` is
 * injectable (defaults to Math.random) so the draw is deterministic in tests.
 * Falls back to the flat `firstMonthDiscount` when scratch-to-reveal is off.
 */
export function rollScratchDiscount(config = getPricingConfig(), rng: () => number = Math.random): number {
  const outcomes = scratchOutcomes(config)
  if (outcomes.length === 0) return config.introOffer.firstMonthDiscount
  const totalWeight = outcomes.reduce((s, o) => s + Math.max(0, o.weight), 0)
  if (totalWeight <= 0) return outcomes[0].discount
  let roll = rng() * totalWeight
  for (const o of outcomes) {
    roll -= Math.max(0, o.weight)
    if (roll < 0) return o.discount
  }
  return outcomes[outcomes.length - 1].discount
}

/** Whether `rate` is one of the configured scratch outcomes (guards against tampering). */
export function isValidScratchDiscount(rate: number, config = getPricingConfig()): boolean {
  return scratchOutcomes(config).some((o) => o.discount === rate)
}

/**
 * The first-month discount actually in force, whatever mechanism is running.
 *
 * READ THIS RATHER THAN THE CONFIG FIELDS. `effectiveFirstMonthDiscount` is the
 * *scratch card's budget* — the average the rationed draw aims at — and it stays
 * set whether or not the card is switched on. The pricing model used to read it
 * directly, which meant every floor and scenario went on assuming a ~15% first
 * month after the card was turned off, in whichever direction the flat rate had
 * been left. With the flat fallback at 50% that understated the giveaway by 35
 * points and nothing warned about it.
 *
 * Card on → the budget the draw is aimed at. Card off → the flat rate.
 */
export function effectiveIntroDiscount(config = getPricingConfig()): number {
  return scratchRevealEnabled(config)
    ? config.introOffer.effectiveFirstMonthDiscount
    : config.introOffer.firstMonthDiscount
}

/**
 * The deepest first month anyone can actually get — the worst case the margin
 * floor has to survive. The top card while the card runs; the flat rate once it
 * doesn't.
 */
export function deepestIntroDiscount(config = getPricingConfig()): number {
  const outcomes = scratchOutcomes(config)
  return outcomes.length > 0
    ? Math.max(0, ...outcomes.map((o) => o.discount))
    : Math.max(0, config.introOffer.firstMonthDiscount)
}

/**
 * The first-month outcomes to model, as {discount, weight} pairs.
 *
 * The card's outcomes when it runs, and a single certain outcome at the flat
 * rate when it doesn't — so anything reasoning about "what do first months look
 * like" keeps working across the switch instead of silently modelling a deal
 * that is no longer offered.
 */
export function introOutcomesForModelling(config = getPricingConfig()): ScratchOutcome[] {
  const outcomes = scratchOutcomes(config)
  if (outcomes.length > 0) return outcomes
  return [{ discount: config.introOffer.firstMonthDiscount, weight: 1 }]
}

/**
 * The first-month discount to actually apply. A member-revealed `override` is
 * honoured only when it's a valid scratch outcome; anything else falls back to
 * the flat `firstMonthDiscount`. Pass `override: 0` to explicitly apply no intro
 * (e.g. before the member has scratched their card).
 */
export function resolveIntroDiscount(override: number | null | undefined, config = getPricingConfig()): number {
  if (override == null) return scratchRevealEnabled(config) ? 0 : config.introOffer.firstMonthDiscount
  if (override === 0) return 0
  if (scratchRevealEnabled(config)) return isValidScratchDiscount(override, config) ? override : 0
  return config.introOffer.firstMonthDiscount
}

// ─── Discount tiers & margin helpers ─────────────────────────────────────────

/** Best-qualifying tier for an order. Returns the highest discount it unlocks. */
export function resolveTier(
  tiers: DiscountTier[],
  subtotal: number,
  itemCount: number,
): { pct: number; tier: DiscountTier | null } {
  let best: DiscountTier | null = null
  for (const t of tiers) {
    const meetsSubtotal = t.minSubtotal == null || subtotal >= t.minSubtotal
    const meetsItems = t.minItems == null || itemCount >= t.minItems
    if (meetsSubtotal && meetsItems && (!best || t.discountPct > best.discountPct)) best = t
  }
  return { pct: best?.discountPct ?? 0, tier: best }
}

/** A rate from anywhere, forced into 0–1. Anything else reads as no discount. */
export function clampRate(pct: number | null | undefined): number {
  if (pct == null || !Number.isFinite(pct)) return 0
  return Math.min(1, Math.max(0, pct))
}

/**
 * The first month's discount **measured off the already-subscribed price**.
 *
 * A partner's code takes its rate off the LIST price and replaces the
 * subscribe-&-save rung for that one month — "25% off" means 25% off what the
 * products cost, not 25% off a number that already had 20% taken off it. Months
 * two onwards revert to the rung, untouched.
 *
 * Everything downstream (the per-line first-month calculation, Stripe's
 * single-cycle coupon) works off `flatMonthly`, which is post-rung. So the code
 * has to be restated as the rate that lands the same price from there:
 *
 *     list 100 → rung 20% → subscribed 80 → code 25% off list → 75
 *     75 off 80 is 6.25%, which is 1 − (1 − 0.25) / (1 − 0.20)
 *
 * `Math.max` against the intro offer rather than compounding, for the same
 * reason the bundle tier is replaced rather than stacked: a code states one
 * number and that number is what a follower gets. And max rather than "the code
 * wins" so a deeper intro offer can never make a code cost someone money.
 */
export function firstMonthRate(
  introRate: number | null | undefined,
  partnerPct: number | null | undefined,
  subscriptionRate: number | null | undefined,
): number {
  const intro = clampRate(introRate)
  const code = clampRate(partnerPct)
  if (code === 0) return intro

  const rung = clampRate(subscriptionRate)
  // A 100% rung means the subscribed price is already zero, so there is nothing
  // left for a code to take off — and the division below would not survive it.
  const equivalent = rung >= 1 ? 0 : Math.max(0, 1 - (1 - code) / (1 - rung))
  // Six places, not four. The division rarely lands clean — 25% off list from a
  // 20% rung is 0.062500000000000056 — and money is rounded to the penny
  // downstream, so a rate a hair under the true one rounds a £84.375 first month
  // DOWN to £84.37 instead of up. Six places is past anything a price can carry
  // and still kills the float dust.
  return Math.round(Math.max(intro, equivalent) * 1e6) / 1e6
}

/** Cost of one unit — explicit, or estimated from price. */
export function unitCostOf(product: Pick<CatalogueProduct, 'cost' | 'basePrice'>, unitPrice: number, config = getPricingConfig()): number {
  if (product.cost != null) return product.cost
  return Math.round(unitPrice * config.defaultCostRatio * 100) / 100
}

/**
 * Apply a discount to a unit price, but never below the margin floor: what the
 * product really costs us, plus `marginFloorPct`. The floor is capped at the
 * list price, so a product whose cost is already above the floor simply gets no
 * discount (never a markup).
 *
 * `cost` is PowerBody's price, ex VAT. The floor counts VAT on it, because the
 * shelf price it is compared with does: unregistered, we pay their VAT and
 * can't reclaim it; registered, the shelf price carries VAT we hand over. Only
 * unregistered with `supplierChargesVat` off is the ex-VAT price the whole cost.
 * `vatRate` is the product's own rate (null for the standard rate), so a
 * zero-rated food isn't held to a floor 20% too high.
 */
export function discountWithFloor(unitPrice: number, rate: number, cost: number, config = getPricingConfig(), vatRate?: number | null): number {
  const discounted = unitPrice * (1 - rate)
  const vat = config.vat.registered || config.vat.supplierChargesVat ? (vatRate ?? config.vat.standardRate) : 0
  const floor = Math.min(unitPrice, cost * (1 + vat) * (1 + config.marginFloorPct))
  return Math.max(discounted, floor)
}

// ─── Per-bundle price caps ────────────────────────────────────────────────────

/** The hard discounted one-off cap (£) for a budget tier, or null when uncapped. */
export function budgetCapFor(budget: Budget | null, config = getPricingConfig()): number | null {
  if (!budget) return null
  return config.budgetCaps[budget] ?? null
}

/**
 * The discounted one-off total for a set of (price, cost) lines: the best
 * qualifying bundle-tier discount applied per line with the margin floor — the
 * SAME maths `calculatePricing` uses for `oneOffTotal`, so the cap enforced at
 * selection/personalisation time matches the price shown at the reveal.
 */
export function discountedOneOffTotal(
  lines: { price: number; cost: number }[],
  config = getPricingConfig(),
): number {
  return priceOneOffLines(lines, config).total
}

/** One line of a priced one-off order. */
export interface OneOffPricedLine {
  /** List price of one unit, before any discount. */
  unitPrice: number
  /**
   * What one unit is actually charged, after the bundle tier and the margin
   * floor. Rounded to whole pence, because this is the number handed to Stripe
   * as `unit_amount` — anything finer than a penny does not survive the trip.
   */
  discountedUnitPrice: number
  quantity: number
  /** `discountedUnitPrice × quantity`. */
  lineTotal: number
}

export interface OneOffPricing {
  lines: OneOffPricedLine[]
  /** Undiscounted order value — what the tier qualification is measured against. */
  subtotal: number
  /** What the customer pays. */
  total: number
  /** `subtotal − total`. */
  discount: number
  /** The qualifying tier rate, 0–1. */
  tierPct: number
  tierLabel: string | null
  /** The partner code's own rate, 0–1. Zero when no code was used. */
  partnerPct: number
  /**
   * What actually comes off each line before the floor, 0–1.
   *
   * The DEEPER of the tier and the code, not the two compounded — a code
   * replaces the discount the basket had earned rather than adding to it. So a
   * £50+ basket on the 8% tier with a 25% code pays 25% off, not 31%.
   */
  combinedPct: number
}

/**
 * Price a one-off order: the bundle tier applied per line, floored at the
 * margin, quantity-aware.
 *
 * **This is the single definition of what a one-off order costs**, and it exists
 * because there used to be two. The quiz displayed `calculatePricing().oneOffTotal`
 * — tier-discounted — while `/api/cart` billed Stripe the raw sum of variant
 * prices, so a stack shown at £96 was charged at £120. The shop had the mirror
 * problem: it displayed a raw subtotal and never applied the configured tiers at
 * all, so shop customers silently never received a discount the config said they
 * had earned.
 *
 * Both the display and the Stripe line items now come from here, so they cannot
 * disagree. Rounding is per-unit rather than on the total, because that is what
 * Stripe actually charges: `unit_amount × quantity`. Summing unrounded prices
 * and rounding once would produce a displayed total the card never matches.
 */
export function priceOneOffLines(
  lines: { price: number; cost: number; quantity?: number }[],
  config = getPricingConfig(),
  /**
   * A partner code's rate, 0–1, already validated by `redeemPartnerCode`.
   *
   * REPLACES the bundle tier rather than stacking on top of it — see
   * `docs/PARTNER_PROGRAMME_BUILD.md` §0 D2. The margin floor below still
   * applies underneath.
   */
  partnerPct = 0,
): OneOffPricing {
  const round = (n: number) => Math.round(n * 100) / 100
  const qtyOf = (l: { quantity?: number }) => Math.max(1, Math.round(l.quantity ?? 1))

  // Qualification is measured on the UNDISCOUNTED order — the tier is what the
  // basket has earned, not what it costs after earning it. A partner's code does
  // not change what the basket earned, so it plays no part here either.
  const subtotal = lines.reduce((s, l) => s + l.price * qtyOf(l), 0)
  const itemCount = lines.reduce((n, l) => n + qtyOf(l), 0)
  const { pct, tier } = resolveTier(config.bundleTiers, subtotal, itemCount)

  const partner = clampRate(partnerPct)
  // The deeper of the two, not the two compounded. A code replaces whatever the
  // basket had earned, so "25% off" is the whole story a partner has to tell —
  // not "25% off, compounded with a tier you would have to work out from the
  // receipt". `Math.max` rather than "the code wins" so a founder who sets a
  // tier deeper than a code cannot turn that code into a penalty.
  const combined = Math.max(pct, partner)

  const priced: OneOffPricedLine[] = lines.map((l) => {
    const quantity = qtyOf(l)
    const discountedUnitPrice = round(discountWithFloor(l.price, combined, l.cost, config))
    return {
      unitPrice: round(l.price),
      discountedUnitPrice,
      quantity,
      lineTotal: round(discountedUnitPrice * quantity),
    }
  })

  const total = round(priced.reduce((s, l) => s + l.lineTotal, 0))
  return {
    lines: priced,
    subtotal: round(subtotal),
    total,
    discount: round(subtotal - total),
    tierPct: pct,
    tierLabel: tier?.label ?? null,
    partnerPct: partner,
    combinedPct: combined,
  }
}

// ─── Subscription qualification & resolution ─────────────────────────────────

/**
 * Whether a product is itself a sensible monthly subscription item: flagged
 * subscriptionEligible AND lasting roughly a month. Products that fail this
 * should be mapped to a monthly refill via `subscriptionProductId`.
 */
export function qualifiesForSubscription(
  product: Pick<CatalogueProduct, 'subscriptionEligible' | 'servings'>,
  config = getPricingConfig(),
): boolean {
  return (
    product.subscriptionEligible &&
    product.servings <= config.maxSubscriptionServings
  )
}

/**
 * Resolve the product that should be billed/shipped monthly when `product` is
 * put on subscription. Falls back to the product itself when no (valid) mapping
 * is set, so the monthly plan is always available.
 */
export function getSubscriptionProduct(
  product: CatalogueProduct,
  catalogue: CatalogueProduct[],
): CatalogueProduct {
  const mappedId = product.subscriptionProductId
  if (mappedId && mappedId !== product.id) {
    const mapped = catalogue.find((p) => p.id === mappedId)
    if (mapped) return mapped
    // Mapping set but not found in catalogue — fall back to self.
  }
  return product
}

// ─── Consumption → monthly quantity ──────────────────────────────────────────

/** Approximate training sessions per month, from the quiz training frequency. */
export function workoutsPerMonth(answers?: QuizAnswers | null): number {
  switch (answers?.trainingFrequency) {
    case '1-2x': return 6
    case '3-4x': return 15
    case '5-6x': return 24
    case 'daily': return 30
    default: return 12 // unknown → assume ~3×/week
  }
}

/**
 * The consumption protocol for a product — explicit if set, otherwise derived
 * from its stack slots (energy/hydration are taken per-workout, the rest daily)
 * and servings (servings per container at the normal dose).
 */
export function resolveConsumption(product: CatalogueProduct): { cadence: ConsumptionCadence; servingsPerUnit: number } {
  if (product.consumption) return product.consumption
  const perWorkout = product.stackSlots.some((s) => s === 'energy' || s === 'hydration')
  return {
    cadence: perWorkout ? 'per-workout' : 'daily',
    servingsPerUnit: product.servings > 0 ? product.servings : DAYS_PER_MONTH,
  }
}

// ─── Rhythm sizing — the single source of truth for monthly occasions ─────────
// Each product is sized to HOW IT'S CONSUMED, so the plan and the priced box
// always agree. Untagged products resolve to the previous behaviour
// (daily → 30, else training sessions/month).

const WEEKS_PER_MONTH = 4.345
const AS_NEEDED_FLOOR = 4
const AS_NEEDED_CAP = 20

function asNeededWeekly(freq: 'often' | 'sometimes' | 'rarely'): number {
  return freq === 'often' ? 4 : freq === 'rarely' ? 1 : 2
}

/** Monthly occasions for a product from its consumption rhythm + the answers. */
export function occasionsPerMonthFor(product: CatalogueProduct, answers?: QuizAnswers | null): number {
  const c = product.consumption
  const cadence: ConsumptionCadence = c?.cadence ?? resolveConsumption(product).cadence
  if (cadence === 'per-workout') return Math.max(1, workoutsPerMonth(answers))
  if (cadence === 'as-needed') {
    const trigger = c?.asNeededTrigger
    const freq = (trigger && answers?.asNeeded?.[trigger]) || 'sometimes'
    return Math.min(AS_NEEDED_CAP, Math.max(AS_NEEDED_FLOOR, Math.round(asNeededWeekly(freq) * WEEKS_PER_MONTH)))
  }
  const daysPerWeek = c?.daysPerWeek ?? 7
  return daysPerWeek >= 7 ? DAYS_PER_MONTH : Math.round(daysPerWeek * WEEKS_PER_MONTH)
}

// ─── How much each time ──────────────────────────────────────────────────────
// One place decides how many servings someone takes each time, and everything
// that sizes, prices or words a product asks it (`servingsEachTime`).
//
//   The founders set it, per product (`consumption`): how many at a time
//   (`perTake`, 1 when unset), the most a member can choose (`maxPerTake`,
//   twice that when unset), and whether it follows body weight
//   (`scalesWithWeight`, off unless ticked). Nothing is multiplied behind
//   their back: a protein bar is one bar, whatever someone weighs.
//
//   A member's own choice is a number of servings each time, in steps the
//   product can be taken in: halves for a powder or a liquid, whole ones for
//   everything else (half a bar or half a capsule is nobody's dose).
//
//   Plans made before held one of three levels. They keep their meaning:
//   'standard' is the founders' amount, 'heavy' twice it (within the maximum),
//   'light' half of it where the product can be split.

export const USAGE_LEVELS = ['light', 'standard', 'heavy'] as const
export type UsageLevel = (typeof USAGE_LEVELS)[number]
/** What a member chose: servings each time. Plans from before hold one of the three levels. */
export type Usage = number | UsageLevel

export const DEFAULT_USAGE_LEVEL: UsageLevel = 'standard'

export const isUsageLevel = (v: unknown): v is UsageLevel => typeof v === 'string' && (USAGE_LEVELS as readonly string[]).includes(v)
/** A usage from outside (a browser, a stored plan): a level, a positive number, or nothing. */
export function cleanUsage(v: unknown): Usage | undefined {
  if (isUsageLevel(v)) return v
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 20 ? v : undefined
}

/** Whether a product can be taken in halves: a powder or a liquid can, a bar or a capsule can't. */
export function canSplit(product: Pick<CatalogueProduct, 'formats'>): boolean {
  return (product.formats ?? []).some((f) => /powder|liquid|drink|gel/i.test(f))
}

/**
 * Body weight, for a product the founders have ticked to follow it (protein
 * powder, say): heavier bands take more each time. Nothing else changes with
 * weight, and an unset weight is the founders' amount.
 */
export function bodyWeightFactor(answers?: Pick<QuizAnswers, 'weightBand'> | null): number {
  switch (answers?.weightBand) {
    case 'under-60': return 0.8
    case '90-105': return 1.5
    case '105-plus': return 1.75
    default: return 1 // 60–75, 75–90, or unset
  }
}

/** The founders' settings for a product's amount, with the defaults filled in. */
export function takeSettings(product: Pick<CatalogueProduct, 'consumption' | 'formats'>): { perTake: number; maxPerTake: number; step: number; scalesWithWeight: boolean } {
  const step = canSplit(product) ? 0.5 : 1
  const c = product.consumption
  const perTake = c?.perTake && c.perTake > 0 ? roundTo(c.perTake, step) : 1
  const maxPerTake = Math.max(perTake, c?.maxPerTake && c.maxPerTake > 0 ? roundTo(c.maxPerTake, step) : perTake * 2)
  return { perTake, maxPerTake, step, scalesWithWeight: Boolean(c?.scalesWithWeight) }
}

function roundTo(n: number, step: number): number {
  return Math.max(step, Math.round(n / step) * step)
}

/** The amounts a member can pick from: from one step up to the founders' maximum. */
export function takeSteps(product: Pick<CatalogueProduct, 'consumption' | 'formats'>): number[] {
  const { maxPerTake, step } = takeSettings(product)
  const out: number[] = []
  for (let n = step; n <= maxPerTake + 1e-9; n += step) out.push(Math.round(n * 100) / 100)
  return out
}

/** The founders' amount for this person: their `perTake`, by body weight only where they ticked it, within the maximum. */
export function defaultTake(product: Pick<CatalogueProduct, 'consumption' | 'formats'>, answers?: Pick<QuizAnswers, 'weightBand'> | null): number {
  const { perTake, maxPerTake, step, scalesWithWeight } = takeSettings(product)
  return Math.min(maxPerTake, roundTo(perTake * (scalesWithWeight ? bodyWeightFactor(answers) : 1), step))
}

/** Servings each time, for this product, person and choice. The one place this is decided. */
export function servingsEachTime(
  product: Pick<CatalogueProduct, 'consumption' | 'formats'>,
  usage?: Usage | null,
  answers?: Pick<QuizAnswers, 'weightBand'> | null,
): number {
  const { maxPerTake, step } = takeSettings(product)
  const base = defaultTake(product, answers)
  if (typeof usage === 'number' && Number.isFinite(usage) && usage > 0) return Math.min(maxPerTake, roundTo(usage, step))
  if (usage === 'heavy') return Math.min(maxPerTake, base * 2)
  if (usage === 'light') return step < 1 ? roundTo(base / 2, step) : base
  return base
}

/** How a product is sized into a subscription line: cadence + ship schedule. */
export interface LineSizing {
  cadence: ConsumptionCadence
  /** Servings in one container. */
  servingsPerUnit: number
  /** Times taken per month (~30 daily, training sessions/month per-workout). */
  occasionsPerMonth: number
  /** The member's choice applied (servings each time, or a level from an older plan; 'standard' when unset). */
  usageLevel: Usage
  /** Units sent each shipment. */
  unitsPerShipment: number
  /** Ship cadence in months. */
  shipEveryMonths: number
  /** Average units consumed per month (unitsPerShipment / shipEveryMonths). */
  monthlyUnits: number
  /**
   * How many months one unit lasts at this usage, unrounded. For words ("one
   * lasts you about 10 weeks"); the ship schedule above is what's priced.
   */
  monthsOneUnitLasts: number
}

/**
 * Size a product into a subscription line: derive its consumption protocol and
 * the nearest sensible ship schedule for the member's training frequency and
 * chosen usage level. Shared by `buildSubscriptionPlan` (initial stack) and the
 * hub's add/cadence helpers so every line is sized the same way.
 *
 * `usageLevel` scales servings-per-occasion (the journey's per-product slider);
 * 'standard' reproduces the previous one-serving-per-occasion default.
 */
export function sizeConsumption(
  product: CatalogueProduct,
  answers?: QuizAnswers | null,
  config = getPricingConfig(),
  usageLevel: Usage = DEFAULT_USAGE_LEVEL,
  occasionsOverride?: number,
): LineSizing {
  const { cadence, servingsPerUnit } = resolveConsumption(product)
  const occasionsPerMonth = occasionsOverride ?? occasionsPerMonthFor(product, answers)
  const servingsPerOccasion = servingsEachTime(product, usageLevel, answers)
  const servingsPerMonth = occasionsPerMonth * servingsPerOccasion
  const monthsOneUnitLasts = servingsPerMonth > 0 ? servingsPerUnit / servingsPerMonth : config.maxDeliveryMonths

  /*
    Never run out, never stockpile. Each delivery comes about when the last one
    runs out: a tub that lasts 2½ months comes every 2½ months on average, in
    the box before it would run out (`clock`: 2, 5, 7, 10…), and the flat
    monthly charges for exactly what is used.

    This used to round to the nearest whole month, which ran the 2½-month
    products (pre-workout, electrolytes, BCAA) out about two weeks before each
    one came, and sent one unit a month of a product that lasted three weeks.
    Something that lasts under a month comes as many at a time as cover a
    month (two tubs that last three weeks each come about every six weeks).
    Nothing comes further apart than `maxDeliveryMonths`.
  */
  let unitsPerShipment: number
  if (monthsOneUnitLasts >= 1) {
    unitsPerShipment = 1
  } else {
    // Within about a day and a half of a month counts as a month.
    unitsPerShipment = Math.max(1, Math.ceil(1 / monthsOneUnitLasts - 0.05))
  }
  // Rounded DOWN to the hundredth, so a rhythm is never later than the run-out.
  const shipEveryMonths = Math.min(
    config.maxDeliveryMonths,
    Math.max(1, Math.floor(unitsPerShipment * monthsOneUnitLasts * 100 + 1e-6) / 100),
  )

  return {
    cadence,
    servingsPerUnit,
    occasionsPerMonth,
    usageLevel,
    unitsPerShipment,
    shipEveryMonths,
    monthlyUnits: unitsPerShipment / shipEveryMonths,
    monthsOneUnitLasts: Math.round(monthsOneUnitLasts * 10000) / 10000,
  }
}

/** A single line in the monthly subscription, after deduplication. */
export interface SubscriptionLine {
  /** The monthly product that will actually be billed/shipped. */
  product: CatalogueProduct
  /** Slot ids this line fulfils — more than one when slots share a sub product. */
  coversSlotIds: string[]
  /** How the product is taken. */
  cadence: ConsumptionCadence
  /** Times taken per month: ~30 for daily, training sessions/month for per-workout. */
  occasionsPerMonth: number
  /** Servings in one container. */
  servingsPerUnit: number
  /** The member's choice for this line: servings each time, or a level from an older plan ('standard' when unset). */
  usageLevel: Usage
  /** Units sent each shipment. */
  unitsPerShipment: number
  /** Ship cadence in months (e.g. 2 = one unit every two months). */
  shipEveryMonths: number
  /** Average units consumed per month (unitsPerShipment / shipEveryMonths). */
  monthlyUnits: number
  /** How many months one unit lasts this member, unrounded (`LineSizing`). Words only. */
  monthsOneUnitLasts?: number
  /** The catalogue variant that will be billed and shipped. */
  variantId: string
  /** Undiscounted price of one unit. */
  unitPrice: number
  /** Cost of goods for one unit. */
  unitCost: number
  /** Discounted amount billed each delivery (unitsPerShipment × discounted unit price). */
  pricePerDelivery: number
  /** Amortised undiscounted monthly cost. */
  monthlyBaseline: number
  /** Amortised monthly cost after the subscription discount. */
  monthlyPrice: number
}

/**
 * One-off against subscription, on a unit a person can compare.
 *
 * ── The bug this exists for ────────────────────────────────────────────────
 * The plan chooser put "£65.28" next to "£31.57/mo" and invited the reader to
 * subtract them. Do that and you conclude subscribing costs more. It does not —
 * it is cheaper per unit at every rung, and `lib/pricing/ladder.ts` enforces
 * that as an invariant — but the two figures describe different things:
 *
 *   one-off       = one pack of each, lasting however long each pack lasts
 *   subscription  = continuous supply, priced by the month
 *
 * A stack whose shortest pack is a 30-day multivitamin runs out in a month; the
 * probiotic beside it lasts three. So the one-off column has no duration on it,
 * and comparing an undated basket to a monthly price is not a comparison. The
 * interface asserted one anyway, in the direction that made our own better
 * offer look worse.
 *
 * Everything here is derived from the plan rather than written into the copy,
 * because the honest answer differs per stack — sometimes month one is the same
 * box for less, and sometimes it is a bigger box (two tubs of protein where the
 * one-off bought one), which is a different sentence.
 */
export interface PlanComparison {
  /** Months until the FIRST item in a one-off basket runs out. */
  runsOutMonths: number
  /** What runs out first — the reason the basket is not "a month of supply". */
  firstToRunOut: string
  /** Months the longest-lasting item covers. */
  lastsMonths: number
  /** The longest-lasting item. */
  longestLasting: string
  /**
   * Whether month one of the subscription delivers the same units as the
   * one-off basket buys.
   *
   * True for the common case, and false as soon as any line ships more than one
   * unit — a heavy protein user gets two tubs where the one-off bought one. The
   * copy has to change when this is false: it is still cheaper per unit, but it
   * is no longer "the same box for less" and claiming so would be a lie the
   * reader can check by counting the tubs.
   */
  firstDeliveryIdentical: boolean
  /** What a month of the same supply costs bought one-off, at our one-off rate. */
  oneOffPerMonth: number
  /** The subscription's monthly figure. */
  subscriptionPerMonth: number
  /** Per month, positive when subscribing is cheaper. */
  perMonthSaving: number
  /** What the one-off basket costs today, for the first-delivery line. */
  oneOffToday: number
  /** What the first subscription payment is, for the same. */
  subscriptionToday: number
  /** Positive when the first delivery costs less on the subscription. */
  firstDeliverySaving: number
}

/**
 * Build the comparison. Null when there is no subscription to compare against.
 *
 * `oneOffRate` is the one-off discount actually applied to this basket (0–1), so
 * the "buying it yourself" column is priced the way we would really sell it —
 * quoting it at list would inflate our own saving.
 */
export function planComparison(
  plan: readonly SubscriptionLine[],
  opts: {
    oneOffTotal: number
    subscriptionTotal: number
    subscriptionFirstMonth: number
    oneOffDiscountRate: number
  },
): PlanComparison | null {
  if (plan.length === 0) return null

  let runsOutMonths = Infinity
  let firstToRunOut = ''
  let lastsMonths = 0
  let longestLasting = ''
  let oneOffPerMonth = 0
  let firstDeliveryIdentical = true

  for (const line of plan) {
    // `monthlyUnits` is units consumed per month, so one unit covers its
    // reciprocal — exact, and it does not round the way `shipEveryMonths` does.
    const covers = line.monthlyUnits > 0 ? 1 / line.monthlyUnits : Infinity
    const name = shortLineName(line)
    if (covers < runsOutMonths) { runsOutMonths = covers; firstToRunOut = name }
    if (covers > lastsMonths && Number.isFinite(covers)) { lastsMonths = covers; longestLasting = name }
    if (line.unitsPerShipment > 1) firstDeliveryIdentical = false
    // A month of this product, bought the one-off way.
    oneOffPerMonth += line.monthlyBaseline * (1 - opts.oneOffDiscountRate)
  }

  const round2 = (n: number) => Math.round(n * 100) / 100
  return {
    runsOutMonths: Math.round(runsOutMonths * 10) / 10,
    firstToRunOut,
    lastsMonths: Math.round(lastsMonths * 10) / 10,
    longestLasting,
    firstDeliveryIdentical,
    oneOffPerMonth: round2(oneOffPerMonth),
    subscriptionPerMonth: round2(opts.subscriptionTotal),
    perMonthSaving: round2(oneOffPerMonth - opts.subscriptionTotal),
    oneOffToday: round2(opts.oneOffTotal),
    subscriptionToday: round2(opts.subscriptionFirstMonth),
    firstDeliverySaving: round2(opts.oneOffTotal - opts.subscriptionFirstMonth),
  }
}

/**
 * How a line is taken and how often it lands — "Taken every day · 1 tub every
 * 3 months".
 *
 * Lifted out of the subscription journey so the receipt can show it too. It is
 * the clearest explanation on the site of why a monthly figure buys more than a
 * one-off basket, and it was two taps deep inside a modal most people never
 * open.
 */
export function cadenceLine(line: SubscriptionLine): string {
  const noun = (line.product.formats?.[0] ?? '').toLowerCase().includes('powder') ? 'tub' : 'pack'
  // The hub's words (`everyLabel`): "every 3 months", or "about every 11
  // weeks" for a tub that lasts 2½ months and comes in the box before it runs out.
  const count = line.unitsPerShipment > 1 ? `${line.unitsPerShipment} ${noun}s` : `1 ${noun}`
  const ship = Math.max(1, line.shipEveryMonths) === 1 ? `${count} a month` : `${count} ${everyLabel(line.shipEveryMonths)}`
  const taken =
    line.cadence === 'daily'
      ? 'every day'
      : line.cadence === 'as-needed'
        ? `when you need it (~${line.occasionsPerMonth}/mo)`
        : `on training days (~${line.occasionsPerMonth}/mo)`
  return `Taken ${taken} · ${ship}`
}

/** A product name short enough to sit in a sentence. */
function shortLineName(line: SubscriptionLine): string {
  const title = line.product.shortName?.trim() || line.product.title
  // Supplier titles run long ("Super Strong Omega 3, 500 EPA / 250 DHA, 120
  // caps"); the first clause is the name and the rest is the spec sheet.
  return (title.split(/[,(]/)[0] ?? title).trim()
}

/**
 * What the delivery timeline actually says, in a sentence.
 *
 * This used to be a hardcoded line — *"most items refill every month; longer-lasting
 * ones ship less often"* — asserted next to a timeline that frequently showed the
 * opposite. A 100-serving tub taken daily lasts three months, and with a stack of
 * those the caption was telling the member something the picture underneath it
 * contradicted. So the sentence is derived from the plan it captions, and there is
 * no arrangement of lines it can be wrong about.
 *
 * Returns null for an empty plan — there is nothing to caption.
 */
export function cadenceNote(plan: readonly SubscriptionLine[]): string | null {
  if (plan.length === 0) return null

  const monthly = plan.filter((l) => Math.max(1, l.shipEveryMonths) === 1).length
  const longer = plan.length - monthly
  // The longest gap between two boxes: a 2½-month rhythm is two or three months apart.
  const longest = Math.ceil(plan.reduce((m, l) => Math.max(m, Math.max(1, l.shipEveryMonths)), 1) - 1e-9)
  const longestRhythm = plan.reduce((m, l) => Math.max(m, Math.max(1, l.shipEveryMonths)), 1)

  if (longer === 0) {
    return plan.length === 1
      ? 'It ships every month, and the price is the same every month.'
      : 'Everything here ships every month, and the price is the same every month.'
  }

  if (monthly === 0) {
    return plan.length === 1
      ? `One delivery ${everyLabel(longestRhythm)} — the cost is spread evenly, so you pay the same each month.`
      : `Nothing here needs replacing monthly: each one arrives when it runs out, up to every ${longest} months. The cost is spread evenly across them.`
  }

  // The noun agrees with the TOTAL (always two or more in this branch, since
  // both counts are non-zero); the verb agrees with the monthly count.
  const verb = monthly === 1 ? 'ships' : 'ship'
  const rest = longer === 1
    ? 'The other lasts longer and arrives when it runs out'
    : 'The rest last longer and arrive when they run out'
  return `${monthly} of your ${plan.length} items ${verb} every month. ${rest} — up to every ${longest} months — and the cost is spread evenly, so the monthly price never moves.`
}

/**
 * Build the deduplicated monthly subscription from a blueprint: each slot's
 * product is resolved to its subscription product, and slots that resolve to
 * the SAME subscription product are merged into one line (billed once).
 * Slots whose resolved product isn't subscriptionEligible are skipped.
 */
interface RawSubLine {
  product: CatalogueProduct
  coversSlotIds: string[]
  cadence: ConsumptionCadence
  occasionsPerMonth: number
  servingsPerUnit: number
  usageLevel: Usage
  unitsPerShipment: number
  shipEveryMonths: number
  monthlyUnits: number
  monthsOneUnitLasts: number
  variant: CatalogueProduct['variants'][number] | undefined
  productRef: CatalogueProduct
  unitPrice: number
}

/** Options for building/pricing a subscription plan. */
export interface SubscriptionPlanOptions {
  /** Per-product usage level chosen in the customisation journey. */
  usageByProductId?: Record<string, Usage>
  /** The bundle/stack level, for the fixed subscribe-&-save rate. */
  level?: StackLevel
  /**
   * The first-month intro discount the member revealed by scratching their card
   * (0–1). Honoured only when it's a valid scratch outcome. Omit (or null) to
   * apply no intro discount while scratch-to-reveal is enabled — the member
   * hasn't scratched yet, so nothing is auto-applied. See `resolveIntroDiscount`.
   */
  introDiscountOverride?: number | null
  /**
   * A partner's code rate (0–1), already validated by `redeemPartnerCode`.
   *
   * Its rate comes off the LIST price and REPLACES whatever the order had
   * earned — the bundle tier on a one-off, the subscribe-&-save rung for the
   * first month — rather than compounding with it. See `firstMonthRate` and
   * `docs/PARTNER_PROGRAMME_BUILD.md` §0 D2. Applied here as well as at
   * checkout so the receipt on screen shows what the card will be charged.
   */
  partnerDiscountPct?: number | null
  /**
   * A founder's cost-price code is on: every product at what it costs us, once
   * or every month, and no other discount (`lib/recharge/plan-terms`). For the
   * figures on screen; the server prices it again from the code.
   */
  costPrice?: boolean
}

/**
 * The bundle (stack level) for a blueprint: explicit `level` if set, otherwise
 * derived from how many products it has — bigger stack = higher bundle.
 */
export function stackLevelOf(blueprint: Pick<StackBlueprint, 'slots'> & { level?: StackLevel }): StackLevel {
  if (blueprint.level) return blueprint.level
  const n = blueprint.slots.length
  if (n <= 3) return 'essentials'
  if (n <= 5) return 'performance'
  return 'complete'
}

/**
 * The bundle tier a quiz stack-preference maps to. Single source of truth shared
 * by the budget step's advertised save-rate AND the stack the member actually
 * gets, so the two can never drift. 'balanced' and any unset value → performance.
 */
export function levelForStackPreference(pref: StackPreference | null | undefined): StackLevel {
  return pref === 'simple' ? 'essentials' : pref === 'complete' ? 'complete' : 'performance'
}

/**
 * Whether an order qualifies for free delivery.
 *
 * **Pass the SUBTOTAL, before any bundle discount.** Qualifying on the
 * discounted total creates a trap the customer cannot make sense of: a £62
 * basket earns 8% off, drops to £57, and is then charged postage it would have
 * avoided by being *cheaper*. From their side they spent over the threshold,
 * were promised free delivery, and paid it anyway.
 *
 * The bundle tier already qualifies on the undiscounted subtotal
 * (`priceOneOffLines`), so this puts both perks on the same basis: what the
 * basket is worth, not what it costs after we have discounted it.
 */
export function qualifiesForFreeDelivery(subtotal: number, config = getPricingConfig()): boolean {
  return config.freeDeliveryThreshold > 0 && subtotal >= config.freeDeliveryThreshold
}

/** The fixed subscribe-&-save rate for a bundle/level (before any tier upgrade). */
export function levelSubscriptionRate(level: StackLevel | undefined, config = getPricingConfig()): number {
  return (level && config.levelSubscriptionDiscount[level]) || config.subscriptionDiscount
}

/**
 * The effective subscription discount for an order: the bundle's fixed per-level
 * rate, beaten by any qualifying subscription tier.
 */
export function resolveSubscriptionRate(
  monthlySubtotal: number,
  itemCount: number,
  config = getPricingConfig(),
  level?: StackLevel,
): number {
  return Math.max(levelSubscriptionRate(level, config), resolveTier(config.subscriptionTiers, monthlySubtotal, itemCount).pct)
}

export function buildSubscriptionPlan(
  blueprint: StackBlueprint,
  catalogue: CatalogueProduct[],
  answers?: QuizAnswers | null,
  config = getPricingConfig(),
  opts: SubscriptionPlanOptions = {},
): SubscriptionLine[] {
  const round = (n: number) => Math.round(n * 100) / 100
  const usageByProductId = opts.usageByProductId ?? {}
  const costPrice = opts.costPrice === true
  const level = stackLevelOf({ ...blueprint, level: opts.level ?? blueprint.level })

  // ── Pass 1: build raw, deduplicated lines (no discount applied yet) ──
  const raw = new Map<string, RawSubLine>()
  for (const slot of blueprint.slots) {
    const slotProduct = catalogue.find((p) => p.id === slot.selectedProductId)
    if (!slotProduct) continue

    const sub = getSubscriptionProduct(slotProduct, catalogue)
    if (!sub.subscriptionEligible) continue

    const existing = raw.get(sub.id)
    if (existing) {
      existing.coversSlotIds.push(slot.slotId)
      continue
    }

    // Self-subscription respects the chosen variant; a mapped refill uses its default.
    const variant =
      sub.id === slotProduct.id
        ? sub.variants.find((v) => v.id === slot.selectedVariantId) ??
          sub.variants.find((v) => v.available) ??
          sub.variants[0]
        : sub.variants.find((v) => v.available) ?? sub.variants[0]
    const unitPrice = variant?.price ?? sub.basePrice

    const sizing = sizeConsumption(sub, answers, config, usageByProductId[sub.id])

    raw.set(sub.id, {
      product: sub,
      coversSlotIds: [slot.slotId],
      cadence: sizing.cadence,
      occasionsPerMonth: sizing.occasionsPerMonth,
      servingsPerUnit: sizing.servingsPerUnit,
      usageLevel: sizing.usageLevel,
      unitsPerShipment: sizing.unitsPerShipment,
      shipEveryMonths: sizing.shipEveryMonths,
      monthlyUnits: sizing.monthlyUnits,
      monthsOneUnitLasts: sizing.monthsOneUnitLasts,
      variant,
      productRef: sub,
      unitPrice,
    })
  }

  // ── Resolve the order-level discount, then apply it (with the margin floor) ──
  const rawLines = [...raw.values()]
  const monthlySubtotal = rawLines.reduce((s, r) => s + r.monthlyUnits * r.unitPrice, 0)
  const rate = resolveSubscriptionRate(monthlySubtotal, rawLines.length, config, level)

  return rawLines.map((r) => {
    const unitCost = unitCostOf(r.productRef, r.unitPrice, config)
    const discountedUnit = costPrice
      ? round(costFromSupplierPrice(r.variant?.cost ?? unitCost, config))
      : discountWithFloor(r.unitPrice, rate, unitCost, config)
    return {
      product: r.product,
      coversSlotIds: r.coversSlotIds,
      cadence: r.cadence,
      occasionsPerMonth: r.occasionsPerMonth,
      servingsPerUnit: r.servingsPerUnit,
      usageLevel: r.usageLevel,
      unitsPerShipment: r.unitsPerShipment,
      shipEveryMonths: r.shipEveryMonths,
      monthlyUnits: r.monthlyUnits,
      monthsOneUnitLasts: r.monthsOneUnitLasts,
      variantId: r.variant?.id ?? r.product.id,
      unitPrice: round(r.unitPrice),
      unitCost: round(unitCost),
      pricePerDelivery: round(r.unitsPerShipment * discountedUnit),
      monthlyBaseline: round(r.monthlyUnits * r.unitPrice),
      monthlyPrice: round(r.monthlyUnits * discountedUnit),
    }
  })
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface StackPricing {
  /** Sum of selected variant prices (or basePrice fallback). */
  oneOffTotal: number
  /** Sum of selected variant prices BEFORE the bundle discount — the "regular"
   *  one-off price the discount is applied to. Equals oneOffTotal when no
   *  bundle discount qualifies. */
  oneOffSubtotal: number
  /** Sum of compareAtPrice (RRP) across all slots. Equals oneOffTotal when no compare prices exist. */
  rrpTotal: number
  /** rrpTotal − oneOffTotal. 0 when no compare prices exist. */
  bundleSaving: number
  /** bundleSaving / rrpTotal expressed as 0–100. 0 when no compare prices exist. */
  bundleSavingPct: number
  /** The resolved one-off bundle discount tier, 0–100. */
  bundleDiscountPct: number
  /**
   * A partner code's rate as a whole percent, or 0. Reported separately from
   * the bundle tier so a receipt can name BOTH — a saving the customer can see
   * but not account for reads as a mistake in our favour.
   */
  partnerDiscountPct: number
  /** Label of the qualifying bundle tier (e.g. "£90+ bundle"), null if none. */
  bundleTierLabel: string | null
  /** One-off gross margin (oneOffTotal − cost of goods). PORTAL-facing, not shown to customers. */
  oneOffMargin: number
  /** One-off margin as a percentage of oneOffTotal. */
  oneOffMarginPct: number
  /**
   * Monthly price of the subscription: each slot resolved to its subscription
   * product, deduplicated, with subscriptionDiscount applied to each line.
   */
  subscriptionTotal: number
  /** Undiscounted price of the (deduplicated) subscription products — the baseline for subscriptionSaving. */
  subscriptionItemsOneOffTotal: number
  /** subscriptionItemsOneOffTotal − subscriptionTotal */
  subscriptionSaving: number
  /** subscriptionSaving / subscriptionItemsOneOffTotal expressed as 0–100. */
  subscriptionSavingPct: number
  /** Number of distinct products in the monthly subscription (after dedupe). */
  subscriptionItemCount: number
  /** Number of slots whose subscription product differs from the one-off product (flipped to a monthly refill). */
  subscriptionSwappedCount: number
  /** Number of slots that can't subscribe at all (resolved product isn't subscriptionEligible). */
  excludedFromSubscriptionCount: number
  /** Minimum subscription commitment in months for this stack (≥ 1). */
  subscriptionMinMonths: number
  /** Flat monthly price billed on the first cycle, after the intro discount. */
  subscriptionFirstMonth: number
  /** Intro discount applied to the first month, 0–100. */
  subscriptionIntroDiscountPct: number
  /** Total the customer commits to across the minimum term (first month + the rest). */
  subscriptionMinTermTotal: number
  /** Subscription gross margin per month (monthly total − monthly cost of goods). PORTAL-facing. */
  subscriptionMonthlyMargin: number
  /** Margin across the whole minimum commitment (committed revenue − cost of goods shipped in the term). PORTAL-facing. */
  subscriptionCommittedMargin: number
  /** True when the minimum-term commitment is profitable even if the customer cancels at the earliest point. */
  subscriptionProfitableOnCancel: boolean
  /** True when the flat monthly meets the minimum order value to offer a subscription. */
  subscriptionMinOrderMet: boolean
  /** The bundle tier (stack level) the subscription rate is based on. */
  bundleLevel: StackLevel
  /** The fixed subscribe-&-save discount for this bundle, 0–100 (the headline selling point). */
  subscriptionDiscountPct: number
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Resolve the price for a single slot: selected variant → basePrice fallback. */
function slotPrice(slot: StackBlueprint['slots'][number], product: CatalogueProduct): number {
  if (slot.selectedVariantId) {
    const variant = product.variants.find((v) => v.id === slot.selectedVariantId)
    if (variant) return variant.price
  }
  // Fall back to first available variant then basePrice
  const firstAvailable = product.variants.find((v) => v.available)
  return firstAvailable?.price ?? product.basePrice
}

/** Resolve the RRP (compareAtPrice) for a single slot. Falls back to the slot price when absent. */
function slotRrp(slot: StackBlueprint['slots'][number], product: CatalogueProduct): number {
  if (slot.selectedVariantId) {
    const variant = product.variants.find((v) => v.id === slot.selectedVariantId)
    if (variant?.compareAtPrice) return variant.compareAtPrice
  }
  // Try first available variant's compareAtPrice, then product-level, then slot price
  const firstAvailable = product.variants.find((v) => v.available)
  return (
    firstAvailable?.compareAtPrice ??
    product.compareAtPrice ??
    slotPrice(slot, product)
  )
}

// ─── Main calculation ─────────────────────────────────────────────────────────

/**
 * Compute the full pricing breakdown for a StackBlueprint.
 * All values are rounded to 2 dp.
 * Returns zeroed-out pricing when the catalogue is empty or products are missing.
 */
export function calculatePricing(
  blueprint: StackBlueprint,
  catalogue: CatalogueProduct[],
  answers?: QuizAnswers | null,
  config = getPricingConfig(),
  opts: SubscriptionPlanOptions = {},
): StackPricing {
  const round = (n: number) => Math.round(n * 100) / 100
  const bundleLevel = stackLevelOf({ ...blueprint, level: opts.level ?? blueprint.level })

  // ── One-off bundle (tiered discount, margin-floored per line) ──
  const oneOffLines: { price: number; rrp: number; cost: number }[] = []
  let oneOffAtCost = 0
  for (const slot of blueprint.slots) {
    const product = catalogue.find((p) => p.id === slot.selectedProductId)
    if (!product) continue
    const price = slotPrice(slot, product)
    oneOffLines.push({ price, rrp: slotRrp(slot, product), cost: unitCostOf(product, price, config) })
    const chosen = product.variants.find((v) => v.id === slot.selectedVariantId) ?? product.variants.find((v) => v.available) ?? product.variants[0]
    oneOffAtCost += round(costFromSupplierPrice(chosen?.cost ?? unitCostOf(product, price, config), config))
  }
  const rrpTotal = oneOffLines.reduce((s, l) => s + l.rrp, 0)
  // Delegated so the price shown here and the price billed to Stripe come from
  // one implementation and cannot drift apart — see `priceOneOffLines`.
  const priced = priceOneOffLines(oneOffLines, config, clampRate(opts.partnerDiscountPct))
  const oneOff = opts.costPrice ? { ...priced, total: round(oneOffAtCost), tierPct: 0, tierLabel: null, partnerPct: 0 } : priced
  const oneOffSubtotal = oneOff.subtotal
  const bundleTier = { pct: oneOff.tierPct, tier: oneOff.tierLabel ? { label: oneOff.tierLabel } : null }
  const oneOffTotal = oneOff.total
  const oneOffCost = round(oneOffLines.reduce((s, l) => s + l.cost, 0))
  const bundleSaving = round(rrpTotal - oneOffTotal)
  const oneOffMargin = round(oneOffTotal - oneOffCost)

  // ── Monthly subscription (resolved, deduplicated, quantity-aware) ──
  const subPlan = buildSubscriptionPlan(blueprint, catalogue, answers, config, { ...opts, level: bundleLevel })
  const subscriptionDiscountRate = opts.costPrice ? 0 : resolveSubscriptionRate(
    subPlan.reduce((s, l) => s + l.monthlyBaseline, 0),
    subPlan.length,
    config,
    bundleLevel,
  )
  let subscriptionTotal = 0
  let subscriptionItemsOneOffTotal = 0
  for (const line of subPlan) {
    subscriptionItemsOneOffTotal += line.monthlyBaseline
    subscriptionTotal += line.monthlyPrice
  }
  subscriptionTotal = round(subscriptionTotal)
  subscriptionItemsOneOffTotal = round(subscriptionItemsOneOffTotal)
  const subscriptionSaving = round(subscriptionItemsOneOffTotal - subscriptionTotal)

  // No minimum term, for any plan. The Terms, the hub, the confirmation and
  // the emails all promise members they can cancel any time, and this used to
  // raise a term from the shop-wide setting or any product's own (both set in
  // the Founders Hub) without any of them knowing. Neither setting raises it any
  // more; the field stays on the type so older plans and orders still read.
  const subscriptionMinMonths = 1

  // Intro offer: a discount on the first month; the rest bill at the flat total.
  // With scratch-to-reveal enabled nothing is applied until the member reveals a
  // rate (opts.introDiscountOverride); resolveIntroDiscount validates it.
  //
  // FLOORED PER LINE, like every other discount. This used to be a flat
  // `subscriptionTotal × (1 − intro)`, which walked straight past
  // `marginFloorPct` — the floor is applied inside `buildSubscriptionPlan` and
  // the intro was applied after it, out here. So the single deepest discount in
  // the business was the one discount the guardrail never saw: a Complete stack
  // with the old 25% card came to 40% off against a floor set at ~37%. Applying
  // it line by line puts the intro under the same rule as the subscribe-&-save
  // rate, and the two now compound against one floor rather than around it.
  const introRate = subPlan.length > 0 && !opts.costPrice ? resolveIntroDiscount(opts.introDiscountOverride, config) : 0
  // A partner's code rides on the same leg, REPLACING the subscribe-&-save rung
  // for this one month rather than compounding with it — its rate is off list,
  // restated here as the equivalent off the subscribed price. See
  // `firstMonthRate`. Months two onwards are untouched, on the rung as normal.
  const introDiscount = opts.costPrice ? 0 : firstMonthRate(introRate, opts.partnerDiscountPct, subscriptionDiscountRate)
  const subscriptionFirstMonth = round(
    subPlan.reduce((s, line) => {
      // `unitsPerShipment` is always ≥ 1, so this recovers the subscribe-&-save
      // unit price without dividing by a fractional monthly quantity.
      const subscribedUnit = line.pricePerDelivery / line.unitsPerShipment
      // The intro offer is allowed below the margin floor by default — see
      // `introOffer.respectMarginFloor`. Rounded PER LINE, exactly as
      // `monthlyPrice` is, so a first month carrying no intro discount comes to
      // the same total as every month after it; summing unrounded and rounding
      // once lands a penny out, and "£53.24 now, £53.25 thereafter" is the kind
      // of detail that costs a checkout.
      const introUnit = config.introOffer.respectMarginFloor
        ? discountWithFloor(subscribedUnit, introDiscount, line.unitCost, config)
        : subscribedUnit * (1 - introDiscount)
      return s + round(line.monthlyUnits * introUnit)
    }, 0),
  )
  const subscriptionMinTermTotal = round(
    subscriptionFirstMonth + Math.max(0, subscriptionMinMonths - 1) * subscriptionTotal,
  )

  // ── Margin / profit guardrails (portal-facing, not shown to customers) ──
  let monthlyCost = 0
  let committedCost = 0
  for (const line of subPlan) {
    monthlyCost += line.monthlyUnits * line.unitCost
    // Deliveries within the minimum term (first delivery at signup / month 0).
    const deliveries = Math.ceil(Math.max(1, subscriptionMinMonths) / Math.max(1, line.shipEveryMonths) - 1e-9)
    committedCost += deliveries * line.unitsPerShipment * line.unitCost
  }
  const subscriptionMonthlyMargin = round(subscriptionTotal - monthlyCost)
  const subscriptionCommittedMargin = round(subscriptionMinTermTotal - committedCost)
  const subscriptionProfitableOnCancel = subPlan.length > 0 && subscriptionCommittedMargin >= 0
  const subscriptionMinOrderMet = subPlan.length > 0 && (opts.costPrice || subscriptionTotal >= config.minSubscriptionMonthly)

  // Per-slot counts: how many flip to a refill, how many can't subscribe at all.
  let subscriptionSwappedCount = 0
  let excludedFromSubscriptionCount = 0
  for (const slot of blueprint.slots) {
    const product = catalogue.find((p) => p.id === slot.selectedProductId)
    if (!product) continue
    const sub = getSubscriptionProduct(product, catalogue)
    if (!sub.subscriptionEligible) {
      excludedFromSubscriptionCount += 1
    } else if (sub.id !== product.id) {
      subscriptionSwappedCount += 1
    }
  }

  return {
    oneOffTotal,
    oneOffSubtotal: round(oneOffSubtotal),
    rrpTotal: round(rrpTotal),
    bundleSaving,
    bundleSavingPct: rrpTotal > 0 ? Math.round((bundleSaving / rrpTotal) * 100) : 0,
    bundleDiscountPct: Math.round(bundleTier.pct * 1000) / 10,
    partnerDiscountPct: Math.round(oneOff.partnerPct * 1000) / 10,
    bundleTierLabel: bundleTier.tier?.label ?? null,
    oneOffMargin,
    oneOffMarginPct: oneOffTotal > 0 ? Math.round((oneOffMargin / oneOffTotal) * 100) : 0,
    subscriptionTotal,
    subscriptionItemsOneOffTotal,
    subscriptionSaving,
    subscriptionSavingPct:
      subscriptionItemsOneOffTotal > 0
        ? Math.round((subscriptionSaving / subscriptionItemsOneOffTotal) * 100)
        : 0,
    subscriptionItemCount: subPlan.length,
    subscriptionSwappedCount,
    excludedFromSubscriptionCount,
    subscriptionMinMonths,
    subscriptionFirstMonth,
    subscriptionIntroDiscountPct: Math.round(introDiscount * 100),
    subscriptionMinTermTotal,
    subscriptionMonthlyMargin,
    subscriptionCommittedMargin,
    subscriptionProfitableOnCancel,
    subscriptionMinOrderMet,
    bundleLevel,
    subscriptionDiscountPct: Math.round(subscriptionDiscountRate * 1000) / 10,
  }
}

// ─── Amount clamp (keeps the journey's choices profitable) ───────────────────

/**
 * The amounts each time a product may be set to in the plan journey without
 * dropping the whole plan below the minimum monthly order value: the steps the
 * founders allow (`takeSteps`), less any that would. More only ever raises
 * revenue, so the cap is the lighter end; combined with the per-unit margin
 * floor (`discountWithFloor`) and the `maxDeliveryMonths` cadence cap, this is
 * what stops a member dialling the subscription into the red.
 */
export function allowedTakes(
  blueprint: StackBlueprint,
  catalogue: CatalogueProduct[],
  answers: QuizAnswers | null | undefined,
  productId: string,
  usageByProductId: Record<string, Usage>,
  config = getPricingConfig(),
): number[] {
  const product = catalogue.find((p) => p.id === productId)
  if (!product) return []
  const allowed = takeSteps(product).filter((n) => {
    const trial = { ...usageByProductId, [productId]: n }
    const total = calculatePricing(blueprint, catalogue, answers, config, { usageByProductId: trial }).subscriptionTotal
    return total >= config.minSubscriptionMonthly
  })
  // The founders' own amount is ALWAYS offered, even when it leaves the plan
  // under the subscription minimum.
  //
  // Otherwise this turns into a nudge: raising `minSubscriptionMonthly` can
  // leave a small plan qualifying only at more than they take, and the member
  // is quietly funnelled into getting through product faster in order to be
  // allowed to subscribe at all. Whether a plan is big enough to subscribe is a
  // separate question with its own answer (`subscriptionMinOrderMet`): this
  // choice is for how much they actually take, and it should not be doing
  // commercial work behind their back.
  const base = defaultTake(product, answers)
  return allowed.includes(base) ? allowed : [...allowed, base].sort((a, b) => a - b)
}

// ─── Formatting ───────────────────────────────────────────────────────────────

/** Format a number as £X.XX — always 2 decimal places, UK currency. */
export function formatGBP(amount: number): string {
  return `£${amount.toFixed(2)}`
}

/** Format a saving amount. Returns empty string when saving is ≤ 0. */
export function formatSaving(amount: number, pct: number): string {
  if (amount <= 0) return ''
  return `Save ${formatGBP(amount)} (${pct}% off)`
}

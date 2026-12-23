/**
 * What a plan is priced at: a saving off the shop price, or cost.
 *
 * Almost every plan has a saving (13%, 15% or 20%, `plan-rate`). A plan started
 * with a founder's cost-price code has none: every product is what it costs us
 * (`costFromSupplierPrice`, PowerBody's VAT included where we can't reclaim it)
 * and delivery is what the parcel costs us, every month for as long as it runs.
 * There is no margin in it, so nothing else may ever come off: no plan saving,
 * first-month offer, partner's code, free gift, thank-you or first-time price.
 *
 * One place decides both, so the basket, the checkout, the hub, Stripe and the
 * nightly check can't disagree. Pure.
 *
 * Only the server marks a plan as cost price (`finalizeCheckout`, once it holds
 * the code), and a save from the hub keeps the stored mark (`reprice`).
 */
import type { CatalogueProduct, CatalogueVariant } from '@/lib/catalogue/types'
import { costFromSupplierPrice } from '@/lib/pricing/vat'
import { basketGrams, quoteDelivery, recurringDeliveryOption, type DeliveryOption, type DeliveryZone } from '@/lib/pricing/delivery'
import { discountWithFloor, getPricingConfig, unitCostOf, type PricingConfig } from '@/lib/stack-blueprint/pricing'
import type { MemberSubscription, MemberSubscriptionLine } from './types'

const round = (n: number) => Math.round(n * 100) / 100

/** A saving off the shop price (0–1), or cost price. */
export type PlanTerms = number | 'cost'

export function isCostPlan(sub: Pick<MemberSubscription, 'costPrice'> | null | undefined): boolean {
  return Boolean(sub?.costPrice)
}

/** The terms anything on, or added to, this plan is priced at. */
export function planTermsOf(
  sub: Pick<MemberSubscription, 'costPrice' | 'subscriptionDiscountRate'>,
  config: PricingConfig = getPricingConfig(),
): PlanTerms {
  return isCostPlan(sub) ? 'cost' : sub.subscriptionDiscountRate ?? config.subscriptionDiscount
}

/** What one of a product costs us, all in (£). */
export function costUnitOf(product: CatalogueProduct, variant?: CatalogueVariant | null, config: PricingConfig = getPricingConfig()): number {
  const price = variant?.price ?? product.basePrice
  return round(costFromSupplierPrice(variant?.cost ?? unitCostOf(product, price, config), config))
}

/** One unit at a plan's terms. `cost` is PowerBody's price, ex VAT. */
export function unitAtTerms(price: number, cost: number, terms: PlanTerms, config: PricingConfig = getPricingConfig(), vatRate?: number | null): number {
  return terms === 'cost' ? round(costFromSupplierPrice(cost, config)) : discountWithFloor(price, terms, cost, config, vatRate)
}

/** The variant a line is for: by id, then SKU, then the first one on sale. */
export function variantOfLine(line: Partial<Pick<MemberSubscriptionLine, 'variantId' | 'sku'>>, product: CatalogueProduct): CatalogueVariant | undefined {
  return (
    (line.variantId ? product.variants.find((v) => v.id === line.variantId) : undefined) ??
    (line.sku ? product.variants.find((v) => v.sku === line.sku) : undefined) ??
    product.variants.find((v) => v.available) ??
    product.variants[0]
  )
}

type CostLine = Pick<MemberSubscriptionLine, 'productId' | 'quantity'> & Partial<Pick<MemberSubscriptionLine, 'variantId' | 'sku'>>

/**
 * What sending the plan's box costs us (£). Weighed with everything on the plan
 * in it, as the first box is, so no later box can cost more than was charged.
 */
export function costDeliveryFor(
  lines: readonly CostLine[],
  catalogue: readonly CatalogueProduct[],
  config: PricingConfig = getPricingConfig(),
  zone: DeliveryZone = 'uk-1',
): number {
  const packed = lines.flatMap((line) => {
    const product = catalogue.find((p) => p.id === line.productId)
    const variant = product ? variantOfLine(line, product) : undefined
    return product && variant ? [{ product, variant, quantity: Math.max(1, line.quantity) }] : []
  })
  const quote = quoteDelivery({ grams: packed.length ? basketGrams(packed, config) : null, zone }, config)
  if (quote.service) return round(quote.supplierCost)
  // Too heavy for any one parcel: the dearest service there, never £0.
  const dearest = Math.max(0, ...config.delivery.services.filter((s) => s.zone === zone).map((s) => s.price))
  return round(costFromSupplierPrice(dearest, config))
}

/** The monthly delivery line for a plan: at cost on a cost-price plan, else the ordinary rate for its size. */
export function planDelivery(
  sub: Pick<MemberSubscription, 'flatMonthly' | 'costPrice'>,
  config: PricingConfig = getPricingConfig(),
): DeliveryOption | null {
  if (!sub.costPrice) return recurringDeliveryOption(sub.flatMonthly, config)
  return sub.costPrice.delivery > 0 ? { id: 'uk-mainland', zone: 'uk-1', label: 'UK delivery', price: sub.costPrice.delivery } : null
}

/** A cost-price plan with its delivery worked out again for what's on it now. Any other plan as it was. */
export function withCostDelivery(
  sub: MemberSubscription,
  catalogue: readonly CatalogueProduct[],
  config: PricingConfig = getPricingConfig(),
): MemberSubscription {
  if (!sub.costPrice || sub.lines.length === 0) return sub
  return { ...sub, costPrice: { ...sub.costPrice, delivery: costDeliveryFor(sub.lines, catalogue, config) } }
}

/**
 * A plan put on cost price: every line at cost, delivery at cost, and every
 * other discount and gift off it. Null when a product on it isn't in the
 * catalogue, because there is then no cost to charge.
 */
export function atCostPrice(
  sub: MemberSubscription,
  catalogue: readonly CatalogueProduct[],
  mark: { code: string; since: string },
  config: PricingConfig = getPricingConfig(),
): MemberSubscription | null {
  const lines: MemberSubscriptionLine[] = []
  for (const line of sub.lines) {
    const product = catalogue.find((p) => p.id === line.productId)
    if (!product) return null
    lines.push({ ...line, pricePerDelivery: round(costUnitOf(product, variantOfLine(line, product), config) * line.quantity) })
  }
  const flatMonthly = round(lines.reduce((sum, l) => sum + l.pricePerDelivery / l.deliveryIntervalMonths, 0))
  return {
    ...sub,
    lines,
    flatMonthly,
    firstMonth: flatMonthly,
    subscriptionDiscountRate: 0,
    introDiscountRate: 0,
    partnerCode: null,
    partnerDiscountPct: null,
    bonus: null,
    costPrice: { ...mark, delivery: costDeliveryFor(lines, catalogue, config) },
  }
}

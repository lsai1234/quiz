import type { CatalogueProduct } from '@/lib/catalogue/types'
import { isAccessory } from '@/lib/catalogue/accessory'
import { memberQuote } from '@/lib/deals/box'
import type { DealExample } from './showcase'
import { trainerFacts, type TrainerFact } from '@/lib/trainer/facts'
import type { OfferSettings } from '@/lib/offer/settings'
import { hubOnSale, trainerChecksPlans, trainerLive } from '@/lib/offer/settings'

/** What the hub's page (`/shop/hub`) shows, from the Founders Hub settings: nothing that's switched off. */
export interface HubShowView {
  onSale: boolean
  monthly: number
  training: boolean
  deals: boolean
  trainer: { name: string; role: string; bio: string; facts: TrainerFact[]; photoUrl: string | null; replyHours: number } | null
  /** The trainer checks each plan. */
  checks: boolean
  /** Extras on a monthly plan: try something new's top saving in %, and the boxes with a gift in. */
  tryNewPct: number | null
  giftBoxes: number[]
}

export function hubShowView(settings: OfferSettings): HubShowView {
  const t = settings.trainer
  const { tryNew, gifts } = settings.planPerks
  return {
    onSale: hubOnSale(settings),
    monthly: settings.hubPrice.monthly,
    training: settings.services.training,
    deals: settings.services.deals,
    trainer: trainerLive(settings) ? { name: t.name, role: t.role, bio: t.bio, facts: trainerFacts(t.facts), photoUrl: t.photoUrl, replyHours: t.replyHours } : null,
    checks: trainerChecksPlans(settings),
    tryNewPct: tryNew.on && tryNew.maxPct > 0 ? Math.round(tryNew.maxPct * 100) : null,
    giftBoxes: gifts.on ? gifts.milestones.filter((m) => m.productId).map((m) => m.box) : [],
  }
}

/**
 * Up to three real products, each at the price on its shop card (the cheapest
 * size on sale) beside the member's price for that same size.
 *
 * Only where the ordinary checkout charges that shop price too. The examples
 * used to take the first size in the feed, less the 8% a basket of £50 or more
 * gets: £80.95 for a product the shop lists at £48.99, and £80.03 for one at
 * £86.99. Neither was a price anyone could find.
 */
export function dealExamples(products: readonly CatalogueProduct[], settings: Pick<OfferSettings, 'services' | 'memberDeals'>): DealExample[] {
  if (!settings.services.deals) return []
  const found = products.flatMap((p) => {
    if (p.isSubscriptionOnly || isAccessory(p)) return []
    const variant = [...p.variants].filter((v) => v.available && v.price > 0).sort((a, b) => a.price - b.price)[0]
    if (!variant) return []
    const q = memberQuote(p, variant, settings.memberDeals)
    if (!q.viable || q.discountPct <= 0 || q.basePrice !== variant.price || q.offerPrice >= variant.price) return []
    return [{ kind: p.swapGroup as string, rated: p.rating?.count ?? 0, first: /100%\s*whey/i.test(p.title), example: { id: p.id, name: p.title, size: variant.size, shop: variant.price, member: q.offerPrice } }]
  })
  const seen = new Set<string>()
  return found
    .sort((a, b) => Number(b.first) - Number(a.first) || b.rated - a.rated)
    .filter((f) => !seen.has(f.kind) && Boolean(seen.add(f.kind)))
    .slice(0, 3)
    .map((f) => f.example)
}

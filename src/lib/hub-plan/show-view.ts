import type { CatalogueProduct } from '@/lib/catalogue/types'
import { dealsPreview } from '@/lib/hub-preview/build'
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
}

export function hubShowView(settings: OfferSettings): HubShowView {
  const t = settings.trainer
  return {
    onSale: hubOnSale(settings),
    monthly: settings.hubPrice.monthly,
    training: settings.services.training,
    deals: settings.services.deals,
    trainer: trainerLive(settings) ? { name: t.name, role: t.role, bio: t.bio, facts: trainerFacts(t.facts), photoUrl: t.photoUrl, replyHours: t.replyHours } : null,
    checks: trainerChecksPlans(settings),
  }
}

/**
 * Up to three real member discounts, one of a kind each, the biggest first:
 * the price the hub would give (`dealPreview`), never a cost.
 */
export function dealExamples(products: readonly CatalogueProduct[], settings: OfferSettings): DealExample[] {
  if (!settings.services.deals) return []
  const kinds = new Map(products.map((p) => [p.id, p.swapGroup]))
  const seen = new Set<string>()
  return (dealsPreview(products, null, settings.memberDeals) ?? [])
    .sort((a, b) => b.normal - b.total - (a.normal - a.total))
    .filter((d) => {
      const kind = kinds.get(d.productId) ?? d.productId
      return !seen.has(kind) && Boolean(seen.add(kind))
    })
    .slice(0, 3)
    .map((d) => ({ name: d.short, line: d.line, price: d.total, normal: d.normal, free: d.free }))
}

import type { OfferSettings } from '@/lib/offer/settings'
import { hubOnSale, trainerChecksPlans, trainerLive } from '@/lib/offer/settings'

/** What the hub's page (`/shop/hub`) shows, from the Founders Hub settings: nothing that's switched off. */
export interface HubShowView {
  onSale: boolean
  monthly: number
  training: boolean
  deals: boolean
  trainer: { name: string; role: string; bio: string; photoUrl: string | null; replyHours: number } | null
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
    trainer: trainerLive(settings) ? { name: t.name, role: t.role, bio: t.bio, photoUrl: t.photoUrl, replyHours: t.replyHours } : null,
    checks: trainerChecksPlans(settings),
  }
}

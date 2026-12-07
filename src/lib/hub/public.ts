import type { OfferSettings } from '@/lib/offer/settings'
import { hubOnSale, trainerDescription, trainerLive } from '@/lib/offer/settings'

/**
 * What the public hub page (`/hub`) shows, from the Founders Hub settings.
 * Each part is here only while its feature is on, so the page never offers
 * something switched off. The tiles are the Test views' sample member
 * (`lib/samples/members.ts`: Alex, The Builder, up at 7, training at 6pm on
 * Monday, Wednesday and Friday, a run on Saturday): product names only.
 */
export interface PublicHubView {
  /** "£10" while the hub is on sale on its own, else null. */
  price: string | null
  trainingPlan: boolean
  trainer: { name: string; description: string; role: string; photoUrl: string | null; replyHours: number } | null
  /** Try something new's top saving in %, while it's on. */
  tryNewPct: number | null
  /** The boxes with a thank-you gift picked, while gifts are on. */
  giftBoxes: number[]
  sample: {
    firstName: string
    stackName: string
    products: string[]
    today: { when: string; what: string; training?: boolean }[]
    week: { when: string; what: string }[]
  }
}

const SAMPLE: PublicHubView['sample'] = {
  firstName: 'Alex',
  stackName: 'The Builder',
  products: ['Creatine', 'Protein', 'Magnesium'],
  today: [
    { when: '07:30', what: 'Creatine, with breakfast' },
    { when: '18:00', what: 'Training: upper body, 45 minutes', training: true },
    { when: '19:00', what: 'Protein, after training' },
    { when: '22:00', what: 'Magnesium, before bed' },
  ],
  week: [
    { when: 'Mon', what: 'Upper body · 45 min' },
    { when: 'Wed', what: 'Lower body · 45 min' },
    { when: 'Fri', what: 'Full body · 45 min' },
    { when: 'Sat', what: 'Run · 30 min' },
  ],
}

const pounds = (n: number) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`

export function publicHubView(settings: Pick<OfferSettings, 'hubPrice' | 'services' | 'trainer' | 'planPerks'>): PublicHubView {
  const t = settings.trainer
  return {
    price: hubOnSale(settings) ? pounds(settings.hubPrice.monthly) : null,
    trainingPlan: settings.services.training,
    trainer: trainerLive(settings)
      ? { name: t.name, description: trainerDescription(t), role: t.role, photoUrl: t.photoUrl, replyHours: t.replyHours }
      : null,
    tryNewPct: settings.planPerks.tryNew.on && settings.planPerks.tryNew.maxPct > 0 ? Math.round(settings.planPerks.tryNew.maxPct * 100) : null,
    giftBoxes: settings.planPerks.gifts.on ? settings.planPerks.gifts.milestones.filter((m) => m.productId).map((m) => m.box) : [],
    // The day shows the training session only while the training plan is on.
    sample: { ...SAMPLE, today: SAMPLE.today.filter((r) => settings.services.training || !r.training) },
  }
}

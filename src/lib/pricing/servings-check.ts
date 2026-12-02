/**
 * The servings check (Founders Hub → Pricing → Products): every product that
 * can go on a monthly plan, with what a typical month of it comes to at the
 * founders' own settings. Someone training about three days a week, at the
 * amount each time with nobody's weight in it.
 *
 * The point is to see, in one list, a product that would fill a box: a protein
 * bar at one a day is thirty bars, two and a half boxes of twelve. Anything
 * over `FLAG_PACKS` a month is flagged, with a link to its settings.
 *
 * Pure.
 */

import type { CatalogueProduct } from '@/lib/catalogue/types'
import { isAccessory } from '@/lib/catalogue/accessory'
import { takeNoun, takeWords } from '@/lib/catalogue/take-words'
import { getPricingConfig, resolveConsumption, sizeConsumption, takeSettings, type PricingConfig } from '@/lib/stack-blueprint/pricing'

/** Packs a month at which a product is flagged: more than one and a half. */
export const FLAG_PACKS = 1.5

export interface ServingsRow {
  id: string
  title: string
  /** "1 bar", "½ scoop". */
  eachTime: string
  /** "every day", "4 days a week", "each training day", "when needed". */
  often: string
  /** Servings a typical month, and what they are: "30 bars". */
  perMonth: string
  packs: number
  /** £ a month at the list price, before any plan saving. */
  monthly: number
  /** Over `FLAG_PACKS`: check the amount and how often. */
  flagged: boolean
  /** Set by the founders, or worked out (Auto). */
  own: boolean
  href: string
}

/** A typical month: about three training days a week, and no weight. */
const TYPICAL = { trainingFrequency: '3-4x' } as const

function oftenOf(product: CatalogueProduct): string {
  const c = product.consumption ?? resolveConsumption(product)
  if (c.cadence === 'per-workout') return 'each training day'
  if (c.cadence === 'as-needed') return 'when needed'
  const days = product.consumption?.daysPerWeek ?? 7
  return days >= 7 ? 'every day' : `${days} days a week`
}

export function servingsCheck(catalogue: readonly CatalogueProduct[], config: PricingConfig = getPricingConfig()): ServingsRow[] {
  return catalogue
    .filter((p) => p.subscriptionEligible && !p.isSubscriptionOnly && !isAccessory(p))
    .map((p) => {
      const sized = sizeConsumption(p, TYPICAL as never, config)
      const each = takeSettings(p).perTake
      const servings = Math.round(sized.occasionsPerMonth * each)
      const packs = Math.round(sized.monthlyUnits * 10) / 10
      return {
        id: p.id,
        title: p.title,
        eachTime: takeWords(p, each),
        often: oftenOf(p),
        perMonth: `${servings} ${takeNoun(p, servings)}`,
        packs,
        monthly: Math.round(p.basePrice * sized.monthlyUnits * 100) / 100,
        flagged: sized.monthlyUnits > FLAG_PACKS,
        own: Boolean(p.consumption),
        href: `/founderhub/products/item/${encodeURIComponent(p.id)}`,
      }
    })
    .sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.monthly - a.monthly)
}

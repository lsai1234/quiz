import type { CatalogueProduct, SwapGroup } from '@/lib/catalogue/types'
import { GOAL_AFFINITY } from '@/lib/quiz-core/goal-map'
import { activeSteps } from '@/lib/quiz-flow'
import { pickWellbeingQuestions } from '@/lib/quiz-followups'
import type { Goal } from '@/lib/types'
import { goalLabelOf, type GoalSetup, type GoalTrack } from './setup'

/**
 * What a goal's screen shows, worked out on the server from the goal's row in
 * `setup.ts`, the product rules, the catalogue and the Founders Hub settings.
 * The words themselves are the templates in `lib/entry-copy.ts`.
 */
export interface GoalLandingData {
  slug: string
  goal: Goal
  /** How the goal reads in a sentence ("sleep"). */
  name: string
  /** The goal's chip label ("Sleep better"). */
  label: string
  track: GoalTrack
  amp: GoalSetup['amp']
  /** Up to three product types eligible for the goal, as plain product names. */
  often: string[]
  /** The quick quiz's question count on each track, the goal question skipped. */
  questions: Record<GoalTrack, number>
  /** The member hub line's parts: its price on its own (null while not sold on its own), and the training plan. */
  hub: { price: number | null; trainingPlan: boolean }
  /** The Amp Consult is offered (Founders Hub → Consult rollout is not off). */
  consult: boolean
  /** The goal's Session Stack, when one is mapped and on sale. */
  bundle: { slug: string; name: string; tagline: string; price: number; monthly: number | null } | null
}

/**
 * Product types as people shop for them: product names only, never what a
 * product does. Kinds that read the same (three proteins) share a name, and a
 * kind with no plain name (accessories, "general") is never shown.
 */
const TYPE_NAMES: Partial<Record<SwapGroup, string>> = {
  'protein-whey': 'Protein',
  'protein-plant': 'Protein',
  'protein-clear': 'Protein',
  'protein-mass': 'Mass gainer',
  creatine: 'Creatine',
  'pre-workout-stim': 'Pre-workout',
  'pre-workout-stim-free': 'Pre-workout',
  aminos: 'Amino acids',
  electrolytes: 'Electrolytes',
  'omega-3': 'Omega-3',
  magnesium: 'Magnesium',
  'vitamin-d': 'Vitamin D',
  multivitamin: 'Multivitamin',
  collagen: 'Collagen',
  'joint-support': 'Joint formula',
  'sleep-support': 'Night-time formula',
  'fat-burner': 'Lean formula',
  adaptogen: 'Ashwagandha',
  probiotic: 'Probiotics',
  greens: 'Greens',
  fibre: 'Fibre',
  menopause: 'Menopause formula',
  'vitamin-c': 'Vitamin C',
  'protein-bar': 'Protein bars',
  nootropic: 'Nootropics',
  'vitamin-b': 'Vitamin B complex',
  zma: 'ZMA',
  'energy-gel': 'Energy gels',
}

const inStock = (p: CatalogueProduct) => p.variants.length === 0 || p.variants.some((v) => v.available)

/**
 * "Often in this stack": up to three product types the rules make eligible
 * for the goal. The rules' own preferences for the goal come first
 * (`GOAL_AFFINITY`), then the kinds the shop stocks most of for it. Only kinds
 * with something in stock tagged with the goal, so the screen never names a
 * product the stack can't hold. With no catalogue to hand, the rules alone.
 */
export function oftenInStack(goal: Goal, products: CatalogueProduct[]): string[] {
  const eligible = products.filter((p) => p.goals.includes(goal) && inStock(p))
  const counts = new Map<SwapGroup, number>()
  for (const p of eligible) counts.set(p.swapGroup, (counts.get(p.swapGroup) ?? 0) + 1)
  const preferred = Object.entries(GOAL_AFFINITY[goal] ?? {})
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([g]) => g as SwapGroup)
  const stocked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g)
  const order = products.length > 0 ? [...preferred.filter((g) => counts.has(g)), ...stocked] : preferred
  const names: string[] = []
  for (const g of order) {
    const name = TYPE_NAMES[g]
    if (name && !names.includes(name)) names.push(name)
    if (names.length === 3) break
  }
  return names
}

/**
 * The quick quiz's questions on a track when started from the goal's screen:
 * the goal question skipped, the review screens left out. A goal with
 * follow-ups keeps the goals step, as just those (`Act2Quiz`), so it counts.
 */
export function questionCount(track: GoalTrack, goal: Goal): number {
  const followUps = pickWellbeingQuestions([goal]).length > 0
  return activeSteps(track, { track }).filter((s) => (followUps || s.id !== 'goals') && s.id !== 'review' && s.id !== 'deepDive').length
}

export async function goalLandingData(setup: GoalSetup): Promise<GoalLandingData> {
  const [{ getResolvedCatalogue }, { getOfferSettings }, { hubOnSale }, { getConsultRollout }] = await Promise.all([
    import('@/lib/catalogue/resolve'),
    import('@/lib/offer/store'),
    import('@/lib/offer/settings'),
    import('@/lib/portal/store'),
  ])
  const [catalogue, settings, rollout] = await Promise.all([
    getResolvedCatalogue().catch(() => ({ products: [] as CatalogueProduct[] })),
    getOfferSettings(),
    getConsultRollout(),
  ])
  const products = catalogue.products

  let bundle: GoalLandingData['bundle'] = null
  if (setup.bundle) {
    try {
      const [{ getPublicBundle }, { bundlePriceSummary }] = await Promise.all([import('@/lib/bundles/store'), import('@/lib/bundles/pricing')])
      const found = await getPublicBundle(setup.bundle)
      if (found) {
        const price = bundlePriceSummary(found.bundle, found.products)
        bundle = {
          slug: found.bundle.slug,
          name: found.bundle.name,
          tagline: found.bundle.tagline,
          price: price.price,
          monthly: price.subscribable ? price.subscriptionPrice : null,
        }
      }
    } catch {
      /* no card is the right failure */
    }
  }

  return {
    slug: setup.slug,
    goal: setup.goal,
    name: setup.name,
    label: goalLabelOf(setup),
    track: setup.track,
    amp: setup.amp,
    often: oftenInStack(setup.goal, products),
    questions: { performance: questionCount('performance', setup.goal), wellbeing: questionCount('wellbeing', setup.goal) },
    hub: { price: hubOnSale(settings) ? settings.hubPrice.monthly : null, trainingPlan: settings.services.training },
    consult: rollout.mode !== 'off',
    bundle,
  }
}

import type { CatalogueProduct, SwapGroup } from '@/lib/catalogue/types'
import { quickSteps } from '@/lib/quick-quiz/quiz'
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
  /** How many questions the Quick quiz asks from here. */
  questions: number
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
 * What a goal is mostly met with, first to last: the kinds someone after it
 * would expect to see named. A kind only shows with something in stock tagged
 * with the goal, and nothing outside this list is ever shown as an example
 * (protein bars for "Get lean" were true to the tags and still wrong).
 */
const EXAMPLES: Partial<Record<Goal, SwapGroup[]>> = {
  muscle: ['protein-whey', 'protein-plant', 'creatine', 'pre-workout-stim'],
  cutting: ['protein-whey', 'protein-clear', 'protein-plant', 'creatine', 'multivitamin', 'omega-3'],
  bulking: ['protein-mass', 'protein-whey', 'creatine'],
  energy: ['vitamin-b', 'pre-workout-stim', 'pre-workout-stim-free', 'energy-gel'],
  performance: ['creatine', 'pre-workout-stim', 'energy-gel', 'electrolytes'],
  recovery: ['protein-whey', 'aminos', 'zma', 'collagen'],
  hydration: ['electrolytes'],
  health: ['multivitamin', 'omega-3', 'vitamin-d'],
  'sleep-better': ['magnesium', 'sleep-support', 'zma'],
  'less-stress': ['magnesium', 'adaptogen', 'sleep-support'],
  focus: ['nootropic', 'omega-3', 'vitamin-b'],
  immune: ['vitamin-d', 'vitamin-c', 'multivitamin'],
  'skin-hair-nails': ['collagen', 'vitamin-c'],
  'gut-health': ['probiotic', 'greens', 'fibre'],
  menopause: ['menopause', 'adaptogen'],
}

/**
 * Up to three product types for the goal. Only kinds with something in stock
 * tagged with it, so the screen never names a product the box can't hold. With
 * no catalogue to hand, the list alone.
 */
export function oftenInStack(goal: Goal, products: CatalogueProduct[]): string[] {
  const stocked = new Set(products.filter((p) => p.goals.includes(goal) && inStock(p)).map((p) => p.swapGroup))
  const names: string[] = []
  for (const g of EXAMPLES[goal] ?? []) {
    const name = TYPE_NAMES[g]
    if (name && !names.includes(name) && (products.length === 0 || stocked.has(g))) names.push(name)
    if (names.length === 3) break
  }
  return names
}

/** The Quick quiz's questions from here: the goal is already answered. */
export function questionCount(goal: Goal): number {
  return quickSteps([goal]).length - 1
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
    questions: questionCount(setup.goal),
    hub: { price: hubOnSale(settings) ? settings.hubPrice.monthly : null, trainingPlan: settings.services.training },
    consult: rollout.mode !== 'off',
    bundle,
  }
}

import type { CatalogueProduct, DietaryTag } from './types'

/** Tags that already promise a stricter one: no animal products means no meat and no dairy. */
const COVERED_BY: Partial<Record<DietaryTag, DietaryTag[]>> = {
  vegetarian: ['vegan'],
  'dairy-free': ['vegan'],
}

/**
 * Whether a product is known to suit a diet. Only what it's tagged with counts:
 * a product with no tag is unknown, so it never passes.
 */
export function suitsDiet(product: Pick<CatalogueProduct, 'dietaryTags'>, tag: DietaryTag): boolean {
  const has = product.dietaryTags ?? []
  return has.includes(tag) || (COVERED_BY[tag] ?? []).some((t) => has.includes(t))
}

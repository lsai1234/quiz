import type { CatalogueProduct } from './types'

/** The supplier's shorthand for who shouldn't have it, as something a shopper can read. */
const WARNING_WORDS: Array<[RegExp, string]> = [
  [/^milk allergy$/i, 'Contains milk'],
  [/^nut allergy$/i, 'Contains nuts'],
  [/^fish allergy$/i, 'Contains fish'],
  [/^fish\s*\/\s*shellfish allergy$/i, 'Contains fish or shellfish'],
  [/^shellfish allergy$/i, 'Contains shellfish'],
  [/^soya? allergy$/i, 'Contains soya'],
  [/^egg allergy$/i, 'Contains egg'],
  [/^kidney disease$/i, 'Not suitable if you have kidney disease'],
  [/^immunocompromised\b.*$/i, 'Check with your doctor first if your immune system is weakened'],
]

export function plainWarning(warning: string): string {
  const w = warning.trim()
  return WARNING_WORDS.find(([test]) => test.test(w))?.[1] ?? w
}

/** Supplier spellings a shopper would trip over. */
const SPELLING: Array<[RegExp, string]> = [
  [/\bcheescake\b/gi, 'Cheesecake'],
  [/\bstrawbery\b/gi, 'Strawberry'],
  [/\brasberry\b/gi, 'Raspberry'],
  [/\bvanila\b/gi, 'Vanilla'],
  [/\bchocolat\b/gi, 'Chocolate'],
]
const TIER_WORDS = new Set(['professional', 'premium', 'advanced', 'series', 'original'])

/** Text from the supplier without its barcode, and spelt right. */
function plainSupplierText(text: string): string {
  let out = text.replace(/\s*\(?\bEAN:?\s*\d+\)?/gi, '')
  for (const [wrong, right] of SPELLING) out = out.replace(wrong, right)
  return out.replace(/\s+/g, ' ').trim()
}

/**
 * A flavour as someone would say it. The supplier files one as "Professional,
 * Chocolate Coconut (EAN 5999100021877) - 500 grams"; it's "Chocolate Coconut".
 */
export function plainFlavour(flavour: string, productTitle: string): string {
  let out = plainSupplierText(flavour).replace(/\s*[-–—]\s*[\d.,]+\s*(?:g|grams?|kg|ml|l|litres?|caps?|capsules?|tabs?|tablets?|softgels?|servings?|sachets?|bars?)\.?$/i, '')
  const comma = out.indexOf(',')
  if (comma > 0) {
    // What's before the comma is dropped only when it's the product's own name again, or its tier.
    const title = new Set(productTitle.toLowerCase().split(/[^a-z0-9%]+/))
    const head = out.slice(0, comma).toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean)
    if (head.every((w) => title.has(w) || TIER_WORDS.has(w))) out = out.slice(comma + 1)
  }
  return out.trim() || flavour
}

/**
 * A stored product as every page reads it: warnings in plain words, and
 * electrolytes always counted as being for hydration, which is what they are.
 * (One was filed under "health" when it was imported.) Flavours lose the
 * supplier's barcodes and spelling mistakes. Stored data is untouched.
 */
export function tidyProduct(p: CatalogueProduct): CatalogueProduct {
  const forHydration = p.swapGroup === 'electrolytes' && !p.goals.includes('hydration')
  return {
    ...p,
    ...(forHydration ? { goals: ['hydration' as const, ...p.goals] } : {}),
    variants: p.variants.map((v) => ({ ...v, title: plainSupplierText(v.title) || v.title, flavour: v.flavour ? plainFlavour(v.flavour, p.title) : v.flavour })),
    ...(p.warnings?.length ? { warnings: p.warnings.map(plainWarning) } : {}),
  }
}

/**
 * An amount of a product, as people say it: "1 bar", "½ scoop", "2 capsules".
 * The noun comes from the product's format; anything we can't name is a
 * "serving". Pure; safe in the browser.
 */

import type { CatalogueProduct } from './types'

/** "½", "1", "1½", "¾": an amount people say. */
export function amountWords(n: number): string {
  const quarters = Math.max(1, Math.round(n * 4))
  const whole = Math.floor(quarters / 4)
  const part = ['', '¼', '½', '¾'][quarters % 4]
  return whole === 0 ? part : `${whole}${part}`
}

const NOUNS: [RegExp, string, string][] = [
  [/powder/i, 'scoop', 'scoops'],
  [/\bbar/i, 'bar', 'bars'],
  [/capsule/i, 'capsule', 'capsules'],
  [/tablet|effervescent/i, 'tablet', 'tablets'],
  [/gumm/i, 'gummy', 'gummies'],
  [/gel/i, 'gel', 'gels'],
  [/shot/i, 'shot', 'shots'],
]

/** What one of it is called: "scoop", "bar", "capsule", or "serving". */
export function takeNoun(product: Pick<CatalogueProduct, 'formats'>, n: number): string {
  const formats = (product.formats ?? []).join(' ')
  const hit = NOUNS.find(([re]) => re.test(formats))
  const [one, many] = hit ? [hit[1], hit[2]] : ['serving', 'servings']
  return n > 1 ? many : one
}

/** "1 bar", "½ scoop", "2 capsules". */
export function takeWords(product: Pick<CatalogueProduct, 'formats'>, n: number): string {
  return `${amountWords(n)} ${takeNoun(product, n)}`
}

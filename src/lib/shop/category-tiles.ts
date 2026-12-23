/**
 * The category carousel at the top of the shop: one tile for every shelf on
 * the page, in the page's own order.
 *
 * A founder's uploaded picture (the Hub's two portrait slots) goes on the tile
 * of the category it's about, with the words they gave it. Every other tile is
 * drawn (`CategoryArt`) in the same matt black and cyan light, so the row reads
 * as one set however many pictures have been uploaded.
 *
 * Pure: no database, no DOM.
 */
import type { ShopBannerMeta } from './banners'
import { categorySlug } from './categories'
import { guideFor } from './guides'

/** What a drawn tile shows. */
export type ArtKind = 'tub' | 'duo' | 'capsules' | 'pouch' | 'shaker' | 'tube' | 'bar' | 'set' | 'barbell' | 'tag'

const ART: [RegExp, ArtKind][] = [
  [/^bundles$/, 'barbell'],
  [/^deals$/, 'tag'],
  [/accessor|shaker|clothing|equipment/, 'shaker'],
  [/bar|snack|food|cook/, 'bar'],
  [/hydrat|electrolyte/, 'tube'],
  [/pre-?workout|energy/, 'duo'],
  [/amino|bcaa|eaa/, 'duo'],
  [/protein|creatine|performance|carb|gainer/, 'tub'],
  [/recover|collagen|green|super/, 'pouch'],
  [/health|vitamin|mineral|gut|sleep|menopause|omega|joint|wellbeing/, 'capsules'],
]

export function artFor(slug: string): ArtKind {
  return ART.find(([re]) => re.test(slug))?.[1] ?? 'set'
}

export interface CategoryTile {
  key: string
  title: string
  /** "14 products", or the founder's own line. */
  sub: string
  /** Where it goes: a shelf on this page, or the founder's link. */
  shelf: string | null
  href: string
  art: ArtKind
  banner: ShopBannerMeta | null
}

/** The shelf a founder's picture is about: by its words first, then its link. */
export function shelfOfBanner(banner: Pick<ShopBannerMeta, 'headline' | 'href'>, slugs: readonly string[]): string | null {
  const said = categorySlug(banner.headline)
  if (!said) return null
  if (slugs.includes(said)) return said
  const guide = guideFor(said)
  const byGuide = guide && slugs.find((s) => guideFor(s) === guide)
  if (byGuide) return byGuide
  // "/shop#shop-cat-protein", "/shop/guide/protein": the last word of the link.
  const last = categorySlug(banner.href.split(/[/#?=]/).filter(Boolean).pop()?.replace(/^shop-cat-/, '') ?? '')
  return slugs.find((s) => s === last) ?? null
}

export function categoryTiles(
  shelves: readonly { slug: string; category: string; count: number; noun?: string }[],
  banners: readonly ShopBannerMeta[],
): CategoryTile[] {
  const slugs = shelves.map((s) => s.slug)
  const byShelf = new Map<string, ShopBannerMeta>()
  const loose: ShopBannerMeta[] = []
  for (const b of banners) {
    const slug = shelfOfBanner(b, slugs)
    if (slug && !byShelf.has(slug)) byShelf.set(slug, b)
    else loose.push(b)
  }
  const tiles = shelves.map((s): CategoryTile => {
    const banner = byShelf.get(s.slug) ?? null
    const noun = s.noun ?? 'product'
    return {
      key: s.slug,
      title: banner?.headline || s.category,
      sub: `${s.count} ${noun}${s.count === 1 ? '' : 's'}`,
      shelf: s.slug,
      href: `#shop-cat-${s.slug}`,
      art: artFor(s.slug),
      banner,
    }
  })
  // Their pictures first: they're the doors a founder chose.
  const lead = tiles.filter((t) => t.banner)
  const rest = tiles.filter((t) => !t.banner)
  return [
    ...loose.map((b): CategoryTile => ({ key: `banner-${b.id}`, title: b.headline, sub: b.subhead, shelf: null, href: b.href, art: 'set', banner: b })),
    ...lead,
    ...rest,
  ]
}

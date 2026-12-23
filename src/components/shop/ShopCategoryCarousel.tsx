'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { track } from '@/lib/analytics/events'
import { bannerImageSrc, TILE_SCRIM } from '@/lib/shop/banners'
import type { ShopCategory } from '@/lib/shop/categories'
import { categoryTiles, type CategoryTile } from '@/lib/shop/category-tiles'
import { scrollBehavior } from '@/lib/shop/scroll-behavior'
import { CategoryArt } from './CategoryArt'
import { useDuoBanners } from './ShopHeroes'
import { ShopRail } from './ShopRail'

/**
 * Every category in the shop as a portrait tile, in one row you swipe.
 * Pressing one takes you to its shelf. `categoryTiles` decides what's on each.
 */
export function ShopCategoryCarousel({ categories, stackCount }: { categories: readonly ShopCategory[]; stackCount: number }) {
  const banners = useDuoBanners()
  const tiles = useMemo(
    () =>
      categoryTiles(
        categories.map((c) => (c.slug === 'bundles' ? { ...c, count: stackCount, noun: 'stack' } : { ...c, count: c.products.length })),
        banners,
      ),
    [categories, stackCount, banners],
  )
  if (categories.length === 0) return null
  return (
    <section aria-labelledby="shop-cats-title" className="sf-cats" data-shop-categories>
      <ShopRail label="categories" head={<h2 id="shop-cats-title" className="sf-cats-title">Shop by category</h2>}>
        {tiles.map((t) => (
          <li key={t.key}>
            <Tile tile={t} />
          </li>
        ))}
      </ShopRail>
    </section>
  )
}

function Tile({ tile }: { tile: CategoryTile }) {
  const { banner, shelf } = tile
  return (
    <Link
      href={tile.href}
      data-interactive
      className="sf-cat"
      data-shop-category={tile.key}
      onClick={(e) => {
        if (banner) track('shop_banner_click', { id: banner.id, slot: banner.slot })
        const el = shelf ? document.getElementById(`shop-cat-${shelf}`) : null
        if (!el || e.metaKey || e.ctrlKey) return
        e.preventDefault()
        el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
      }}
    >
      {banner ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bannerImageSrc(banner.id, banner.version)} alt="" className="sf-cat-photo" loading="lazy" decoding="async" />
      ) : (
        <CategoryArt kind={tile.art} />
      )}
      <span aria-hidden className="sf-cat-scrim" style={{ background: TILE_SCRIM }} />
      <span className="sf-cat-words">
        <span className="sf-cat-name">{tile.title}</span>
        <span className="sf-cat-sub sf-tnum">{tile.sub}</span>
      </span>
    </Link>
  )
}

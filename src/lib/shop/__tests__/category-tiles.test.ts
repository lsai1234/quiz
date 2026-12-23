import type { ShopBannerMeta } from '../banners'
import { artFor, categoryTiles, shelfOfBanner } from '../category-tiles'

const shelf = (slug: string, category: string, count = 3) => ({ slug, category, count })
const banner = (over: Partial<ShopBannerMeta>): ShopBannerMeta => ({ id: 'b', width: 1000, height: 1250, bytes: 1, mime: 'image/webp', version: 'v', headline: 'Protein', subhead: 'Priced per serving', href: '/shop', alt: '', active: true, slot: 'duo-a', updatedAt: '', ...over })
const shelves = [shelf('bundles', 'Session stacks', 12), shelf('deals', 'Deals', 1), shelf('protein', 'Protein'), shelf('accessories', 'Accessories'), shelf('amino-acids-and-bcaas', 'Amino Acids and BCAAs')]

describe('the category carousel', () => {
  it('has a tile for every shelf, with or without a picture', () => {
    const tiles = categoryTiles(shelves, [])
    expect(tiles.map((t) => t.key)).toEqual(shelves.map((s) => s.slug))
    expect(tiles.map((t) => t.sub)).toEqual(['12 products', '1 product', '3 products', '3 products', '3 products'])
    expect(tiles.every((t) => t.href === `#shop-cat-${t.key}`)).toBe(true)
  })

  it('puts a founder’s picture on the category it names, and shows it first', () => {
    const tiles = categoryTiles(shelves, [banner({ id: 'p' }), banner({ id: 'a', headline: 'Amino Acids', slot: 'duo-b' })])
    expect(tiles).toHaveLength(shelves.length)
    expect(tiles.slice(0, 2).map((t) => [t.key, t.banner?.id])).toEqual([['protein', 'p'], ['amino-acids-and-bcaas', 'a']])
  })

  it('keeps a picture about something else as its own tile, going where the founder sent it', () => {
    const tiles = categoryTiles(shelves, [banner({ id: 'x', headline: 'New in', href: '/quiz' })])
    expect(tiles[0]).toMatchObject({ key: 'banner-x', shelf: null, href: '/quiz' })
    expect(tiles).toHaveLength(shelves.length + 1)
  })

  it('reads the link when the words don’t name a category', () => {
    expect(shelfOfBanner({ headline: 'Shake it up', href: '/shop#shop-cat-accessories' }, shelves.map((s) => s.slug))).toBe('accessories')
  })

  it('draws something for a category it has never seen', () => {
    expect(artFor('brand-new-thing')).toBe('set')
    expect(artFor('gut-health')).toBe('capsules')
  })
})

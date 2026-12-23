'use client'

import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { ShopBundleView } from '@/hooks/useShopBundles'
import { ShopBundleCard } from './ShopBundleCard'
import { ShopRail } from './ShopRail'

interface Props {
  bundles: ShopBundleView[]
  products: CatalogueProduct[]
}

/**
 * The session stacks, all of them, in one row you swipe. A stack's card is a
 * picture and four lines, so a full-width card a screen (as it was on a phone)
 * put twelve screens between the top of the shop and the first product. In a
 * row they take the height of one small card.
 */
export function ShopBundlesRow({ bundles, products }: Props) {
  if (bundles.length === 0) return null
  return (
    <section className="sf-shelf sf-stacks" id="shop-cat-bundles" style={{ scrollMarginTop: 'calc(var(--sf-hdr) + 64px)', paddingTop: 'var(--section)' }}>
      <ShopRail
        label="session stacks"
        head={
          <>
            <h2 className="sf-title" style={{ color: 'var(--text)' }}>Session stacks</h2>
            <span className="sf-shelf-count">
              <span className="sf-num">{bundles.length}</span> stack{bundles.length !== 1 ? 's' : ''}
            </span>
          </>
        }
      >
        {bundles.map((view) => (
          <li key={view.bundle.slug} data-card>
            <ShopBundleCard view={view} products={products} />
          </li>
        ))}
      </ShopRail>
    </section>
  )
}

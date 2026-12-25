'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button, Note, buttonSurface } from '@/components/system'
import { useBasket } from '@/lib/basket/store'
import { reorderLines } from '@/lib/basket/reorder'
import { useCatalogueProducts } from '@/hooks/useCatalogueProducts'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { OrderSummary } from '@/lib/hub/summary'
import { body, col, strong } from './ui'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** A plan that has ended, said plainly, with the way to start another. */
export function PlanEnded({ endedAt }: { endedAt: string | null }) {
  const surface = buttonSurface('secondary', 'sm')
  return (
    <section data-have-plan-ended style={col('var(--space-2)')}>
      <p style={strong}>Your monthly plan has ended</p>
      <p style={body}>
        {endedAt ? `It ended on ${shortDate(endedAt)}. ` : ''}Nothing more will be charged, and everything already sent is yours.
      </p>
      <div>
        <Link href="/quiz" className={surface.className} style={surface.style}>
          Start a new plan
        </Link>
      </div>
    </section>
  )
}

/** An order bought once: the way to buy it again, or every month. */
export function BuyAgain({ order, hasPlan }: { order: OrderSummary; hasPlan: boolean }) {
  const router = useRouter()
  const { products } = useCatalogueProducts()
  const [missing, setMissing] = useState<string[] | null>(null)

  const again = (monthly: boolean) => {
    const { add, missing } = reorderLines(order.lines, products)
    const basket = useBasket.getState()
    for (const l of add) basket.add(l.productId, l.variantId, l.quantity)
    basket.setPlan(monthly ? 'monthly' : 'once')
    if (missing.length && !add.length) {
      setMissing(missing)
      return
    }
    router.push(missing.length ? `/shop?unavailable=${missing.length}#basket` : '/shop#basket')
  }

  return (
    <>
      <Button variant="secondary" size="sm" icon="refresh" onClick={() => again(false)}>
        {C.buyAgain}
      </Button>
      {/* One plan per account: someone on a plan adds to it instead. */}
      {!hasPlan && (
        <Button variant="ghost" size="sm" onClick={() => again(true)}>
          {C.buyMonthly}
        </Button>
      )}
      {missing && (
        <Note tone="attention" live="polite">
          {missing.join(', ')} {missing.length === 1 ? 'isn’t' : 'aren’t'} on sale right now, so there was nothing to put in your basket.
        </Note>
      )}
    </>
  )
}

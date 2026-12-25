'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge, Button, Note, buttonSurface } from '@/components/system'
import { useBasket } from '@/lib/basket/store'
import { reorderLines } from '@/lib/basket/reorder'
import { useCatalogueProducts } from '@/hooks/useCatalogueProducts'
import { billingDayPhrase } from '@/lib/recharge/billing-day'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { planKindLabel, type OrderSummary, type PlanSummary } from '@/lib/hub/summary'
import { formatGBP } from '@/lib/stack-blueprint/pricing'
import { body, col, strong } from './ui'

/**
 * The plan in a sentence, at the top of Stack: what it is, what it costs, and
 * that the shop goes in the next box. What's on it and when it comes are in its
 * controls just below (`SubscriptionDashboard`), so they aren't said twice.
 */

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Ask the plan's controls to open their "add a product" sheet (`SubscriptionDashboard` listens). */
export const OPEN_ADD_PRODUCT = 'chrgd:hub-add-product'

export function WhatYouHave({ plan }: { plan: PlanSummary | null }) {
  if (!plan) return null
  if (plan.status === 'cancelled') {
    return (
      <section data-have-plan-ended style={col('var(--space-2)')}>
        <p style={strong}>Your monthly plan has ended</p>
        <p style={body}>
          {plan.endedAt ? `It ended on ${shortDate(plan.endedAt)}. ` : ''}Nothing more will be charged, and everything already sent is yours.
        </p>
        <div>
          <ShopLink label="Start a new plan" href="/quiz" />
        </div>
      </section>
    )
  }
  const extras = plan.nextBox?.extras ?? 0
  return (
    <section data-have-plan style={col('var(--space-2)')}>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)' }}>
        <p style={strong}>{planKindLabel(plan.source)}</p>
        <Badge tone={plan.status === 'active' ? 'positive' : 'attention'} dot>
          {plan.status === 'active' ? 'Active' : 'Paused'}
        </Badge>
      </div>
      <p style={body}>
        {formatGBP(plan.monthly)} a month, charged on {billingDayPhrase(plan.day)} of each month.
        {plan.status === 'paused' && ' Paused: nothing ships and nothing is charged until you resume.'}
      </p>
      {plan.status === 'active' && plan.nextBox && (
        <>
          <p style={body} data-next-extras={extras}>
            {extras > 0
              ? `${extras} ${extras === 1 ? 'extra' : 'extras'} you added ${extras === 1 ? 'is' : 'are'} in your next box.`
              : 'Anything in the shop can go in your next box, with no delivery charge.'}
          </p>
          <div>
            <ShopLink label="Shop for your next box" />
          </div>
        </>
      )}
    </section>
  )
}

function ShopLink({ label, href = '/shop' }: { label: string; href?: string }) {
  const surface = buttonSurface('secondary', 'sm')
  return (
    <Link href={href} className={surface.className} style={surface.style}>
      {label}
    </Link>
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

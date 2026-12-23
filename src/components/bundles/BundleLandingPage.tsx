'use client'

import { Icon } from '@/components/ui/Icon'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import type { BundleAddOn } from '@/lib/bundles'
import type { ResolvedBundle } from '@/lib/bundles/resolve'
import type { StackBlueprint, StackSlotEntry } from '@/lib/stack-blueprint'
import { updateStackSlotVariant, removeOptionalSlot } from '@/lib/stack-blueprint/helpers'
import { calculatePricing, buildSubscriptionPlan, formatGBP } from '@/lib/stack-blueprint/pricing'
import type { PlanType } from '@/lib/store'
import { useCatalogueProducts } from '@/hooks/useCatalogueProducts'
import { useStackCheckout } from '@/hooks/useStackCheckout'
import { PartnerCodeBox, type AppliedCode } from '@/components/checkout/PartnerCodeBox'
import { StackDeck } from '@/components/stack-review/StackDeck'
import { PlanReceipt } from '@/components/stack-review/PlanReceipt'
import { SubscriptionProtocol } from '@/components/stack-review/SubscriptionProtocol'
import { ScratchToReveal, scratchRevealAvailable } from '@/components/stack-review/ScratchToReveal'
import { CheckoutSuccess } from '@/components/stack-review/CheckoutSuccess'
import { receiptItemsFromSlots } from '@/lib/receipt/build'
import { AccountGate } from '@/components/auth/AccountGate'
import { ConsentGate } from '@/components/legal/ConsentGate'
import { bundleWorkouts } from '@/lib/bundles/resolve'
import { BundleHero } from './BundleHero'
import { BundleAddOnCard } from './BundleAddOnCard'
import { WorkoutSection } from './WorkoutSection'
import { BundleHowTo } from './BundleHowTo'
import { Button } from '@/components/storefront'
import { CHRGDLogo } from '@/components/brand/CHRGDLogo'
import { scrollBehavior } from '@/lib/shop/scroll-behavior'

/** A Session Stack's two ways to buy, named the same at the top and in the receipt. */
const BUNDLE_PLAN_LABELS = { oneoff: 'Once', subscription: 'Every month' } as const

interface Props {
  bundle: ResolvedBundle
}

/**
 * Landing page for a prebuilt, creator-led bundle. It reuses the Act 4 stack
 * review surface — the top-trumps deck, the receipt, the sticky checkout bar —
 * so a bundle reads exactly like a personalised stack, then adds the content
 * that sells it: the hero story, the optional add-ons, the matching workout and
 * the how-to routine.
 *
 * The stack is fixed data from the bundle definition, held in LOCAL state so the
 * quiz funnel's global store is never touched. Visitors can pick flavours and
 * toggle the optional add-ons; the core products can't be swapped or removed.
 */
export function BundleLandingPage({ bundle }: Props) {
  // Every line on this page is a product-id lookup into `products`, so wait for
  // the catalogue: an id that hasn't loaded looks exactly like one the shop
  // doesn't stock, and the bundle would price itself at £0.00 in the meantime.
  const { products, isLoading: catalogueLoading } = useCatalogueProducts()
  const [rawBlueprint, setBlueprint] = useState<StackBlueprint>(bundle.blueprint)
  const [planType, setPlanType] = useState<PlanType>('oneoff')
  const [revealedIntroDiscount, setRevealedIntroDiscount] = useState<number | null>(null)
  const stackRef = useRef<HTMLDivElement>(null)
  const summaryRef = useRef<HTMLDivElement>(null)

  // A new bundle (e.g. navigating between bundle pages) resets local state.
  useEffect(() => {
    setBlueprint(bundle.blueprint)
    setPlanType('oneoff')
    setRevealedIntroDiscount(null)
  }, [bundle.blueprint])

  // Portal the sticky bar to <body> so `position: fixed` anchors to the viewport
  // even when an ancestor is transformed.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // Default any slot without a selected variant to the product's first available
  // variant so the picker and the price always agree.
  const blueprint = useMemo(() => {
    let result = rawBlueprint
    for (const slot of rawBlueprint.slots) {
      if (slot.selectedVariantId) continue
      const product = products.find((p) => p.id === slot.selectedProductId)
      const defaultVariant = product?.variants.find((v) => v.available)
      if (defaultVariant) result = updateStackSlotVariant(result, slot.slotId, defaultVariant.id)
    }
    return result
  }, [rawBlueprint, products])

  const handleChangeVariant = useCallback((slotId: string, variantId: string) => {
    setBlueprint((prev) => updateStackSlotVariant(prev, slotId, variantId))
  }, [])

  const handleAddAddOn = useCallback(
    (addOn: BundleAddOn) => {
      const product = products.find((p) => p.id === addOn.productId)
      if (!product) return
      const firstVariant = product.variants.find((v) => v.available) ?? product.variants[0]
      setBlueprint((prev) => {
        if (prev.slots.some((s) => s.slotId === addOn.slotId)) return prev
        const maxOrder = prev.slots.reduce((max, s) => Math.max(max, s.displayOrder), 0)
        const slot: StackSlotEntry = {
          slotId: addOn.slotId,
          slotType: addOn.slotType,
          title: addOn.title,
          description: addOn.reason,
          recommendedProductId: product.id,
          selectedProductId: product.id,
          selectedVariantId: firstVariant?.id ?? null,
          required: false,
          canRemove: true,
          canSwap: false,
          swapGroup: product.swapGroup,
          reason: addOn.reason,
          confidenceScore: 60,
          displayOrder: maxOrder + 1,
        }
        return { ...prev, slots: [...prev.slots, slot] }
      })
    },
    [products],
  )

  const handleRemove = useCallback((slotId: string) => {
    setBlueprint((prev) => {
      try {
        return removeOptionalSlot(prev, slotId)
      } catch {
        return prev // required slot — the button shouldn't appear for these
      }
    })
  }, [])

  const { state: checkoutState, checkout, resume: resumeCheckout, reset: resetCheckout } = useStackCheckout()

  // A partner's code, once validated. Feeds both the receipt and the checkout,
  // so what is shown and what is charged come from the same number.
  const [partnerCode, setPartnerCode] = useState<AppliedCode | null>(null)

  // A founder's cost-price code works once or every month; the other two are for one-off orders only.
  const costPrice = partnerCode?.founderKind === 'cost'
  const onceOnlyCode = partnerCode?.founderKind != null && !costPrice
  useEffect(() => {
    if (onceOnlyCode && planType === 'subscription') setPlanType('oneoff')
  }, [onceOnlyCode, planType, setPlanType])

  const subOpts = useMemo(
    () => ({
      costPrice,
      introDiscountOverride: revealedIntroDiscount,
      partnerDiscountPct: partnerCode?.discountPct ?? null,
      partnerCode: partnerCode?.code ?? null,
      source: 'bundle' as const,
    }),
    [revealedIntroDiscount, partnerCode, costPrice],
  )

  const handleCheckout = useCallback(
    () => checkout(blueprint, products, planType, null, subOpts),
    [checkout, blueprint, products, planType, subOpts],
  )

  const sortedSlots = useMemo(
    () => [...blueprint.slots].sort((a, b) => a.displayOrder - b.displayOrder),
    [blueprint.slots],
  )

  // One to many, and read through the resolver because a bundle saved before
  // the change carries a single `workout` instead of the list.
  const workouts = useMemo(() => bundleWorkouts(bundle), [bundle])
  const pricing = calculatePricing(blueprint, products, null, undefined, subOpts)
  const subscriptionPlan = useMemo(
    () => buildSubscriptionPlan(blueprint, products, null, undefined, subOpts),
    [blueprint, products, subOpts],
  )
  const slotTitleById = Object.fromEntries(blueprint.slots.map((s) => [s.slotId, s.title]))
  const slotIds = new Set(blueprint.slots.map((s) => s.slotId))

  const addOns = bundle.addOns
    .map((addOn) => ({ addOn, product: products.find((p) => p.id === addOn.productId) }))
    .filter((a): a is { addOn: BundleAddOn; product: NonNullable<typeof a.product> } => !!a.product)

  // Sticky bar mirrors the stack review: the active plan's headline total + a
  // one-tap path to checkout.
  const stickyIsSub = planType === 'subscription'
    && pricing.subscriptionItemCount > 0
    && pricing.subscriptionMinOrderMet
  const stickyTotal = stickyIsSub ? pricing.subscriptionTotal : pricing.oneOffTotal
  const showStickyBar = checkoutState.status !== 'needs-account'
    && checkoutState.status !== 'needs-consent'
    && checkoutState.status !== 'mock-complete'

  if (catalogueLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]" style={{ background: 'var(--color-bg)' }}>
        <p className="text-[var(--color-muted)] text-sm">Loading the session stack…</p>
      </div>
    )
  }

  // Mock payments only — a real payment confirms on /order/confirmation.
  if (checkoutState.status === 'mock-complete') {
    return (
      <div className="min-h-screen" style={{ background: 'var(--color-bg)' }}>
        <CheckoutSuccess
          plan={checkoutState.plan}
          mock
          subscription={checkoutState.subscription}
          oneOff={{
            items: receiptItemsFromSlots(blueprint.slots, products),
            subtotal: pricing.oneOffSubtotal,
            total: pricing.oneOffTotal,
          }}
          onBack={resetCheckout}
        />
      </div>
    )
  }

  return (
    <div className="storefront sf-page min-h-screen pb-28">
      {/*
        The storefront's glass bar, with the two ways out a cold visitor needs:
        back to the shop, or the quiz. No basket: a session stack is bought on
        this page, separately from the shop's basket.
      */}
      <header className="sf-hdr">
        <div className="sf-wrap sf-hdr-in" style={{ maxWidth: 'calc(32rem + 2 * var(--sf-gutter))' }}>
          <Link href="/shop" data-interactive className="sf-crumbs-back" style={{ fontSize: 14 }}>
            <Icon name="chevron-left" size={15} />
            Shop
          </Link>
          <Link href="/" aria-label="getCHRGD home" data-interactive className="sf-hdr-brand" style={{ margin: '0 auto' }}>
            <CHRGDLogo markSize={20} wordClassName="text-[17px]" />
          </Link>
          <Link href="/quiz" data-interactive className="sf-crumbs-back" style={{ fontSize: 14, marginLeft: 0, marginRight: -6 }}>
            Build your own
            <Icon name="chevron-right" size={15} />
          </Link>
        </div>
      </header>

      <BundleHero bundle={bundle} productCount={sortedSlots.length} totalPrice={pricing.oneOffTotal} />

      {/* Once or every month, priced, where an ad lands: before the products, not after them. */}
      <div className="px-5 max-w-lg mx-auto w-full pb-6" role="radiogroup" aria-label="How often" data-bundle-plan-choice>
        <div className="grid grid-cols-2 gap-2">
          {([
            { id: 'oneoff' as const, label: BUNDLE_PLAN_LABELS.oneoff, price: formatGBP(pricing.oneOffTotal), on: true },
            { id: 'subscription' as const, label: BUNDLE_PLAN_LABELS.subscription, price: `${formatGBP(pricing.subscriptionTotal)}/mo`, on: pricing.subscriptionItemCount > 0 && pricing.subscriptionMinOrderMet },
          ]).filter((o) => o.on).map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={planType === o.id}
              onClick={() => setPlanType(o.id)}
              className="flex flex-col items-start gap-0.5 rounded-xl px-4 py-3 text-left border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                borderColor: planType === o.id ? 'var(--accent)' : 'var(--color-border)',
                background: planType === o.id ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
              }}
            >
              <span className="text-[13px] font-semibold" style={{ color: 'var(--color-text-2)' }}>{o.label}</span>
              <span className="sf-num text-[18px] font-bold" style={{ color: 'var(--color-text)' }}>{o.price}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="h-px bg-[var(--color-border)] mx-5" />

      {/* What's inside — the top-trumps deck (Act 4 surface) */}
      <div ref={stackRef} className="pt-7" style={{ scrollMarginTop: 16 }}>
        <h2 className="sf-label px-5 max-w-lg mx-auto" style={{ margin: '0 auto 4px' }}>
          What&apos;s inside: <span className="sf-num">{sortedSlots.length}</span> products
        </h2>
        <p className="px-5 max-w-lg mx-auto text-[13px] leading-relaxed mb-4" style={{ color: 'var(--color-text-2)' }}>
          Swipe through them, and tap a card for the detail and to pick your flavours. Everything arrives together in one order.
        </p>
        <StackDeck
          slots={sortedSlots}
          products={products}
          planType={planType}
          onChangeVariant={handleChangeVariant}
          onRemove={handleRemove}
        />
      </div>

      {/* Optional add-ons */}
      {addOns.length > 0 && (
        <div className="px-5 pt-8 max-w-lg mx-auto space-y-3">
          <h2 className="sf-label" style={{ margin: 0 }}>
            Optional add-ons
          </h2>
          {addOns.map(({ addOn, product }) => (
            <BundleAddOnCard
              key={addOn.slotId}
              addOn={addOn}
              product={product}
              added={slotIds.has(addOn.slotId)}
              onAdd={handleAddAddOn}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}

      {/*
        The gym routines that go with the stack — one to many.

        A package is a stack and its sessions, and a week of training is more
        than one session; the page used to render exactly one because the data
        held exactly one. Numbered only when there is more than one, so a single
        workout does not become "Workout 1 of 1".
      */}
      {workouts.map((workout, i) => (
        <WorkoutSection
          key={`${workout.title}-${i}`}
          workout={workout}
          seriesName={bundle.seriesName}
          index={workouts.length > 1 ? i + 1 : undefined}
          total={workouts.length > 1 ? workouts.length : undefined}
        />
      ))}

      <BundleHowTo steps={bundle.howToUse} />

      <div className="h-px bg-[var(--color-border)] mx-5 mt-8" />

      {/* Price summary + checkout — the Act 4 receipt */}
      <div ref={summaryRef} id="scene-plan" className="px-5 pt-6 max-w-lg mx-auto scroll-mt-20">
        <h2 className="sf-label" style={{ margin: '0 0 var(--space-4)' }}>
          Checkout, one-off or monthly
        </h2>

        {checkoutState.status === 'error' && (
          <div className="mb-4 rounded-xl border border-[var(--color-red)]/30 bg-[var(--color-red)]/8 px-4 py-3 space-y-1">
            {checkoutState.messages.map((msg, i) => (
              <p key={i} className="text-xs text-[var(--color-red)] leading-relaxed">{msg}</p>
            ))}
            <button
              onClick={resetCheckout}
              className="text-[10px] font-semibold text-[var(--color-red)]/70 underline mt-1"
            >
              Dismiss
            </button>
          </div>
        )}

        {planType === 'subscription' && !costPrice && scratchRevealAvailable() && subscriptionPlan.length > 0 && (
          <ScratchToReveal
            monthlyTotal={pricing.subscriptionTotal}
            revealed={revealedIntroDiscount}
            onReveal={setRevealedIntroDiscount}
          />
        )}

        {/* Above the receipt, so the totals below already include it. */}
        <div className="mb-3 flex flex-col">
          <PartnerCodeBox
            subtotal={planType === 'subscription' ? pricing.subscriptionTotal : pricing.oneOffSubtotal}
            applied={partnerCode}
            onChange={setPartnerCode}
          />
        </div>

        <PlanReceipt
          slots={sortedSlots}
          products={products}
          subscriptionPlan={subscriptionPlan}
          pricing={pricing}
          planType={planType}
          onPlanChange={setPlanType}
          planLabels={BUNDLE_PLAN_LABELS}
          onCheckout={handleCheckout}
          partnerCode={partnerCode?.code ?? null}
          codeKind={partnerCode?.kind ?? null}
          costPrice={costPrice}
          oneOffOnly={onceOnlyCode ? 'Your code is for a one-off order, so subscribing isn’t available with it.' : null}
          onCustomise={() => stackRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })}
          isLoading={checkoutState.status === 'loading'}
        />

        {/* Delivery detail behind a disclosure, matching the stack review */}
        {planType === 'subscription' && subscriptionPlan.length > 0 && (
          <details className="mt-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-2)] overflow-hidden group">
            <summary
              className="flex items-center justify-between px-5 py-3.5 cursor-pointer list-none text-xs font-bold"
              style={{ color: 'var(--color-text-2)', fontFamily: 'var(--font-display)' }}
            >
              Delivery details — what lands each month
              <Icon name="chevron-down" size={16} className="text-[var(--color-muted)] transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-3 pb-3">
              <SubscriptionProtocol
                plan={subscriptionPlan}
                slotTitleById={slotTitleById}
                minMonths={pricing.subscriptionMinMonths}
                monthlyTotal={pricing.subscriptionTotal}
                firstMonth={pricing.subscriptionFirstMonth}
                introPct={pricing.subscriptionIntroDiscountPct}
              />
            </div>
          </details>
        )}

        {/* Bundle disclaimer + standard supplements fine print */}
        <p className="text-[10px] leading-relaxed mt-4 text-center" style={{ color: 'var(--color-muted)' }}>
          {bundle.disclaimer}
        </p>
        <p className="text-[10px] leading-relaxed mt-2 text-center" style={{ color: 'var(--color-muted)' }}>
          Food supplements are not a substitute for a varied diet or medical care.
          Consult your GP before use if you are pregnant, breastfeeding, or taking
          prescribed medication (including HRT).
        </p>
      </div>

      {mounted && showStickyBar && createPortal(
        <div
          className="storefront fixed inset-x-0 bottom-0 z-30 pointer-events-none"
          style={{ padding: '0 12px max(12px, env(safe-area-inset-bottom))' }}
        >
          {/* The storefront's basket dock, for a stack: the total and the one action. */}
          <div className="sf-dock pointer-events-auto" style={{ maxWidth: '32rem' }}>
            <div className="sf-dock-words" style={{ paddingLeft: 6 }}>
              <small>{stickyIsSub ? 'Monthly' : 'One-off total'}</small>
              <b className="sf-num" style={{ fontFamily: 'var(--font-head)', fontSize: 20, letterSpacing: '-0.02em' }}>
                {formatGBP(stickyTotal)}
                {stickyIsSub && <small style={{ display: 'inline' }}>/mo</small>}
              </b>
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={handleCheckout}
              disabled={checkoutState.status === 'loading'}
              loading={checkoutState.status === 'loading'}
              className="flex-1"
            >
              {checkoutState.status === 'loading'
                ? 'Building…'
                : stickyIsSub
                  ? 'Start subscription'
                  : 'Checkout'}
            </Button>
          </div>
        </div>,
        document.body,
      )}

      {/* Already signed in: the account gate never ran, so this is where the
          terms and the health disclaimer get shown. */}
      {checkoutState.status === 'needs-consent' && (
        <ConsentGate
          versions={checkoutState.versions}
          notice={checkoutState.notice}
          subscription={checkoutState.payload.subscription}
          onAccept={resumeCheckout}
          onCancel={resetCheckout}
        />
      )}

      {checkoutState.status === 'needs-account' && (
        <AccountGate
          payload={checkoutState.payload}
          onAuthenticated={resumeCheckout}
          onCancel={resetCheckout}
        />
      )}
    </div>
  )
}

'use client'

import { ChoosePassword } from '@/components/auth/ChoosePassword'
import { SIGN_IN_COPY } from '@/lib/auth/copy'
import { ShareAfterOrder } from '@/components/share-card/ShareAfterOrder'
import { GUIDE_COPY } from '@/lib/guide/copy'
import { HUB_COPY } from '@/lib/hub/copy'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useBasket } from '@/lib/basket/store'
import { reorderLines } from '@/lib/basket/reorder'
import { releasePaidBasket } from '@/lib/basket/paid'
import { useCatalogueProducts } from '@/hooks/useCatalogueProducts'
import { useMyPlan } from '@/hooks/useMyPlan'
import { track } from '@/lib/analytics/events'
import { LAST_CHANCE_USED_KEY } from '@/lib/last-chance/source'
import type { ConfirmationLine, ConfirmationResponse } from '@/lib/orders/confirmation'
import { ReceiptPrinter } from '@/components/receipt/ReceiptPrinter'
import { receiptFromConfirmation } from '@/lib/receipt/build'
import { PlainPage } from '@/components/hub/PlainPage'
import { Button, Disclosure, Note, buttonSurface } from '@/components/system'
import { body, display, eyebrow, meta, stack, strong, title } from '@/components/training/styles'
import { Icon, type IconName } from '@/components/ui/Icon'

/**
 * The order confirmation screen.
 *
 * The rule that shapes this component: **confirmation is earned, never
 * assumed.** It initialises in `unresolved` and renders NOTHING that implies
 * success — no heading, no tick, no skeleton shaped like a receipt — until the
 * server has said `confirmed` or `processing` for a real session (OC-F-002,
 * OC-F-003). There is deliberately no default success copy anywhere in this
 * file, not even as a fallback, because a fallback is exactly what renders on
 * the unhappy path.
 *
 * It is also a pure presentation layer. It triggers no fulfilment and changes no
 * state; the webhooks did that before this ever loaded. Refreshing it a hundred
 * times costs nothing (OC-F-014).
 */

type Resolved = { status: 'unresolved' } | { status: 'ready'; data: ConfirmationResponse }

const POLL_INTERVAL_MS = 3_000
const POLL_CEILING_MS = 60_000

export function OrderConfirmation({ sessionId, mockOrderId }: { sessionId: string | null; mockOrderId: string | null }) {
  const [resolved, setResolved] = useState<Resolved>({ status: 'unresolved' })
  const startedAt = useRef(Date.now())
  const reported = useRef(false)

  const load = useCallback(async (): Promise<ConfirmationResponse | null> => {
    const params = new URLSearchParams()
    if (sessionId) params.set('session_id', sessionId)
    if (mockOrderId) params.set('order', mockOrderId)
    try {
      const res = await fetch(`/api/orders/confirmation?${params}`, { cache: 'no-store' })
      if (!res.ok) return null
      return (await res.json()) as ConfirmationResponse
    } catch {
      return null
    }
  }, [sessionId, mockOrderId])

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    async function tick() {
      const data = await load()
      if (cancelled) return

      // A failed fetch must not flip a confirmed screen into recovery — leave
      // what's there and try again.
      if (!data) {
        timer = setTimeout(tick, POLL_INTERVAL_MS)
        return
      }

      setResolved({ status: 'ready', data })

      // Had the one-time deal: it is not offered to this browser again.
      if (data.state === 'confirmed' && data.order?.lastChanceDeal) {
        try { window.localStorage.setItem(LAST_CHANCE_USED_KEY, '1') } catch { /* private mode: no memory, no harm */ }
      }

      // Fire the purchase event exactly once, and only for a genuinely confirmed
      // order the server has not already reported (OC-F-090). Async payments
      // report here, when they clear — not on first render (OC-F-094).
      if (data.state === 'confirmed' && data.analytics && !data.analytics.alreadyReported && !reported.current) {
        reported.current = true
        track('purchase', {
          transaction_id: data.analytics.transactionId,
          journey_variant: data.analytics.journeyVariant,
          value: data.order ? data.order.totals.total / 100 : undefined,
          currency: data.order?.currency,
        })
      }

      // Keep polling only while a payment is genuinely still clearing.
      if (data.state === 'processing' && Date.now() - startedAt.current < POLL_CEILING_MS) {
        timer = setTimeout(tick, POLL_INTERVAL_MS)
      }
    }

    void tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [load])

  // ── Unresolved: the only honest thing to show is that we're checking ──
  if (resolved.status === 'unresolved') {
    return (
      <Shell>
        <div role="status" aria-live="polite" className="text-center" style={{ paddingBlock: 'var(--space-8)' }}>
          <span className="inline-flex animate-spin motion-reduce:animate-none" style={{ color: 'var(--accent)' }} aria-hidden>
            <Icon name="refresh" size={28} />
          </span>
          <p style={{ ...body, marginTop: 'var(--space-3)' }}>Checking your order…</p>
        </div>
      </Shell>
    )
  }

  const { data } = resolved
  if (data.state === 'recovery') return <Recovery />
  if (data.state === 'processing') return <Processing data={data} timedOut={Date.now() - startedAt.current >= POLL_CEILING_MS} />
  return <Confirmed data={data} at={sessionId ? { session_id: sessionId } : mockOrderId ? { order: mockOrderId } : null} />
}

// ─── Layout ──────────────────────────────────────────────────────────────────

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <PlainPage>
      <div style={stack('var(--space-5)')}>{children}</div>
    </PlainPage>
  )
}

const Heading = ({ children }: { children: React.ReactNode }) => <h1 style={display}>{children}</h1>

/**
 * A link that looks and measures like a `Button`: an anchor, because these
 * navigate, and Next's prefetching and middle-click both depend on it.
 */
function CtaLink({ href, label, cta, icon, primary }: { href: string; label: string; cta: string; icon?: IconName; primary?: boolean }) {
  const look = buttonSurface(primary ? 'primary' : 'secondary', 'lg')
  return (
    <Link href={href} onClick={() => track('confirmation_cta', { cta })} className={`${look.className} w-full`} style={look.style}>
      {icon && <Icon name={icon} size={16} />}
      {label}
    </Link>
  )
}

/** Somewhere to go, in the hub's list: what it is, a line about it, and a chevron. */
function RowLink({ href, title: name, sub, onClick, ...data }: { href: string; title: string; sub: string; onClick?: () => void; 'data-guide-link'?: boolean }) {
  return (
    <li>
      <Link href={href} onClick={onClick} className="hub-row-link system-focus" {...data}>
        <span className="min-w-0 flex-1">
          <span style={{ ...strong, display: 'block' }}>{name}</span>
          <span style={{ ...meta, display: 'block' }}>{sub}</span>
        </span>
        <Icon name="chevron-right" size={18} />
      </Link>
    </li>
  )
}

/**
 * A one-off order, every month: the same products back in the basket, set to
 * monthly, the basket open. Not offered to someone already on a plan (an
 * account holds one), nor when nothing in the order can be on a plan.
 */
function MonthlyAgain({ lines }: { lines: ConfirmationLine[] }) {
  const router = useRouter()
  const { products } = useCatalogueProducts()
  const mine = useMyPlan()
  const [missing, setMissing] = useState(false)
  const wanted = lines
    .filter((l): l is ConfirmationLine & { productId: string } => Boolean(l.productId && !l.bonus && products.find((p) => p.id === l.productId)?.subscriptionEligible))
    .map((l) => {
      const product = products.find((p) => p.id === l.productId)
      return { productId: l.productId, variantId: product?.variants.find((v) => v.sku && v.sku === l.sku)?.id ?? null, title: l.name, quantity: l.qty }
    })
  if (mine.loading || (mine.plan && mine.plan.status !== 'cancelled') || wanted.length === 0) return null

  const go = () => {
    const { add } = reorderLines(wanted, products)
    if (!add.length) return setMissing(true)
    const basket = useBasket.getState()
    for (const l of add) basket.add(l.productId, l.variantId, l.quantity)
    basket.setPlan('monthly')
    track('confirmation_cta', { cta: 'get_monthly' })
    router.push('/shop#basket')
  }

  return (
    <div style={stack('var(--space-2)')}>
      <Button variant="secondary" size="lg" icon="calendar" fullWidth onClick={go}>
        Get these every month
      </Button>
      <p style={{ ...meta, textAlign: 'center' }}>Subscribe and save, with each product about when you’d run out, and the member hub. Cancel any time.</p>
      {missing && <Note tone="attention" live="polite">None of these are on sale right now.</Note>}
    </div>
  )
}

// ─── V7 Recovery ─────────────────────────────────────────────────────────────

/**
 * No blame, and — critically — no suggestion that they have been charged. We
 * genuinely don't know that they have, and telling someone their payment failed
 * when it is merely unverifiable is the worse of the two errors (OC-F-016).
 */
function Recovery() {
  return (
    <Shell>
      <div>
        <Heading>We can’t find that order</Heading>
        <p style={{ ...body, marginTop: 'var(--space-3)' }}>
          This link may have expired, or the checkout wasn’t completed. It doesn’t mean anything has gone wrong with a payment. If you were charged, your confirmation email has the details.
        </p>
      </div>
      <p style={body}>Still stuck? Email us and we’ll find it. Include the email address you used at checkout.</p>
      <CtaLink href="/shop" label="Back to shop" cta="recovery_shop" primary />
    </Shell>
  )
}

// ─── V6 Processing ───────────────────────────────────────────────────────────

/**
 * Placed, not paid. The distinction is the whole point: some payment methods
 * (Bacs, bank transfer) take days to clear, and telling someone their order is
 * confirmed before the money lands is a claim we can't stand behind.
 */
function Processing({ data, timedOut }: { data: ConfirmationResponse; timedOut: boolean }) {
  return (
    <Shell>
      <div aria-live="polite">
        <Heading>Your order is placed</Heading>
        <p style={{ ...body, marginTop: 'var(--space-3)' }}>
          We’re just confirming your payment. Some payment methods take a little while. There’s nothing you need to do, and no need to stay on this page.
        </p>
      </div>
      {data.order && (
        <p>
          <span style={eyebrow}>Order reference</span>
          <span style={{ ...title, display: 'block' }}>{data.order.reference}</span>
        </p>
      )}
      {timedOut && <Note tone="info">Still confirming. We’ll email you the moment it clears.</Note>}
      <CtaLink href="/shop" label="Back to shop" cta="back_to_shop" />
    </Shell>
  )
}

/** Straight under the order: everything that comes with it lives in the hub. The one button this page is for. */
function HubReadyLink({ email, at }: { email: string | null; at: Record<string, string> | null }) {
  const mine = useMyPlan()
  // Bought as a guest: the hub's sign-in page knows the order, so it's one button there and a code.
  const guest = !mine.loading && !mine.signedIn
  const look = buttonSurface('primary', 'lg')
  return (
    <section style={stack('var(--space-2)')}>
      <a href={`/myhub?${new URLSearchParams({ welcome: '1', ...(guest && at ? at : {}) })}`} data-hub-ready className={`${look.className} w-full`} style={look.style}>
        {guest ? SIGN_IN_COPY.openCta : HUB_COPY.readyTitle}
        <Icon name="chevron-right" size={18} />
      </a>
      <p style={{ ...meta, textAlign: 'center' }}>{HUB_COPY.readyLine(guest ? email : null)}</p>
    </section>
  )
}

// ─── V1–V5 Confirmed ─────────────────────────────────────────────────────────

/**
 * The confirmed screen prints its own receipt.
 *
 * Everything the old cards carried — reference, line items, totals, delivery
 * window, address, plan — is on the paper, because that is what a receipt is
 * for and repeating it underneath in a second layout only invites the two to
 * disagree. The cards that remain are the ones a receipt has no business
 * printing: why this stack was chosen, and where to go next.
 */
function Confirmed({ data, at }: { data: ConfirmationResponse; at: Record<string, string> | null }) {
  const { order, subscription, personalisation, variant } = data
  // Paid for: the basket that went to checkout empties (`basket/paid`), and only that basket.
  useEffect(() => {
    releasePaidBasket()
  }, [])
  const isSub = variant === 'personalised_subscription' || variant === 'standard_subscription'
  const name = personalisation?.firstName
  const receipt = receiptFromConfirmation(data)
  const guidePath = order?.guidePath || subscription?.guidePath

  return (
    <Shell>
      <header>
        <Heading>
          {isSub ? "You're subscribed" : 'Your order is confirmed'}
          {name ? `, ${name}` : ''}
        </Heading>
        {order?.emailMasked && (
          <p style={{ ...body, marginTop: 'var(--space-3)' }}>
            We’ve emailed your confirmation to <strong style={{ color: 'var(--ink-1)' }}>{order.emailMasked}</strong>.
          </p>
        )}
      </header>

      <HubReadyLink email={order?.emailMasked ?? null} at={at} />
      {isSub && <ChoosePassword />}

      {receipt && <ReceiptPrinter receipt={receipt} />}
      {order?.refunded && <Note tone="attention">A refund has been issued on this order.</Note>}
      {subscription && (
        <p style={meta}>No minimum term. Cancel any time from your account before your next payment. You’ll only settle the balance on anything already sent to you.</p>
      )}

      <div>
        {personalisation && personalisation.rationale.length > 0 && (
          <div className="hub-row" style={{ borderTop: '1px solid var(--edge)' }}>
            <Disclosure summary="Why this box">
              <ul style={stack('var(--space-3)')}>
                {personalisation.rationale.map((r, i) => (
                  <li key={i}>
                    <p style={strong}>{r.name}</p>
                    <p style={body}>{r.copy}</p>
                  </li>
                ))}
              </ul>
              <p style={{ ...meta, marginTop: 'var(--space-3)' }}>
                Chosen from what you told us about your goals and preferences. This is a product recommendation, not health advice.
              </p>
            </Disclosure>
          </div>
        )}
        <ul className="hub-list">
          {guidePath && <RowLink href={guidePath} title={HUB_COPY.guideAlso} sub={GUIDE_COPY.readyLine} data-guide-link />}
          {isSub && <RowLink href="/myhub?welcome=1" title="Manage your subscription" sub="Change, skip or pause your next box" onClick={() => track('confirmation_cta', { cta: 'manage_subscription' })} />}
          {!isSub && !personalisation && (
            <RowLink href="/quiz" title="Take the quick quiz" sub="About a minute, and we’ll put a box together for what you want" onClick={() => track('confirmation_cta', { cta: 'take_quiz' })} />
          )}
          <RowLink href="/shop" title="Continue shopping" sub="Everything we sell" onClick={() => track('confirmation_cta', { cta: 'continue_shopping' })} />
        </ul>
      </div>

      {!isSub && order && <MonthlyAgain lines={order.lineItems} />}
      {personalisation && <ShareAfterOrder />}
    </Shell>
  )
}

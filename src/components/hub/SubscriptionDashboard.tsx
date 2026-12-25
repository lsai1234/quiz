'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Card, Disclosure, EmptyState, Note, Segmented, buttonSurface } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { ordinalSuffix } from '@/lib/ui/tokens'
import { billingDayPhrase } from '@/lib/recharge/billing-day'
import { useHubStore } from '@/lib/hub-store'
import { useCatalogueProducts } from '@/hooks/useCatalogueProducts'
import { buildDeliverySchedule, computeSkipImpact, daysLeftOf, nextChargeBreakdown, nextDelivery, oneOffUnitPrice, skipCredit, upcomingBoxesForLine, type Delivery } from '@/lib/recharge/schedule'
import { rhythmLabel } from '@/lib/hub/line-facts'
import { planRateChange, rateNote, withPlanRate } from '@/lib/recharge/plan-rate'
import { routineMatters, routineWords } from '@/lib/recharge/routine'
import { RoutineSheet } from './RoutineSheet'
import { TryNewCard } from './TryNewCard'
import { useBoxPerks } from '@/hooks/useBoxPerks'
import { planTermsOf } from '@/lib/recharge/plan-terms'
import { computeAddImpact, projectedEconomics, nextDispatchDate, setLineChoice as setLineChoiceOf } from '@/lib/recharge/mock'
import { formatGBP } from '@/lib/stack-blueprint/pricing'
import { recommendForSubscription } from '@/lib/feedback'
import { LineProgress, StackItemCard } from './StackItemCard'
import { ProductInfo } from './home/StackSection'
import { body, meta, SectionHead, strong } from './home/ui'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { HubHome } from '@/lib/hub/home-types'
import { shortNameOf } from '@/lib/catalogue/short-name'
import { ChangeProductFlow } from './ChangeProductFlow'
import { AddProductSheet } from './AddProductSheet'
import { LineManageSheet } from './LineManageSheet'
import { DeliveryCalendar } from './DeliveryCalendar'
import { DeliveryDetailSheet } from './DeliveryDetailSheet'
import { BillingSummary } from './BillingSummary'
import { CancelSaveFlow } from './CancelSaveFlow'
import { ChangeSummary, type PendingChange } from './ChangeSummary'
import { ChangePolicyChoice } from '@/components/subscription/ChangePolicyChoice'
import { constraintsFor, describeConstraints } from '@/lib/changes/safety'

const DAY_OPTIONS = [1, 5, 10, 15, 20, 25, 28]

/** A date as a change summary says it: "15 September". */
function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
}

/**
 * A plan on Stack, as one list: the next box, the products, member prices, then
 * past orders, billing and terms as a row each. Every sheet that changes the
 * plan opens from here; `deals`, `orders` and `terms` are the page's own.
 */
export function SubscriptionDashboard({ guide = null, deals = null, orders = null, terms = null }: { guide?: HubHome['guide']; deals?: ReactNode; orders?: ReactNode; terms?: ReactNode }) {
  const {
    // Sign-out moved to the shell's header, where an account action belongs.
    subscription: sub, feedback,
    setDispatchDay, resume,
    swapLine, addLine, removeLine, setLineChoice, setRoutine, setCatalogue, dismissTry, addTry, setLineChangePolicy, setDefaultChangePolicy, skipNext, submitDimension,
    skipDelivery, unskipDelivery, rescheduleDelivery, removeItemFromDelivery, addExtra, removeExtra,
    snooze, applyDownsize, refresh,
  } = useHubStore()
  const { products } = useCatalogueProducts()
  const [changeLineId, setChangeLineId] = useState<string | null>(null)
  const [manageLineId, setManageLineId] = useState<string | null>(null)
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showRoutine, setShowRoutine] = useState(false)
  const [addFocusGroup, setAddFocusGroup] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingChange | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showSave, setShowSave] = useState(false)
  const [portalError, setPortalError] = useState<string | null>(null)
  const [openingPortal, setOpeningPortal] = useState(false)
  const billingRef = useRef<HTMLDivElement>(null)
  const billingButtonRef = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()

  // The plan saving on screen is worked out from the catalogue, as the server's is.
  useEffect(() => {
    if (products.length) setCatalogue(products)
  }, [products, setCatalogue])

  /** The catalogue entry behind each line, for photos. */
  const productById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  )
  /**
   * Opens the real Stripe billing portal. This was an `alert()` — a browser
   * dialog, in production, on a paying member's billing panel — even though the
   * route it needed has existed all along.
   */
  async function openBillingPortal() {
    if (openingPortal) return
    setOpeningPortal(true)
    setPortalError(null)
    try {
      const res = await fetch('/api/hub/billing-portal', { method: 'POST' })
      const data = await res.json()
      if (res.ok && data.url) {
        window.location.href = data.url
        return
      }
      setPortalError(data.error ?? 'Could not open the billing portal.')
    } catch {
      setPortalError('Could not open the billing portal.')
    }
    setOpeningPortal(false)
  }

  const recommendations = useMemo(
    () => (sub ? recommendForSubscription(sub, feedback, products) : []),
    [sub, feedback, products],
  )
  const planConstraintsLabel = useMemo(
    () => (sub ? describeConstraints(constraintsFor(sub)) : null),
    [sub],
  )
  // Lines with a policy of their own, so the plan-wide control can say so rather
  // than implying it governs everything — changing the default deliberately
  // leaves these alone.
  const overriddenPolicyCount = useMemo(
    () => (sub ? sub.lines.filter((l) => l.changePolicy !== undefined).length : 0),
    [sub],
  )
  const deliveries = useMemo(
    () => (sub ? buildDeliverySchedule(sub, products, 6) : []),
    [sub, products],
  )
  const next = nextDelivery(deliveries)
  // A product to try, and whether the next box is a thank-you box: asked again as the plan changes.
  const perks = useBoxPerks(sub ? `${sub.lines.map((l) => l.productId).join(',')}|${(sub.tryDismissed ?? []).join(',')}|${sub.status}|${next?.id ?? ''}` : '')

  /**
   * Deep links from member emails.
   *
   *   /hub?change=<lineId>   → open the swap flow on that line
   *   /hub?add=<swapGroup>   → open the add sheet, that category first
   *
   * These are load-bearing, not a nicety: no product-change email asks the
   * member to do anything, so "you can change this in your hub" is the only way
   * they take control back — and it only works if the link lands on the thing
   * that can act, already pointed at the right product.
   *
   * Read from `window.location` rather than `useSearchParams` so the statically
   * rendered /hub route doesn't need a Suspense boundary, and cleared afterwards
   * so a refresh doesn't reopen a sheet the member already dismissed.
   */
  const deepLinkHandled = useRef(false)
  useEffect(() => {
    if (deepLinkHandled.current || !sub) return
    const params = new URLSearchParams(window.location.search)
    const changeLineId = params.get('change')
    const addGroup = params.get('add')
    const billing = params.get('billing') === '1'
    if (!changeLineId && !addGroup && !billing) return
    deepLinkHandled.current = true

    // The payment-failed email's link: open the settings at the billing card,
    // with the button that opens Stripe's portal focused. It used to land on
    // the top of the hub and leave the member to find it.
    if (billing) {
      setShowSettings(true)
      requestAnimationFrame(() => {
        billingRef.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
        billingButtonRef.current?.focus({ preventScroll: true })
      })
    }

    if (changeLineId) {
      // The line may have gone since the email — a later removal, or a second
      // click. Landing on the add sheet beats landing on nothing.
      if (sub.lines.some((l) => l.id === changeLineId)) setChangeLineId(changeLineId)
      else setShowAdd(true)
    }
    if (addGroup) {
      setAddFocusGroup(addGroup)
      setShowAdd(true)
    }

    const url = new URL(window.location.href)
    url.searchParams.delete('change')
    url.searchParams.delete('add')
    url.searchParams.delete('billing')
    window.history.replaceState({}, '', `${url.pathname}${url.search}`)
  }, [sub, reduced])

  if (!sub || sub.status === 'cancelled') return null

  const recById = Object.fromEntries(recommendations.map((r) => [r.lineId, r]))
  const changeLine = sub.lines.find((l) => l.id === changeLineId) ?? null
  const manageLine = sub.lines.find((l) => l.id === manageLineId) ?? null
  const selectedDelivery = deliveries.find((d) => d.id === selectedDeliveryId) ?? null

  function openChange(lineId: string) {
    setManageLineId(null)
    setSelectedDeliveryId(null)
    setChangeLineId(lineId)
  }

  const charge = next ? nextChargeBreakdown(sub, deliveries) : null
  const extras = next?.items.filter((it) => it.oneOff).length ?? 0
  const guideOf = (productId: string) => guide?.products.find((p) => p.id === productId) ?? null

  function reviewSkip(box: Delivery) {
    const credit = skipCredit(box)
    setPending({
      title: 'Skip this box',
      subtitle: new Date(box.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
      monthlyBefore: sub!.flatMonthly,
      monthlyAfter: sub!.flatMonthly,
      credit,
      effectiveFrom: box.date,
      note: credit > 0.01
        ? 'Nothing ships and nothing extra is charged — the value of the box is credited against your next payment. Your monthly plan is unchanged.'
        : 'Nothing was due to ship in this box, so there is nothing to credit. Your monthly plan is unchanged.',
      confirmLabel: 'Skip this box',
      onConfirm: () => skipDelivery(box.id),
    })
  }

  return (
    <>
      {/* 1. The next box: the day, the one price they pay, and what they can do about it. */}
      <section data-plan data-next-box aria-label={C.nextBox} style={{ padding: 'var(--space-5)', background: 'var(--surface-2)', borderRadius: 'var(--radius-card)' }}>
        {/* A payment that didn't go through. The email about it links here. */}
        {sub.billingStatus === 'past_due' && (
          <div style={{ marginBottom: 'var(--space-5)' }} data-billing-past-due>
            <Note tone="attention" icon="alert-triangle">
              Your last payment didn’t go through. Stripe will try again over the next few days, or you can update your card now.
            </Note>
            <Button variant="primary" size="sm" icon="credit-card" className="mt-3" loading={openingPortal} onClick={openBillingPortal}>
              Update your card
            </Button>
            {portalError && !showSettings && <Note icon="alert-triangle" tone="attention" live="assertive" className="mt-3">{portalError}</Note>}
          </div>
        )}
        {/* A scheduled free exit, with somewhere to change their mind. */}
        {sub.scheduledExitMonth != null && (
          <div style={{ marginBottom: 'var(--space-5)' }}>
            <Note tone="attention">
              <span style={{ ...strong, display: 'block' }}>
                Your plan ends in {Math.max(0, sub.scheduledExitMonth - sub.monthsActive)} month
                {Math.max(0, sub.scheduledExitMonth - sub.monthsActive) === 1 ? '' : 's'}, with nothing to pay
              </span>
              Everything carries on as normal until then, which is what clears your balance.
            </Note>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void fetch('/api/hub/subscription/cancel', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ mode: 'resume' }),
                }).then(() => refresh())
              }}
            >
              Actually, keep my plan
            </Button>
          </div>
        )}
        {sub.status === 'paused' ? (
          <>
            <p style={meta}>{sub.snoozeUntil ? 'Snoozed' : 'Paused'}</p>
            <h2 className="hub-name" style={{ fontSize: 'var(--text-headline)' }}>Your deliveries are on hold</h2>
            <p style={{ ...body, marginTop: 'var(--space-2)' }}>
              {sub.snoozeUntil ? `Back on ${fmtDay(sub.snoozeUntil)}. Nothing is billed until then.` : 'Nothing ships and nothing is charged until you resume.'}
            </p>
            <Button variant="primary" icon="play" onClick={resume} className="mt-4">Resume now</Button>
          </>
        ) : next ? (
          <>
            <div className="flex items-end justify-between" style={{ gap: 'var(--space-3)' }}>
              <div className="min-w-0">
                <p style={meta}>{C.nextBox}</p>
                <h2 className="hub-name" style={{ fontSize: 'var(--text-headline)' }} data-next-date>
                  {new Date(next.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                </h2>
              </div>
              {charge && (
                <p className="hub-figure" style={{ fontSize: 'var(--text-title)', color: 'var(--ink-1)' }} data-next-pay>
                  <span className="sr-only">{`${C.nextPay} `}</span>
                  {formatGBP(charge.net)}
                </p>
              )}
            </div>
            {extras > 0 && (
              <p style={{ ...body, marginTop: 'var(--space-2)' }} data-next-extras={extras}>
                {C.nextExtras(extras)}
              </p>
            )}
            {/* A milestone box: the gift itself stays a surprise until it arrives. */}
            {perks.thankYou && (
              <p className="flex items-center" style={{ ...body, gap: 'var(--space-2)', marginTop: 'var(--space-2)' }} data-thank-you>
                <Icon name="gift" size={14} /> Your {perks.thankYou.box}
                {ordinalSuffix(perks.thankYou.box)} box: there’s a thank-you gift from us in it.
              </p>
            )}
            <div className="grid grid-cols-3" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
              <Button variant={sub.billingStatus === 'past_due' ? 'secondary' : 'primary'} fullWidth onClick={() => setSelectedDeliveryId(next.id)} data-next-change>
                {C.nextChange}
              </Button>
              <Button variant="secondary" fullWidth onClick={() => reviewSkip(next)} data-next-skip>
                {C.nextSkip}
              </Button>
              <Button variant="secondary" fullWidth onClick={() => setShowSave(true)} data-next-pause>
                {C.nextPause}
              </Button>
            </div>
          </>
        ) : (
          <EmptyState
            icon="calendar"
            title="No deliveries scheduled"
            action={<Button variant="primary" size="sm" icon="plus" onClick={() => setShowAdd(true)}>Add a product</Button>}
          >
            There&apos;s nothing due to ship. Add something to your plan and it&apos;ll appear here.
          </EmptyState>
        )}
      </section>

      {/* 2. Their products, once. */}
      <section data-stack>
        <SectionHead
          title={C.guideTitle}
          action={
            <Button variant="ghost" size="sm" icon="plus" aria-label="Add product" onClick={() => setShowAdd(true)}>
              {C.addProduct}
            </Button>
          }
        />
        <ul className="hub-list">
          {sub.lines.map((line) => {
            const g = guideOf(line.productId)
            const left = daysLeftOf(sub, line.id)
            return (
              <StackItemCard
                key={line.id}
                line={line}
                product={productById[line.productId]}
                name={g?.short ?? (productById[line.productId] ? shortNameOf(productById[line.productId]) : null)}
                when={g ? (g.time ?? g.moment) : null}
                daysLeft={left}
                next={left === null && sub.status === 'active' ? upcomingBoxesForLine(sub, line.id, 1)[0]?.date ?? null : null}
                onManage={(id) => { setChangeLineId(null); setManageLineId(id) }}
              />
            )
          })}
        </ul>
        {guide && (
          <div style={{ marginTop: 'var(--space-2)' }}>
            <a href={`/stack-guide/${guide.token}`} className={buttonSurface('ghost', 'sm').className} style={buttonSurface('ghost', 'sm').style} data-guide-open>
              {C.guideOpen}
            </a>
          </div>
        )}
      </section>

      {/* 3. Member prices, for anything close to running out. */}
      {deals}

      {/* 4. The rest, a row each. */}
      <ul className="hub-list" data-stack-rows>
        <li>{orders}</li>
        <li>
          <Disclosure summary={C.billingTitle} open={showSettings} onOpenChange={setShowSettings}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', padding: 'var(--space-2) 0 var(--space-5)' }}>
              <BillingSummary subscription={sub} deliveries={deliveries} />
              <DeliveryCalendar deliveries={deliveries} catalogue={products} onSelect={(d) => setSelectedDeliveryId(d.id)} />
              {/* What every rhythm is worked out from, and the way to refine it. */}
              {routineMatters(products.filter((p) => sub.lines.some((l) => l.productId === p.id))) && (
                <Card>
                  <p style={strong}>Your routine</p>
                  <p style={{ ...meta, marginTop: 'var(--space-1)' }} data-routine-line>
                    Each product comes about when you’d run out, worked out from {routineWords(sub.routine)}.
                  </p>
                  <Button variant="secondary" size="sm" className="mt-3" onClick={() => setShowRoutine(true)}>
                    Change your routine
                  </Button>
                </Card>
              )}
                {/* Regular ship day */}
                <Card>
                  <p className="text-sm font-bold text-[var(--ink-1)] mb-1" style={{ fontFamily: 'var(--font-display)' }}>Your plan’s day</p>
                  {sub.stripeSubscriptionId ? (
                    /* Stripe bills on the day the plan started and each box is
                       raised by that payment, so the day isn't ours to move
                       here: a picker would change the screen and nothing else. */
                    <p className="text-xs text-[var(--ink-3)]" data-plan-day>
                      You’re charged, and your box is sent, on {billingDayPhrase(sub.dispatchDayOfMonth)} of each month, the day your plan started. To miss a month, skip that box in the calendar.
                    </p>
                  ) : (
                    <>
                      <p className="text-xs text-[var(--ink-3)] mb-3">Boxes go on {billingDayPhrase(sub.dispatchDayOfMonth)} of each month. Move any single box from the calendar.</p>
                      {/* `ariaLabel` per option: the visible label is a bare number,
                          and "17" on its own is not something anyone can act on. */}
                      <Segmented
                        label="Regular ship day"
                        value={sub.dispatchDayOfMonth}
                        onChange={(day) => {
                          if (day === sub.dispatchDayOfMonth) return
                          setPending({
                            title: 'Change your regular ship day',
                            subtitle: `The ${sub.dispatchDayOfMonth}${ordinalSuffix(sub.dispatchDayOfMonth)} → the ${day}${ordinalSuffix(day)} of the month`,
                            monthlyBefore: sub.flatMonthly,
                            monthlyAfter: sub.flatMonthly,
                            effectiveFrom: nextDispatchDate(day).toISOString(),
                            note: 'This moves every future box, not just the next one. Your payment date follows your ship day, and the amount is unchanged.',
                            confirmLabel: 'Change ship day',
                            onConfirm: () => setDispatchDay(day),
                          })
                        }}
                        options={DAY_OPTIONS.map((day) => ({
                          value: day,
                          label: day,
                          ariaLabel: `${day}${ordinalSuffix(day)} of the month`,
                        }))}
                      />
                    </>
                  )}
                </Card>

                {/* If a product becomes unavailable — the plan-wide default.
                    Per-product overrides live in each line's manage sheet. */}
                <Card>
                  <p className="text-sm font-bold text-[var(--ink-1)] mb-1" style={{ fontFamily: 'var(--font-display)' }}>If something goes out of stock</p>
                  <p className="text-xs text-[var(--ink-3)] mb-3">
                    What we do by default. {overriddenPolicyCount > 0
                      ? `${overriddenPolicyCount} product${overriddenPolicyCount === 1 ? ' has' : 's have'} their own setting — change those on the product itself.`
                      : 'Set it per product from any product’s manage sheet.'}
                  </p>
                  <ChangePolicyChoice
                    policy={sub.defaultChangePolicy ?? 'auto-swap'}
                    onChange={setDefaultChangePolicy}
                    monthly={sub.flatMonthly}
                    constraintsLabel={planConstraintsLabel}
                  />
                </Card>

                {/* Billing */}
                <div ref={billingRef} data-billing-settings>
                <Card>
                  <p className="text-sm font-bold text-[var(--ink-1)] mb-2" style={{ fontFamily: 'var(--font-display)' }}>Billing &amp; payment</p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs text-[var(--ink-2)]">
                      <Icon name="credit-card" size={14} className="text-[var(--ink-3)]" />
                      {sub.paymentMethod ? `${sub.paymentMethod.brand} ending ${sub.paymentMethod.last4}` : 'No card on file'}
                    </span>
                    <span className="text-[11px] text-[var(--ink-3)]">Charged monthly</span>
                  </div>
                  {/* This was `alert()` — a browser dialog, in production, on a
                      paying member's billing panel — while the route it needed
                      sat unused. */}
                  <Button
                    ref={billingButtonRef}
                    variant="secondary"
                    size="sm"
                    onClick={openBillingPortal}
                    disabled={openingPortal}
                    className="mt-3"
                  >
                    {openingPortal ? 'Opening…' : 'Manage billing'}
                  </Button>
                  {portalError && <Note icon="alert-triangle" tone="attention" live="assertive" className="mt-3">{portalError}</Note>}
                </Card>
                </div>

                {/* Pause / cancel — routed through the save flow */}
                <Button variant="ghost" icon="pause" onClick={() => setShowSave(true)}>
                  Pause or cancel
                </Button>
            </div>
          </Disclosure>
        </li>
        <li>{terms}</li>
      </ul>

      {/* Sheets */}
      {changeLine && (
        <ChangeProductFlow
          subscription={sub}
          line={changeLine}
          catalogue={products}
          onConfirm={(newProduct) => { swapLine(changeLine.id, newProduct); setChangeLineId(null) }}
          onClose={() => setChangeLineId(null)}
        />
      )}

      {manageLine && (
        <LineManageSheet
          subscription={sub}
          line={manageLine}
          product={products.find((p) => p.id === manageLine.productId)}
          catalogue={products}
          onOpenRoutine={() => { setManageLineId(null); setShowRoutine(true) }}
          onSwap={() => openChange(manageLine.id)}
          progress={recById[manageLine.id] && <LineProgress line={manageLine} recommendation={recById[manageLine.id]} onChange={openChange} onMicroFeedback={submitDimension} />}
          info={guideOf(manageLine.productId) && <ProductInfo product={guideOf(manageLine.productId)!} />}
          onReviewChoice={(choice) => {
            const changed = setLineChoiceOf(sub, manageLine.id, choice)
            // The plan saving follows the plan's size, as the server will save it.
            const after = withPlanRate(sub, changed, products)
            const [nextOne] = upcomingBoxesForLine(after, manageLine.id, 1)
            const said = rhythmLabel(choice.quantity, choice.every).replace(/^./, (c) => c.toUpperCase())
            setPending({
              title: 'Change how often and how many',
              subtitle: manageLine.productTitle,
              monthlyBefore: sub.flatMonthly,
              monthlyAfter: after.flatMonthly,
              effectiveFrom: nextOne?.date,
              note: [
                `${said}${choice.follows ? ', about when you’d run out' : ''}, counted from the last one you had${nextOne ? `: the next one comes on ${fmtDay(nextOne.date)}` : ''}.`,
                rateNote(planRateChange(sub, changed, products)),
              ].filter(Boolean).join(' '),
              confirmLabel: 'Confirm change',
              onConfirm: () => { setLineChoice(manageLine.id, choice); setManageLineId(null) },
            })
          }}
          onSkip={() => {
            const imp = computeSkipImpact(sub, manageLine.id)
            setPending({
              title: 'Skip the next one',
              subtitle: manageLine.productTitle,
              monthlyBefore: sub.flatMonthly,
              monthlyAfter: sub.flatMonthly,
              credit: imp.credit,
              effectiveFrom: imp.effectiveFrom,
              note: imp.skipped
                ? `It won’t be in your box on ${fmtDay(imp.skipped.date)}, and its value comes off your next payment.${imp.following ? ` The one after comes on ${fmtDay(imp.following.date)}.` : ''} Your monthly plan is unchanged.`
                : 'There’s no delivery of this coming up to skip.',
              confirmLabel: 'Skip & credit',
              onConfirm: () => { skipNext(manageLine.id); setManageLineId(null) },
            })
          }}
          onAddToNextBox={() => addExtra(manageLine.productId, manageLine.variantId ?? null)}
          onRemove={() => { removeLine(manageLine.id); setManageLineId(null) }}
          onSetChangePolicy={(policy) => setLineChangePolicy(manageLine.id, policy)}
          onClose={() => setManageLineId(null)}
        />
      )}

      {selectedDelivery && (
        <DeliveryDetailSheet
          subscription={sub}
          delivery={selectedDelivery}
          catalogue={products}
          onSkip={() => reviewSkip(selectedDelivery)}
          onUnskip={() => {
            // The credit banked when it was skipped goes back. Worth confirming
            // for exactly that reason — "restore" sounds free and isn't.
            const credit = skipCredit(selectedDelivery)
            setPending({
              title: 'Restore this delivery',
              subtitle: new Date(selectedDelivery.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
              monthlyBefore: sub.flatMonthly,
              monthlyAfter: sub.flatMonthly,
              effectiveFrom: selectedDelivery.date,
              note: credit > 0.01
                ? `This box ships again, so the ${formatGBP(credit)} credited for skipping it comes back off: it’s added to your next payment. Your monthly plan is unchanged.`
                : 'This box ships again. Your monthly plan is unchanged.',
              confirmLabel: 'Restore it',
              onConfirm: () => unskipDelivery(selectedDelivery.id),
            })
          }}
          onReschedule={sub.stripeSubscriptionId ? undefined : (date) => {
            setPending({
              title: 'Move this delivery',
              subtitle: `${fmtDay(selectedDelivery.date)} → ${fmtDay(date.toISOString())}`,
              monthlyBefore: sub.flatMonthly,
              monthlyAfter: sub.flatMonthly,
              effectiveFrom: date.toISOString(),
              note: 'Moving a box changes when it ships, not what you pay — your payment date and monthly amount stay as they are.',
              confirmLabel: 'Move it',
              onConfirm: () => rescheduleDelivery(selectedDelivery.id, date),
            })
          }}
          onAddItem={(product) => {
            setPending({
              title: 'Add to this box', subtitle: product.title,
              monthlyBefore: sub.flatMonthly, monthlyAfter: sub.flatMonthly,
              oneOffNow: oneOffUnitPrice(product, undefined, planTermsOf(sub)), effectiveFrom: selectedDelivery.date,
              note: 'A one-off in this box only, added to this box’s payment. It ships with the box, so there’s no delivery charge, and your monthly plan is unchanged.',
              confirmLabel: 'Add to box',
              onConfirm: () => void addExtra(product.id),
            })
          }}
          onAddRecurring={(product) => {
            const imp = computeAddImpact(sub, product, products)
            setPending({
              title: 'Add to every delivery', subtitle: product.title,
              monthlyBefore: imp.currentMonthly, monthlyAfter: imp.newMonthly,
              effectiveFrom: imp.effectiveFrom, economics: projectedEconomics(product, undefined, undefined, planTermsOf(sub)),
              note: rateNote(imp.rate) || undefined,
              confirmLabel: 'Add to plan',
              onConfirm: () => addLine(product, products),
            })
          }}
          onRemoveItem={(item) => {
            // A one-off never joined the plan, so undoing it just drops the
            // extra charge. A recurring line is the member giving up something
            // they have already paid for in the flat monthly — hence the credit.
            setPending({
              title: item.oneOff ? 'Remove this extra' : 'Leave this out of the box',
              subtitle: item.productTitle,
              monthlyBefore: sub.flatMonthly,
              monthlyAfter: sub.flatMonthly,
              credit: item.oneOff ? 0 : item.price,
              effectiveFrom: selectedDelivery.date,
              note: item.oneOff
                ? `A one-off you added to this box. Removing it takes the ${formatGBP(item.price)} back off this month’s bill; your plan is untouched.`
                : 'It stays on your plan and comes back next time — this box just won’t include it, and its value is credited against your next payment.',
              confirmLabel: item.oneOff ? 'Remove it' : 'Leave it out',
              onConfirm: () => (item.extraId ? void removeExtra(item.extraId) : removeItemFromDelivery(selectedDelivery.id, item)),
            })
          }}
          onClose={() => setSelectedDeliveryId(null)}
        />
      )}

      {showAdd && (
        <AddProductSheet
          subscription={sub}
          catalogue={products}
          onAdd={(product) => {
            setShowAdd(false)
            const imp = computeAddImpact(sub, product, products)
            setPending({
              title: 'Add to your plan', subtitle: product.title,
              monthlyBefore: imp.currentMonthly, monthlyAfter: imp.newMonthly,
              effectiveFrom: imp.effectiveFrom, economics: projectedEconomics(product, undefined, undefined, planTermsOf(sub)),
              note: rateNote(imp.rate) || undefined,
              confirmLabel: 'Add to plan',
              onConfirm: () => addLine(product, products),
            })
          }}
          focusSwapGroup={addFocusGroup}
          first={sub.status === 'active' ? <TryNewCard offer={perks.offer} onAdd={addTry} onDismiss={dismissTry} onTaken={perks.clearOffer} /> : null}
          onClose={() => { setShowAdd(false); setAddFocusGroup(null) }}
        />
      )}

      {showRoutine && (
        <RoutineSheet
          subscription={sub}
          catalogue={products}
          onConfirm={(routine) => { setRoutine(routine); setShowRoutine(false) }}
          onClose={() => setShowRoutine(false)}
        />
      )}

      {pending && <ChangeSummary change={pending} onClose={() => setPending(null)} />}

      {showSave && (
        <CancelSaveFlow
          subscription={sub}
          catalogue={products}
          recommendations={recommendations}
          onSnooze={(m) => { snooze(m); setShowSave(false) }}
          onDownsize={(ids) => { applyDownsize(ids); setShowSave(false) }}
          onSkipNext={() => { if (next) skipDelivery(next.id); setShowSave(false) }}
          onSwap={(lineId) => { setShowSave(false); openChange(lineId) }}
          // The flow drives the exit itself against the server, because the
          // settlement is a charge and a charge is not something the browser
          // gets to compute. All that is left here is reloading what changed.
          onExited={() => { void refresh(); setShowSave(false) }}
          onClose={() => setShowSave(false)}
        />
      )}
    </>
  )
}

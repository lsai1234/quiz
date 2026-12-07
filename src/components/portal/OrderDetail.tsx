'use client'

import { BUILT_WITH_LABELS, ENTRY_ROUTE_LABELS, type Attribution } from '@/lib/attribution'
import { useCallback, useEffect, useState } from 'react'
import { DangerZone, type DeletionCheck } from './DangerZone'
import Link from 'next/link'
import { StatusBadge, statusLabel, formatStamp } from './OrdersList'
import { Badge, Button, Card, Input, Note } from '@/components/system'
import { displayStatus, neverPaid } from '@/lib/orders/unpaid'
import { OrderSendDiagnosis } from './OrderSendDiagnosis'
import { OrderLineChange } from './OrderLineChange'


interface OrderLine {
  sku: string | null
  productId: string
  title: string
  variantTitle?: string | null
  quantity: number
  unitPrice: number
  supplierCost?: number | null
  /** The free bonus: £0.00 to the customer, its cost to us on the line. */
  bonus?: boolean
}
interface OrderBonus { title: string; worth: number; status: 'included' | 'withheld'; reason?: string | null; codeNotApplied?: string | null }
interface OrderEvent { at: string; type: string; detail?: string }
interface ShippingAddress {
  name: string
  line1: string
  line2?: string | null
  city: string
  postcode: string
  country: string
  phone?: string | null
  email?: string | null
}
interface OrderReview { state: string; by?: string | null; at?: string; note?: string | null }
interface Order {
  id: string
  channel: string
  status: string
  review?: OrderReview
  email: string | null
  currency: string
  subtotal: number
  shipping: number
  total: number
  lines: OrderLine[]
  bonus?: OrderBonus | null
  stripeSessionId: string | null
  stripePaymentIntentId: string | null
  supplierOrderId: string | null
  supplierStatus: string | null
  supplierSimulated?: boolean
  lastSupplierAttempt?: { ok: boolean; error: string | null } | null
  splitFrom?: string | null
  splitInto?: string[]
  backorder?: { sku: string; title: string; since: string } | null
  refundedAmount?: number
  trackingNumber: string | null
  shippingAddress: ShippingAddress | null
  partnerCode?: string | null
  attribution?: Attribution | null
  partnerDiscountPct?: number | null
  events: OrderEvent[]
  createdAt: string
  updatedAt: string
}

const money = (n: number, ccy: string) => `${ccy === 'GBP' ? '£' : ''}${n.toFixed(2)}`

const BACK_HREF = '/founderhub/commerce/orders'

const REVIEW_LABEL: Record<string, string> = {
  pending: 'Waiting on your review',
  approved: 'Approved — ready to send',
  held: 'On hold',
  rejected: 'Rejected — will not be fulfilled',
}
/** Review state → the system's semantic tone. `Card` and `Badge` own the colours. */
const REVIEW_TONE: Record<string, 'attention' | 'positive' | 'critical'> = {
  pending: 'attention',
  approved: 'positive',
  held: 'attention',
  rejected: 'critical',
}

export function OrderDetail({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** The line whose Change panel is open. */
  const [changing, setChanging] = useState<number | null>(null)

  const load = useCallback(() => {
    fetch(`/api/portal/orders/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setOrder(d.order))
      .catch(() => setNotFound(true))
  }, [id])

  useEffect(() => { load() }, [load])

  const act = useCallback(async (action: string) => {
    setBusy(action)
    setError(null)
    const res = await fetch(`/api/portal/orders/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    const d = await res.json().catch(() => ({}))
    if (res.ok && d.order) setOrder(d.order)
    else {
      setError(d.error ?? 'Action failed')
      // A failed send still changes the order — its status, its timeline, the
      // record of what PowerBody said — so the page re-reads it rather than
      // showing the state from before the press.
      load()
    }
    setBusy(null)
  }, [id, load])

  const saveAddress = useCallback(async (address: ShippingAddress): Promise<string | null> => {
    const res = await fetch(`/api/portal/orders/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'address', address }),
    })
    const d = await res.json().catch(() => ({}))
    if (res.ok && d.order) {
      setOrder(d.order)
      return null
    }
    // Returned rather than thrown: the panel shows it against its own form,
    // where the field that needs fixing is.
    return d.error ?? 'Could not save the address.'
  }, [id])

  if (notFound) return <p className="text-sm text-[var(--ink-3)]">Order not found. <Link href={BACK_HREF} className="underline">Back to orders</Link></p>
  if (!order) return <p className="text-sm text-[var(--ink-3)]">Loading…</p>

  // An abandoned checkout is stored as `failed`, like a paid order PowerBody
  // refused — but nothing was taken, so there is nothing to send, refund or
  // cancel. See `@/lib/orders/unpaid`.
  const unpaid = neverPaid(order)
  const canSubmit = (order.status === 'paid' || order.status === 'failed') && !unpaid
  const canSync = !!order.supplierOrderId
  const terminal = ['refunded', 'cancelled'].includes(order.status) || unpaid
  const review = order.review?.state ?? 'pending'
  const awaitingReview = !order.supplierOrderId && canSubmit
  const sendFailure = order.status === 'failed' && !unpaid ? lastSendFailure(order) : null
  // Items can be swapped, back-ordered or refunded only before PowerBody hold
  // the order — the server says the same; this decides whether to offer it.
  const canChangeLines = (order.status === 'paid' || order.status === 'failed') && !order.supplierOrderId && !unpaid

  return (
    <div className="space-y-5">
      <Link href={BACK_HREF} className="text-xs text-[var(--ink-3)] underline">← All orders</Link>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-black" style={{ color: 'var(--ink-1)', fontFamily: 'var(--font-display)' }}>{order.id}</h1>
          <p className="text-[11px] text-[var(--ink-3)]">{order.channel} · {order.email ?? 'guest'} · {formatStamp(order.createdAt)}</p>
        </div>
        <StatusBadge status={displayStatus(order)} />
      </div>

      {unpaid && (
        <Note tone="info">
          Not paid. This customer reached the Stripe payment page and left without paying, so
          nothing was charged and there is nothing to send. Nothing to do here: leave it, or delete
          it at the bottom of the page.
        </Note>
      )}

      {/* An order split in two is two orders sharing one payment: say so on both. */}
      {order.splitFrom && (
        <Note tone="info">
          {order.backorder ? `${order.backorder.title} was moved here` : 'This was split'} from{' '}
          <Link href={`${BACK_HREF}/${order.splitFrom}`} className="underline">
            {order.splitFrom}
          </Link>{' '}
          to follow when it is back in stock. It shares that order’s payment, so a refund here is for this order’s
          own value only.
        </Note>
      )}
      {!order.splitFrom && order.backorder && (
        <Note tone="info">Waiting for {order.backorder.title} to come back in stock at PowerBody.</Note>
      )}
      {(order.splitInto?.length ?? 0) > 0 && (
        <Note tone="info">
          Part of this order follows separately:{' '}
          {order.splitInto!.map((childId, i) => (
            <span key={childId}>
              {i > 0 && ', '}
              <Link href={`${BACK_HREF}/${childId}`} className="underline">
                {childId}
              </Link>
            </span>
          ))}
          .
        </Note>
      )}

      {/* Why the last send failed, and the means to find out more. */}
      {sendFailure && (
        <Card padding="tight" tone="critical">
          <div className="flex flex-col" style={{ gap: 'var(--space-3)' }}>
            <div>
              <p
                style={{
                  fontSize: 'var(--text-body-sm)',
                  fontWeight: 'var(--weight-display)',
                  fontFamily: 'var(--font-display)',
                  color: 'var(--tone-critical)',
                }}
              >
                PowerBody did not take this order
              </p>
              <p
                style={{
                  fontSize: 'var(--text-body-sm)',
                  lineHeight: 'var(--leading-loose)',
                  color: 'var(--ink-2)',
                  marginTop: 'var(--space-1)',
                  overflowWrap: 'anywhere',
                }}
              >
                {sendFailure}
              </p>
            </div>
            {/* Keyed on the order's last change, so a retry clears a diagnosis
                of the attempt before it rather than leaving it on screen. */}
            <OrderSendDiagnosis key={order.updatedAt} orderId={order.id} />
          </div>
        </Card>
      )}

      {/* Fulfilment review — nothing reaches PowerBody until this says approved. */}
      {awaitingReview && (
        <Card padding="tight" tone={REVIEW_TONE[review] ?? 'accent'}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p style={{ fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-display)', fontFamily: 'var(--font-display)', color: `var(--tone-${REVIEW_TONE[review] ?? 'info'})` }}>
                {REVIEW_LABEL[review] ?? review}
              </p>
              <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', marginTop: 'var(--space-1)' }}>
                We ask PowerBody for nothing until you confirm it.
                {order.review?.by && ` Last set by ${order.review.by}.`}
                {order.review?.note && ` “${order.review.note}”`}
              </p>
            </div>
            <div className="flex gap-2">
              {review !== 'held' && (
                <Button size="sm" loading={busy === 'hold'} disabled={busy !== null} onClick={() => act('hold')}>
                  Hold
                </Button>
              )}
              {review !== 'pending' && (
                <Button size="sm" loading={busy === 'return'} disabled={busy !== null} onClick={() => act('return')}>
                  Back to queue
                </Button>
              )}
              {review !== 'rejected' && (
                <Button variant="destructive" size="sm" loading={busy === 'reject'} disabled={busy !== null} onClick={() => act('reject')}>
                  Reject
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Actions */}
      {!unpaid && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" loading={busy === 'submit'} disabled={!canSubmit || busy !== null} onClick={() => act('submit')}>
            {order.status === 'failed' ? 'Retry send to PowerBody' : 'Confirm & send to PowerBody'}
          </Button>
          <Button size="sm" loading={busy === 'sync'} disabled={!canSync || busy !== null} onClick={() => act('sync')}>
            Sync status
          </Button>
          {/* Both take money or an order back. `destructive` is what says so — they
              used to be secondary buttons with red text, which is the same weight
              as "Sync status" to anyone scanning the row. */}
          <Button variant="destructive" size="sm" loading={busy === 'refund'} disabled={terminal || busy !== null} onClick={() => act('refund')}>
            Refund
          </Button>
          <Button variant="destructive" size="sm" loading={busy === 'cancel'} disabled={terminal || busy !== null} onClick={() => act('cancel')}>
            Cancel
          </Button>
        </div>
      )}
      {error && (
        <p role="status" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--tone-critical)' }}>
          {error}
        </p>
      )}

      {/* Delivery address — what PowerBody will actually ship against. Not on an
          unpaid order, where "add one so PowerBody can ship it" is the opposite
          of the right advice. */}
      {!unpaid && (
        <AddressPanel
          address={order.shippingAddress}
          locked={SUPPLIER_HELD.has(order.status)}
          withSupplier={Boolean(order.supplierOrderId)}
          terminal={terminal}
          fallbackEmail={order.email}
          onSave={saveAddress}
        />
      )}

      {/* The free bonus: why it is there, or why it came off. */}
      {order.bonus && (
        <Note tone={order.bonus.status === 'withheld' ? 'attention' : 'neutral'} icon="info">
          {order.bonus.status === 'withheld'
            ? `Free ${order.bonus.title} withheld${order.bonus.reason ? ` (${order.bonus.reason})` : ''}. The customer has been emailed.`
            : `Free ${order.bonus.title} with this order (worth £${order.bonus.worth.toFixed(2)}), sent in the same parcel.${order.bonus.codeNotApplied ? ` Code ${order.bonus.codeNotApplied} not applied: the gift was worth more; the partner keeps the referral.` : ''}`}
        </Note>
      )}

      {/* Lines */}
      <section>
        <h2 className="text-sm font-bold mb-2" style={{ color: 'var(--ink-1)', fontFamily: 'var(--font-display)' }}>Items</h2>
        <div className="rounded-2xl border divide-y" style={{ background: 'var(--surface-1)', borderColor: 'var(--edge)' }}>
          {order.lines.map((l, i) => (
            <div key={`${i}-${l.sku ?? l.productId}`} className="p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--ink-1)] truncate">
                    {l.bonus && <span className="mr-1.5 align-middle"><Badge tone="accent">Bonus</Badge></span>}
                    {l.title}{l.variantTitle ? <span className="text-[var(--ink-3)]"> · {l.variantTitle}</span> : null}
                  </p>
                  <p className="text-[11px] text-[var(--ink-3)]">SKU {l.sku ?? '—'} · qty {l.quantity}{l.supplierCost != null ? ` · cost ${money(l.supplierCost, order.currency)}` : ''}</p>
                </div>
                <div className="flex items-center shrink-0" style={{ gap: 'var(--space-2)' }}>
                  <span className="text-sm text-[var(--ink-1)]">{money(l.unitPrice * l.quantity, order.currency)}</span>
                  {canChangeLines && changing !== i && !l.bonus && (
                    <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => setChanging(i)}>
                      Change
                    </Button>
                  )}
                </div>
              </div>
              {canChangeLines && changing === i && (
                <OrderLineChange
                  orderId={order.id}
                  index={i}
                  sku={l.sku}
                  firstName={order.shippingAddress?.name?.split(' ')[0] ?? null}
                  onChanged={(next) => setOrder(next as Order)}
                  onClose={() => setChanging(null)}
                />
              )}
            </div>
          ))}
          {order.attribution && (
            <div className="p-3" data-order-attribution>
              <span className="text-xs text-[var(--ink-3)]">
                {order.attribution.utm_content ? (
                  <>
                    From the ad <span className="font-bold" style={{ color: 'var(--ink-1)' }}>{order.attribution.utm_content}</span>
                  </>
                ) : (
                  'No ad'
                )}
                {order.attribution.utm_campaign ? ` · campaign ${order.attribution.utm_campaign}` : ''}
                {order.attribution.utm_source ? ` · ${order.attribution.utm_source}${order.attribution.utm_medium ? ` / ${order.attribution.utm_medium}` : ''}` : ''}
                {order.attribution.route ? ` · way in: ${ENTRY_ROUTE_LABELS[order.attribution.route]}` : ''}
                {order.attribution.goal ? ` · goal: ${order.attribution.goal}` : ''}
                {order.attribution.built ? ` · built with: ${BUILT_WITH_LABELS[order.attribution.built]}` : ''}
              </span>
            </div>
          )}
          {order.partnerCode && (
            <div className="p-3 flex items-center justify-between">
              <span className="text-xs text-[var(--ink-3)]">
                Came in on <span className="font-bold" style={{ color: 'var(--accent)' }}>{order.partnerCode}</span>
                {order.partnerDiscountPct ? ` · ${Math.round(order.partnerDiscountPct * 100)}% off` : ''}
              </span>
              <span className="text-[11px] text-[var(--ink-3)]">partner order</span>
            </div>
          )}
          <div className="p-3 flex items-center justify-between">
            <span className="text-sm font-bold text-[var(--ink-1)]">Total</span>
            <span className="text-sm font-bold text-[var(--ink-1)]">{money(order.total, order.currency)}</span>
          </div>
          {(order.refundedAmount ?? 0) > 0 && (
            <div className="p-3 flex items-center justify-between">
              <span className="text-xs text-[var(--ink-3)]">Already refunded for items taken off</span>
              <span className="text-xs text-[var(--ink-3)]">{money(order.refundedAmount!, order.currency)}</span>
            </div>
          )}
        </div>
      </section>

      {/* Fulfilment + payment */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border p-3.5 text-xs space-y-1" style={{ background: 'var(--surface-1)', borderColor: 'var(--edge)' }}>
          <p className="font-bold text-[var(--ink-1)] mb-1" style={{ fontFamily: 'var(--font-display)' }}>Supplier</p>
          <p className="text-[var(--ink-3)]">Order id: <span className="text-[var(--ink-2)]">{order.supplierOrderId ?? 'not submitted'}</span></p>
          {/* Whether PowerBody actually has this order — the fact that decides
              whether an order in their dashboard is this one or an older one,
              and the thing every other line here is silently assumed to mean. */}
          {order.supplierOrderId && (
            <p className="text-[var(--ink-3)]">
              Reached PowerBody:{' '}
              <span style={{ color: order.supplierSimulated ? 'var(--tone-attention)' : 'var(--ink-2)' }}>
                {order.supplierSimulated
                  ? 'no — simulated, nothing was sent'
                  : 'yes — sent for real'}
              </span>
            </p>
          )}
          <p className="text-[var(--ink-3)]">Supplier status: <span className="text-[var(--ink-2)]">{order.supplierStatus ? statusLabel(order.supplierStatus) : '—'}</span></p>
          <p className="text-[var(--ink-3)]">Tracking: <span className="text-[var(--ink-2)]">{order.trackingNumber ?? '—'}</span></p>
        </div>
        <div className="rounded-2xl border p-3.5 text-xs space-y-1" style={{ background: 'var(--surface-1)', borderColor: 'var(--edge)' }}>
          <p className="font-bold text-[var(--ink-1)] mb-1" style={{ fontFamily: 'var(--font-display)' }}>Payment</p>
          <p className="text-[var(--ink-3)]">Stripe session: <span className="text-[var(--ink-2)] break-all">{order.stripeSessionId ?? (unpaid ? '— (never paid)' : '— (mock)')}</span></p>
          <p className="text-[var(--ink-3)]">Payment intent: <span className="text-[var(--ink-2)] break-all">{order.stripePaymentIntentId ?? '—'}</span></p>
        </div>
      </section>

      {/* Timeline */}
      <section>
        <h2 className="text-sm font-bold mb-2" style={{ color: 'var(--ink-1)', fontFamily: 'var(--font-display)' }}>Timeline</h2>
        <div className="space-y-1.5">
          {order.events.slice().reverse().map((e, i) => (
            <div key={i} className="text-[11px] text-[var(--ink-3)] flex flex-wrap gap-x-2">
              <span className="text-[var(--ink-2)] font-semibold whitespace-nowrap">{statusLabel(e.type)}</span>
              <span>{formatStamp(e.at)}</span>
              {/* Wrapped, not truncated: the end of a line is where a refusal
                  says why, and truncating it kept exactly the wrong half. */}
              {e.detail && <span style={{ overflowWrap: 'anywhere' }}>· {e.detail}</span>}
            </div>
          ))}
        </div>
      </section>

      {/*
        Last on the page. `reject` marks an order and keeps it; this removes it
        from the queue and from every total — for the ones a founder will not
        send and does not want in the numbers. The refusals live in the domain:
        an order already with PowerBody, or paid for and not refunded, is a fact
        about the world that deleting our row does not change.
      */}
      <DangerZone
        noun="order"
        onCheck={async () => {
          const res = await fetch(`/api/portal/orders/${id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete-check' }),
          })
          const d = await res.json().catch(() => ({}))
          return (d.check as DeletionCheck) ?? null
        }}
        onDelete={async (reason) => {
          const res = await fetch(`/api/portal/orders/${id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete', note: reason }),
          })
          const d = await res.json().catch(() => ({}))
          return res.ok ? null : (d.error ?? 'That did not work.')
        }}
        onDeleted={() => {
          // There is no order left to look at, so the page cannot stay.
          window.location.href = BACK_HREF
        }}
      />
    </div>
  )
}

/**
 * The whole of the last refusal, not the first forty characters of it. The
 * timeline cut it off, and the cut-off part was the only part that said why.
 * Orders refused before attempts were recorded still have the timeline line.
 */
function lastSendFailure(order: Order): string | null {
  const attempt = order.lastSupplierAttempt
  if (attempt && !attempt.ok && attempt.error) return attempt.error
  return [...order.events].reverse().find((e) => e.type === 'submit_failed')?.detail ?? null
}

/**
 * Past these the parcel has left and the address cannot change — PowerBody's
 * `updateOrder` refuses a completed order too. Before them, an order they
 * already hold is still correctable: the server updates it at their end first.
 */
const SUPPLIER_HELD = new Set(['shipped', 'delivered'])

const EMPTY_ADDRESS: ShippingAddress = {
  name: '',
  line1: '',
  line2: '',
  city: '',
  postcode: '',
  country: 'GB',
  phone: '',
  email: '',
}

/**
 * The delivery address, shown and correctable.
 *
 * It was not on this page at all, which made the one field that decides where
 * goods physically go the only thing about an order a founder could not check
 * before pressing "send to PowerBody". Showing it is most of the fix; being
 * able to correct it is the rest.
 *
 * Locked once the order has gone to the supplier, because at that point they
 * hold a copy this form cannot reach and an edit here would only teach the hub
 * to disagree with the parcel. The server refuses it too — this is the
 * explanation, not the enforcement.
 */
function AddressPanel({
  address,
  locked,
  withSupplier,
  terminal,
  fallbackEmail,
  onSave,
}: {
  address: ShippingAddress | null
  locked: boolean
  /** They already hold the order — an edit goes to them as well as to us. */
  withSupplier: boolean
  terminal: boolean
  fallbackEmail: string | null
  onSave: (address: ShippingAddress) => Promise<string | null>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ShippingAddress>(EMPTY_ADDRESS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function open() {
    setDraft({
      ...EMPTY_ADDRESS,
      ...(address ?? {}),
      line2: address?.line2 ?? '',
      phone: address?.phone ?? '',
      // Pre-fill from the order's own email so the courier-contact rule is
      // usually already satisfied rather than being a hurdle on every edit.
      email: address?.email ?? fallbackEmail ?? '',
      country: address?.country || 'GB',
    })
    setError(null)
    setEditing(true)
  }

  async function save() {
    setSaving(true)
    const message = await onSave(draft)
    setSaving(false)
    setError(message)
    if (!message) setEditing(false)
  }

  const set = (key: keyof ShippingAddress) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }))

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-sm font-bold" style={{ color: 'var(--ink-1)', fontFamily: 'var(--font-display)' }}>
          Delivery address
        </h2>
        {!editing && !locked && !terminal && (
          <Button size="sm" onClick={open}>
            {address ? 'Edit' : 'Add address'}
          </Button>
        )}
      </div>

      {editing ? (
        <Card padding="tight">
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(13rem, 1fr))' }}>
            <Input label="Recipient" required value={draft.name} onChange={set('name')} />
            <Input label="Phone" value={draft.phone ?? ''} onChange={set('phone')} hint="Phone or email is required" />
            <Input label="Address line 1" required value={draft.line1} onChange={set('line1')} />
            <Input label="Address line 2" value={draft.line2 ?? ''} onChange={set('line2')} />
            <Input label="Town or city" required value={draft.city} onChange={set('city')} />
            <Input label="Postcode" required value={draft.postcode} onChange={set('postcode')} />
            <Input label="Email" type="email" value={draft.email ?? ''} onChange={set('email')} />
            <Input label="Country" value={draft.country} onChange={set('country')} hint="UK only — PowerBody dropship domestically" />
          </div>

          {error && (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <Note tone="critical" icon="alert-triangle" live="assertive">{error}</Note>
            </div>
          )}

          <div className="flex gap-2" style={{ marginTop: 'var(--space-4)' }}>
            <Button variant="primary" size="sm" loading={saving} onClick={() => void save()}>
              Save address
            </Button>
            <Button variant="ghost" size="sm" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      ) : address ? (
        <div className="rounded-2xl border p-3" style={{ background: 'var(--surface-1)', borderColor: 'var(--edge)' }}>
          <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--ink-1)', lineHeight: 'var(--leading-snug)' }}>
            {address.name}
          </p>
          <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--ink-2)', lineHeight: 'var(--leading-loose)' }}>
            {[address.line1, address.line2, address.city, address.postcode, address.country]
              .filter(Boolean)
              .join(', ')}
          </p>
          {(address.phone || address.email) && (
            <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', marginTop: 'var(--space-1)' }}>
              {[address.phone, address.email].filter(Boolean).join(' · ')}
            </p>
          )}
          {locked ? (
            <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', marginTop: 'var(--space-2)' }}>
              The parcel has left, so this can no longer be changed here. Ring PowerBody if it has
              not been delivered.
            </p>
          ) : withSupplier ? (
            <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', marginTop: 'var(--space-2)' }}>
              PowerBody hold this order. Editing it here updates their copy too, and is refused if
              they have already picked it.
            </p>
          ) : null}
        </div>
      ) : (
        <Note tone="critical" icon="alert-triangle">
          No delivery address on this order. PowerBody cannot be asked to ship it until there is one.
        </Note>
      )}
    </section>
  )
}

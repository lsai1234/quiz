'use client'

import { useState } from 'react'
import { Button, Card, Disclosure, Input, Note, buttonSurface } from '@/components/system'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { HubHome } from '@/lib/hub/home-types'
import { body, col, meta, strong } from './ui'
import { BuyAgain } from './WhatYouHave'

/** Their orders, newest first: what was in each, where it is, and buying it again. */
export function OrdersSection({ orders, hasPlan }: { orders: HubHome['orders']; hasPlan: boolean }) {
  const track = buttonSurface('secondary', 'sm')
  const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <Disclosure summary={C.ordersTitle}>
    <div data-orders style={{ paddingBottom: 'var(--space-4)' }}>
      {orders.length === 0 ? (
        <p style={meta}>{C.ordersEmpty}</p>
      ) : (
        <ul className="hub-list">
          {orders.map((o) => (
            <li key={o.reference} style={{ padding: 'var(--space-4) 0' }} data-have-order={o.kind}>
              <p style={strong} data-order-status={o.status}>
                {o.statusLine}
              </p>
              <p style={{ ...body, marginTop: 'var(--space-1)' }}>{o.items.join(', ')}</p>
              <p style={{ ...meta, overflowWrap: 'anywhere' }}>
                {C.orderLine(o.reference, date(o.createdAt), o.total)}
                {o.tracking && !o.tracking.url && ` · ${C.trackingNumber(o.tracking.number)}`}
              </p>
              {(o.tracking?.url || o.kind === 'once') && (
                <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-3)' }}>
                  {o.tracking?.url && (
                    <a href={o.tracking.url} target="_blank" rel="noopener noreferrer" className={track.className} style={track.style} data-order-track>
                      {C.track}
                    </a>
                  )}
                  {o.kind === 'once' && <BuyAgain order={o} hasPlan={hasPlan} />}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
    </Disclosure>
  )
}

/**
 * An order made under another email joins this account, by a code sent to that
 * inbox. With `own`, the address is the account's: the code proves it's theirs,
 * and orders bought with it as a guest show from then on.
 */
export function LinkOrder({ onLinked, own = null }: { onLinked: () => void; own?: string | null }) {
  const [email, setEmail] = useState(own ?? '')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'ask' | 'code' | 'done'>('ask')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'positive' | 'critical' | 'neutral'; text: string } | null>(null)

  async function send(payload: unknown) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/hub/link-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      return { ok: res.ok, data: (await res.json().catch(() => ({}))) as { linked?: number; reason?: string } }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-link-order={own ? 'own' : 'other'}>
      <Card padding="normal">
        <div style={col('var(--space-3)')}>
          <p style={strong}>{own ? C.confirmTitle : C.linkTitle}</p>
          <p style={{ ...body, overflowWrap: 'anywhere' }}>{own ? C.confirmBody(own) : C.linkBody}</p>
          {stage === 'ask' && (
            <div className="flex items-end" style={{ gap: 'var(--space-2)' }}>
              <div style={{ flex: 1, minWidth: 0 }} hidden={Boolean(own)}>
                <Input label={C.linkEmail} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button
                variant="secondary"
                loading={busy}
                disabled={!/\S+@\S+\.\S+/.test(email)}
                onClick={async () => {
                  await send({ email })
                  setStage('code')
                  setMessage({ tone: 'neutral', text: C.linkSent(email) })
                }}
              >
                {own ? C.confirmSend : C.linkSend}
              </Button>
            </div>
          )}
          {stage === 'code' && (
            <div className="flex items-end" style={{ gap: 'var(--space-2)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Input
                  label={C.linkCode}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
              </div>
              <Button
                variant="primary"
                loading={busy}
                disabled={code.length !== 6}
                onClick={async () => {
                  const r = await send({ code })
                  if (r.ok) {
                    setStage('done')
                    setMessage({ tone: 'positive', text: own ? C.confirmDone : C.linkDone(r.data.linked ?? 0) })
                    onLinked()
                  } else setMessage({ tone: 'critical', text: r.data.reason === 'tries' || r.data.reason === 'expired' ? C.linkTooMany : C.linkWrong })
                }}
              >
                {own ? C.confirmCta : C.linkConfirm}
              </Button>
            </div>
          )}
          {message && (
            <Note tone={message.tone} live="polite">
              {message.text}
            </Note>
          )}
        </div>
      </Card>
    </div>
  )
}

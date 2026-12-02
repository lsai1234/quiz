'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Card, Note, Segmented } from '@/components/system'
import type { EmailGateSettings as Settings } from '@/lib/experiments/email-gate'
import type { EmailGateComparison, GroupFunnel } from '@/lib/stack-emails/store'

interface Data {
  settings: Settings
  windowDays: number
  comparison: EmailGateComparison
}

/** Visits per group before the comparison is worth reading. */
const READABLE_AT = 100

const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 1000) / 10}%` : '—')
const gbp = (pence: number) => `£${(pence / 100).toFixed(2)}`

/**
 * The email test (Settings → The quiz): a share of visitors give their email
 * before their stack shows, and the two groups sit side by side, from reaching
 * the stack to ordering. Founder-only.
 */
export function EmailGateSettings() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/portal/email-gate')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('read failed'))))
      .then((d: Data) => setData(d))
      .catch(() => setError('Could not load the email test. Reload the page to try again.'))
  }, [])

  const save = useCallback(async (patch: Partial<Settings>) => {
    try {
      const res = await fetch('/api/portal/email-gate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: patch }) })
      if (!res.ok) throw new Error('save failed')
      setData((await res.json()) as Data)
      setError(null)
    } catch {
      setError('That did not save. Nothing has changed — try again.')
    }
  }, [])

  if (error && !data) return <Note tone="critical" icon="alert-triangle">{error}</Note>
  if (!data) return <Note tone="neutral" icon="clock">Reading the email test…</Note>

  const { settings, comparison, windowDays } = data
  const { asked, open } = comparison.groups
  const readable = Math.min(asked.reached, open.reached) >= READABLE_AT

  return (
    <Card elevation={1} padding="roomy">
      <div data-email-gate-settings>
        {error && <Note tone="critical" icon="alert-triangle" live="assertive">{error}</Note>}
        <h3 style={{ fontSize: 'var(--text-body)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)' }}>Email before the stack</h3>
        <p style={{ fontSize: 'var(--text-meta)', lineHeight: 'var(--leading-snug)', color: 'var(--ink-3)', margin: 'var(--space-1) 0 var(--space-4)' }}>
          While it&apos;s on, the share below must give their email before their stack shows (there&apos;s no skip), and everyone
          else sees it straight away, so you can see what asking costs and what it brings in. Each visitor stays in their group.
          Nothing is emailed to them: news and offers only ever go to those who tick the box. See either yourself with{' '}
          <code>?emailGate=asked</code> or <code>?emailGate=open</code> on any page.
        </p>
        <Segmented
          label="The email test"
          columns={2}
          value={settings.on ? 'on' : 'off'}
          onChange={(v: string) => void save({ on: v === 'on' })}
          options={[
            { value: 'off', label: 'Off', sub: 'Nobody is asked' },
            { value: 'on', label: 'On', sub: `${settings.share}% asked` },
          ]}
        />
        <div style={{ marginTop: 'var(--space-4)' }}>
          <Segmented
            label="Share asked for their email"
            columns={4}
            value={settings.share}
            onChange={(share: number) => void save({ share })}
            options={[10, 25, 50, 75].map((n) => ({ value: n, label: `${n}%` }))}
          />
        </div>

        <h4 style={{ fontSize: 'var(--text-body-sm)', fontWeight: 'var(--weight-strong)', color: 'var(--ink-1)', marginTop: 'var(--space-6)' }}>
          The last {windowDays} days, side by side
        </h4>
        <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', margin: 'var(--space-1) 0 var(--space-3)' }}>
          Visits that reached their stack, your own left out. {comparison.emails} {comparison.emails === 1 ? 'email' : 'emails'} given,{' '}
          {comparison.marketing} with news and offers ticked.{' '}
          {!readable && `Worth reading once each group has ${READABLE_AT} visits; until then, a few visits either way swing it.`}{' '}
          <Link href="/founderhub/analytics?tab=tests" style={{ color: 'var(--ink-2)', textDecoration: 'underline' }} data-email-gate-analytics>
            Compare them step by step in Analytics
          </Link>
        </p>
        <div className="overflow-x-auto">
          <table className="w-full" style={{ fontSize: 'var(--text-meta)', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <Th>Of the visits that reached their stack</Th>
                <Th align="right">Asked</Th>
                <Th align="right">Straight to it</Th>
              </tr>
            </thead>
            <tbody>
              <Row label="Reached their stack" a={asked.reached} o={open.reached} />
              <Row label="Gave an email" a={asked.gaveEmail} o={null} of={asked} />
              <Row label="Saw their stack" a={asked.sawStack} o={open.sawStack} of={asked} ofOpen={open} />
              <Row label="Started checkout" a={asked.checkout} o={open.checkout} of={asked} ofOpen={open} />
              <Row label="Ordered" a={asked.ordered} o={open.ordered} of={asked} ofOpen={open} />
              <tr style={{ borderTop: '1px solid var(--edge)' }}>
                <Td>Money per visit</Td>
                <Td align="right">{asked.reached ? gbp(asked.revenuePence / asked.reached) : '—'}</Td>
                <Td align="right">{open.reached ? gbp(open.revenuePence / open.reached) : '—'}</Td>
              </tr>
              <tr style={{ borderTop: '1px solid var(--edge)' }}>
                <Td>Ordered later, under the email they gave</Td>
                <Td align="right">{asked.laterOrders}</Td>
                <Td align="right">—</Td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  )
}

function Row({ label, a, o, of, ofOpen }: { label: string; a: number; o: number | null; of?: GroupFunnel; ofOpen?: GroupFunnel }) {
  return (
    <tr style={{ borderTop: '1px solid var(--edge)' }}>
      <Td>{label}</Td>
      <Td align="right">{of ? `${a} · ${pct(a, of.reached)}` : a}</Td>
      <Td align="right">{o === null ? '—' : ofOpen ? `${o} · ${pct(o, ofOpen.reached)}` : o}</Td>
    </tr>
  )
}

function Th({ children, align = 'left' }: { children: React.ReactNode; align?: 'left' | 'right' }) {
  return <th style={{ textAlign: align, padding: 'var(--space-2) 0', fontWeight: 'var(--weight-body)', color: 'var(--ink-3)' }}>{children}</th>
}

function Td({ children, align = 'left' }: { children: React.ReactNode; align?: 'left' | 'right' }) {
  // Figures stay on one line ("1 · 100%"); the label beside them wraps instead.
  return <td style={{ textAlign: align, padding: 'var(--space-2) 0 var(--space-2) var(--space-3)', fontVariantNumeric: 'tabular-nums', color: 'var(--ink-1)', whiteSpace: align === 'right' ? 'nowrap' : undefined }}>{children}</td>
}

'use client'

import type { ReactNode } from 'react'
import { Disclosure } from '@/components/system'
import { Icon } from '@/components/ui/Icon'
import { pct } from './format'

/** The Analytics page's shared type styles and small pieces, one place for every tab. */

export const eyebrow = {
  fontSize: 'var(--text-micro)',
  fontWeight: 'var(--weight-strong)',
  fontFamily: 'var(--font-display)',
  letterSpacing: 'var(--tracking-eyebrow)',
  textTransform: 'uppercase',
  color: 'var(--ink-3)',
} as const

export const meta = { fontSize: 'var(--text-meta)', lineHeight: 'var(--leading-snug)', color: 'var(--ink-3)' } as const

export const cardTitle = {
  fontSize: 'var(--text-body)',
  fontWeight: 'var(--weight-strong)',
  fontFamily: 'var(--font-display)',
  color: 'var(--ink-1)',
} as const

export const rowLabel = {
  fontSize: 'var(--text-body-sm)',
  fontWeight: 'var(--weight-strong)',
  color: 'var(--ink-1)',
  lineHeight: 'var(--leading-snug)',
} as const

export const figure = {
  fontSize: 'var(--text-title)',
  fontWeight: 'var(--weight-display)',
  fontFamily: 'var(--font-display)',
  letterSpacing: 'var(--tracking-title)',
  color: 'var(--ink-1)',
} as const

export const nums = { fontVariantNumeric: 'tabular-nums' } as const

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between flex-wrap" style={{ gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
        <h2 style={eyebrow}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/**
 * The gap between two rates, in percentage points, said in words with an arrow:
 * never a colour alone, and never a verdict — a few visits either way can swing
 * a small group.
 */
export function Gap({ a, b, than }: { a: number; b: number; than: string }) {
  const d = (a - b) * 100
  const flat = Math.abs(d) < 0.5
  const size = Math.abs(d) < 10 ? Math.abs(d).toFixed(1) : String(Math.round(Math.abs(d)))
  return (
    <span className="inline-flex items-center" style={{ ...meta, ...nums, color: 'var(--ink-2)', gap: 'var(--space-1)' }} data-gap>
      {!flat && <Icon name={d > 0 ? 'trending-up' : 'trending-down'} size={12} />}
      {flat ? `Level with ${than}` : `${size} points ${d > 0 ? 'higher' : 'lower'} than ${than}`}
    </span>
  )
}

/** A share of a whole, or a dash when there is no whole. */
export const shareOf = (n: number, of: number) => (of > 0 ? n / of : 0)
export const pctOf = (n: number, of: number) => (of > 0 ? pct(n / of) : '—')

/** Every chart's numbers, as a table — the twin that needs neither a pointer nor eyesight. */
export function TableView({ head, rows, summary = 'Show as a table' }: { head: string[]; rows: string[][]; summary?: string }) {
  return (
    <div style={{ marginTop: 'var(--space-3)' }}>
      <Disclosure summary={<span style={meta}>{summary}</span>}>
        <div className="overflow-x-auto" style={{ marginTop: 'var(--space-2)' }}>
          <table className="w-full" style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-2)', borderCollapse: 'collapse', ...nums }}>
            <thead>
              <tr>
                {head.map((h, i) => (
                  <th key={h} scope="col" style={{ textAlign: i === 0 ? 'left' : 'right', color: 'var(--ink-3)', fontWeight: 'var(--weight-strong)', padding: 'var(--space-1) var(--space-2)', borderBottom: '1px solid var(--edge)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" style={{ textAlign: 'left', fontWeight: 'var(--weight-body)', padding: 'var(--space-1) var(--space-2)', borderBottom: '1px solid var(--edge)' }}>
                        {c}
                      </th>
                    ) : (
                      <td key={i} style={{ textAlign: 'right', padding: 'var(--space-1) var(--space-2)', borderBottom: '1px solid var(--edge)', whiteSpace: 'nowrap' }}>
                        {c}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </div>
  )
}

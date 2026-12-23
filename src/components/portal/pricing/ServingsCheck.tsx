'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Badge, Card, Checkbox } from '@/components/system'
import { FLAG_PACKS, servingsCheck } from '@/lib/pricing/servings-check'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { PricingConfig } from '@/lib/stack-blueprint/pricing'

/**
 * The servings check: what a typical month of each product comes to at the
 * founders' own settings, flagged where it would fill a box. Each row opens the
 * product, where "How it is taken" sets the amount and how often.
 */
export function ServingsCheck({ catalogue, config }: { catalogue: CatalogueProduct[]; config: PricingConfig }) {
  const rows = useMemo(() => servingsCheck(catalogue, config), [catalogue, config])
  const flagged = rows.filter((r) => r.flagged).length
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const shown = onlyFlagged ? rows.filter((r) => r.flagged) : rows

  return (
    <div data-servings-check>
    <Card>
      <div className="flex flex-wrap items-baseline justify-between" style={{ gap: 'var(--space-2)' }}>
        <h2 style={{ fontSize: 'var(--text-body)', fontWeight: 'var(--weight-strong)', fontFamily: 'var(--font-display)', color: 'var(--ink-1)' }}>
          Servings check
        </h2>
        <Badge tone={flagged ? 'attention' : 'positive'}>{flagged ? `${flagged} to check` : 'All under a pack and a half a month'}</Badge>
      </div>
      <p style={{ fontSize: 'var(--text-meta)', lineHeight: 'var(--leading-loose)', color: 'var(--ink-2)', marginTop: 'var(--space-1)' }}>
        A typical month of each product on a plan: someone training about three days a week, at your amount each time. More than {FLAG_PACKS} packs a
        month is flagged. Open a product and set <strong style={{ color: 'var(--ink-1)' }}>At a time</strong> and <strong style={{ color: 'var(--ink-1)' }}>Taken</strong> under
        “How it is taken”.
      </p>
      <div style={{ marginTop: 'var(--space-3)' }}>
        <Checkbox label="Only the flagged ones" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} />
      </div>
      <div className="overflow-x-auto" style={{ marginTop: 'var(--space-3)' }}>
        <table className="w-full" style={{ fontSize: 'var(--text-meta)', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ color: 'var(--ink-3)', textAlign: 'left' }}>
              {['Product', 'Each time', 'How often', 'A month', 'Packs', 'Price a month'].map((h, i) => (
                <th key={h} scope="col" style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', fontWeight: 'var(--weight-strong)', textAlign: i >= 4 ? 'right' : 'left', whiteSpace: 'nowrap' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} data-flagged={r.flagged || undefined} style={{ background: r.flagged ? 'var(--attention-fill)' : undefined }}>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)' }}>
                  <Link href={r.href} className="underline underline-offset-2" style={{ color: 'var(--ink-1)', fontWeight: 'var(--weight-strong)' }}>
                    {r.title}
                  </Link>
                  {!r.own && <span style={{ color: 'var(--ink-3)' }}> · Auto</span>}
                </td>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{r.eachTime}</td>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{r.often}</td>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{r.perMonth}</td>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', textAlign: 'right', color: r.flagged ? 'var(--tone-attention)' : 'var(--ink-1)', fontWeight: r.flagged ? 'var(--weight-strong)' : undefined }}>
                  {r.packs}
                </td>
                <td style={{ padding: 'var(--space-2)', borderBottom: '1px solid var(--edge)', textAlign: 'right', color: 'var(--ink-1)' }}>£{r.monthly.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p style={{ fontSize: 'var(--text-meta)', color: 'var(--ink-3)', padding: 'var(--space-3) var(--space-2)' }}>Nothing flagged.</p>}
      </div>
    </Card>
    </div>
  )
}

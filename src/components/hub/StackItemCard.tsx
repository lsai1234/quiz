'use client'

import { useState } from 'react'
import { Button, ChargeScale, RowButton } from '@/components/system'
import { dimensionForSlot } from '@/lib/feedback'
import { Icon } from '@/components/ui/Icon'
import { ProductTile } from '@/components/stack-review/ProductTile'
import { StatusBadge } from './StatusBadge'
import type { CatalogueProduct } from '@/lib/catalogue/types'
import type { MemberSubscriptionLine } from '@/lib/recharge/types'
import type { LineRecommendation, FeedbackDimension } from '@/lib/feedback'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { shortBoxDate } from '@/lib/hub/line-facts'
import { body, meta, strong } from './home/ui'

/**
 * One product on the plan, as a line: its photo, when to take it and about how
 * much is left. Everything else (how often, swapping it, the flavour, taking
 * it off, how to take it) is one tap away in its sheet.
 */
export function StackItemCard({
  line,
  product,
  name,
  when,
  daysLeft,
  next,
  onManage,
}: {
  line: MemberSubscriptionLine
  /** The catalogue entry, for the photo. Absent is survivable. */
  product?: CatalogueProduct
  /** Its short name, where the guide has one. */
  name?: string | null
  /** When they take it: "7:30am", "After training". */
  when?: string | null
  /** About how many days are left (`daysLeftOf`), or null when we can't say. */
  daysLeft?: number | null
  /** When it next comes, for one that hasn't come yet. */
  next?: string | null
  onManage: (lineId: string) => void
}) {
  const left = daysLeft != null ? C.daysLeft(daysLeft) : next ? C.firstBox(shortBoxDate(next)) : null
  return (
    <li data-stack-line={line.productId}>
      <RowButton onClick={() => onManage(line.id)}>
        <ProductTile plate imageUrl={product?.imageUrl} formats={product?.formats} title={line.productTitle} size={48} />
        <span className="min-w-0" style={{ flex: 1 }}>
          <span style={{ ...strong, display: 'block' }}>{name ?? line.productTitle}</span>
          {(when || line.variantTitle) && <span style={{ ...meta, display: 'block' }}>{when ?? line.variantTitle}</span>}
        </span>
        {left && <span style={{ ...meta, whiteSpace: 'nowrap' }}>{left}</span>}
        <span aria-hidden className="shrink-0" style={{ color: 'var(--ink-3)' }}>
          <Icon name="chevron-right" size={16} />
        </span>
      </RowButton>
    </li>
  )
}

/**
 * How a product is going, in its sheet: where it's got to, why, and one tap to
 * say. Nothing for one that's simply on the plan.
 */
export function LineProgress({
  line,
  recommendation: rec,
  onChange,
  onMicroFeedback,
}: {
  line: MemberSubscriptionLine
  recommendation: LineRecommendation
  onChange: (lineId: string) => void
  onMicroFeedback: (dimension: FeedbackDimension, rating: number) => void
}) {
  const [tapped, setTapped] = useState<number | null>(null)
  const review = rec.phase === 'review'
  const settled = rec.statusTone === 'good' || rec.statusTone === 'essential'
  const dimension = dimensionForSlot(line.stackSlot)
  const canMicro = dimension != null && (rec.phase === 'working' || rec.phase === 'review' || rec.phase === 'check')
  if (settled && !canMicro) return null
  return (
    <div data-line-progress={rec.phase} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      {!settled && (
        <>
          {/* Wraps: the label is a sentence, and a badge won't. */}
          <div className="flex flex-wrap">
            <StatusBadge label={rec.statusLabel} icon={rec.statusIcon} tone={rec.statusTone} />
          </div>
          <p style={body}>{rec.reason}</p>
        </>
      )}
      {canMicro &&
        (tapped == null ? (
          <div className="flex items-center" style={{ gap: 'var(--space-3)' }}>
            <span className="shrink-0" style={meta}>
              Feeling it?
            </span>
            {/* Three segments, still worth 1 / 3 / 5, so no stored feedback gets rescaled. */}
            <ChargeScale
              steps={3}
              onChange={(rating) => {
                if (!dimension) return
                setTapped(rating)
                onMicroFeedback(dimension, rating)
              }}
              label={`How is ${line.productTitle} landing?`}
              lowLabel="Not feeling it"
              highLabel="Feeling great"
              className="flex-1 min-w-0"
            />
          </div>
        ) : (
          <p className="flex items-center" style={{ ...meta, gap: 'var(--space-1)', color: 'var(--tone-positive)' }} role="status">
            <Icon name="check" size={13} />
            Thanks, logged
          </p>
        ))}
      {review && (
        <div>
          <Button variant="secondary" size="sm" icon="swap" onClick={() => onChange(line.id)}>
            Find a better fit
          </Button>
        </div>
      )}
    </div>
  )
}

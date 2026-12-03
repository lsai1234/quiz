'use client'

/**
 * A count of steps, drawn as the CHRGD cell charging.
 *
 * `ChargeMeter`'s sibling for "this many of these done" rather than a
 * proportion: the brand mark itself, a battery cell with one charge bar per
 * step, stacked from the bottom up. A finished step's bar fills with liquid
 * charge; the step in hand pours slowly; and when every bar is full and the
 * cell is `charged`, the bars turn to the mark's own ink and the bolt strikes
 * across them, so the last moment of a sequence is the logo assembling.
 *
 * Its name is the label and its value is the count, as a real progressbar.
 * `decorative` drops both for a cell that only illustrates (the reader gets the
 * words beside it instead).
 *
 * Reduced motion stops the pour and the flow, and the bolt arrives without its
 * strike; the bars still change, since that is the information.
 */

type Size = 'sm' | 'md' | 'lg'

export interface ChargeCellProps {
  /** How many bars: one per step. 1–6. */
  total: number
  /** How many are full. Clamped to `total`. */
  lit: number
  /** The next bar is filling now: the step in hand. */
  pouring?: boolean
  /** Every bar full and the bolt struck: the sequence is done. */
  charged?: boolean
  size?: Size
  /** What is being counted. Its accessible name, unless `decorative`. */
  label: string
  /** Replaces "2 of 4" for a screen reader: "Step 2 of 4: your week". */
  valueText?: string
  /** An illustration only: no role, hidden from the accessibility tree. */
  decorative?: boolean
  className?: string
}

export function ChargeCell({ total, lit, pouring = false, charged = false, size = 'md', label, valueText, decorative = false, className }: ChargeCellProps) {
  const n = Math.max(1, Math.min(6, Math.round(total)))
  const done = Math.max(0, Math.min(n, Math.round(lit)))
  const a11y = decorative
    ? { 'aria-hidden': true }
    : {
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': n,
        'aria-valuenow': done,
        'aria-valuetext': valueText ?? `${done} of ${n}`,
      }
  return (
    <div className={`system-cell ${className ?? ''}`} data-size={size} data-charged={charged && done === n ? 'true' : 'false'} {...a11y}>
      <span className="system-cell-terminal" aria-hidden />
      <span className="system-cell-body" aria-hidden>
        {Array.from({ length: n }, (_, i) => (
          <span key={i} className="system-cell-bar" data-state={i < done ? 'lit' : i === done && pouring ? 'pouring' : 'empty'}>
            <span className="system-cell-fill">
              <span className="system-charge-flow system-cell-flow" />
            </span>
          </span>
        ))}
      </span>
      {/* The mark's own bolt, on the mark's own grid, so it lands where the logo has it. */}
      <svg className="system-cell-bolt" viewBox="0 0 100 115" aria-hidden focusable="false">
        <path d="M58 22L32 62H51L40 97L76 52H57L58 22Z" />
      </svg>
    </div>
  )
}

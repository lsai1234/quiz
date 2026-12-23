'use client'

import { useId, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import { DEALS_COPY } from '@/lib/deals/copy'
import { HUB_SHOW_COPY as C, type DealExample } from '@/lib/hub-plan/showcase'
import { DragBar } from './DragBar'

/** Weeks in a full tub, and how many are left when the discount opens (`LEAD_DAYS`). */
const FULL = 8
const READY = 1

/**
 * The member discount, on real products at today's prices: the shop's price
 * until the tub is a week from empty, then the member's. It opens on the
 * discount, so what a member gets is the first thing seen. With no example to
 * show, the words stand alone.
 */
export function RunningLow({ examples }: { examples: DealExample[] }) {
  const [left, setLeft] = useState(READY)
  const open = left <= READY
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const top = 62 + (1 - left / FULL) * 106
  const [main, ...more] = examples
  return (
    <div className="sf-hp-low" data-hub-low>
      <div className="sf-hp-low-top">
        <svg aria-hidden viewBox="0 0 160 190" className="sf-hp-tub" focusable="false">
          <defs>
            <clipPath id={`${id}c`}><rect x="24" y="52" width="112" height="124" rx="16" /></clipPath>
          </defs>
          <rect x="18" y="16" width="124" height="34" rx="9" className="sf-hp-tub-lid" />
          <rect x="24" y="52" width="112" height="124" rx="16" className="sf-hp-tub-glass" />
          <g clipPath={`url(#${id}c)`}>
            <g className="sf-hp-powder" style={{ transform: `translateY(${top}px)` }}>
              <path d="M0 6q40-10 80 0t80 0v140H0z" />
            </g>
          </g>
          <path d="M38 70v84" className="sf-art-shine" />
        </svg>
        <div className="sf-hp-low-side" aria-live="polite">
          <p className="sf-hp-low-left">{main ? C.dealsLeftOf(main.name, left) : C.dealsLeft(left)}</p>
          <p className="sf-hp-low-n">{open ? C.dealsOpen : C.dealsShut}</p>
          {main && (open ? <Price example={main} /> : <p className="sf-hp-low-price sf-tnum"><b>{gbp(main.normal)}</b></p>)}
          <p className="sf-hp-low-note">{open ? C.dealsOpenNote : C.dealsShutNote}</p>
        </div>
      </div>
      <DragBar label={C.dealsSlider} valueText={C.dealsLeft(left)} min={0} max={FULL} step={1} value={left} onChange={setLeft} />
      {more.length > 0 && (
        <ul className="sf-hp-low-more" aria-label={C.dealsMore}>
          {more.map((e) => (
            <li key={e.name}>
              <span>{e.name}</span>
              <Price example={e} />
            </li>
          ))}
        </ul>
      )}
      {main && <p className="sf-hp-low-note">{C.dealsExamples}{examples.some((e) => e.free) && ` ${DEALS_COPY.freeDeliveryCondition}`}</p>}
    </div>
  )
}

const gbp = (n: number) => `£${n.toFixed(2)}`

function Price({ example }: { example: DealExample }) {
  return (
    <p className="sf-hp-low-price sf-tnum">
      <s><span className="sr-only">{C.dealsShut} </span>{gbp(example.normal)}</s>
      <b><span className="sr-only">{C.dealsOpen} </span>{gbp(example.price)}</b>
      <span className="sf-hp-low-tag"><Icon name="percent" size={13} />{example.line}</span>
    </p>
  )
}

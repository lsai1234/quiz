'use client'

import { useId, useState, type CSSProperties } from 'react'
import { Icon } from '@/components/ui/Icon'
import { HUB_SHOW_COPY as C } from '@/lib/hub-plan/showcase'

/** Weeks in a full tub, and how many are left when the price is ready. */
const FULL = 8
const READY = 2

/**
 * A tub running down, and the moment the hub says the member price is ready.
 * No made-up price: only when it appears.
 */
export function RunningLow() {
  const [left, setLeft] = useState(5)
  const ready = left <= READY
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const top = 62 + (1 - left / FULL) * 106
  return (
    <div className="sf-hp-low" data-hub-low>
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
      <div className="sf-hp-low-side">
        <p className="sf-hp-low-n" aria-live="polite">{C.dealsLeft(left)}</p>
        <p className="sf-hp-low-state" data-ready={ready}>
          <Icon name={ready ? 'percent' : 'check'} size={16} />
          {ready ? C.dealsReady : C.dealsWaiting}
        </p>
        <input
          type="range"
          className="sf-hp-range"
          aria-label={C.dealsSlider}
          aria-valuetext={C.dealsLeft(left)}
          min={0}
          max={FULL}
          step={1}
          value={left}
          style={{ '--fill': `${(left / FULL) * 100}%` } as CSSProperties}
          onChange={(e) => setLeft(Number(e.target.value))}
        />
      </div>
    </div>
  )
}

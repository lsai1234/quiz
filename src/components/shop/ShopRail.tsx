'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from '@/components/ui/Icon'
import { scrollBehavior } from '@/lib/shop/scroll-behavior'

/**
 * A row that slides sideways: a swipe on a phone, two arrows beside the
 * heading where there's a mouse. The next card always shows at the edge, so
 * it reads as a row with more in it. Nothing moves by itself.
 */
export function ShopRail({ label, head, children }: { label: string; head?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
    read()
    el.addEventListener('scroll', read, { passive: true })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    ro?.observe(el)
    return () => {
      el.removeEventListener('scroll', read)
      ro?.disconnect()
    }
  }, [children])

  const move = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: scrollBehavior() })
  const arrows = !(ends.start && ends.end)

  return (
    <>
      <div className="sf-rail-head">
        {head}
        {arrows && (
          <div className="sf-rail-arrows">
            <button type="button" className="sf-rail-arrow" onClick={() => move(-1)} disabled={ends.start} aria-label={`Back through ${label}`}>
              <Icon name="chevron-left" size={18} />
            </button>
            <button type="button" className="sf-rail-arrow" onClick={() => move(1)} disabled={ends.end} aria-label={`More ${label}`}>
              <Icon name="chevron-right" size={18} />
            </button>
          </div>
        )}
      </div>
      <ul className="sf-rail" ref={ref} aria-label={label}>
        {children}
      </ul>
    </>
  )
}

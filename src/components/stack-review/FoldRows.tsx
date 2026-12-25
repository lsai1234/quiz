'use client'

import { useId, useState, type ReactNode } from 'react'
import { Icon } from '@/components/ui/Icon'
import { YOU_PALETTE as P } from './you-palette'

/** One line that opens. What's inside is only built once it's open. */
export function FoldRow({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const panel = useId()
  return (
    <li style={{ borderTop: `1px solid ${P.hairline}` }} data-fold={id}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 text-left text-[15px] font-semibold"
          style={{ color: P.ink, fontFamily: 'var(--font-display)' }}
        >
          {title}
          <span aria-hidden className="inline-flex" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
            <Icon name="chevron-down" size={16} />
          </span>
        </button>
      </h3>
      <div id={panel} hidden={!open} className="pb-5">
        {open && children}
      </div>
    </li>
  )
}

export function FoldRows({ children }: { children: ReactNode }) {
  return <ul className="mt-6" style={{ borderBottom: `1px solid ${P.hairline}` }}>{children}</ul>
}

/** The app's dark cards, on the light panel. */
export function DarkInset({ children, padded = true }: { children: ReactNode; padded?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-[22px] ${padded ? 'p-4' : 'py-4'}`} style={{ background: 'var(--color-bg)', color: 'var(--color-text)' }}>
      {children}
    </div>
  )
}

'use client'

import type { PointerEventHandler } from 'react'
import { Icon } from '@/components/ui/Icon'

export interface GripProps {
  /** What pressing it moves: "Move Long run". */
  name: string
  disabled?: boolean
  /** The up and down arrows: one place up, or one down. */
  onStep: (by: -1 | 1) => void
  /** The drag itself, from whoever knows where things can land. */
  drag: {
    onPointerDown: PointerEventHandler<HTMLButtonElement>
    onPointerMove: PointerEventHandler<HTMLButtonElement>
    onPointerUp: PointerEventHandler<HTMLButtonElement>
    onPointerCancel: PointerEventHandler<HTMLButtonElement>
  }
}

/**
 * The handle at the end of a row that can be dragged. The page scrolls from
 * anywhere else on the row; only the handle takes the finger. Every drag has
 * its keyboard way: the arrows move the row a place at a time.
 */
export function Grip({ name, disabled, onStep, drag }: GripProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={name}
      aria-keyshortcuts="ArrowUp ArrowDown"
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        onStep(e.key === 'ArrowUp' ? -1 : 1)
      }}
      {...drag}
      className="system-focus inline-flex shrink-0 items-center justify-center"
      style={{ width: 'var(--control-md)', height: 'var(--control-md)', borderRadius: 'var(--radius-chip)', color: 'var(--ink-3)', cursor: 'grab', touchAction: 'none' }}
    >
      <Icon name="grip" size={20} />
    </button>
  )
}

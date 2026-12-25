'use client'

import type { ReactNode } from 'react'

/**
 * A line of a list that opens something, with no box of its own: the list
 * draws the lines between rows. Whatever's inside is the row; `name` names it
 * when the words alone don't say what pressing does.
 *
 * Not `OptionRow` (an answer, with a mark) and not `Button` (an action).
 */
export function RowButton({ children, name, disabled, expanded, onClick, className }: { children: ReactNode; name?: string; disabled?: boolean; expanded?: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={name}
      aria-expanded={expanded}
      className={`system-focus flex w-full items-center text-left ${className ?? ''}`}
      style={{ gap: 'var(--space-3)', minHeight: 'var(--control-lg)', padding: 'var(--space-2) 0', borderRadius: 'var(--radius-chip)', color: 'inherit' }}
    >
      {children}
    </button>
  )
}

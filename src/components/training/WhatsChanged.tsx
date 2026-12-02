'use client'

import type { PlanChange } from '@/lib/training/types'
import { CHANGES_COPY as C } from '@/lib/training/changes-copy'
import { body, eyebrow, meta, stack } from './styles'

const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/** "What's changed": each change to the plan, newest first, and who made it. */
export function WhatsChanged({ changes }: { changes: readonly PlanChange[] }) {
  return (
    <div style={stack('var(--space-2)')} data-whats-changed>
      <h3 style={eyebrow}>{C.title}</h3>
      {changes.length === 0 ? (
        <p style={meta}>{C.empty}</p>
      ) : (
        <ol style={stack('var(--space-2)')}>
          {changes.slice(0, 10).map((c) => (
            <li key={`${c.at}:${c.text}`} className="flex items-baseline justify-between" style={{ gap: 'var(--space-3)' }}>
              <span style={body}>
                <span style={{ color: 'var(--ink-1)', fontWeight: 'var(--weight-strong)' }}>{c.by === 'trainer' ? c.name ?? 'Your trainer' : c.by === 'programme' ? C.byProgramme : C.byYou}:</span> {c.text}
              </span>
              <span style={{ ...meta, whiteSpace: 'nowrap' }}>{when(c.at)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

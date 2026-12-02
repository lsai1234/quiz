'use client'

import { Button, Note } from '@/components/system'
import type { ChangeImpact } from '@/lib/training/changes'
import { CHANGES_COPY as C } from '@/lib/training/changes-copy'
import { body, stack, strong } from './styles'

/**
 * Before a change that builds a new week, or would replace something chosen
 * (the trainer's changes, their own swaps): what it does, in plain words, and
 * a clear way to keep the week as it is. Nothing happens until they say so.
 */
export function ConfirmChange({
  impact,
  title,
  text,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  impact: ChangeImpact | null
  /** Overrides, for a change that isn't about exercises (starting again). */
  title?: string
  text?: string
  confirmLabel?: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const heading = title ?? (impact?.rebuilds ? C.newWeekTitle : C.someTitle)
  const line = text ?? (impact?.rebuilds ? C.newWeekBody : impact ? C.someBody(impact.kept, impact.total) : '')
  return (
    <div role="alertdialog" aria-labelledby="confirm-change-title" aria-describedby={line ? 'confirm-change-body' : undefined} style={stack('var(--space-3)')} data-confirm-change>
      <Note tone="attention">
        <p id="confirm-change-title" style={strong}>
          {heading}
        </p>
        {line && (
          <p id="confirm-change-body" style={{ ...body, marginTop: 'var(--space-1)' }}>
            {line}
          </p>
        )}
        {impact && impact.lost.length > 0 && (
          <>
            <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.goes}</p>
            <ul style={{ ...body, marginTop: 'var(--space-1)', paddingLeft: 'var(--space-5)', listStyle: 'disc' }} data-confirm-lost>
              {impact.lost.map((l) => (
                <li key={`${l.by}:${l.name}`}>{l.by === 'trainer' ? C.lostTrainer(l.name, l.trainer ?? 'your trainer') : C.lostYou(l.name)}</li>
              ))}
            </ul>
          </>
        )}
      </Note>
      <div className="flex flex-col" style={{ gap: 'var(--space-2)' }}>
        <Button variant="primary" fullWidth loading={busy} onClick={onConfirm} data-confirm-change-yes>
          {confirmLabel ?? (impact?.rebuilds ? C.confirmNew : C.confirmChange)}
        </Button>
        <Button variant="secondary" fullWidth disabled={busy} onClick={onCancel} data-confirm-change-no>
          {C.keep}
        </Button>
      </div>
    </div>
  )
}

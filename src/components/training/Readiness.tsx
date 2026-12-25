'use client'

import { useState, type ReactNode } from 'react'
import { Button, Note } from '@/components/system'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import { body, meta, stack, title } from './styles'

/**
 * The health questions before a first plan, after they've seen their week: the
 * standard seven as one list, and one tap for "none of these". The answer
 * stays on this screen: only "done, when, and which wording" goes to the
 * server (`onCleared`); one that applies sends them to their GP and saves
 * nothing.
 */
export function Readiness({ onCleared, busy, later }: { onCleared: () => void; busy: boolean; /** A way out after "one applies". */ later?: ReactNode }) {
  const [applies, setApplies] = useState(false)
  return (
    <div style={stack('var(--space-5)')} data-readiness>
      <ul className="hub-list">
        {C.readyQuestions.map((q) => (
          <li key={q} style={{ ...body, padding: 'var(--space-3) 0', color: 'var(--ink-1)' }}>
            {q}
          </li>
        ))}
      </ul>
      {applies ? (
        <div style={stack('var(--space-4)')} data-gp>
          <Note tone="attention" live="polite">
            <p style={title}>{C.gpTitle}</p>
            <p style={{ ...body, marginTop: 'var(--space-1)' }}>{C.gpBody}</p>
          </Note>
          <Button variant="primary" size="lg" fullWidth loading={busy} onClick={onCleared} data-gp-cleared>
            {C.gpCleared}
          </Button>
          <p style={meta}>{C.gpNothingSaved}</p>
          {later}
        </div>
      ) : (
        <div style={stack('var(--space-2)')}>
          <Button variant="primary" size="lg" fullWidth loading={busy} onClick={onCleared} data-ready>
            {C.readyNone}
          </Button>
          <Button variant="ghost" size="lg" fullWidth disabled={busy} onClick={() => setApplies(true)} data-ready-some>
            {C.readySome}
          </Button>
          <p style={{ ...meta, textAlign: 'center' }}>{C.readyPrivacy}</p>
        </div>
      )}
    </div>
  )
}

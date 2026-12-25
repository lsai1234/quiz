'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button, buttonSurface } from '@/components/system'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import { body } from '../home/ui'

/**
 * On Today until there's a training week: the way into setting it up, and a way
 * to put it away (which hides it for good; Training still has it).
 */
export function WelcomeCard({ onDismissed }: { onDismissed: () => void }) {
  const [busy, setBusy] = useState(false)
  const go = buttonSurface('primary', 'lg')

  const dismiss = async () => {
    setBusy(true)
    try {
      await fetch('/api/hub/welcome', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ how: 'dismissed' }) })
    } finally {
      setBusy(false)
      onDismissed()
    }
  }

  return (
    <section data-welcome-card>
      <h2 className="hub-name" style={{ fontSize: 'var(--text-headline)' }}>
        {C.cardTitle}
      </h2>
      <p style={{ ...body, marginTop: 'var(--space-2)' }}>{C.cardBody}</p>
      <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
        <Link href="/myhub/welcome" className={go.className} style={go.style} data-welcome-card-go>
          {C.cardCta}
        </Link>
        <Button variant="ghost" size="lg" loading={busy} onClick={() => void dismiss()} data-welcome-card-dismiss>
          {C.cardDismiss}
        </Button>
      </div>
    </section>
  )
}

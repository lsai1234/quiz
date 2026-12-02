'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CHRGDMark } from '@/components/brand/CHRGDLogo'
import { Button, Card, buttonSurface } from '@/components/system'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import { body, eyebrow, strong } from '../home/ui'

/**
 * On the hub's home until "Set up your hub" is done: the way back in, and a
 * way to say they'd rather do it themselves (which hides it for good).
 */
export function WelcomeCard({ onDismissed }: { onDismissed: () => void }) {
  const [busy, setBusy] = useState(false)
  const go = buttonSurface('primary', 'md')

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
    <div data-welcome-card>
      <Card padding="roomy" glow="accent">
        <div className="flex items-start" style={{ gap: 'var(--space-4)' }}>
          <span aria-hidden className="shrink-0" style={{ paddingTop: 'var(--space-1)' }}>
            <CHRGDMark size={32} tone="var(--ink-1)" accent="var(--accent)" keyline="var(--ground-base)" />
          </span>
          <div className="min-w-0">
            <p style={eyebrow}>{C.cardEyebrow}</p>
            <h2 style={{ ...strong, fontFamily: 'var(--font-display)', fontSize: 'var(--text-lead)', marginTop: 'var(--space-1)' }}>{C.cardTitle}</h2>
            <p style={{ ...body, marginTop: 'var(--space-1)' }}>{C.cardBody}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-4)' }}>
          <Link href="/myhub/welcome" className={go.className} style={go.style} data-welcome-card-go>
            {C.cardCta}
          </Link>
          <Button variant="ghost" loading={busy} onClick={() => void dismiss()} data-welcome-card-dismiss>
            {C.cardDismiss}
          </Button>
        </div>
      </Card>
    </div>
  )
}

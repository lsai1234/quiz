'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Badge, Disclosure } from '@/components/system'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { ReconsentNotice, type ConsentPayload } from './ReconsentNotice'
import { body, col } from './home/ui'

/**
 * The terms, last on Stack: where to read them and, when they've changed since
 * this member accepted them, what changed and the choice to do nothing. The
 * row says "Updated" while that's waiting, so it's found without being a wall.
 */
export function TermsRow({ consent }: { /** They have a plan, whose terms they accepted. */ consent: boolean }) {
  const [payload, setPayload] = useState<ConsentPayload | null>(null)
  useEffect(() => {
    if (!consent) return
    fetch('/api/hub/consent')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setPayload(d))
      .catch(() => {})
  }, [consent])
  const link = { ...body, textDecoration: 'underline' }
  return (
    <Disclosure
      summary={
        <span className="inline-flex items-center" style={{ gap: 'var(--space-2)' }} data-terms-row>
          {C.termsTitle}
          {payload?.notice && <Badge tone="info">{C.termsUpdated}</Badge>}
        </span>
      }
    >
      <div style={{ ...col('var(--space-3)'), padding: 'var(--space-2) 0 var(--space-4)' }}>
        {payload?.notice && <ReconsentNotice payload={payload} onSettled={() => setPayload(null)} />}
        <Link href="/legal/terms" style={link}>
          {C.termsRead}
        </Link>
        <Link href="/legal/member-hub" style={link}>
          {C.termsHub}
        </Link>
      </div>
    </Disclosure>
  )
}

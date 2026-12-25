'use client'

import { useEffect, useState } from 'react'
import { Button, Card, Input, Note } from '@/components/system'
import { fetchAuthContext } from '@/lib/auth-client'
import { SIGN_IN_COPY as C } from '@/lib/auth/copy'

/**
 * "Choose a password", for someone signed in who has none: after a monthly
 * order, and on You. Never required, since a code always signs them in.
 * Shows nothing to anybody else.
 */
export function ChoosePassword() {
  const [needed, setNeeded] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let live = true
    void fetchAuthContext().then((c) => live && setNeeded(Boolean(c.user && c.needsPassword)))
    return () => {
      live = false
    }
  }, [])

  if (!needed) return null

  const save = async () => {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/auth/set-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }).catch(() => null)
    const data = (await res?.json().catch(() => null)) as { error?: string } | null
    setBusy(false)
    if (!res?.ok) return setError(data?.error ?? C.passwordFailed)
    setDone(true)
  }

  return (
    <section data-choose-password>
      <Card>
        {done ? (
          <Note tone="positive" icon="check" live="polite">
            {C.passwordDone}
          </Note>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
            style={{ display: 'grid', gap: 'var(--space-3)' }}
          >
            <div>
              <h2 style={{ color: 'var(--ink-1)', fontSize: 'var(--text-lead)', fontWeight: 'var(--weight-strong)' }}>{C.passwordTitle}</h2>
              <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-body)', marginTop: 'var(--space-1)' }}>{C.passwordLine}</p>
            </div>
            <Input label={C.passwordLabel} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {error && (
              <Note icon="alert-triangle" tone="critical" live="assertive">
                {error}
              </Note>
            )}
            <Button type="submit" variant="secondary" loading={busy} disabled={password.length < 8}>
              {C.passwordSave}
            </Button>
          </form>
        )}
      </Card>
    </section>
  )
}

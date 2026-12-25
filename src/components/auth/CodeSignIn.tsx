'use client'

import { useRef, useState } from 'react'
import { Button, Input, Note } from '@/components/system'
import { enterCode, sendCode, type CodeTo } from '@/lib/auth-client'
import { SIGN_IN_COPY as C } from '@/lib/auth/copy'

/**
 * One button that emails a code, then a box for it. Nothing else to fill in:
 * the address is already known. Used by the hub's sign-in page, an order's
 * "Open my hub" and the monthly checkout.
 */
export function CodeSignIn({
  to,
  shown,
  name,
  cta = C.codeSend,
  enterCta = C.codeEnter,
  before,
  onDone,
}: {
  to: CodeTo
  /** The address as they may see it: whole when they typed it, masked from an order. */
  shown: string | null
  /** For an account made by this code. */
  name?: string
  /** The first button's words. */
  cta?: string
  /** The words on the button that takes the code. */
  enterCta?: string
  /** Asked just before anything is sent; false stops it (the checkout's tick). */
  before?: () => boolean
  onDone: () => void | Promise<void>
}) {
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [again, setAgain] = useState(false)
  const box = useRef<HTMLInputElement>(null)

  const send = async () => {
    if (busy || before?.() === false) return
    setBusy(true)
    setError(null)
    setAgain(false)
    const r = await sendCode(to)
    setBusy(false)
    if (!r.ok) return setError(r.error)
    if (sent) setAgain(true)
    setSent(true)
    setCode('')
    requestAnimationFrame(() => box.current?.focus())
  }

  const enter = async () => {
    if (busy || code.length !== 6 || before?.() === false) return
    setBusy(true)
    setError(null)
    const r = await enterCode(to, code, name)
    if (!r.ok) {
      setBusy(false)
      setError(r.error)
      box.current?.focus()
      return
    }
    await onDone()
  }

  return (
    <div style={{ display: 'grid', gap: 'var(--space-3)' }} data-code-sign-in={sent ? 'code' : 'send'}>
      {!sent ? (
        <Button variant="primary" size="lg" fullWidth loading={busy} onClick={() => void send()}>
          {cta}
        </Button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enter()
          }}
          style={{ display: 'grid', gap: 'var(--space-3)' }}
        >
          <p role="status" style={{ color: 'var(--ink-2)', fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-body)', overflowWrap: 'anywhere' }}>
            {again ? C.codeAgain : C.codeSent(shown)}
          </p>
          <Input
            ref={box}
            label={C.codeLabel}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Button type="submit" variant="primary" size="lg" fullWidth loading={busy} disabled={code.length !== 6}>
            {enterCta}
          </Button>
          <div>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void send()}>
              {C.codeResend}
            </Button>
          </div>
        </form>
      )}
      {error && (
        <Note icon="alert-triangle" tone="critical" live="assertive">
          {error}
        </Note>
      )}
    </div>
  )
}

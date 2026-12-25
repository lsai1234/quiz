'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { getSessionId } from '@/lib/analytics/events'
import { funnel } from '@/lib/analytics/quiz'
import { EMAIL_BOX_COPY as C } from '@/lib/offer/box-copy'
import { cleanEmail, rememberEmailGiven } from '@/lib/stack-emails/client'
import { YOU_PALETTE as P } from './you-palette'

/** "Email me this box": what's switched on, sent once to the address they type. */
export function EmailBox({ productIds, quiz }: { productIds: readonly string[]; quiz: 'quiz' | 'v2' | 'consult' }) {
  const [email, setEmail] = useState('')
  const [marketing, setMarketing] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'invalid' | 'failed'>('idle')
  const inputId = useId()
  const errorId = useId()
  const error = state === 'invalid' ? C.invalid : state === 'failed' ? C.failed : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const clean = cleanEmail(email)
    if (!clean) return setState('invalid')
    setState('sending')
    try {
      const r = await fetch('/api/stack-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean, marketingOptIn: marketing, quiz, sessionId: getSessionId(), sendBox: productIds }),
      })
      if (r.status === 400) return setState('invalid')
      const body = r.ok ? ((await r.json()) as { sent?: boolean }) : null
      if (!body?.sent) return setState('failed')
      funnel.stackEmail()
      rememberEmailGiven()
      setState('sent')
    } catch {
      setState('failed')
    }
  }

  if (state === 'sent') {
    return (
      <p role="status" className="text-[14px]" style={{ color: P.ink2 }} data-email-box-sent>
        {C.sent}
      </p>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3" data-email-box>
      <label htmlFor={inputId} className="text-[13px] font-bold" style={{ color: P.ink, fontFamily: 'var(--font-display)' }}>
        {C.label}
      </label>
      <input
        id={inputId}
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => {
          setEmail(e.target.value)
          if (error) setState('idle')
        }}
        aria-invalid={state === 'invalid' || undefined}
        aria-describedby={error ? errorId : undefined}
        className="min-h-[48px] rounded-2xl px-4 text-[16px] outline-none focus-visible:ring-2"
        style={{ background: P.page, color: P.ink, border: `1px solid ${state === 'invalid' ? P.danger : P.hairline}` }}
      />
      {error && (
        <p id={errorId} role="alert" className="text-[13px]" style={{ color: P.danger }}>
          {error}
        </p>
      )}
      <p className="text-[13px] leading-snug" style={{ color: P.ink2 }}>
        {C.note}{' '}
        <Link href="/legal/privacy" target="_blank" className="underline underline-offset-2" style={{ color: P.ink2 }}>
          {C.privacyLink}
        </Link>
      </p>
      <label className="flex items-start gap-3 text-[13px] leading-snug" style={{ color: P.ink2 }}>
        <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 h-5 w-5 flex-shrink-0" style={{ accentColor: P.accentInk }} />
        <span>{C.marketing}</span>
      </label>
      <button
        type="submit"
        disabled={state === 'sending' || productIds.length === 0}
        className="min-h-[48px] rounded-2xl text-[15px] font-bold disabled:opacity-60"
        style={{ background: P.ink, color: P.card, fontFamily: 'var(--font-display)' }}
      >
        {state === 'sending' ? C.sending : C.button}
      </button>
    </form>
  )
}

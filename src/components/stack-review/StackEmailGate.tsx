'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { SAVE_STACK_COPY, STACK_EMAIL_COPY } from '@/lib/stack-emails/copy'
import { giveawayOver } from '@/lib/competition/dates'
import { cleanEmail, rememberEmailGiven } from '@/lib/stack-emails/client'
import { getSessionId } from '@/lib/analytics/events'
import { funnel } from '@/lib/analytics/quiz'
import { useQuizStore } from '@/lib/store'
import { useQuizArmState } from '@/lib/experiments/client'
import { YOU_PALETTE as P } from './you-palette'

const DISPLAY = 'var(--font-display)'

/**
 * The email test's gate (`lib/experiments/email-gate.ts`): for the visitors
 * asked, their email before their stack shows. Required: no way past without
 * one, because that's the only way to learn what asking costs. News and offers
 * are a separate box, unticked.
 *
 * On the results page's own light panel, in its palette.
 */
/** `preview`: a founders' test view. It checks the address as usual, then shows the stack without saving or counting anything. */
/**
 * From 1 January it is "Save your stack" (`SAVE_STACK_COPY`) and never blocks:
 * "Not now" shows the stack without an email. `inline` draws it as a panel on
 * the results page (in the giveaway's old place) rather than a screen of its own.
 */
export function StackEmailGate({ onDone, preview = false, save = giveawayOver(), inline = false }: { onDone: () => void; preview?: boolean; save?: boolean; inline?: boolean }) {
  const C = save ? SAVE_STACK_COPY : STACK_EMAIL_COPY
  const [saved, setSaved] = useState(false)
  const [email, setEmail] = useState('')
  const [marketing, setMarketing] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'invalid' | 'failed'>('idle')
  const inputId = useId()
  const errorId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const consult = useQuizStore((s) => s.consultExclusions !== null)
  const { arm } = useQuizArmState()

  // The gate is a new screen: focus starts on its heading. Not as a panel.
  useEffect(() => {
    if (!inline) heading.current?.focus()
  }, [inline])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const clean = cleanEmail(email)
    if (!clean) {
      setState('invalid')
      return
    }
    if (preview) return onDone()
    setState('sending')
    try {
      const r = await fetch('/api/stack-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: clean,
          marketingOptIn: marketing,
          quiz: consult ? 'consult' : arm === 'v2' ? 'v2' : 'quiz',
          sessionId: getSessionId(),
        }),
      })
      if (r.status === 400) {
        setState('invalid')
        return
      }
      if (!r.ok) throw new Error(String(r.status))
      funnel.stackEmail()
      rememberEmailGiven()
      if (inline) setSaved(true)
      onDone()
    } catch {
      setState('failed')
    }
  }

  const error = state === 'invalid' ? C.invalid : state === 'failed' ? C.failed : null

  if (inline && saved) {
    return (
      <p role="status" className="mt-6 rounded-2xl px-4 py-3 text-[14px]" style={{ background: P.card, color: P.ink2, border: `1px solid ${P.hairline}` }} data-save-stack-done>
        {SAVE_STACK_COPY.saved}
      </p>
    )
  }

  return (
    <div className={inline ? 'mt-6' : 'mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-5 py-10'} data-stack-email-gate={inline ? undefined : true} data-save-stack={save ? true : undefined}>
      <div className="rounded-[28px] p-6" style={{ background: P.card, boxShadow: '0 24px 48px -30px rgba(10,15,20,0.45)', border: `1px solid ${P.hairline}` }}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: P.accentInk, fontFamily: DISPLAY }}>
          {C.eyebrow}
        </p>
        {inline ? (
          <h2 className="mt-2 text-[22px] font-black leading-tight tracking-tight" style={{ color: P.ink, fontFamily: DISPLAY }}>
            {C.heading}
          </h2>
        ) : (
          <h1 ref={heading} tabIndex={-1} className="mt-2 text-[28px] font-black leading-tight tracking-tight outline-none" style={{ color: P.ink, fontFamily: DISPLAY }}>
            {C.heading}
          </h1>
        )}
        <p className="mt-2 text-[15px] leading-relaxed" style={{ color: P.ink2 }}>
          {C.intro}
        </p>
        <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-3">
          <label htmlFor={inputId} className="text-[13px] font-bold" style={{ color: P.ink, fontFamily: DISPLAY }}>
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
              if (state === 'invalid' || state === 'failed') setState('idle')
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
          <label className="flex items-start gap-3 text-[13px] leading-snug" style={{ color: P.ink2 }}>
            <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} className="mt-0.5 h-5 w-5 flex-shrink-0" style={{ accentColor: P.accentInk }} />
            <span>{C.marketing}</span>
          </label>
          <button
            type="submit"
            disabled={state === 'sending'}
            data-stack-email-submit
            className="mt-1 min-h-[52px] rounded-[20px] text-[16px] font-bold transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              background: `linear-gradient(180deg, ${P.accentBright}, ${P.accent} 52%, ${P.accentDeep})`,
              color: P.ink,
              fontFamily: DISPLAY,
              boxShadow: '0 16px 32px -14px rgba(0,180,220,0.95), inset 0 1px 0 rgba(255,255,255,0.55)',
            }}
          >
            {state === 'sending' ? C.sending : C.button}
          </button>
          {save && !inline && (
            <button
              type="button"
              onClick={onDone}
              data-save-stack-skip
              className="min-h-[44px] rounded-[16px] text-[15px] font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2"
              style={{ color: P.ink2 }}
            >
              {SAVE_STACK_COPY.skip}
            </button>
          )}
          <p className="text-[12px] leading-snug" style={{ color: P.ink3 }}>
            {C.privacy}{' '}
            <Link href="/legal/privacy" className="underline underline-offset-2" style={{ color: P.ink2 }}>
              {C.privacyLink}
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}

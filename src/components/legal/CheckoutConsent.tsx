'use client'

import type { Ref } from 'react'
import { CHECKOUT_BILLING_POINTS, CHECKOUT_DISCLAIMER_POINTS, CHECKOUT_IN_SHORT } from '@/lib/legal/content'

const ACCENT = '#00D4FF'

/**
 * The health disclaimer and consent tick-box shown at checkout.
 *
 * Both live in one component on purpose. The disclaimer has to be read to mean
 * anything, and a checkbox sitting directly under it — rather than a link to
 * terms three taps away — is the difference between informed consent and a
 * formality. The points are rendered from `CHECKOUT_DISCLAIMER_POINTS`, so this
 * can never drift from what the disclaimer page and the emails say.
 */
export function CheckoutConsent({
  accepted,
  onChange,
  error,
  boxRef,
}: {
  accepted: boolean
  onChange: (accepted: boolean) => void
  error?: string | null
  /** Lets the checkout gate scroll to and focus the box when an unticked one
   *  is what stopped a sign-in. See `AccountGate.requireConsent`. */
  boxRef?: Ref<HTMLInputElement>
}) {
  const Points = ({ label, points }: { label: string; points: string[] }) => (
    <div
      className="rounded-2xl p-4 mb-3"
      style={{ background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}
    >
      <p
        className="text-[10px] font-bold tracking-widest uppercase mb-2"
        style={{ color: ACCENT, fontFamily: 'var(--font-display)' }}
      >
        {label}
      </p>
      <ul className="space-y-2">
        {points.map((point, i) => (
          <li key={i} className="text-[11px] leading-relaxed text-[var(--color-text-2)] flex gap-2">
            <span aria-hidden="true" style={{ color: ACCENT }}>
              •
            </span>
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <div className="mt-5">
      {/* A few plain lines first; the full wording stays right underneath. */}
      <section className="mb-4" data-terms-in-short>
        <h3 className="font-bold mb-2" style={{ color: 'var(--ink-1)', fontSize: 'var(--text-body)' }}>
          In short
        </h3>
        <ul className="space-y-2">
          {CHECKOUT_IN_SHORT.map((line) => (
            <li key={line} className="flex gap-2" style={{ color: 'var(--ink-1)', fontSize: 'var(--text-body-sm)', lineHeight: 'var(--leading-body)' }}>
              <span aria-hidden="true" style={{ color: ACCENT }}>
                •
              </span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
      {/* Billing first: how the flat monthly works, and the balance that can be
          left if they cancel early. Disclosed before payment, not only in the
          terms — see CHECKOUT_BILLING_POINTS. */}
      <Points label="How your billing works" points={CHECKOUT_BILLING_POINTS} />
      <Points label="Before you subscribe" points={CHECKOUT_DISCLAIMER_POINTS} />

      <label className="flex gap-3 items-start cursor-pointer px-1">
        <input
          ref={boxRef}
          type="checkbox"
          checked={accepted}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 flex-shrink-0"
          style={{ accentColor: ACCENT }}
          aria-describedby={error ? 'consent-error' : undefined}
        />
        <span className="text-[11px] leading-relaxed text-[var(--color-text-2)]">
          I’ve read and agree to the{' '}
          <a href="/legal/terms" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: ACCENT }}>
            subscription terms
          </a>{' '}
          — including that prices can change with notice, and what happens if a product becomes
          unavailable — and the{' '}
          <a href="/legal/disclaimer" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: ACCENT }}>
            health and allergen information
          </a>
          .
        </span>
      </label>

      {/* Deliberately outside the label, and not a second tick. Article 13 wants
          the privacy notice available at the point of collection; it is not
          something a member agrees to, and putting it inside the consent
          sentence would bundle a notice with an agreement. */}
      <p className="text-[10.5px] leading-relaxed text-[var(--color-text-3)] mt-3 px-1">
        How we handle your information — including your health answers, and how to get a copy or
        have it deleted — is in our{' '}
        <a href="/legal/privacy" target="_blank" rel="noopener noreferrer" className="underline" style={{ color: ACCENT }}>
          privacy notice
        </a>
        .
      </p>

      {error && (
        <p id="consent-error" role="alert" className="text-xs font-semibold mt-2 px-1" style={{ color: '#ff6b6b' }}>
          {error}
        </p>
      )}
    </div>
  )
}

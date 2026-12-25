'use client'

import Link from 'next/link'
import { Button, buttonSurface } from '@/components/system'
import { LEGAL_ENTITY } from '@/lib/legal/content'
import { bestPlanSavingPct, usePricingConfig } from '@/hooks/usePricingConfig'
import { PageHead, RowLink, strong } from './home/ui'

/**
 * The hub, for somebody who is signed in and has no plan.
 *
 * Before this, `SubscriptionDashboard` returned `null` for a member with no
 * subscription, so the account they had just created rendered as a header and
 * an empty page. What kept anyone from noticing is that nobody ever got here:
 * `/api/hub/subscription` fabricated a demo plan for any account without one and
 * saved it — so a person who had never bought anything was shown products,
 * prices and delivery dates that were not theirs. That seeding is now confined
 * to deployments that cannot take real money (see `seedsDemoSubscription`), and
 * this is what a real account with no plan actually sees.
 *
 * ── What it is for ───────────────────────────────────────────────────────────
 * Three different people land here and they need different things:
 *
 *  1. **Someone who signed up but never subscribed** — most of them. They want
 *     the way in, so the quiz is the one loud thing on the screen.
 *  2. **Someone who only ever bought one-off from the shop.** A plan is not the
 *     only way to be a customer, so the shop is offered as a real alternative
 *     rather than a consolation link in the footer.
 *  3. **Someone who IS subscribed, under a different email.** This is the person
 *     an empty state normally fails: they know they pay us every month, and a
 *     cheerful "start your first stack" reads as us having lost their money.
 *     The address they are signed in as is printed, plainly, with what to do
 *     about it — because a plan lives with the address that paid for it, and
 *     nothing else on this screen explains why theirs looks missing.
 *
 * It deliberately does not sell hard. Someone whose plan seems to have vanished
 * is mid-problem, and the fix for them is three paragraphs down a page of
 * marketing if the marketing comes first.
 */
export function NoSubscription({
  name,
  email,
  onSignOut,
}: {
  /** The account's name, for the greeting. */
  name?: string | null
  /** The signed-in address. Null for a provider that never gave us one. */
  email?: string | null
  /** Offered as "use a different email" — the fix for the third case above. */
  onSignOut?: () => void
}) {
  /**
   * Same rule the dashboard uses: the half of an email address before the `@`
   * is a login, not a name, and greeting a member as "Hi lewissiara" is the
   * cheapest thing a paid product can do.
   */
  const firstName = (name ?? '').trim().split(/\s+/)[0]
  const greeting = firstName && !firstName.includes('@') ? `Hi ${firstName}` : 'Welcome'

  // The deepest plan saving as the Founders Hub has it set. This used to read the
  // flat default (15%) while the biggest bundle saved 20%.
  const savePct = bestPlanSavingPct(usePricingConfig())
  // The legal-entity settings use `[bracketed]` placeholders for "not filled in
  // yet". One of those is not an address to send anybody to.
  const support = LEGAL_ENTITY.contactEmail.startsWith('[') ? null : LEGAL_ENTITY.contactEmail

  const go = buttonSurface('primary', 'lg')
  return (
    <div className="hub-page">
      <PageHead
        title={greeting}
        sub={`You’re signed in. There’s just no plan on this account yet, so there’s nothing to show.${savePct > 0 ? ` A plan built from the quiz saves up to ${savePct}% on the same products, and you can swap, skip or pause any month.` : ''}`}
      />
      <div>
        <Link href="/quiz" className={go.className} style={go.style}>
          Build your stack
        </Link>
      </div>

      {/* A plan is not the only way to be a customer. */}
      <ul className="hub-list">
        <li>
          <RowLink href="/shop" icon="box" title="Rather pick your own?" line="Buy from the shop once, or get your basket every month" data="shop" />
        </li>
      </ul>

      {/* The person this screen most easily fails. Last, because it is the
          smallest group — but said plainly, because for them nothing else here
          makes sense. */}
      <section>
        <p style={{ ...strong, marginBottom: 'var(--space-2)' }}>Already subscribed?</p>
        <p className="text-sm text-[var(--ink-2)] leading-relaxed">
          A plan lives with the email address that paid for it. This hub is showing
          {email ? (
            <>
              {' '}
              {/* A long address must wrap inside the card rather than push it
                  wider than the phone. */}
              <strong className="text-[var(--ink-1)] break-all">{email}</strong>
            </>
          ) : (
            ' the account you signed in with'
          )}
          , so if you subscribed with a different address, sign in with that one instead and your
          stack will be there.
        </p>
        {onSignOut && (
          <Button variant="secondary" size="sm" onClick={onSignOut} className="mt-3.5">
            Use a different email
          </Button>
        )}
        {support && (
          <p className="text-[11px] text-[var(--ink-3)] mt-3 leading-relaxed">
            Still can’t find it?{' '}
            <a href={`mailto:${support}`} className="underline text-[var(--ink-2)]">
              {support}
            </a>{' '}
            — tell us the address you paid with and we’ll sort it.
          </p>
        )}
      </section>
    </div>
  )
}

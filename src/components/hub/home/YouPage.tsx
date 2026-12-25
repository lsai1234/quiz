'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Button, Disclosure, Input, Note } from '@/components/system'
import { HUB_COPY as C } from '@/lib/hub/copy'
import type { HubHome } from '@/lib/hub/home-types'
import { useHubStore } from '@/lib/hub-store'
import { formatGBP } from '@/lib/stack-blueprint/pricing'
import { ChoosePassword } from '@/components/auth/ChoosePassword'
import { FeedbackLink } from '../feedback/FeedbackPage'
import { HubLoadProblem } from '../HubLoadProblem'
import { HubScreen } from '../HubScreen'
import { YourData } from '../YourData'
import { LinkOrder } from './AccountBits'
import { JoinOfferCard, MembershipCard } from './MembershipCard'
import { Reminders } from './Reminders'
import { meta, PageHead, RowLink, SectionHead, strong } from './ui'
import { forgetHubHome, useHubHome } from './useHubHome'

/**
 * /myhub/you: their details, membership, billing and data. The right to a copy
 * of their data, and to have it deleted, doesn't wait for anything to load.
 */
export function YouPage() {
  return <HubScreen nav="you">{(session) => <You session={session} />}</HubScreen>
}

function You({ session }: { session: { name: string; email: string } }) {
  const { home, failed, load } = useHubHome(session.email)
  const logout = useHubStore((s) => s.logout)
  const plan = home?.plan && home.plan.status !== 'cancelled' ? home.plan : null
  return (
    <div className="hub-page" data-you-page>
      <PageHead title={C.youTitle} />
      {failed && !home && <HubLoadProblem what="hub" onRetry={load} />}

      <section aria-label={C.detailsTitle}>
        <FirstName initial={session.name} />
        {session.email && (
          <p style={{ ...meta, marginTop: 'var(--space-3)', overflowWrap: 'anywhere' }}>{C.signedInAs(session.email)}</p>
        )}
      </section>
      <ChoosePassword />
      {home?.confirmEmail && <LinkOrder own={home.confirmEmail} onLinked={() => void load()} />}

      {home && (
        <section data-membership-section>
          <SectionHead title={C.membershipTitle} />
          <Pass access={home.access} />
          {home.membership && <MembershipCard membership={home.membership} onChange={() => void load()} />}
          {home.joinOffer && <JoinOfferCard monthly={home.joinOffer.monthly} />}
          {plan && (
            <ul className="hub-list" style={{ marginTop: 'var(--space-3)' }} data-billing-row>
              <li>
                <RowLink href="/myhub/stack?billing=1" title={C.billingTitle} line={C.billingLine(formatGBP(plan.monthly))} />
              </li>
            </ul>
          )}
        </section>
      )}

      <Reminders />

      <section style={{ display: 'grid', gap: 'var(--space-3)' }}>
        <Disclosure summary={C.linkTitle}>
          <div style={{ paddingTop: 'var(--space-3)' }}>
            <LinkOrder onLinked={() => void load()} />
          </div>
        </Disclosure>
        <Disclosure summary={C.dataTitle}>
          <div style={{ paddingTop: 'var(--space-3)' }}>
            <YourData />
          </div>
        </Disclosure>
      </section>

      <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
        <FeedbackLink />
        <Button
          variant="ghost"
          size="sm"
          icon="log-out"
          onClick={() => {
            forgetHubHome()
            logout()
          }}
          data-sign-out
        >
          {C.signOut}
        </Button>
      </div>
      <p style={meta}>
        <Link href="/legal/privacy" style={{ textDecoration: 'underline' }}>
          {C.privacyLink}
        </Link>
      </p>
    </div>
  )
}

/** How long the hub is open, in one line. */
function Pass({ access: a }: { access: HubHome['access'] }) {
  const text = a.founder
    ? [C.memberFounder, C.founderKeeps]
    : a.state === 'subscriber'
      ? a.plan === 'active'
        ? [C.memberMonthly, C.monthlyKeeps]
        : a.plan === 'paused'
          ? [C.memberPaused, C.monthlyKeeps]
          : [C.memberHub, C.membershipKeeps]
      : a.state === 'member' && a.daysLeft != null
        ? [C.memberFor(a.daysLeft), C.anyOrderAdds]
        : a.state === 'ended'
          ? [C.endedTitle, C.endedBody]
          : [C.noneTitle, C.noneBody]
  return (
    <div data-hub-pass={a.state} style={{ marginBottom: 'var(--space-4)' }}>
      <p style={strong}>{text[0]}</p>
      <p style={{ ...meta, marginTop: 'var(--space-1)' }}>{text[1]}</p>
    </div>
  )
}

/** What we call them. Never guessed, so it can be empty. */
function FirstName({ initial }: { initial: string }) {
  const hydrate = useHubStore((s) => s.hydrate)
  const [name, setName] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<'saved' | 'failed' | null>(null)
  const changed = name.trim() !== saved && name.trim().length > 0

  async function save() {
    setBusy(true)
    setNote(null)
    const res = await fetch('/api/hub/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => null)
    setBusy(false)
    if (!res?.ok) return setNote('failed')
    setSaved(name.trim())
    setNote('saved')
    forgetHubHome()
    void hydrate()
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (changed) void save()
      }}
      data-first-name
    >
      <div className="flex items-end" style={{ gap: 'var(--space-2)' }}>
        <div className="min-w-0" style={{ flex: 1 }}>
          <Input label={C.firstName} autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" variant="secondary" disabled={!changed} loading={busy}>
          {C.save}
        </Button>
      </div>
      {note && (
        <div style={{ marginTop: 'var(--space-2)' }}>
          <Note tone={note === 'saved' ? 'positive' : 'critical'} live="polite">
            {note === 'saved' ? C.nameSaved : C.nameFailed}
          </Note>
        </div>
      )}
    </form>
  )
}

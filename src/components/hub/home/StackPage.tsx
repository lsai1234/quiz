'use client'

import { useEffect } from 'react'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { useHubStore } from '@/lib/hub-store'
import { DealsCard } from '../DealsCard'
import { HubLoadProblem } from '../HubLoadProblem'
import { HubScreen } from '../HubScreen'
import { SubscriptionDashboard } from '../SubscriptionDashboard'
import { TermsRow } from '../TermsRow'
import { OrdersSection } from './AccountBits'
import { StackSection } from './StackSection'
import { PlanEnded } from './WhatYouHave'
import { PageHead } from './ui'
import { useHubHome } from './useHubHome'

/**
 * /myhub/stack, one list: the next box, their products, member prices for what's
 * running out, then past orders, billing and terms as a row each.
 */
export function StackPage() {
  return <HubScreen nav="stack">{(session) => <Stack email={session.email} />}</HubScreen>
}

function Stack({ email }: { email: string }) {
  const { home, failed, load } = useHubHome(email)
  const subscription = useHubStore((s) => s.subscription)
  const refresh = useHubStore((s) => s.refresh)
  const loadProblem = useHubStore((s) => s.loadProblem)

  // `#deals` (a link to their prices): there's nothing to scroll to until it has loaded.
  const ready = Boolean(home)
  useEffect(() => {
    if (!ready || window.location.hash !== '#deals') return
    const t = setTimeout(() => document.getElementById('deals')?.scrollIntoView({ block: 'start' }), 400)
    return () => clearTimeout(t)
  }, [ready])

  const open = home?.access.state === 'subscriber' || home?.access.state === 'member'
  const running = Boolean(subscription && subscription.status !== 'cancelled')
  const ended = !running && (subscription?.status === 'cancelled' || home?.plan?.status === 'cancelled')
  const deals = home && open && home.services.deals ? <DealsCard quiet={running} /> : null
  const orders = home ? <OrdersSection orders={home.orders} hasPlan={running} /> : null
  return (
    <div className="hub-page" data-stack-page>
      <PageHead title={C.stackTitle} />
      {failed && !home && <HubLoadProblem what="hub" onRetry={load} />}
      {ended && <PlanEnded endedAt={home?.plan?.endedAt ?? null} />}

      {/* A plan's controls don't wait for the rest. */}
      {running ? (
        <SubscriptionDashboard guide={home?.guide ?? null} deals={deals} orders={orders} terms={<TermsRow consent />} />
      ) : (
        <>
          {loadProblem === 'plan' && <HubLoadProblem what="plan" onRetry={refresh} />}
          {home?.guide && <StackSection guide={home.guide} />}
          {deals}
          {home && (
            <ul className="hub-list" data-stack-rows>
              <li>{orders}</li>
              <li>
                <TermsRow consent={false} />
              </li>
            </ul>
          )}
        </>
      )}
    </div>
  )
}

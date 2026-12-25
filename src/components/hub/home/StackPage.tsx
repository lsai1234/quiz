'use client'

import { useEffect } from 'react'
import { HUB_COPY as C } from '@/lib/hub/copy'
import { useHubStore } from '@/lib/hub-store'
import { DealsCard } from '../DealsCard'
import { HubLoadProblem } from '../HubLoadProblem'
import { HubScreen } from '../HubScreen'
import { SubscriptionDashboard } from '../SubscriptionDashboard'
import { OrdersSection } from './AccountBits'
import { StackSection } from './StackSection'
import { TipsTile } from './Tiles'
import { WhatYouHave } from './WhatYouHave'
import { PageHead } from './ui'
import { useHubHome } from './useHubHome'

/**
 * /myhub/stack: their products, the next box, orders with tracking, and
 * member prices. Someone on a plan has its controls here too.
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
  return (
    <div className="hub-page" data-stack-page>
      <PageHead title={C.stackTitle} sub={home?.guide?.stackName ?? undefined} />
      {failed && !home && <HubLoadProblem what="hub" onRetry={load} />}
      {home && <WhatYouHave plan={home.plan ?? null} />}

      {/* A plan's controls don't wait for the rest. */}
      {subscription ? (
        <section data-plan aria-label={C.planTitle}>
          <SubscriptionDashboard embedded />
        </section>
      ) : loadProblem === 'plan' ? (
        <HubLoadProblem what="plan" onRetry={refresh} />
      ) : null}

      {home && open && home.services.deals && <DealsCard quiet={Boolean(subscription)} />}
      {home?.guide && <StackSection guide={home.guide} />}
      {home && open && home.tips.length > 0 && <TipsTile tips={home.tips} />}
      {home && <OrdersSection orders={home.orders} hasPlan={Boolean(home.plan && home.plan.status !== 'cancelled')} />}
    </div>
  )
}

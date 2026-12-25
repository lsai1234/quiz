'use client'

import { useHubStore } from '@/lib/hub-store'
import { HubScreen } from './HubScreen'
import { NoSubscription } from './NoSubscription'
import { MemberHome } from './home/MemberHome'

/**
 * /myhub: Today. One hub for everyone signed in: one-off buyers, subscribers,
 * and those whose hub has closed. The plan's controls, orders and member
 * prices are on Stack; membership, their details and their data on You.
 */
export function HubPage() {
  const logout = useHubStore((s) => s.logout)
  return (
    <HubScreen nav="today">
      {(session) => (
        <MemberHome email={session.email} name={session.name ?? null} none={<NoSubscription name={session.name} email={session.email} onSignOut={logout} />} />
      )}
    </HubScreen>
  )
}

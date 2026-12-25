'use client'

import { useEffect, type ReactNode } from 'react'
import { useHubStore } from '@/lib/hub-store'
import { HubShell, type NavId } from './HubShell'
import { HubSignedOut } from './HubSignedOut'
import { HubSkeleton } from './HubSkeleton'

type Session = NonNullable<ReturnType<typeof useHubStore.getState>['session']>

/**
 * One of the hub's tabs, for someone signed in; the hub's sign-in otherwise.
 *
 * "No session yet" and "signed out" are not the same thing: a signed-in member
 * must not see the sign-in screen flash past while their session is checked.
 */
export function HubScreen({ nav, children }: { nav: NavId; children: (session: Session) => ReactNode }) {
  const session = useHubStore((s) => s.session)
  const hydrated = useHubStore((s) => s.hydrated)
  const hydrate = useHubStore((s) => s.hydrate)

  // Restore the cookie session on load (also lands the OAuth redirect back).
  useEffect(() => {
    void hydrate()
  }, [hydrate])

  if (!hydrated) {
    return (
      <HubShell>
        <HubSkeleton />
      </HubShell>
    )
  }
  // Signed out, or, when the check itself failed, a retry (`HubSignedOut`).
  if (!session) return <HubSignedOut />
  return (
    <HubShell nav={nav}>{children(session)}</HubShell>
  )
}

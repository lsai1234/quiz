'use client'

import Link from 'next/link'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { CHRGDLogo } from '@/components/brand/CHRGDLogo'
import { Button, Ground, buttonSurface } from '@/components/system'
import { Icon, type IconName } from '@/components/ui/Icon'
import { useOfferSettings } from '@/hooks/useOfferSettings'
import { useHubStore } from '@/lib/hub-store'
import { TRAINER_COPY } from '@/lib/trainer/copy'
import { trainerLive } from '@/lib/offer/settings'

/**
 * The chrome around the hub: four tabs at the thumb on a phone, the same four
 * as links in a sticky header on a wide screen. Flat, with a thin line
 * (`hub.css`). The trainer lives inside Training; an answer they haven't read
 * puts a dot on that tab.
 */
const NAV = [
  { id: 'today', href: '/myhub', label: 'Today', icon: 'calendar' },
  { id: 'training', href: '/myhub/training', label: 'Training', icon: 'dumbbell' },
  { id: 'stack', href: '/myhub/stack', label: 'Stack', icon: 'box' },
  { id: 'you', href: '/myhub/you', label: 'You', icon: 'user' },
] as const satisfies readonly { id: string; href: string; label: string; icon: IconName }[]

export type NavId = (typeof NAV)[number]['id']

function TabBar({ current, unread }: { current: NavId; unread: number }) {
  return (
    <nav aria-label="Member hub" className="hub-tabbar" data-hub-tabbar style={{ ['--tabs' as string]: NAV.length } as CSSProperties}>
      {NAV.map((t) => {
        const on = t.id === current
        return (
          <Link key={t.id} href={t.href} aria-current={on ? 'page' : undefined} className="hub-tab system-focus" data-on={on} data-hub-tab={t.id}>
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
            {t.id === 'training' && unread > 0 && <UnreadDot n={unread} />}
          </Link>
        )
      })}
    </nav>
  )
}

/** The trainer has answered and they haven't read it yet. */
function UnreadDot({ n }: { n: number }) {
  return (
    <span className="hub-unread" data-hub-unread={n}>
      <span className="sr-only">{TRAINER_COPY.unread(n)}</span>
    </span>
  )
}

/** Answers they haven't read, asked for once per page. */
function useUnread(on: boolean): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!on || typeof fetch !== 'function') return
    let live = true
    fetch('/api/hub/badge')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { trainer?: number } | null) => live && setN(d?.trainer ?? 0))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [on])
  return n
}

export function HubShell({
  children,
  onSignOut,
  nav,
}: {
  children: ReactNode
  /** Sign out from the header, where there are no tabs (the setup). With tabs, it's on You. */
  onSignOut?: () => void
  /** Which part of the hub this is, for the header's links; none while signed out. */
  nav?: NavId
}) {
  const { settings } = useOfferSettings()
  const session = useHubStore((s) => s.session)
  const unread = useUnread(Boolean(nav) && trainerLive(settings))
  return (
    // `my-hub` is the region class the focus floor in `system.css` hangs off,
    // the same safety net the Founders Hub roots carry. See `my-hub.test.ts`.
    <Ground className="my-hub hub-app">
      <header className="hub-header">
        <div
          className="max-w-2xl mx-auto flex items-center justify-between"
          style={{ padding: 'var(--space-3) var(--gutter)', gap: 'var(--space-3)' }}
        >
          <Link href="/myhub" aria-label="Your member hub">
            <CHRGDLogo markSize={20} wordClassName="text-base" />
          </Link>
          <div className="flex items-center" style={{ gap: 'var(--space-1)' }}>
            {nav && (
              <nav aria-label="Member hub" className="hub-header-nav items-center" style={{ gap: 'var(--space-1)' }}>
                {NAV.map((n) => {
                  const surface = buttonSurface(n.id === nav ? 'secondary' : 'ghost', 'sm')
                  return (
                    <Link key={n.id} href={n.href} aria-current={n.id === nav ? 'page' : undefined} className={surface.className} style={surface.style} data-hub-nav={n.id}>
                      {n.label}
                      {n.id === 'training' && unread > 0 && <UnreadDot n={unread} />}
                    </Link>
                  )
                })}
              </nav>
            )}
            {nav && session && (
              <Link href="/myhub/you" aria-label="You: your details and membership" className="hub-avatar system-focus" data-hub-avatar>
                {(session.name || session.email).charAt(0).toUpperCase()}
              </Link>
            )}
            {onSignOut && !nav && (
              <Button variant="ghost" size="sm" icon="log-out" aria-label="Sign out" onClick={onSignOut} />
            )}
          </div>
        </div>
      </header>

      <main className={`hub-main ${nav ? 'hub-main-tabbed' : ''} max-w-2xl mx-auto`}>{children}</main>

      {nav && <TabBar current={nav} unread={unread} />}
    </Ground>
  )
}

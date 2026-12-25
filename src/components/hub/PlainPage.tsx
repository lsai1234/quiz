import type { ReactNode } from 'react'
import Link from 'next/link'
import '@/app/hub.css'
import { CHRGDLogo } from '@/components/brand/CHRGDLogo'
import { Ground } from '@/components/system'

/**
 * A page in the member hub's look, outside the hub: the stack guide, the
 * check-in, buying a box again, the order confirmation and the page that sells
 * the hub. No tabs, so it works for someone with no account yet.
 */
export function PlainPage({ end, wide = false, children }: { /** At the far end of the top bar. */ end?: ReactNode; /** Two columns fit on a wide screen. */ wide?: boolean; children: ReactNode }) {
  const width = { maxWidth: wide ? '64rem' : '34rem' }
  return (
    <Ground className="my-hub hub-app">
      <header style={{ borderBottom: '1px solid var(--edge)' }}>
        <div className="mx-auto flex items-center justify-between" style={{ ...width, minHeight: 'var(--control-lg)', padding: 'var(--space-2) var(--gutter)' }}>
          <Link href="/" aria-label="getCHRGD" className="system-focus">
            <CHRGDLogo markSize={20} wordClassName="text-base" />
          </Link>
          {end}
        </div>
      </header>
      <main className="mx-auto" style={{ ...width, padding: 'var(--space-6) var(--gutter) var(--space-8)' }}>
        {children}
      </main>
    </Ground>
  )
}

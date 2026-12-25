'use client'

import type { ReactNode, Ref } from 'react'
import Link from 'next/link'
import '@/app/hub.css'
import { CHRGDLogo } from '@/components/brand/CHRGDLogo'
import { Button, Ground } from '@/components/system'
import { stack, strong } from '@/components/training/styles'
import { QUICK_COPY as C } from '@/lib/quick-quiz/copy'

/** One screen of the way in (the start page, an ad's page, the Quick quiz), in the member hub's look. */
export function Frame({ back, progress, end, children }: { back?: () => void; progress?: string; /** At the far end of the top bar, in place of the progress. */ end?: ReactNode; children: ReactNode }) {
  return (
    <Ground className="my-hub hub-app">
      <div className="mx-auto flex flex-col" style={{ maxWidth: '34rem', minHeight: 'var(--app-height, 100dvh)', padding: '0 var(--gutter)' }} data-quick-quiz>
        <header className="flex items-center" style={{ gap: 'var(--space-2)', padding: 'max(var(--space-3), env(safe-area-inset-top)) 0 var(--space-5)', minHeight: 'var(--control-lg)' }}>
          {back && (
            <span style={{ marginLeft: 'calc(var(--space-3) * -1)' }}>
              <Button variant="ghost" size="sm" icon="arrow-left" aria-label={C.back} onClick={back} data-quick-back />
            </span>
          )}
          <Link href="/" aria-label="getCHRGD" className="system-focus">
            <CHRGDLogo markSize={20} wordClassName="text-base" />
          </Link>
          {end && <span style={{ marginLeft: 'auto' }}>{end}</span>}
          {progress && (
            <span style={{ ...strong, marginLeft: 'auto', fontSize: 'var(--text-body-sm)' }} data-quick-progress>
              {progress}
            </span>
          )}
        </header>
        {children}
      </div>
    </Ground>
  )
}

export function Title({ children, innerRef }: { children: ReactNode; innerRef?: Ref<HTMLHeadingElement> }) {
  return (
    <h1 ref={innerRef} tabIndex={-1} className="hub-name" style={{ fontSize: 'var(--text-display)', outline: 'none' }}>
      {children}
    </h1>
  )
}

/** The button, in reach at the foot of the screen however long the list above it. */
export function Foot({ children }: { children: ReactNode }) {
  return (
    <div
      className="sticky z-10"
      style={{ ...stack('var(--space-2)'), bottom: 0, marginInline: 'calc(var(--gutter) * -1)', padding: 'var(--space-2) var(--gutter) max(var(--space-4), env(safe-area-inset-bottom))', background: 'var(--ground-base)' }}
    >
      {children}
    </div>
  )
}

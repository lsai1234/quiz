'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { HubShell } from '@/components/hub/HubShell'
import { HubSignedOut } from '@/components/hub/HubSignedOut'
import { HubSkeleton } from '@/components/hub/HubSkeleton'
import { welcomeLine } from '@/components/hub/home/MemberHome'
import { body, col } from '@/components/hub/home/ui'
import { Button, buttonSurface } from '@/components/system'
import { useBuildPlan } from '@/components/training/useBuildPlan'
import { Setup } from '@/components/training/Setup'
import { useHubStore } from '@/lib/hub-store'
import type { HubHome } from '@/lib/hub/home-types'
import { arrivalFrom, needsSetup, type WelcomeArrival } from '@/lib/hub/welcome'
import { WELCOME_COPY as C } from '@/lib/hub/welcome-copy'
import type { TrainingState } from '@/lib/training/state'

/**
 * The first time in the hub (`/myhub/welcome`): the line for how they came,
 * then straight into the training setup (`Setup`), which is the only thing that
 * needs doing before there's something to see. When they get up and go to bed
 * waits on Today, and the trainer is introduced on the plan.
 *
 * With nothing to set up it goes straight to the hub. "Do this later" leaves at
 * any point; Today offers it until it's done.
 */
export function HubWelcome() {
  const session = useHubStore((s) => s.session)
  const hydrated = useHubStore((s) => s.hydrated)
  const hydrate = useHubStore((s) => s.hydrate)
  const logout = useHubStore((s) => s.logout)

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
  if (!session) return <HubSignedOut />
  return (
    <HubShell onSignOut={logout}>
      <Flow />
    </HubShell>
  )
}

function Flow() {
  const [home, setHome] = useState<HubHome | null>(null)
  const [training, setTraining] = useState<TrainingState | null>(null)
  const [failed, setFailed] = useState(false)
  const [arrival, setArrival] = useState<WelcomeArrival>(null)

  const load = useCallback(async () => {
    setFailed(false)
    const from = arrivalFrom(new URLSearchParams(window.location.search).get('from'))
    setArrival(from)
    try {
      const h = (await fetch('/api/hub/home').then((r) => (r.ok ? r.json() : Promise.reject(new Error())))) as HubHome
      const t = h.services.training ? ((await fetch('/api/hub/training').then((r) => (r.ok ? r.json() : null))) as TrainingState | null) : null
      const open = h.access.state === 'subscriber' || h.access.state === 'member'
      if (!t?.draft || !needsSetup({ open, training: { allowed: t.access.allowed, hasPlan: Boolean(t.plan) } })) {
        // Nothing to set up: straight to the hub, with the arrival's own welcome.
        window.location.replace(from === 'joined' ? '/myhub?joined=1' : from ? '/myhub?welcome=1' : '/myhub')
        return
      }
      setHome(h)
      setTraining(t)
    } catch {
      setFailed(true)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const { build, saveDraft, busy, error } = useBuildPlan(() => window.location.replace('/myhub'))

  if (failed) {
    return (
      <div style={col('var(--space-4)')}>
        <p style={body}>{C.loadFailed}</p>
        <div>
          <Button variant="secondary" onClick={() => void load()}>
            {C.retry}
          </Button>
        </div>
      </div>
    )
  }
  if (!home || !training?.draft) return <HubSkeleton />
  const later = buttonSurface('ghost', 'lg')
  return (
    <Setup
      draft={training.draft}
      draftRun={training.draftRun}
      health={training.readiness ? null : (training.healthCheck ?? 'questions')}
      onDraft={saveDraft}
      onBuild={(prefs, run, cleared) => void build(prefs, run, cleared)}
      busy={busy}
      error={error}
      intro={
        arrival && (
          <p style={{ ...body, marginBottom: 'var(--space-5)' }} data-hub-welcome>
            {welcomeLine(arrival, home, 'setup')}
          </p>
        )
      }
      later={
        <Link href="/myhub" className={later.className} style={{ ...later.style, width: '100%', justifyContent: 'center' }} data-welcome-later>
          {C.later}
        </Link>
      }
    />
  )
}

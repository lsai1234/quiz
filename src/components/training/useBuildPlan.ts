'use client'

import { useCallback, useState } from 'react'
import { TRAINING_COPY as C } from '@/lib/training/copy'
import type { PrefsDraft } from '@/lib/training/prefs'
import type { TrainingAction, TrainingState } from '@/lib/training/state'
import type { RunSetup, TrainingPrefs } from '@/lib/training/types'

const post = (a: TrainingAction) => fetch('/api/hub/training', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })

/** Building a first plan from the setup, wherever it's drawn: the health record first when they've just given it, then the week. */
export function useBuildPlan(onBuilt: (s: TrainingState) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const build = async (prefs: TrainingPrefs, run: RunSetup | null, cleared: boolean) => {
    setBusy(true)
    setError(null)
    try {
      if (cleared && !(await post({ action: 'ready' })).ok) throw new Error()
      const res = await post({ action: 'build', prefs, run })
      if (!res.ok) throw new Error()
      onBuilt((await res.json()) as TrainingState)
    } catch {
      setError(C.error)
      setBusy(false)
    }
  }
  // The setup as far as they've got: saved quietly, and nothing on screen waits for it.
  const saveDraft = useCallback((prefs: PrefsDraft, run: unknown) => {
    void post({ action: 'draft', prefs, run }).catch(() => null)
  }, [])
  return { build, saveDraft, busy, error }
}

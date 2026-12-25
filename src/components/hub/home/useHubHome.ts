'use client'

import { useCallback, useEffect, useState } from 'react'
import type { HubHome } from '@/lib/hub/home-types'

/**
 * Everything the hub's tabs show, in one request (`/api/hub/home`).
 *
 * What came back last is kept while the hub is open, so going between Today,
 * Stack and You draws at once and refreshes behind. Kept per member, so one
 * person never sees another's.
 */
let kept: { email: string; home: HubHome } | null = null

export function forgetHubHome(): void {
  kept = null
}

export function useHubHome(email: string): { home: HubHome | null; failed: boolean; load: () => Promise<void> } {
  const [home, setHome] = useState<HubHome | null>(() => (kept?.email === email ? kept.home : null))
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (typeof fetch !== 'function') return
    // Opened from one of our emails while already signed in: the key in it proves the address.
    const q = new URLSearchParams(window.location.search)
    const key = q.get('key')
    if (key) {
      await fetch('/api/hub/link-order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).catch(() => null)
      for (const k of ['key', 'email', 'new']) q.delete(k)
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${q.size ? `?${q}` : ''}${window.location.hash}`)
    }
    try {
      const r = await fetch('/api/hub/home')
      if (!r.ok) throw new Error()
      const h = (await r.json()) as HubHome
      kept = { email, home: h }
      setHome(h)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [email])

  useEffect(() => {
    void load()
  }, [load])

  return { home, failed, load }
}

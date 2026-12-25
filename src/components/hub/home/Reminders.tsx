'use client'

import { useCallback, useEffect, useState } from 'react'
import { isAppleMobile, isInstalledApp, keyBytes, pushSupported } from '@/components/portal/hub-app'
import { Button, Checkbox, Note } from '@/components/system'
import { REMINDER_COPY as C } from '@/lib/push/member-copy'
import { meta, SectionHead, strong } from './ui'

/**
 * You → Reminders. One switch for each thing, all off until they turn one on;
 * turning the first on is what asks the phone's permission. On an iPhone that
 * only works from the Home Screen, so in a Safari tab this says how to get there.
 */
type Choices = { take: boolean; training: boolean; replies: boolean }
type View = { devices: string[]; choices: Choices; trainer: string | null; training: boolean; take: boolean }
type Phase = 'loading' | 'install' | 'unsupported' | 'blocked' | 'ready'

const OFF: Choices = { take: false, training: false, replies: false }

async function post(body: Record<string, unknown>) {
  const res = await fetch('/api/hub/reminders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error('refused')
  return res.json()
}

/** Registered only once someone turns a reminder on. */
async function worker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/myhub-sw.js', { scope: '/myhub' })
  return navigator.serviceWorker.ready
}

/** This phone's own subscription, without registering anything. */
async function here(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration('/myhub')
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function hashOf(endpoint: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))
  return `dev_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)}`
}

export function Reminders() {
  const [view, setView] = useState<View | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<'failed' | 'tested' | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/hub/reminders').catch(() => null)
    const next: View | null = res?.ok ? await res.json() : null
    setView(next)
    if (!pushSupported()) return setPhase(isAppleMobile() && !isInstalledApp() ? 'install' : 'unsupported')
    if (Notification.permission === 'denied') return setPhase('blocked')
    const sub = await here().catch(() => null)
    setOn(Boolean(sub && next?.devices.includes(await hashOf(sub.endpoint))))
    setPhase('ready')
  }, [])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the phone's own state, read once mounted
    void load()
  }, [load])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setNote(null)
    try {
      await fn()
    } catch {
      setNote('failed')
    }
    setBusy(false)
  }

  const choose = (k: keyof Choices, value: boolean) =>
    run(async () => {
      if (on) return setView(await post({ action: 'choose', choices: { [k]: value } }))
      // Asked for first, straight from their tap: a phone only shows the question then.
      if ((await Notification.requestPermission()) !== 'granted') {
        if (Notification.permission === 'denied') setPhase('blocked')
        return
      }
      const { publicKey } = await post({ action: 'prepare' })
      const reg = await worker()
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
      setView(await post({ action: 'on', subscription: sub.toJSON(), choices: { [k]: value } }))
      setOn(true)
    })

  const stop = () =>
    run(async () => {
      const sub = await here()
      if (sub) {
        setView(await post({ action: 'off', endpoint: sub.endpoint }))
        await sub.unsubscribe().catch(() => false)
      }
      setOn(false)
    })

  if (!view || (!view.training && !view.trainer && !view.take)) return null
  const shown = on ? view.choices : OFF
  return (
    <section data-reminders={phase}>
      <SectionHead title={C.title} />
      {phase === 'loading' && <p style={meta}>{C.loading}</p>}
      {phase === 'install' && (
        <div style={{ display: 'grid', gap: 'var(--space-2)' }}>
          <p style={strong}>{C.installTitle}</p>
          <p style={meta}>{C.installWhy}</p>
          <ol style={{ ...meta, display: 'grid', gap: 'var(--space-1)', listStyle: 'decimal', paddingLeft: 'var(--space-5)' }}>
            {C.installSteps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
      )}
      {phase === 'unsupported' && <p style={meta}>{C.unsupported}</p>}
      {phase === 'blocked' && <p style={meta}>{C.blocked}</p>}
      {phase === 'ready' && (
        <div style={{ display: 'grid', gap: 'var(--space-3)' }}>
          <p style={meta}>{C.intro}</p>
          {view.take && (
            <Checkbox label={C.take} hint={C.takeLine} checked={shown.take} disabled={busy} onChange={(e) => void choose('take', e.target.checked)} data-remind="take" />
          )}
          {view.training && (
            <Checkbox label={C.training} hint={C.trainingLine} checked={shown.training} disabled={busy} onChange={(e) => void choose('training', e.target.checked)} data-remind="training" />
          )}
          {view.trainer && (
            <Checkbox label={C.replies(view.trainer)} hint={C.repliesLine} checked={shown.replies} disabled={busy} onChange={(e) => void choose('replies', e.target.checked)} data-remind="replies" />
          )}
          {on && (
            <div className="flex flex-wrap" style={{ gap: 'var(--space-2)' }}>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await post({ action: 'test' })
                    setNote('tested')
                  })
                }
                data-remind-test
              >
                {C.test}
              </Button>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void stop()} data-remind-stop>
                {C.stop}
              </Button>
            </div>
          )}
        </div>
      )}
      <div role="status">{note && <Note tone={note === 'failed' ? 'attention' : 'neutral'}>{note === 'failed' ? C.failed : C.tested}</Note>}</div>
    </section>
  )
}

/*
 * The member hub's service worker: the reminders a member has turned on.
 *
 * Registered from You → Reminders with scope /myhub, only once a member turns
 * one on. It does nothing else: no fetch handler, no caching, so the hub is
 * never shown out of date.
 *
 * The message shape is `PushMessage` in `src/lib/push/send.ts`.
 */

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }

  // iOS shows every push or stops delivering them, so there is always a
  // notification here — never a silent update.
  const work = [
    self.registration.showNotification(data.title || 'getCHRGD', {
      body: data.body || '',
      tag: data.tag,
      icon: '/founderhub-icon-192.png',
      data: { url: data.url || '/myhub' },
    }),
  ]

  event.waitUntil(Promise.allSettled(work))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || '/myhub', self.location.origin)
  // Hub pages only, whatever the message said.
  if (target.origin !== self.location.origin || !target.pathname.startsWith('/myhub')) return

  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of open) {
        try {
          await client.focus()
          await client.navigate(target.href)
          return
        } catch {
          // Not ours to steer — fall through and open a fresh window.
        }
      }
      await self.clients.openWindow(target.href)
    })(),
  )
})

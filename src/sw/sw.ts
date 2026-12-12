/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { safeNotificationUrl } from '../shared/safeNotificationUrl'

declare const self: ServiceWorkerGlobalScope

// Precache app shell (manifest wstrzykiwany przez vite-plugin-pwa). Żadnych runtime cache:
// `/api/*` NIGDY nie jest cache'owane w SW — dane offline zapewnia persystencja TanStack Query.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }))

// Tryb `registerType: 'prompt'`: nowa wersja czeka, aż użytkownik kliknie „Odśwież”.
self.addEventListener('message', (event) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') void self.skipWaiting()
})

interface PushPayload {
  title: string
  body: string
  url: string
  tag?: string
}

function parsePayload(event: PushEvent): PushPayload {
  const fallback: PushPayload = { title: 'Habit Tracker', body: '', url: '/today' }
  if (!event.data) return fallback
  try {
    const data = event.data.json() as Partial<PushPayload>
    return {
      title: typeof data.title === 'string' ? data.title : fallback.title,
      body: typeof data.body === 'string' ? data.body : '',
      url: safeNotificationUrl(data.url, self.location.origin),
      tag: typeof data.tag === 'string' ? data.tag : undefined,
    }
  } catch {
    return { ...fallback, body: event.data.text() }
  }
}

self.addEventListener('push', (event) => {
  const { title, body, url, tag } = parsePayload(event)
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(
    safeNotificationUrl((event.notification.data as { url?: string } | undefined)?.url, self.location.origin),
    self.location.origin,
  ).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          await client.focus()
          if ('navigate' in client) await client.navigate(url)
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})

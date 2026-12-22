// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/// <reference lib="webworker" />
import { clientsClaim, setCacheNameDetails } from 'workbox-core'
import { precacheAndRoute } from 'workbox-precaching'
import { APPLY_UPDATE } from './messages'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] }

// The origin is shared with other projects. Workbox adds the scope to the name
// and, on activation, only removes its own outdated files from this cache.
setCacheNameDetails({ prefix: 'basse-harmonie' })
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/./] })

// The very first visit also gets the lazy chunks from the cache.
clientsClaim()

// A new version waits until every window is closed: an open one keeps its files.
// The player may ask for it sooner, but never under another window.
self.addEventListener('message', (event) => {
  if (event.data !== APPLY_UPDATE) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const source = event.source as Client | null
      const alone = windows.every(({ id, url }) => id === source?.id || !url.startsWith(self.registration.scope))
      event.ports[0]?.postMessage(alone)
      if (alone) await self.skipWaiting()
    })(),
  )
})

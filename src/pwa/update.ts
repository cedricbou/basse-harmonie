// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { APPLY_UPDATE } from './messages'
import { createStore } from './store'

/** `blocked`: ready, but another window still uses the current version. */
export type UpdateState = 'none' | 'ready' | 'blocked' | 'applying'

const state = createStore<UpdateState>('none')
export const useUpdate = state.use

const CHECK_EVERY = 60 * 60 * 1000
/** Without an answer by then (ms), give the app back. */
const APPLY_TIMEOUT = 8000

let registration: ServiceWorkerRegistration | null = null

/** Null when unsupported or forbidden: merely reading it throws in a sandboxed frame. */
function serviceWorkers(): ServiceWorkerContainer | null {
  try {
    return navigator.serviceWorker ?? null
  } catch {
    return null
  }
}

function refresh() {
  if (state.get() === 'applying') return
  // At the very first install, nothing is active yet: this is not an update.
  state.set(registration?.waiting && registration.active ? 'ready' : 'none')
}

export async function registerServiceWorker(): Promise<void> {
  const container = serviceWorkers()
  if (!container) return
  try {
    registration = await container.register('./sw.js', { scope: './', updateViaCache: 'none' })
  } catch {
    // Works online only, as any page would.
    return
  }
  const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', refresh)
  watch(registration.installing)
  registration.addEventListener('updatefound', () => watch(registration!.installing))
  refresh()

  container.addEventListener('controllerchange', () => {
    // Only ever reload when the player has just asked for it.
    if (state.get() === 'applying') window.location.reload()
  })

  // An installed app may stay open for days.
  let checkedAt = Date.now()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - checkedAt < CHECK_EVERY) return
    checkedAt = Date.now()
    registration!.update().catch(() => {})
  })
}

/** Switches to the waiting version and reloads, unless another window is open. */
export function applyUpdate(): void {
  const waiting = registration?.waiting
  if (!waiting) return refresh()
  state.set('applying')
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = ({ data: accepted }) => {
    if (!accepted) state.set('blocked')
  }
  waiting.postMessage(APPLY_UPDATE, [port2])
  setTimeout(() => {
    if (state.get() === 'applying') state.set('ready')
  }, APPLY_TIMEOUT)
}

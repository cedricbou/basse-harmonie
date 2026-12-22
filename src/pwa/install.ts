// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { createStore } from './store'

/** Chromium only, hence missing from the standard types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

const promptEvent = createStore<BeforeInstallPromptEvent | null>(null)

/** Call it at startup: the event comes once, before the settings are opened. */
export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent.set(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => promptEvent.set(null))
}

function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || 'standalone' in navigator && navigator.standalone === true
}

function isIos(): boolean {
  const { userAgent, maxTouchPoints } = navigator
  // An iPad introduces itself as a Mac.
  return /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1)
}

export type InstallOption = { kind: 'prompt'; install: () => void } | { kind: 'ios' } | null

/** How this device can install the app; null if it cannot or already has. */
export function useInstallOption(): InstallOption {
  const event = promptEvent.use()
  if (isInstalled() || window.top !== window) return null
  if (event) {
    // An event can only be used once; the browser sends another one if declined.
    const install = () => {
      promptEvent.set(null)
      void event.prompt()
    }
    return { kind: 'prompt', install }
  }
  return isIos() ? { kind: 'ios' } : null
}

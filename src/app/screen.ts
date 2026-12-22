// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** Screens reachable from the URL hash. A session or a lesson step in progress is never restored from it. */
export type Screen = 'accueil' | 'seance' | 'lecons' | 'lecon' | 'progres' | 'ecoute' | 'reglages' | 'degres' | 'chant'

const SCREENS: readonly Screen[] = [
  'accueil', 'seance', 'lecons', 'lecon', 'progres', 'ecoute', 'reglages', 'degres', 'chant',
]

export function screenFromHash(hash: string): Screen {
  return SCREENS.find((screen) => `#${screen}` === hash) ?? 'accueil'
}

/** The hash only serves the back button: failing to write it is harmless. */
export function writeHash(screen: Screen): void {
  try {
    if (screenFromHash(window.location.hash) !== screen) window.location.hash = screen
  } catch {
    // Some sandboxed frames refuse it.
  }
}

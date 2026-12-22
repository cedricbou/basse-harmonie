// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
/** What `smoke.ts` and `audio.ts` share: finding Playwright, which is not a dependency, and opening a browser. */
import { execSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { join } from 'node:path'

/** Playwright's types come with it, so they are not available here. */
export type Any = any

const HELP = `Ces scripts pilotent Chromium avec Playwright, qui n’est pas une dépendance du projet.
Il est déjà installé dans les conteneurs cloud de Claude. Ailleurs, une fois pour toutes :
  npm install --global playwright
  playwright install chromium`

/** Local copy first, then the global one. */
function findPlaywright(): Any {
  const places = [
    () => import.meta.url,
    () => join(execSync('npm root --global', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), 'x.js'),
  ]
  for (const place of places) {
    try {
      return createRequire(place())('playwright')
    } catch {
      // Not here.
    }
  }
  return null
}

/** Exits with an explanation when there is no browser to drive. */
export async function openBrowser(): Promise<Any> {
  const playwright = findPlaywright()
  if (!playwright) {
    console.error(`Playwright est introuvable.\n${HELP}`)
    process.exit(2)
  }
  // Cloud containers reach the web through a proxy, and Chromium does not read the variable.
  const server = process.env.HTTPS_PROXY
  // Ctrl-C ends the script at once; Playwright kills the browser on the way out.
  process.once('SIGINT', () => process.exit(130))
  try {
    return await playwright.chromium.launch({
      handleSIGINT: false,
      ...(server && { proxy: { server, bypass: 'localhost' } }),
    })
  } catch (error) {
    console.error(`Chromium n’a pas démarré : ${(error as Error).message}\n\n${HELP}`)
    process.exit(2)
  }
}

/** A stuck browser must not hang the terminal. */
export function giveUpAfter(seconds: number): void {
  setTimeout(() => {
    console.error(`Abandon après ${seconds} s.`)
    process.exit(1)
  }, seconds * 1000).unref()
}

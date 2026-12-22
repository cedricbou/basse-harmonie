// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }
import { licenceFiles, uncovered } from './scripts/licences.ts'

/** Fails the build if it contains code that the third-party notices do not cover. */
const checkBundledLicences = (): Plugin => ({
  name: 'check-bundled-licences',
  generateBundle(_, bundle) {
    const modules = Object.values(bundle).flatMap((output) => (output.type === 'chunk' ? output.moduleIds : []))
    const missing = new Set(modules.map(uncovered).filter((name) => name !== null))
    if (missing.size > 0) this.error(`Absents des notices de licence : ${[...missing].join(', ')}`)
  },
})

const shipLicences = (): Plugin => ({
  name: 'ship-licences',
  apply: 'build',
  generateBundle() {
    for (const [fileName, source] of Object.entries(licenceFiles())) {
      this.emitFile({ type: 'asset', fileName, source })
    }
  },
})

export default defineConfig({
  // Relative URLs: the build works from any sub-path.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Set by GitHub Actions; empty for a local build.
    __APP_COMMIT__: JSON.stringify(process.env.GITHUB_SHA ?? ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    checkBundledLicences(),
    shipLicences(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src/pwa',
      filename: 'sw.ts',
      // Registered by `src/pwa/update.ts`, which decides when an update applies.
      injectRegister: false,
      // Already matched by `globPatterns`.
      includeManifestIcons: false,
      injectManifest: {
        globPatterns: ['**/*.{html,js,css,png}'],
        rollupFormat: 'iife',
        buildPlugins: { vite: [checkBundledLicences()] },
      },
      manifest: {
        // Resolved from the origin, which other projects share.
        id: 'basse-harmonie/',
        name: 'Basse et harmonie',
        short_name: 'Harmonie',
        description: 'Entraînement quotidien aux intervalles pour basse 5 cordes.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        // `--bg`, light theme.
        theme_color: '#e4e7e5',
        background_color: '#e4e7e5',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})

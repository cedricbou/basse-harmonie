// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { watchInstallPrompt } from './pwa/install'
import { registerServiceWorker } from './pwa/update'

// Development only: `import.meta.env.DEV` drops the gallery from the build.
const Gallery = import.meta.env.DEV ? lazy(() => import('./dev/Gallery')) : null
const showGallery = Gallery !== null && window.location.hash === '#gallery'

watchInstallPrompt()
// After the page itself, so as not to slow down the first visit.
if (import.meta.env.PROD) window.addEventListener('load', () => void registerServiceWorker())

createRoot(document.getElementById('root')!).render(
  <StrictMode>{showGallery ? <Suspense><Gallery /></Suspense> : <App />}</StrictMode>,
)

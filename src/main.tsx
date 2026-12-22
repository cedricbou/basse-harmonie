import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// Development only: `import.meta.env.DEV` drops the gallery from the build.
const Gallery = import.meta.env.DEV ? lazy(() => import('./dev/Gallery')) : null
const showGallery = Gallery !== null && window.location.hash === '#gallery'

createRoot(document.getElementById('root')!).render(
  <StrictMode>{showGallery ? <Suspense><Gallery /></Suspense> : <App />}</StrictMode>,
)

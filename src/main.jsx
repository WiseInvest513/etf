import "./wise-popup-bootstrap.js";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import './index.css'
import SiteApp from './SiteApp.jsx'
import { normalizePagePath } from './navigation/page-navigation.js'
import { wiseArrival } from './navigation/wise-arrival.js'
import { EARNINGS_SEO } from './seo/seo-content.js'

// Read an explicit handoff before legacy routing or tool normalization.
wiseArrival.start()

// The tracker stays mounted across public route changes. Skip account and authorization URLs.
function publicAnalytics(event) {
  const { pathname, searchParams } = new URL(event.url)
  if (/^\/(?:admin|login|account|oauth|api)(?:\/|$)/i.test(pathname)) return null
  if (searchParams.has('access_token') || (searchParams.has('code') && searchParams.has('state'))) return null
  return event
}

function mount(InitialStocksPage) {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <SiteApp initialStocksPage={InitialStocksPage} />
      <Analytics beforeSend={publicAnalytics} />
    </StrictMode>,
  )
}

if (normalizePagePath(window.location.pathname) === EARNINGS_SEO.path) {
  // Keep the prerendered calendar summary visible until the interactive page is ready.
  import('./stocks/StocksPage.jsx').then(
    ({ default: StocksPage }) => mount(StocksPage),
    () => mount(),
  )
} else {
  mount()
}

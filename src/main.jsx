import "./wise-popup-bootstrap.js";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import SiteApp from './SiteApp.jsx'
import { normalizePagePath } from './navigation/page-navigation.js'
import { EARNINGS_SEO } from './seo/seo-content.js'

function mount(InitialStocksPage) {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <SiteApp initialStocksPage={InitialStocksPage} />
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

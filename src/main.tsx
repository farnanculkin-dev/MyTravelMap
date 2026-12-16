import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import PlatformAdmin, { isPlatformAdminLocation } from './components/PlatformAdmin'
import './styles.css'
import './trip-content.css'
import './trip-edit.css'
import './v2b-media.css'
import './ux-audit.css'
import './world-map.css'
import './connections-sharing.css'
import { checkSupabaseConnectivity } from './lib/supabaseConnectivity'

if (import.meta.env.DEV) {
  void checkSupabaseConnectivity()
}

const adminLocation = isPlatformAdminLocation(window.location)
// Only the canonical consumer origin and the established protected review origin.
const consumerOrigins = new Set(['https://journekin.com', 'https://my-travel-map-git-develop-farnanculkin-devs-projects.vercel.app'])
if (!adminLocation && consumerOrigins.has(window.location.origin) && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
    // Installation support is optional; the ordinary online application still works.
  })
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {adminLocation ? <PlatformAdmin /> : <App />}
  </React.StrictMode>
)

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

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isPlatformAdminLocation(window.location) ? <PlatformAdmin /> : <App />}
  </React.StrictMode>
)

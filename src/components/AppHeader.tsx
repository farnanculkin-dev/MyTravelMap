import React from 'react'

type AppHeaderProps = {
  email?: string
  active: 'home' | 'map' | 'trips' | 'passport' | 'settings'
  onHome: () => void
  onMap: () => void
  onTrips: () => void
  onPassport: () => void
  onSettings: () => void
  onSignOut: () => void
}

export default function AppHeader({ email, active, onHome, onMap, onTrips, onPassport, onSettings, onSignOut }: AppHeaderProps) {
  const navButton = (key: AppHeaderProps['active'], label: string, onClick: () => void) => (
    <button
      type="button"
      className={`app-nav-link${active === key ? ' active' : ''}`}
      aria-current={active === key ? 'page' : undefined}
      onClick={onClick}
    >
      {label}
    </button>
  )

  return <header className="app-header">
    <div className="app-header-inner">
      <button type="button" className="app-brand" onClick={onHome} aria-label="Journekin home">
        <img src="/journekin-icon.svg" alt="" width="32" height="32" style={{ borderRadius: 8 }} /><span>JOURNEKIN</span>
      </button>
      <nav className="app-primary-nav" aria-label="Journekin navigation">
        {navButton('home', 'Home', onHome)}
        {navButton('map', 'My Map', onMap)}
        {navButton('trips', 'My Trips', onTrips)}
        {navButton('passport', 'My Passport', onPassport)}
        {navButton('settings', 'Settings', onSettings)}
      </nav>
      <div className="app-account">
        <span className="app-account-email">{email || 'Journekin member'}</span>
        <button className="sign-out-btn" type="button" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  </header>
}


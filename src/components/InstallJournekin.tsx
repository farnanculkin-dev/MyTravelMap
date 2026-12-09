import React, { useEffect, useState } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let pendingPrompt: InstallPrompt | null = null
const subscribers = new Set<() => void>()
function notify() { for (const listener of subscribers) listener() }
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); pendingPrompt = event as InstallPrompt; notify() })
window.addEventListener('appinstalled', () => { pendingPrompt = null; notify() })

export default function InstallJournekin() {
  const [available, setAvailable] = useState(Boolean(pendingPrompt))
  const [showHelp, setShowHelp] = useState(false)
  const [installed, setInstalled] = useState(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  useEffect(() => {
    const listener = () => { setAvailable(Boolean(pendingPrompt)); setInstalled(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)) }
    subscribers.add(listener)
    listener()
    return () => { subscribers.delete(listener) }
  }, [])
  if (installed) return null
  async function install() {
    if (!pendingPrompt) { setShowHelp(true); return }
    const prompt = pendingPrompt
    pendingPrompt = null
    notify()
    try { await prompt.prompt(); const choice = await prompt.userChoice; if (choice.outcome === 'accepted') setInstalled(true); else setShowHelp(true) }
    catch { setShowHelp(true) }
  }
  return <section className="journekin-install">
    <button className="secondary-btn" type="button" onClick={() => void install()}>{available ? 'Install Journekin' : 'Add Journekin to your home screen'}</button>
    {showHelp && <div className="trip-form-help"><p>Android: open Journekin in Chrome, tap the three-dot menu, then Add to Home screen or Install app.</p><p>iPhone: open Journekin in Safari, tap Share, then Add to Home Screen.</p><p>Open the icon to return to your private travel atlas. Internet access is needed to load your cloud memories.</p></div>}
  </section>
}

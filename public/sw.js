/* Network-only navigation with a generic, data-free offline message.
 * Never cache the app shell, sessions, API responses, photos or signed URLs.
 * The application remains online-first, including after installation.
 */
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || url.pathname !== '/' ||
      url.search || self.location.hostname === 'admin.journekin.com') return
  event.respondWith(fetch(request, { cache: 'no-store' }).catch(() =>
    new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Journekin — Offline</title><body style="font:1rem system-ui;max-width:32rem;margin:10vh auto;padding:1.5rem;color:#19433e"><h1>Journekin</h1><h2>You are offline</h2><p>Connect to the internet to open your private travel atlas. Your saved journeys remain in your account.</p><p><a href="/">Try again</a></p></body></html>', {
      status: 503,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  ))
})

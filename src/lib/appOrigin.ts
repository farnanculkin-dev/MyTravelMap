export const PRODUCTION_ORIGIN = 'https://journekin.com'
export const ADMIN_ORIGIN = 'https://admin.journekin.com'
export const DEVELOP_REVIEW_ORIGIN = 'https://my-travel-map-git-develop-farnanculkin-devs-projects.vercel.app'
const LEGACY_ORIGIN = 'https://journekin.vercel.app'

function localOrigin(origin: string) {
  try {
    const url = new URL(origin)
    return url.origin === origin && ['http:', 'https:'].includes(url.protocol)
      && ['localhost', '127.0.0.1'].includes(url.hostname)
  } catch { return false }
}

export function consumerRedirectOrigin(origin: string): string {
  if (origin === PRODUCTION_ORIGIN || origin === LEGACY_ORIGIN || origin === DEVELOP_REVIEW_ORIGIN || localOrigin(origin)) return origin
  if (origin === 'https://www.journekin.com') return PRODUCTION_ORIGIN
  // Other protected Vercel previews use the stable review origin, never an arbitrary callback.
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)) return DEVELOP_REVIEW_ORIGIN
  return PRODUCTION_ORIGIN
}

export function adminRedirectUrl(origin: string): string {
  if (origin === ADMIN_ORIGIN) return ADMIN_ORIGIN + '/'
  if (origin === DEVELOP_REVIEW_ORIGIN || localOrigin(origin)) return origin + '/?admin=1'
  return ADMIN_ORIGIN + '/'
}

export function emailRedirectOrigin(): string {
  return consumerRedirectOrigin(window.location.origin)
}

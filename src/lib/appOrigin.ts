export const PRODUCTION_ORIGIN = 'https://journekin.vercel.app'
export const DEVELOP_REVIEW_ORIGIN = 'https://my-travel-map-git-develop-farnanculkin-devs-projects.vercel.app'
export function emailRedirectOrigin(): string {
  const origin = window.location.origin
  if (origin === PRODUCTION_ORIGIN || origin === 'https://journekin.com' || origin === 'https://www.journekin.com') return origin
  if (window.location.hostname.endsWith('.vercel.app')) return DEVELOP_REVIEW_ORIGIN
  return origin
}

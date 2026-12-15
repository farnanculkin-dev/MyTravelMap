import { passportCountries } from '../data/passportCountries'

export const EXPLORER_LEVELS = [
  { minimum: 0, name: 'Ready to explore', animal: '🧭' },
  { minimum: 1, name: 'Home Explorer', animal: '🐌' },
  { minimum: 2, name: 'Curious Wanderer', animal: '🦔' },
  { minimum: 6, name: 'Trail Seeker', animal: '🦊' },
  { minimum: 11, name: 'Pathfinder', animal: '🐺' },
  { minimum: 21, name: 'Sky Voyager', animal: '🦅' },
  { minimum: 41, name: 'Ocean Nomad', animal: '🐢' },
  { minimum: 61, name: 'Global Voyager', animal: '🐋' },
  { minimum: 91, name: 'World Migrator', animal: '🦋' },
  { minimum: 121, name: 'Arctic Tern', animal: '🐦' },
  { minimum: 156, name: 'World Legend', animal: '🌍' },
]
export const PASSPORT_REGIONS = ['Europe','North America','South America','Asia','Africa','Australia & Pacific']
const numericCodes = new Map(Object.entries(passportCountries).filter(([, [numeric]]) => numeric).map(([code, [numeric]]) => [Number(numeric), code]))

export function canonicalCountry(raw: string): string | undefined {
  const id = raw.trim().toUpperCase()
  if (id.startsWith('GB-')) return ['GB-ENG','GB-SCT','GB-WLS','GB-NIR'].includes(id) ? 'GB' : undefined
  if (/^W\d{1,3}$/.test(id)) return numericCodes.get(Number(id.slice(1)))
  return Object.prototype.hasOwnProperty.call(passportCountries, id) ? id : undefined
}
export function passportStats(ids: string[]) {
  const known = new Set(ids.map(canonicalCountry).filter((id): id is string => Boolean(id)))
  const countries = [...known].filter(code => Boolean(passportCountries[code][2]))
  const others = [...known].filter(code => !passportCountries[code][2])
  const regions = PASSPORT_REGIONS.map(name => ({
    name, visited: countries.filter(code => passportCountries[code][2] === name).length,
    total: Object.values(passportCountries).filter(([, , region]) => region === name).length,
  }))
  const level = EXPLORER_LEVELS.reduce((current, entry, index) => countries.length >= entry.minimum ? index : current, 0)
  return { countries, others, regions, level, next: EXPLORER_LEVELS[level + 1], unknown: [...new Set(ids.filter(id => !canonicalCountry(id)))] }
}

export function travelBadges(stats: ReturnType<typeof passportStats>, places: number, trips: number, memories: number, photos: number) {
  const milestones = [
    { name:'First Footprint', icon:'👣', count:stats.countries.length, target:1, unit:'countries' },
    { name:'Trailblazer', icon:'🥾', count:stats.countries.length, target:10, unit:'countries' },
    { name:'Globetrotter', icon:'🌐', count:stats.countries.length, target:25, unit:'countries' },
    { name:'Half Century', icon:'🏅', count:stats.countries.length, target:50, unit:'countries' },
    { name:'Century Club', icon:'🏆', count:stats.countries.length, target:100, unit:'countries' },
    { name:'World Conqueror', icon:'🌍', count:stats.countries.length, target:195, unit:'countries' },
    { name:'Continental Explorer', icon:'🗺️', count:stats.regions.filter(r=>r.visited>0).length, target:6, unit:'regions' },
    { name:'Local Discovery', icon:'📍', count:places, target:5, unit:'places' },
    { name:'City & Place Collector', icon:'🏙️', count:places, target:25, unit:'places' },
    { name:'Journey Keeper', icon:'🧳', count:trips, target:5, unit:'trips' },
    { name:'Storyteller', icon:'📖', count:memories, target:10, unit:'memories' },
    { name:'Memory Maker', icon:'📸', count:photos, target:25, unit:'photos' },
  ]
  return milestones.map(b => ({...b, earned:b.count>=b.target}))
}

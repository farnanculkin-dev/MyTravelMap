import legacyCountries from './countries.json'
import { passportCountries } from './passportCountries'
import { canonicalCountry } from '../lib/PassportRuntime'

export type Destination = { id: string; name: string; region: string }
const legacy = legacyCountries as {id:string;name:string}[]
const legacyIds = new Set(legacy.map(c=>c.id))

// Preserve existing Europe/subdivision IDs and worldwide W+ISO-numeric IDs.
// Small states and territories without a polygon remain selectable by name.
export const destinations: Destination[] = [
  ...legacy.map(c=>({...c,region:c.id.startsWith('GB-')?'Europe':passportCountries[c.id]?.[2]||'Other destinations'})),
  ...Object.entries(passportCountries).filter(([id])=>!legacyIds.has(id)).map(([id,[numeric,name,region]])=>({
    id: id==='GB' || !numeric ? id : 'W'+numeric,
    name: id==='TW'?'Taiwan':name,
    region:region||'Other destinations',
  })),
].sort((a,b)=>a.name.localeCompare(b.name))

const byId = new Map(destinations.map(c=>[c.id,c]))
const byCountry = new Map(destinations.filter(c=>!c.id.startsWith('GB-')).map(c=>[canonicalCountry(c.id),c]))

export function destinationFor(raw:string):Destination|undefined {
  const id=raw.trim().toUpperCase()
  if(id.startsWith('GB-')) return byId.get(id)
  return byId.get(id)||byCountry.get(canonicalCountry(id))
}
export function destinationName(id:string):string {
  return destinationFor(id)?.name||id
}
export function sameDestination(a:string,b:string):boolean {
  if(a===b)return true
  const x=destinationFor(a),y=destinationFor(b)
  return Boolean(x&&y&&x.id===y.id)
}

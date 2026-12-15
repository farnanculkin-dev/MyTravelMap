import React, { useEffect, useMemo, useState } from 'react'
import { feature } from 'topojson-client'
import { destinations, destinationFor, sameDestination } from '../data/destinations'
import { canonicalCountry, passportStats } from '../lib/PassportRuntime'
import { TravelRepository } from '../lib/TravelRepository'
import { addProfileMapPlace, deleteProfileMapPlace, geocodePlace, loadPersonMapPlaces, type PersonMapPlace } from '../lib/TripContentRuntime'
import DetailedWorldMapCanvas from './DetailedWorldMapCanvas'

const MAP_COLORS = [
  { name: 'Green', value: '#4fb6a1' },
  { name: 'Blue', value: '#4f86c6' },
  { name: 'Red', value: '#d95d5d' },
  { name: 'Orange', value: '#e59a4a' },
  { name: 'Purple', value: '#8b6bb1' },
  { name: 'Yellow', value: '#e6c84f' },
  { name: 'Pink', value: '#df79a6' },
  { name: 'Turquoise', value: '#2fa7a0' },
  { name: 'Lime', value: '#8bbd45' },
  { name: 'Navy', value: '#34558b' },
]

export type WorldRegion = 'world' | 'europe' | 'northAmerica' | 'southAmerica' | 'asia' | 'africa' | 'oceania'
type CountryMeta = { id: string; name: string; feature: any; region: string }

const WORLD_TOPO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'

function normalizeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export default function WorldMapView({ profile, personId, profileName, defaultMapColor, onBack, onOpenPlace, travelRepo, cloudVisited, cloudMapColor, onSaveVisited, onSaveMapColor, region }: {
  profile: string
  personId?: string
  profileName?: string
  defaultMapColor?: string
  onBack: () => void
  onOpenPlace?: (tripId: string, placeId: string) => void
  travelRepo: TravelRepository
  cloudVisited?: string[]
  cloudMapColor?: string
  onSaveVisited?: (visitedCountryIds: string[]) => Promise<void>
  onSaveMapColor?: (color: string) => Promise<void>
  region: WorldRegion
}) {
  const [visited, setVisited] = useState<Set<string>>(new Set())
  const [mapColor, setMapColor] = useState(MAP_COLORS[0].value)
  const [features, setFeatures] = useState<any[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [placeMarkers, setPlaceMarkers] = useState<PersonMapPlace[]>([])
  const [countrySearch,setCountrySearch] = useState('')
  const [expandedCountry, setExpandedCountry] = useState<string | null>(null)
  const [quickPlaceName, setQuickPlaceName] = useState('')
  const [placeBusy, setPlaceBusy] = useState(false)
  const [markerError, setMarkerError] = useState<string | null>(null)

  useEffect(() => {
    setVisited(new Set(cloudVisited || travelRepo.getVisited(profile)))
    setMapColor(cloudMapColor || travelRepo.getMapColor(profile) || defaultMapColor || MAP_COLORS[0].value)
  }, [cloudMapColor, cloudVisited, defaultMapColor, profile, travelRepo])

  useEffect(() => {
    let cancelled = false
    setLoadError(null)
    fetch(WORLD_TOPO_URL).then((response) => {
      if (!response.ok) throw new Error('World geography could not be downloaded.')
      return response.json()
    }).then((topology) => {
      if (cancelled) return
      const decoded = feature(topology, topology.objects.countries) as any
      setFeatures((decoded.features || []).map((f:any,i:number)=>({...f,id:f.id??'extra-'+i})))
    }).catch((error) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : 'World map could not be loaded.') })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!personId) { setPlaceMarkers([]); return }
    let cancelled = false
    loadPersonMapPlaces(personId, profile).then((rows) => { if (!cancelled) setPlaceMarkers(rows) }).catch((error) => { if (!cancelled) setMarkerError(error instanceof Error ? error.message : 'Places could not be loaded.') })
    return () => { cancelled = true }
  }, [personId, profile])

  async function refreshPlaces() {
    if (!personId) return
    setPlaceMarkers(await loadPersonMapPlaces(personId, profile))
  }

  const countryMeta = useMemo<CountryMeta[]>(() => features.flatMap(item => {
    const name=String(item.properties?.name||'')
    const destination=destinationFor('W'+item.id)||destinations.find(d=>normalizeName(d.name)===normalizeName(name))
    return destination?[{...destination,feature:item}]:[]
  }),[features])
  const countryByFeatureId = useMemo(()=>new Map(countryMeta.map(entry=>[entry.feature.id,entry])),[countryMeta])
  const grouped = useMemo(()=>['Europe','North America','South America','Asia','Africa','Australia & Pacific','Other destinations'].map(name=>({
    name,countries:destinations.filter(d=>d.region===name && normalizeName(d.name).includes(normalizeName(countrySearch))).map(d=>({...d,feature:null}))
  })).filter(group=>group.countries.length),[countrySearch])
  function isVisited(country: CountryMeta) {
    return [...visited].some(id=>sameDestination(id,country.id))
  }
  function isMapVisited(country: CountryMeta) {
    return country.id==='GB' ? [...visited].some(id=>canonicalCountry(id)==='GB') : isVisited(country)
  }

  async function persistVisited(next: Set<string>) {
    setVisited(next)
    if (onSaveVisited) await onSaveVisited(Array.from(next))
    else travelRepo.setVisited(profile, Array.from(next))
  }

  async function toggleCountry(country: CountryMeta) {
    const next = new Set(visited)
    const matching=[...next].filter(id=>sameDestination(id,country.id))
    if(matching.length) matching.forEach(id=>next.delete(id)); else next.add(country.id)
    setSaveError(null)
    try { await persistVisited(next) } catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not save travel changes.') }
  }

  async function selectMapColor(color: string) {
    setMapColor(color); setSaveError(null)
    try { if (onSaveMapColor) await onSaveMapColor(color); else travelRepo.setMapColor(profile, color) }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not save map colour.') }
  }

  async function addQuickPlace(event: React.FormEvent, country: CountryMeta) {
    event.preventDefault()
    const name = quickPlaceName.trim()
    if (!name || !personId) return
    const countryId = country.id
    if (placeMarkers.some((place) => sameDestination(place.countryId||'',countryId) && normalizeName(place.name) === normalizeName(name))) { setMarkerError(`${name} is already shown for ${country.name}.`); return }
    setPlaceBusy(true); setMarkerError(null)
    try {
      const located = await geocodePlace(name, country.name)
      if (!located) throw new Error(`We could not find ${name} in ${country.name}. Try a more specific place name.`)
      await addProfileMapPlace({ profileId: profile, countryId, name, latitude: located.latitude, longitude: located.longitude })
      if (!isVisited(country)) await toggleCountry(country)
      setQuickPlaceName(''); await refreshPlaces()
    } catch (error) { setMarkerError(error instanceof Error ? error.message : 'Place could not be added.') }
    finally { setPlaceBusy(false) }
  }

  async function removeQuickPlace(place: PersonMapPlace) {
    if (place.source !== 'map' || !window.confirm(`Remove ${place.name} from this map?`)) return
    setPlaceBusy(true)
    try { await deleteProfileMapPlace(place.id); await refreshPlaces() }
    catch (error) { setMarkerError(error instanceof Error ? error.message : 'Place could not be removed.') }
    finally { setPlaceBusy(false) }
  }

  const openGroupName = region === 'northAmerica' ? 'North America' : region === 'southAmerica' ? 'South America' : region === 'oceania' ? 'Australia & Pacific' : region === 'europe' ? 'Europe' : region === 'asia' ? 'Asia' : region === 'africa' ? 'Africa' : null

  return <div className="map-view world-map-view">
    <header className="map-header">
      <button className="back-btn" onClick={onBack}>← Back</button>
      <h2>{profileName || 'Traveller'}’s Map</h2>
      <div className="map-colors" aria-label="Map colour">{MAP_COLORS.map((color) => <button key={color.value} type="button" title={color.name} aria-label={`${color.name} map colour`} aria-pressed={mapColor === color.value} className={`color-swatch${mapColor === color.value ? ' selected' : ''}`} style={{ backgroundColor: color.value }} onClick={() => selectMapColor(color.value)} />)}</div>
      <div className="visited-count">Countries visited: {passportStats([...visited]).countries.length}{passportStats([...visited]).others.length ? ` · Other destinations: ${passportStats([...visited]).others.length}` : ''}{placeMarkers.length ? ` · Places: ${placeMarkers.length}` : ''}</div>
      {(saveError || markerError || loadError) && <div className="save-error" role="alert">{saveError || markerError || loadError}</div>}
    </header>

    <div className="map-workspace world-map-workspace">
      <div className="map-container world-map-container">
        <DetailedWorldMapCanvas features={features} countryByFeatureId={countryByFeatureId} mapColor={mapColor} isVisited={isMapVisited} onToggleCountry={(country) => {if(country.id==='GB'){setCountrySearch('United Kingdom');setExpandedCountry('GB')}else void toggleCountry(country)}} placeMarkers={placeMarkers} onOpenPlace={onOpenPlace} region={region} />
      </div>

      <aside className="country-checklist world-country-checklist" aria-label="World country checklist">
        <h3>Countries & destinations</h3><input aria-label="Search countries and destinations" placeholder="Search destinations…" value={countrySearch} onChange={event=>setCountrySearch(event.target.value)} style={{width:'100%',boxSizing:'border-box',padding:8,marginBottom:8}}/>
        <p className="country-help">Tick a destination or click its name to add a place. Small states and territories are listed even where the world map has no polygon. UK nations can be recorded separately and count once in global milestones.</p>
        {grouped.map((group) => <details key={group.name} open={Boolean(countrySearch) || region === 'world' || group.name === openGroupName}>
          <summary>{group.name}</summary>
          <div className="country-list">{group.countries.map((country) => {
            const countryId = country.id
            const countryPlaces = placeMarkers.filter((place) => sameDestination(place.countryId||'',countryId))
            const expanded = expandedCountry === country.id
            return <div className={`country-entry${expanded ? ' expanded' : ''}`} key={country.id}>
              <div className="country-row">
                <input type="checkbox" checked={isVisited(country)} onChange={() => void toggleCountry(country)} style={{ accentColor: mapColor }} aria-label={`Visited ${country.name}`} />
                <button className="country-name-btn" type="button" aria-expanded={expanded} onClick={() => { setExpandedCountry(expanded ? null : country.id); setQuickPlaceName(''); setMarkerError(null) }}>{country.name}</button>
                {countryPlaces.length > 0 && <span className="country-place-count">{countryPlaces.length}</span>}
              </div>
              {expanded && <div className="country-place-editor">
                <form onSubmit={(event) => void addQuickPlace(event, country)}><input value={quickPlaceName} onChange={(event) => setQuickPlaceName(event.target.value)} placeholder={`Add a city or place in ${country.name}`} disabled={placeBusy} /><button type="submit" disabled={placeBusy || !quickPlaceName.trim()}>{placeBusy ? 'Adding…' : 'Add'}</button></form>
                {countryPlaces.length > 0 && <div className="country-place-list">{countryPlaces.map((place) => <div key={`${place.source}-${place.id}`}><span>{place.name}</span>{place.source === 'map' ? <button type="button" aria-label={`Remove ${place.name}`} onClick={() => void removeQuickPlace(place)}>×</button> : <small>Trip</small>}</div>)}</div>}
              </div>}
            </div>
          })}</div>
        </details>)}
      </aside>
    </div>
  </div>
}

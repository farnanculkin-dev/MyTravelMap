import React, { useEffect, useRef } from 'react'
import type { PersonMapPlace } from '../lib/TripContentRuntime'
import type { WorldRegion } from './WorldMapView'

type CountryMeta = { id: string; name: string; feature: any; region: string }
type LeafletApi = any

type Props = {
  features: any[]
  countryByFeatureId: Map<any, CountryMeta>
  mapColor: string
  isVisited: (country: CountryMeta) => boolean
  onToggleCountry: (country: CountryMeta) => void
  placeMarkers: PersonMapPlace[]
  onOpenPlace?: (tripId: string, placeId: string) => void
  region: WorldRegion
}

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
const COUNTRY_DETAIL_ZOOM = 6

// Integer zoom levels avoid raster-tile scaling seams while keeping each shortcut comfortably framed.
const REGION_VIEWS: Record<WorldRegion, { center: [number, number]; zoom: number }> = {
  world: { center: [16, 5], zoom: 2 },
  europe: { center: [52, 15], zoom: 4 },
  northAmerica: { center: [42, -103], zoom: 3 },
  southAmerica: { center: [-18, -61], zoom: 3 },
  asia: { center: [34, 88], zoom: 3 },
  africa: { center: [3, 20], zoom: 3 },
  oceania: { center: [-25, 134], zoom: 3 },
}

// Leaflet uses planar Web Mercator; a GeoJSON edge from +180 to -180
// otherwise draws a straight line across the entire map. Unwrap each ring
// independently, align holes with its exterior and duplicate the world copies.
type Position = number[]
function unwrapRing(ring: Position[], anchor?: number): Position[] | null {
  if (ring.length < 4) return null
  const result: Position[] = []
  for (const point of ring) {
    if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null
    const reference = result.length ? result[result.length - 1][0] : (anchor ?? point[0])
    const lon = point[0] + 360 * Math.round((reference - point[0]) / 360)
    result.push([lon, point[1]])
  }
  // Reject malformed or polar-winding rings instead of drawing a world-wide closing edge.
  const first = result[0], last = result[result.length - 1]
  if (Math.abs(first[0] - last[0]) > 1e-6 || Math.abs(first[1] - last[1]) > 1e-6) return null
  return result
}
function mapSafeFeature(feature: any) {
  const geo = feature.geometry
  if (!geo || (geo.type !== 'Polygon' && geo.type !== 'MultiPolygon')) return null
  const polygons: Position[][][] = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates
  const copies: Position[][][] = []
  for (const polygon of polygons) {
    const outer = unwrapRing(polygon[0] || [])
    if (!outer) continue
    const anchor = outer.reduce((sum, p) => sum + p[0], 0) / outer.length
    const rings = [outer, ...polygon.slice(1).map(r => unwrapRing(r, anchor)).filter((r): r is Position[] => r !== null)]
    const normalized = -360 * Math.floor((anchor + 180) / 360)
    for (const delta of [-360, 0, 360]) {
      copies.push(rings.map(r => r.map(([lon, lat]) => [lon + normalized + delta, lat])))
    }
  }
  return copies.length ? { ...feature, geometry: { type: 'MultiPolygon', coordinates: copies } } : null
}

function loadLeaflet(): Promise<LeafletApi> {
  const existing = (window as any).L
  if (existing) return Promise.resolve(existing)

  if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = LEAFLET_CSS
    document.head.appendChild(link)
  }

  return new Promise((resolve, reject) => {
    const present = document.querySelector(`script[src="${LEAFLET_JS}"]`) as HTMLScriptElement | null
    if (present) {
      const finish = () => (window as any).L ? resolve((window as any).L) : reject(new Error('Detailed map library did not initialise.'))
      if ((window as any).L) finish()
      else {
        present.addEventListener('load', finish, { once: true })
        present.addEventListener('error', () => reject(new Error('Detailed map library could not be loaded.')), { once: true })
      }
      return
    }
    const script = document.createElement('script')
    script.src = LEAFLET_JS
    script.async = true
    script.onload = () => resolve((window as any).L)
    script.onerror = () => reject(new Error('Detailed map library could not be loaded.'))
    document.head.appendChild(script)
  })
}

export default function DetailedWorldMapCanvas({
  features,
  countryByFeatureId,
  mapColor,
  isVisited,
  onToggleCountry,
  placeMarkers,
  onOpenPlace,
  region,
}: Props) {
  const elementRef = useRef<HTMLDivElement | null>(null)
  const leafletRef = useRef<LeafletApi | null>(null)
  const mapRef = useRef<any>(null)
  const overlayRef = useRef<any>(null)
  const [mapError, setMapError] = React.useState<string | null>(null)
  const [mapReady, setMapReady] = React.useState(false)
  const [zoomLevel, setZoomLevel] = React.useState(REGION_VIEWS.world.zoom)

  useEffect(() => {
    let cancelled = false
    if (!elementRef.current || mapRef.current) return

    loadLeaflet().then((L) => {
      if (cancelled || !elementRef.current || mapRef.current) return
      leafletRef.current = L
      const map = L.map(elementRef.current, {
        center: REGION_VIEWS.world.center,
        zoom: REGION_VIEWS.world.zoom,
        minZoom: 2,
        maxZoom: 18,
        zoomSnap: 1,
        zoomDelta: 1,
        zoomAnimation: false,
        fadeAnimation: false,
        scrollWheelZoom: true,
        wheelDebounceTime: 35,
        wheelPxPerZoomLevel: 70,
        worldCopyJump: true,
        preferCanvas: true,
      })

      const cartoKey = String(import.meta.env.VITE_CARTO_BASEMAP_KEY || '').trim()
      if (cartoKey) {
        L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(cartoKey)}`, {
          maxZoom: 20,
          subdomains: 'abcd',
          attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
          updateWhenIdle: false,
          keepBuffer: 4,
          className: 'family-atlas-carto-tile',
        }).addTo(map)
      } else {
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
          updateWhenIdle: false,
          keepBuffer: 4,
          className: 'family-atlas-osm-tile',
        }).addTo(map)
      }

      map.getContainer().addEventListener('wheel', (event: WheelEvent) => {
        event.stopPropagation()
      }, { passive: true })

      map.on('zoomend', () => setZoomLevel(map.getZoom()))

      overlayRef.current = L.layerGroup().addTo(map)
      mapRef.current = map
      setMapReady(true)
      const preset = REGION_VIEWS[region]
      map.setView(preset.center, preset.zoom, { animate: false })
      setZoomLevel(preset.zoom)
      requestAnimationFrame(() => map.invalidateSize())
    }).catch((error) => {
      if (!cancelled) setMapError(error instanceof Error ? error.message : 'Detailed map could not be loaded.')
    })

    return () => {
      cancelled = true
      if (mapRef.current) mapRef.current.remove()
      mapRef.current = null
      overlayRef.current = null
      leafletRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const preset = REGION_VIEWS[region]
    map.setView(preset.center, preset.zoom, { animate: false })
    setZoomLevel(preset.zoom)
  }, [region])

  useEffect(() => {
    const L = leafletRef.current
    const overlay = overlayRef.current
    if (!L || !overlay) return
    overlay.clearLayers()

    const featureCollection = {
      type: 'FeatureCollection',
      features: features.filter((feature) => countryByFeatureId.has(feature.id)).map(mapSafeFeature).filter(Boolean),
    }

    const closeDetailView = zoomLevel >= COUNTRY_DETAIL_ZOOM

    if (!closeDetailView) L.geoJSON(featureCollection, {
      style: (feature: any) => {
        const meta = feature ? countryByFeatureId.get(feature.id) : undefined
        const visited = meta ? isVisited(meta) : false
        return {
          color: visited ? '#58716e' : '#829795',
          weight: visited ? 0.9 : 0.55,
          fillColor: visited ? mapColor : '#ffffff',
          fillOpacity: visited ? 0.28 : 0.01,
        }
      },
      onEachFeature: (mapFeature: any, layer: any) => {
        const meta = countryByFeatureId.get(mapFeature.id)
        if (!meta) return
        layer.bindTooltip(meta.name, { sticky: true })
        layer.on('click', () => onToggleCountry(meta))
      },
    }).addTo(overlay)

    placeMarkers.forEach((place) => {
      if (typeof place.latitude !== 'number' || typeof place.longitude !== 'number') return
      const marker = L.circleMarker([place.latitude, place.longitude], {
        radius: 6,
        color: '#ffffff',
        weight: 2,
        fillColor: '#111111',
        fillOpacity: 1,
      }).addTo(overlay)
      const label = place.tripTitle ? `${place.name} · ${place.tripTitle}` : place.name
      marker.bindTooltip(label, { direction: 'top' })
      if (place.source === 'trip' && place.tripId && onOpenPlace) {
        marker.on('click', () => onOpenPlace(place.tripId!, place.id))
      }
    })
  }, [mapReady, countryByFeatureId, features, isVisited, mapColor, onOpenPlace, onToggleCountry, placeMarkers, zoomLevel])

  return (
    <div className="detailed-world-map-shell">
      <div className="world-map-zoom-hint">Zoom from continent to country, city and street level · drag to move · use the region buttons above for a quick jump</div>
      {mapError ? <div className="save-error" role="alert">{mapError}</div> : null}
      <div ref={elementRef} className="detailed-world-map" role="application" aria-label="Detailed interactive world travel map" />
    </div>
  )
}


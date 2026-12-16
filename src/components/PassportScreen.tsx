import React, { useEffect, useState } from 'react'
import type { Profile } from '../domain'
import { passportCountries } from '../data/passportCountries'
import { canonicalCountry, EXPLORER_LEVELS, passportStats, travelBadges } from '../lib/PassportRuntime'
import { loadTrips } from '../lib/TripRuntime'
import { loadPersonMapPlaces } from '../lib/TripContentRuntime'
import { localDate } from '../lib/PhotoLocation'
import { supabase } from '../lib/supabaseClient'
import './PassportScreen.css'

type Totals = { tripCountries: string[]; places: number; trips: number; memories: number; photos: number; yearTrips: number; yearCountries: number; yearFamilyTrips: number; yearMemories: number; yearPhotos: number }

function PassportDetails({ atlasId, profile, visited, onOpenMap }: { atlasId: string; profile: Profile; visited: string[]; onOpenMap: () => void }) {
  const [totals, setTotals] = useState<Totals | null>(null)
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  const year=String(new Date().getFullYear())
  useEffect(() => {
    let cancelled = false
    setTotals(null); setError('')
    async function load() {
      if (!profile.personId) return {tripCountries:[],places:0,trips:0,memories:0,photos:0,yearTrips:0,yearCountries:0,yearFamilyTrips:0,yearMemories:0,yearPhotos:0}
      const personId = profile.personId
      const today = localDate()
      const [allTrips, mapPlaces] = await Promise.all([loadTrips(atlasId), loadPersonMapPlaces(personId, profile.id)])
      // Future planned trips do not unlock achievements.
      const trips = allTrips.filter(t => t.participantIds.includes(personId) && (!t.startDate || t.startDate <= today) && (!t.endDate || t.endDate <= today))
      const tripIds = trips.map(t=>t.id)
      const yearTrips=trips.filter(t=>(t.startDate||t.endDate||'').startsWith(year+'-'))
      const yearIds=new Set(yearTrips.map(t=>t.id))
      const placeKeys = new Set(mapPlaces.filter(p=>p.source==='map' || (p.tripId && tripIds.includes(p.tripId))).map(p => (canonicalCountry(p.countryId||'')||p.countryId||'')+'|'+p.name.trim().toLocaleLowerCase()))
      let memories=0,photos=0,yearMemories=0,yearPhotos=0
      if (tripIds.length) {
        const [placesResult,memoriesResult,photosResult] = await Promise.all([
          supabase.from('trip_places').select('name,country_id').in('trip_id',tripIds),
          supabase.from('trip_memories').select('id,person_id,trip_id').in('trip_id',tripIds),
          supabase.from('trip_media').select('id,trip_id').in('trip_id',tripIds).eq('media_kind','photo'),
        ])
        for(const result of [placesResult,memoriesResult,photosResult]) if(result.error) throw new Error(result.error.message)
        for(const p of placesResult.data||[]) placeKeys.add((canonicalCountry(p.country_id||'')||p.country_id||'')+'|'+p.name.trim().toLocaleLowerCase())
        memories=(memoriesResult.data||[]).filter(m=>!m.person_id||m.person_id===personId).length
        photos=(photosResult.data||[]).length
        yearMemories=(memoriesResult.data||[]).filter(m=>yearIds.has(m.trip_id)&&(!m.person_id||m.person_id===personId)).length
        yearPhotos=(photosResult.data||[]).filter(p=>yearIds.has(p.trip_id)).length
      }
      return {tripCountries:trips.flatMap(t=>t.countryIds),places:placeKeys.size,trips:trips.length,memories,photos,yearTrips:yearTrips.length,yearCountries:passportStats(yearTrips.flatMap(t=>t.countryIds)).countries.length,yearFamilyTrips:yearTrips.filter(t=>t.participantIds.length>1).length,yearMemories,yearPhotos}
    }
    load().then(result => {if(!cancelled)setTotals(result)}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:'Passport details could not load.')})
    return () => {cancelled=true}
  },[atlasId,profile.id,profile.personId,retry,year])
  const stats = passportStats([...visited,...(totals?.tripCountries||[])])
  const level = EXPLORER_LEVELS[stats.level]
  const badges = travelBadges(stats,totals?.places||0,totals?.trips||0,totals?.memories||0,totals?.photos||0)
  const next = stats.next
  return <>
    <section className="passport-hero" style={{borderColor:profile.mapColour||'#247e76'}}>
      <span className="passport-animal" aria-hidden="true">{level.animal}</span>
      <div><p className="passport-overline">{stats.level ? 'Explorer level '+stats.level+' of 10' : 'Your first adventure awaits'}</p><h2>{level.name}</h2><p>{profile.name} · {stats.countries.length} of 195 countries · {Math.round(stats.countries.length/195*100)}% of countries</p>
        <progress value={stats.countries.length} max={195} aria-label="Countries discovered"/>
        <p>{next ? `${next.minimum-stats.countries.length} more ${next.minimum-stats.countries.length===1?'country':'countries'} to ${next.name}` : stats.countries.length===195?'Every country discovered!':`${195-stats.countries.length} countries left to discover`}</p>
      </div>
      <button className="secondary-btn" onClick={onOpenMap}>View travel map</button>
    </section>
    {error?<p role="alert" className="auth-error">Some travel details could not load. <button className="secondary-btn" onClick={()=>setRetry(r=>r+1)}>Retry</button></p>:!totals?<p role="status">Loading trip and memory achievements…</p>:null}
    <div className="passport-stats">
      {[['Countries',stats.countries.length],['Other destinations',stats.others.length],['Places',totals?.places??'–'],['Trips',totals?.trips??'–'],['Memories',totals?.memories??'–']].map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}
    </div>
    <section className="passport-section"><h2>Continental passport</h2><div className="passport-regions">{stats.regions.map(r=><article key={r.name}><div><strong>{r.name}</strong><span>{r.visited}/{r.total}</span></div><progress max={r.total} value={r.visited} aria-label={r.name+' countries discovered'}/><small>{r.visited?'Explored':'Ready to discover'}</small></article>)}</div></section>
    <section className="passport-section"><h2>Achievements</h2><p>{totals?'Earned '+badges.filter(b=>b.earned).length+' of '+badges.length+' achievements.':'Country achievements from your map so far.'}</p><div className="passport-badges">{badges.filter(b=>totals||b.unit==='countries'||b.unit==='regions').map(b=><article className={b.earned?'earned':''} key={b.name}><span aria-hidden="true">{b.icon}</span><strong>{b.name}</strong><small>{b.earned?'Earned':`${Math.min(b.count,b.target)} / ${b.target} ${b.unit}`}</small></article>)}</div></section>
    <section className="passport-section"><h2>Country stamps</h2><div className="passport-stamps">{stats.countries.sort((a,b)=>passportCountries[a][1].localeCompare(passportCountries[b][1])).map(code=><span key={code}>{String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0)))} {passportCountries[code][1]}</span>)}</div>{!stats.countries.length&&<p>No countries recorded yet. Start with somewhere close to home.</p>}{stats.others.length>0&&<><h3>Other destination stamps</h3><div className="passport-stamps">{stats.others.map(code=><span key={code}>{passportCountries[code][1]}</span>)}</div></>}{stats.unknown.length>0&&<p>Some older destination records are preserved on your map but not counted in the 195-country milestones.</p>}<p className="trip-form-help">Country milestones use 193 UN member states plus Palestine and Vatican City. The four UK nations count once; other destinations are still celebrated separately. Achievements reflect recorded journeys, not land area.</p></section>
    {totals&&<section className="passport-section"><h2>Your {year} in Journeys</h2><p>A private summary of completed trips dated this year, not a public leaderboard. Undated trips still count towards lifetime milestones.</p><div className="passport-stats">{[['Trips',totals.yearTrips],['Countries',totals.yearCountries],['Shared trips',totals.yearFamilyTrips],['Memories',totals.yearMemories],['Trip photos',totals.yearPhotos]].map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div><p className="trip-form-help">Photos and memories belong to trips dated this year; their individual capture dates may differ.</p><h3>Optional travel challenges</h3><div className="passport-regions">{[{name:'Journey together',count:totals.yearFamilyTrips,target:3,unit:'shared trips'},{name:'Keep the story',count:totals.yearMemories,target:10,unit:'memories'},{name:'Capture the moment',count:totals.yearPhotos,target:25,unit:'trip photos'}].map(c=><article key={c.name}><strong>{c.name}</strong><p>{Math.min(c.count,c.target)} / {c.target} {c.unit}</p><progress value={Math.min(c.count,c.target)} max={c.target} aria-label={c.name}/><small>{c.count>=c.target?'Challenge complete':'At your own pace'}</small></article>)}</div><p className="trip-form-help">Local trips count too. There is no need to travel abroad to enjoy these challenges.</p></section>}
    <details className="passport-section"><summary>All explorer levels</summary><ol className="passport-levels">{EXPLORER_LEVELS.slice(1).map((l,i)=><li key={l.name} aria-current={stats.level===i+1?'step':undefined}><span>{l.animal} {l.name}</span><span>{l.minimum}+ countries</span></li>)}</ol></details>
  </>
}

export default function PassportScreen({atlasId,profiles,ownProfileId,visitedByProfile,onOpenMap}:{atlasId:string;profiles:Profile[];ownProfileId:string;visitedByProfile:Record<string,string[]>;onOpenMap:(profileId:string)=>void}) {
  const [selectedId,setSelectedId]=useState(ownProfileId)
  const profile=profiles.find(p=>p.id===selectedId)||profiles.find(p=>p.id===ownProfileId)||profiles[0]
  const family=passportStats(profiles.flatMap(p=>visitedByProfile[p.id]||[]))
  if (!profile) return <main className="settings-screen"><h1>My Passport</h1><p>No traveller profiles are available.</p></main>
  return <main className="passport-screen"><header className="passport-heading"><div><h1>My Passport</h1><p>A lifetime of journeys, one discovery at a time.</p></div><label>Traveller<select value={profile.id} onChange={e=>setSelectedId(e.target.value)}>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></header>
    <PassportDetails key={profile.id} atlasId={atlasId} profile={profile} visited={visitedByProfile[profile.id]||[]} onOpenMap={()=>onOpenMap(profile.id)}/>
    {profiles.length>1&&<section className="passport-section"><h2>Our shared world</h2><p>{family.countries.length} distinct countries recorded across the household’s maps. Every local adventure counts.</p><progress max={195} value={family.countries.length} aria-label="Household countries discovered"/></section>}
  </main>
}

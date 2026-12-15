import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { Profile, Trip } from '../domain'
import countries from '../data/countries.json'
import { createGuestPerson, loadGuestPeople, type GuestPerson } from '../lib/PersonRuntime'
import { createTrip, loadTrips, updateTrip } from '../lib/TripRuntime'
import { deleteTripCoverPhoto, uploadTripCoverPhoto } from '../lib/TripContentRuntime'
import TripContentPanel from './TripContentPanel'
import VoiceTextarea from './VoiceTextarea'
import SmartPhotoCapture from './SmartPhotoCapture'
import FamilyTimeline from './FamilyTimeline'
import GooglePhotosPickerButton from './GooglePhotosPickerButton'
import { compressImage } from '../lib/ImageStorage'
import { clearTripDraft, emptyTripDraft, readTripDraft, tripDraftKey, writeTripDraft, type TripDraft } from '../lib/TripDraftStorage'

type Country = { id: string; name: string; topoName?: string }
const countryList = countries as Country[]
const countryNames = new Map(countryList.map((country) => [country.id, country.name]))

function tripDateLabel(trip: Trip): string {
  if (trip.startDate && trip.endDate) return `${trip.startDate} – ${trip.endDate}`
  if (trip.startDate) return trip.startDate
  if (trip.endDate) return `Until ${trip.endDate}`
  return 'Date not added yet'
}


export default function TripsScreen({ atlasId, userId, profiles, onBack, initialParticipantId, ownPersonId }: {
  atlasId: string
  userId: string
  profiles: Profile[]
  onBack: () => void
  initialParticipantId?: string
  ownPersonId?: string
}) {
  const initialParams = new URLSearchParams(window.location.search)
  const initialPerson = initialParticipantId || initialParams.get('newTripPerson') || ''
  const [trips, setTrips] = useState<Trip[]>([])
  const [guestPeople, setGuestPeople] = useState<GuestPerson[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const newKey = tripDraftKey(userId, atlasId)
  const initialKey = initialParams.get('trip') && initialParams.has('edit') ? tripDraftKey(userId, atlasId, initialParams.get('trip')!) : newKey
  const [showCreate, setShowCreate] = useState(Boolean(initialPerson) || initialParams.has('newTrip'))
  const [editing, setEditing] = useState(false)
  const [selectedTripId, setSelectedTripId] = useState<string | null>(() => initialParams.get('trip'))
  const [focusPlaceId, setFocusPlaceId] = useState<string | null>(() => initialParams.get('place'))
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<TripDraft>(() => readTripDraft(initialKey) || emptyTripDraft(initialPerson))
  const draftRef = useRef(draft)
  const keyRef = useRef(initialKey)
  const [draftStatus, setDraftStatus] = useState<'saved' | 'text-only' | 'unavailable' | 'new'>(() => readTripDraft(initialKey) ? 'saved' : 'new')
  const [addingGuest, setAddingGuest] = useState(false)
  const [coverBusy, setCoverBusy] = useState(false)
  const [hasCreateDraft, setHasCreateDraft] = useState(() => Boolean(readTripDraft(newKey)))
  const { title, startDate, endDate, description, visibility, participantIds, countryIds, countryToAdd, guestName, coverData } = draft

  function setField<K extends keyof TripDraft>(field: K, value: TripDraft[K] | ((old: TripDraft[K]) => TripDraft[K])) {
    const next = { ...draftRef.current, [field]: typeof value === 'function' ? (value as (old: TripDraft[K]) => TripDraft[K])(draftRef.current[field]) : value }
    draftRef.current = next
    setDraft(next)
    const result = writeTripDraft(keyRef.current, next)
    setDraftStatus(result)
    if (keyRef.current === newKey) setHasCreateDraft(result !== 'unavailable')
  }
  const setTitle = (v: string) => setField('title', v)
  const setStartDate = (v: string) => setField('startDate', v)
  const setEndDate = (v: string) => setField('endDate', v)
  const setDescription = (v: string) => setField('description', v)
  const setVisibility = (v: TripDraft['visibility']) => setField('visibility', v)
  const setParticipantIds = (v: string[] | ((old: string[]) => string[])) => setField('participantIds', v)
  const setCountryIds = (v: string[] | ((old: string[]) => string[])) => setField('countryIds', v)
  const setCountryToAdd = (v: string) => setField('countryToAdd', v)
  const setGuestName = (v: string) => setField('guestName', v)
  function loadForm(key: string, defaults: TripDraft) {
    keyRef.current = key
    const saved = readTripDraft(key)
    const next = saved || defaults
    draftRef.current = next
    setDraft(next)
    setDraftStatus(saved ? 'saved' : 'new')
  }
  function clearForm() {
    if (!clearTripDraft(keyRef.current)) setError('The trip was saved, but this browser could not clear its local draft.')
    if (keyRef.current === newKey) setHasCreateDraft(false)
    loadForm(newKey, emptyTripDraft(initialPerson))
  }
  function discardForm() {
    if (!window.confirm('Discard this unfinished draft?')) return
    clearForm()
    setEditing(false)
    setShowCreate(false)
    window.history.replaceState({}, '', selectedTripId ? `?trip=${encodeURIComponent(selectedTripId)}` : '?timeline=1')
  }
  async function chooseCover(file?: File) {
    if (!file) return
    const key = keyRef.current
    setCoverBusy(true)
    setError(null)
    try {
      const data = await compressImage(file, 'group')
      if (keyRef.current === key) setField('coverData', data)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Cover photo could not be selected.') }
    finally { setCoverBusy(false) }
  }

  const personProfiles = useMemo(() => profiles.filter((profile) => profile.personId), [profiles])
  const atlasPersonIds = useMemo(() => personProfiles.map((profile) => profile.personId!), [personProfiles])
  const selectedTrip = trips.find((trip) => trip.id === selectedTripId) || null
  useEffect(() => {
    if (selectedTrip && initialParams.has('edit') && !editing) beginEdit(selectedTrip)
  }, [selectedTrip?.id])

  async function refreshTrips() { setLoading(true); setError(null); try { setTrips(await loadTrips(atlasId)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Trips could not be loaded.') } finally { setLoading(false) } }
  async function refreshGuestPeople() { try { setGuestPeople(await loadGuestPeople(atlasPersonIds)) } catch (reason) { setError(reason instanceof Error ? reason.message : 'People could not be loaded.') } }
  useEffect(() => { void refreshTrips() }, [atlasId])
  useEffect(() => { void refreshGuestPeople() }, [atlasId, atlasPersonIds.join('|')])

  function toggleParticipant(personId: string) { setParticipantIds((current) => current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId]) }
  async function handleAddGuest() { if (!guestName.trim() || addingGuest) return; setAddingGuest(true); setError(null); try { const person = await createGuestPerson(guestName); setGuestPeople((current) => [...current, person].sort((a, b) => a.displayName.localeCompare(b.displayName))); setParticipantIds((current) => current.includes(person.id) ? current : [...current, person.id]); setGuestName('') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Person could not be added.') } finally { setAddingGuest(false) } }
  function addCountry() { if (!countryToAdd || countryIds.includes(countryToAdd)) return; setCountryIds((current) => [...current, countryToAdd]); setCountryToAdd('') }
  function beginEdit(trip: Trip) {
    loadForm(tripDraftKey(userId, atlasId, trip.id), { ...emptyTripDraft(), title: trip.title, startDate: trip.startDate || '', endDate: trip.endDate || '', description: trip.description || '', visibility: trip.visibility, participantIds: trip.participantIds, countryIds: trip.countryIds })
    setEditing(true)
    window.history.replaceState({}, '', `?trip=${encodeURIComponent(trip.id)}&edit=1`)
  }
  function openTrip(id: string) { setSelectedTripId(id); setFocusPlaceId(null); setEditing(false); window.history.replaceState({}, '', `?trip=${encodeURIComponent(id)}`) }
  async function uploadCoverIfSelected(tripId: string) { if (coverData) await uploadTripCoverPhoto({ atlasId, tripId, dataUrl: coverData }) }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (saving || coverBusy) return
    setSaving(true); setError(null)
    try {
      const id = await createTrip({ atlasId, title, startDate: startDate || undefined, endDate: endDate || undefined, description: description || undefined, visibility, participantPersonIds: participantIds, countryIds })
      let photoError = false
      try { await uploadCoverIfSelected(id) } catch { photoError = true }
      // The trip already exists. Never create it again because an optional photo failed.
      const saved = draftRef.current
      clearForm(); setShowCreate(false); await refreshTrips(); openTrip(id)
      if (photoError) {
        const key = tripDraftKey(userId, atlasId, id)
        writeTripDraft(key, saved)
        loadForm(key, saved)
        setEditing(true)
        window.history.replaceState({}, '', `?trip=${encodeURIComponent(id)}&edit=1`)
        setError('Your trip was saved. The cover photo upload failed; retry Save changes to add it.')
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Trip could not be created.') }
    finally { setSaving(false) }
  }
  async function handleUpdate(event: React.FormEvent) {
    event.preventDefault()
    if (!selectedTrip || saving || coverBusy) return
    setSaving(true); setError(null)
    try { await updateTrip({ tripId: selectedTrip.id, title, startDate: startDate || undefined, endDate: endDate || undefined, description: description || undefined, visibility, participantPersonIds: participantIds, countryIds }); await uploadCoverIfSelected(selectedTrip.id); await refreshTrips(); setEditing(false); clearForm(); window.history.replaceState({}, '', `?trip=${encodeURIComponent(selectedTrip.id)}`) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Trip could not be updated.') }
    finally { setSaving(false) }
  }
  async function removeCover(){ if(!selectedTrip||!window.confirm('Remove this trip cover photo?'))return; setSaving(true);setError(null);try{await deleteTripCoverPhoto(selectedTrip.id);await refreshTrips()}catch(reason){setError(reason instanceof Error?reason.message:'Cover photo could not be removed.')}finally{setSaving(false)} }

  function renderTripForm(mode: 'create' | 'edit') {
    return <form className="trip-form" onSubmit={mode === 'create' ? handleCreate : handleUpdate}>
      <h2>{mode === 'create' ? 'Add a trip' : 'Edit trip'}</h2>
      <p className="trip-form-help" role="status">{draftStatus === 'saved' ? 'Draft saved on this device. You can leave and return.' : draftStatus === 'text-only' ? 'Trip details saved. The photo could not be retained after closing this page.' : draftStatus === 'unavailable' ? 'This browser could not save your draft. Keep this page open until you save the trip.' : 'Your changes are saved as a draft on this device as you type.'}</p>
      {mode==='create'&&initialPerson&&<p className="trip-form-help">Started from a personal travel map, so that traveller is already selected below.</p>}
      <label>Trip name<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. French Riviera 2026" required /></label>
      <div className="trip-form-row"><label>Start date <span>(optional)</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>End date <span>(optional)</span><input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} /></label></div>
      <fieldset className="trip-fieldset"><legend>Who went?</legend><p className="trip-form-help">You are included automatically. Add people from your Family Atlas or anyone else who travelled.</p><div className="participant-picker">{personProfiles.map((profile) => <label key={profile.id}><input type="checkbox" checked={participantIds.includes(profile.personId!)} onChange={() => toggleParticipant(profile.personId!)} />{profile.name}</label>)}{guestPeople.map((person) => <label key={person.id}><input type="checkbox" checked={participantIds.includes(person.id)} onChange={() => toggleParticipant(person.id)} />{person.displayName}</label>)}</div><div className="country-adder" aria-label="Add someone outside your Family Atlas"><input value={guestName} onChange={(event) => setGuestName(event.target.value)} placeholder="Add someone else, e.g. Grandad" aria-label="Name of another person" /><button className="secondary-btn" type="button" onClick={handleAddGuest} disabled={!guestName.trim() || addingGuest}>{addingGuest ? 'Adding…' : '+ Add person'}</button></div><p className="trip-form-help">They do not need a Family Atlas account. Once added, you can reuse them on future trips.</p></fieldset>
      <fieldset className="trip-fieldset"><legend>Countries</legend><div className="country-adder"><select value={countryToAdd} onChange={(event) => setCountryToAdd(event.target.value)}><option value="">Choose a country</option>{countryList.filter((country) => !countryIds.includes(country.id)).map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}</select><button className="secondary-btn" type="button" onClick={addCountry} disabled={!countryToAdd}>Add</button></div>{countryIds.length > 0 && <div className="trip-tags">{countryIds.map((id) => <button type="button" key={id} onClick={() => setCountryIds((current) => current.filter((item) => item !== id))}>{countryNames.get(id) || id} ×</button>)}</div>}</fieldset>
      <label>Description <span>(optional)</span><VoiceTextarea value={description} onValueChange={setDescription} rows={3} placeholder="A few words about the trip, or tap Speak instead..." /></label>
      <label>Cover photo <span>(optional)</span><input type="file" accept="image/*" disabled={saving || coverBusy} onChange={(event) => void chooseCover(event.target.files?.[0])} /></label>
      <GooglePhotosPickerButton disabled={saving || coverBusy} maxItems={1} onBusyChange={setCoverBusy} onPicked={async (photos) => { if (!photos[0]) return; const blob = await (await fetch(photos[0].dataUrl)).blob(); await chooseCover(new File([blob], photos[0].filename || 'cover', { type: blob.type })) }} />
      {coverData && <div><img className="trip-memory-photo" src={coverData} alt="Selected cover photo" /><button className="danger-link" type="button" disabled={saving || coverBusy} onClick={() => setField('coverData', null)}>Remove selected photo</button></div>}
      <label>Who can see it?<select value={visibility} onChange={(event) => setVisibility(event.target.value as 'atlas' | 'private')}><option value="atlas">My Family Atlas</option><option value="private">Only me</option></select></label>
      <div className="trip-form-actions"><button className="secondary-btn" type="button" disabled={saving || coverBusy} onClick={discardForm}>Discard draft</button><button className="primary-btn" type="submit" disabled={saving || coverBusy || addingGuest}>{saving ? 'Saving…' : mode === 'create' ? 'Save trip' : 'Save changes'}</button></div>
    </form>
  }

  if (selectedTrip) return <main className="trips-screen"><div className="trips-header"><button className="back-btn" type="button" onClick={() => { setSelectedTripId(null); setFocusPlaceId(null); setEditing(false); setShowCreate(false); window.history.replaceState({}, '', '?timeline=1') }}>← My Trips</button><div className="trip-header-actions"><span className="trip-visibility">{selectedTrip.visibility === 'private' ? 'Private' : 'Family Atlas'}</span>{!editing && <button className="secondary-btn" type="button" onClick={() => beginEdit(selectedTrip)}>Edit trip</button>}</div></div>{error && <p className="auth-error trip-error" role="alert">{error}</p>}{editing ? renderTripForm('edit') : <article className="trip-detail">{selectedTrip.coverPhotoUrl && <div className="trip-cover-wrap"><img className="trip-cover-photo" src={selectedTrip.coverPhotoUrl} alt={`${selectedTrip.title} cover`} /><button className="danger-link" type="button" disabled={saving} onClick={()=>void removeCover()}>Remove cover photo</button></div>}<p className="auth-eyebrow">Trip</p><h1>{selectedTrip.title}</h1><p className="trip-dates">{tripDateLabel(selectedTrip)}</p>{selectedTrip.countryIds.length > 0 && <div className="trip-tags" aria-label="Countries">{selectedTrip.countryIds.map((id) => <span key={id}>{countryNames.get(id) || id}</span>)}</div>}<section className="trip-detail-section"><h2>Who went?</h2><p>{selectedTrip.participantNames.join(', ') || 'Participants can be added later.'}</p></section>{selectedTrip.description && <section className="trip-detail-section"><h2>About this trip</h2><p>{selectedTrip.description}</p></section>}<TripContentPanel atlasId={atlasId} trip={selectedTrip} profiles={profiles} focusPlaceId={focusPlaceId} /></article>}</main>

  if (showCreate) return <main className="trips-screen"><div className="trips-header"><button className="back-btn" type="button" onClick={() => { setShowCreate(false); window.history.replaceState({}, '', '?timeline=1') }}>← My Trips</button></div><div className="trips-title"><p className="auth-eyebrow">Journekin</p><h1>Add Trip</h1><p>Add the journey now; photos, places and memories can be built up over time.</p></div>{error && <p className="auth-error trip-error" role="alert">{error}</p>}{renderTripForm('create')}</main>

  return <><div className="trips-screen" style={{paddingBottom:0}}><SmartPhotoCapture atlasId={atlasId} trips={trips.filter(t=>Boolean(ownPersonId && t.participantIds.includes(ownPersonId)))} onSaved={openTrip}/></div><FamilyTimeline atlasId={atlasId} hasDraft={hasCreateDraft} onOpenTrip={openTrip} onAddTrip={() => { loadForm(newKey, emptyTripDraft(initialPerson)); setShowCreate(true); window.history.replaceState({}, '', `${window.location.pathname}?newTrip=1`) }} /></>
}


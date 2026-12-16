import React, { useEffect, useRef, useState } from 'react'
import { feature } from 'topojson-client'
import * as d3 from 'd3-geo'
import type { Trip } from '../domain'
import { canonicalCountry } from '../lib/PassportRuntime'
import { localDate, readJpegExif, suggestTrip, type PhotoCoordinates } from '../lib/PhotoLocation'
import { supabase } from '../lib/supabaseClient'
import { uploadTripPhoto } from '../lib/TripContentRuntime'
import { passportCountries } from '../data/passportCountries'
import GooglePhotosPickerButton from './GooglePhotosPickerButton'

async function countryAt(coords:PhotoCoordinates) {
  // Static public geography: the user's coordinates stay on this device.
  const response=await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
  if(!response.ok)return undefined
  const topology=await response.json()
  const geo=feature(topology,topology.objects.countries) as any
  const match=geo.features.find((f:any)=>f.id&&d3.geoContains(f,[coords.longitude,coords.latitude]))
  return match?canonicalCountry('W'+match.id):undefined
}

export default function SmartPhotoCapture({atlasId,trips,onSaved}:{atlasId:string;trips:Trip[];onSaved:(id:string)=>void}) {
  const [open,setOpen]=useState(false),[file,setFile]=useState<File|null>(null),[date,setDate]=useState(''),[selected,setSelected]=useState('')
  const [coordinates,setCoordinates]=useState<PhotoCoordinates|null>(null),[locationLabel,setLocationLabel]=useState('')
  const [googleBusy,setGoogleBusy]=useState(false)
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[savePlace,setSavePlace]=useState(false),[preview,setPreview]=useState('')
  const generation=useRef(0)
  useEffect(()=>()=>{generation.current++},[])
  useEffect(()=>{if(!file){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file])
  function choose(photo:File|undefined,captured:boolean) {
    if(!photo)return
    generation.current++;setFile(photo);setDate(captured?localDate():'');setCoordinates(null);setSelected('');setLocationLabel('');setSavePlace(false);setMessage('')
  }
  async function match(coords:PhotoCoordinates,photoDate:string,token:number) {
    setCoordinates(coords);setLocationLabel('');setSelected('');setSavePlace(false)
    if(!photoDate){setMessage('Location is available. Add the date the photo was taken, then find a matching trip.');return}
    const nearbyTrips=trips.filter(t=>{const start=t.startDate||t.endDate,end=t.endDate||t.startDate;return start&&end&&photoDate>=start&&photoDate<=end})
    if(!nearbyTrips.length){setMessage('No dated trips match this photo. Choose a trip yourself.');return}
    const [country,placesResult]=await Promise.all([
      countryAt(coords).catch(()=>undefined),
      supabase.from('trip_places').select('trip_id,name,latitude,longitude').in('trip_id',nearbyTrips.map(t=>t.id)).not('latitude','is',null).not('longitude','is',null)
    ])
    if(token!==generation.current)return
    const matches=suggestTrip(nearbyTrips,(placesResult.data||[]).filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)).map(p=>({tripId:p.trip_id,name:p.name,latitude:p.latitude,longitude:p.longitude})),photoDate,coords,country,canonicalCountry)
    if(!matches.length){setMessage('No confident location match. Choose the trip yourself.');return}
    const best=matches[0]
    const tied=matches.length>1&&Math.abs(best.score-matches[1].score)<1
    if(tied){setMessage('Several trips match this date and location. Please choose the correct trip.');return}
    setSelected(best.trip.id);setLocationLabel(best.place||(country?passportCountries[country]?.[1]||'':''))
    setMessage(`Suggested trip: ${best.trip.title}. Confirm it below before uploading.`)
  }
  async function useExif() {
    if(!file)return
    const token=++generation.current;setBusy(true);setMessage('');setCoordinates(null);setSelected('');setLocationLabel('');setSavePlace(false)
    try {
      const metadata=readJpegExif(await file.slice(0,512*1024).arrayBuffer())
      if(token!==generation.current)return
      const photoDate=metadata.date||date;setDate(photoDate)
      if(!metadata.coordinates){setMessage('This photo has no readable JPEG location. You can use current location for a photo taken here, or choose a trip manually.');return}
      await match(metadata.coordinates,photoDate,token)
    } catch {if(token===generation.current)setMessage('Photo location could not be read. You can choose a trip manually.')}
    finally{if(token===generation.current)setBusy(false)}
  }
  function locate() {
    if(!navigator.geolocation){setMessage('Location is not available on this device. Choose a trip manually.');return}
    const token=++generation.current;setBusy(true);setCoordinates(null);setSelected('');setLocationLabel('');setSavePlace(false);setMessage('Waiting for your location permission…')
    navigator.geolocation.getCurrentPosition(async result=>{
      if(token!==generation.current)return
      try {
        if(result.coords.accuracy>50000){setMessage('The location was too approximate to make a suggestion. Choose a trip manually.');return}
        await match({latitude:result.coords.latitude,longitude:result.coords.longitude},date||localDate(),token)
        if(token===generation.current&&!date)setDate(localDate())
      }catch{if(token===generation.current)setMessage('Could not match this location. Choose a trip manually.')}
      finally{if(token===generation.current)setBusy(false)}
    },()=>{if(token===generation.current){setBusy(false);setMessage('Location was not shared or is unavailable. You can still add your photo.')}},{enableHighAccuracy:false,timeout:12000,maximumAge:0})
  }
  async function findAgain(){
    if(!coordinates)return
    const token=++generation.current;setBusy(true)
    try{await match(coordinates,date,token)}catch{if(token===generation.current)setMessage('Could not match the location. Choose a trip manually.')}
    finally{if(token===generation.current)setBusy(false)}
  }
  function reset(){
    generation.current++;setOpen(false);setFile(null);setCoordinates(null);setDate('');setSelected('');setLocationLabel('');setSavePlace(false);setMessage('');setBusy(false)
  }
  async function save(){
    if(!file||!trips.some(t=>t.id===selected)||busy||googleBusy)return
    setBusy(true);setMessage('')
    try{
      // The shared upload routine strips GPS and other embedded metadata before storage.
      const photo=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Could not read the selected photo.'));reader.readAsDataURL(file)})
      await uploadTripPhoto({atlasId,tripId:selected,dataUrl:photo,caption:savePlace&&locationLabel?locationLabel:undefined})
      const id=selected;reset();onSaved(id)
    }catch(e){setMessage(e instanceof Error?e.message:'Could not upload photo. Try again.');setBusy(false)}
  }
  if(!open)return <button type="button" className="secondary-btn" onClick={()=>setOpen(true)}>📷 Add photo to a trip</button>
  return <section className="settings-card" style={{margin:'16px 0'}}><h2>Add a travel photo</h2>
    <p>Use your camera or choose a photo. Location is optional and only used on this device to suggest a matching trip. New photos are resized to a maximum of 2400 pixels and embedded metadata, including GPS, is removed before upload.</p>
    <div className="trip-media-actions">
      <label className="secondary-btn">Take photo<input type="file" accept="image/*" capture="environment" disabled={busy||googleBusy} onChange={e=>choose(e.target.files?.[0],true)}/></label>
      <label className="secondary-btn">Choose existing photo<input type="file" accept="image/*" disabled={busy||googleBusy} onChange={e=>choose(e.target.files?.[0],false)}/></label>
      <GooglePhotosPickerButton disabled={busy||googleBusy} maxItems={1} onBusyChange={setGoogleBusy} onPicked={async photos=>{if(!photos[0])return;const blob=await (await fetch(photos[0].dataUrl)).blob();choose(new File([blob],photos[0].filename||'travel-photo',{type:blob.type}),false)}} />
    </div>
    {file&&<div className="trip-form compact"><img src={preview} alt="Selected travel photo" style={{maxWidth:'100%',maxHeight:220,objectFit:'contain'}}/>
      <label>Date taken<input type="date" value={date} disabled={busy||googleBusy} onChange={e=>{setDate(e.target.value);setSelected('');setLocationLabel('');setSavePlace(false)}}/></label>
      <div className="trip-media-actions"><button className="secondary-btn" type="button" disabled={busy||googleBusy} onClick={()=>void useExif()}>Use photo location</button><button className="secondary-btn" type="button" disabled={busy||googleBusy} onClick={locate}>Use current location</button>{coordinates&&<button className="secondary-btn" type="button" disabled={busy||googleBusy||!date} onClick={()=>void findAgain()}>Find matching trip</button>}</div>
      <p className="trip-form-help">Only use current location if the photo was taken here. Your device may ask for permission.</p>
      {message&&<p role="status">{message}</p>}
      <label>Save to trip<select value={selected} disabled={busy||googleBusy} onChange={e=>{setSelected(e.target.value);setSavePlace(false);setLocationLabel('')}}><option value="">Choose a trip</option>{trips.map(t=><option key={t.id} value={t.id}>{t.title}{t.startDate?' · '+t.startDate:''}</option>)}</select></label>
      {locationLabel&&<label><input type="checkbox" checked={savePlace} onChange={e=>setSavePlace(e.target.checked)}/> Save the suggested place label ({locationLabel}) with this photo</label>}
      {!trips.length&&<p>Add a trip first, then return to upload your photo.</p>}
      <button type="button" className="primary-btn" disabled={busy||googleBusy||!selected} onClick={()=>void save()}>{busy?'Working…':'Confirm and upload photo'}</button>
    </div>}
    <button className="secondary-btn" type="button" disabled={busy||googleBusy} onClick={reset}>Cancel</button>
  </section>
}

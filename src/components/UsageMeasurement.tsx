import React, { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
export type UsageFeature = 'home'|'map'|'trips'|'passport'|'settings'
export default function UsageMeasurement({userId,feature,showSettings}:{userId:string;feature:UsageFeature;showSettings:boolean}){
 const [enabled,setEnabled]=useState<boolean|null>(null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const seen=useRef(new Set<string>())
 const pending=useRef(new Set<string>())
 useEffect(()=>{
  let alive=true
  supabase.rpc('journekin_analytics_preference').then(({data,error})=>{
   if(!alive)return
   if(error){setError('Usage preference unavailable. No usage is recorded.');return}
   setEnabled(data===true)
  },()=>{if(alive)setError('Usage preference unavailable. No usage is recorded.')})
  return()=>{alive=false}
 },[userId])
 useEffect(()=>{
  if(!enabled)return
  let alive=true
  async function record(){
   if(!alive||document.visibilityState!=='visible')return
   const key=new Date().toISOString().slice(0,10)+':'+feature
   if(seen.current.has(key)||pending.current.has(key))return
   pending.current.add(key)
   try{
    const {data:{session}}=await supabase.auth.getSession()
    if(!alive||session?.user.id!==userId)return
    const {data,error}=await supabase.rpc('journekin_record_activity',{p_feature:feature})
    if(alive&&!error&&data===true)seen.current.add(key)
   }catch{/* Measurement must never interrupt the private travel application. */}
   finally{pending.current.delete(key)}
  }
  void record()
  document.addEventListener('visibilitychange',record)
  const timer=window.setInterval(record,60000)
  return()=>{alive=false;document.removeEventListener('visibilitychange',record);window.clearInterval(timer)}
 },[enabled,feature,userId])
 async function change(next:boolean){
  if(busy)return
  setBusy(true);setError('')
  // Stop client-side measurement immediately while withdrawal is being saved.
  if(!next)setEnabled(false)
  try{
   const {error}=await supabase.rpc('journekin_set_analytics_preference',{p_enabled:next})
   if(error)throw error
   seen.current.clear();setEnabled(next)
  }catch{setEnabled(null);setError('Could not save your preference. Measurement is paused here; retry to confirm your choice on the server.')}
  finally{setBusy(false)}
 }
 if(!showSettings)return null
 return <section className="settings-card">
  <h2>Optional usage measurement</h2>
  <p>Adult account holders can help improve Journekin by sharing broad screen usage. Off by default. This is not needed to use the app.</p>
  <p>We record at most one entry per account, day and screen category for up to 90 UTC calendar days. No names, family profiles, photos, trip details, precise locations or advertising trackers are collected. Turning this off removes your recorded activity.</p>
  <p role="status">{enabled===null?'Preference not confirmed':enabled?'Usage measurement enabled':'Usage measurement off'}</p>
  <div className="inline-actions">
   <button type="button" className="secondary-btn" disabled={busy||enabled===true} onClick={()=>void change(true)}>I am an adult — enable optional measurement</button>
   <button type="button" className="secondary-btn" disabled={busy||enabled===false} onClick={()=>void change(false)}>Turn off and erase activity</button>
  </div>
  {error&&<p role="alert">{error}</p>}
 </section>
}

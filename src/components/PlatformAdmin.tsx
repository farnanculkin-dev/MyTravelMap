import React, { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabaseClient'
import { adminRedirectUrl } from '../lib/appOrigin'
import './PlatformAdmin.css'

type Overview = {
  generated_at: string; role: 'owner' | 'analyst'
  registered_accounts: number; confirmed_accounts: number; registrations_30d: number
  signed_in_accounts_30d: number; atlases: number; family_atlases: number
  trips: number; trip_photos: number; memories: number
}

type Analytics = {
 utc_date:string; opted_in_accounts:number; daily_active_accounts:number; monthly_active_accounts:number
 prior_week_active_accounts:number; returning_week_accounts:number; active_family_atlases_30d:number
 features_30d:Record<string,number>
}

export function isPlatformAdminLocation(location: Pick<Location,'hostname'|'search'>) {
  if (location.hostname === 'admin.journekin.com') return true
  const review = location.hostname === 'my-travel-map-git-develop-farnanculkin-devs-projects.vercel.app'
    || location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  return review && new URLSearchParams(location.search).get('admin') === '1'
}

export default function PlatformAdmin() {
  const [session,setSession] = useState<Session|null>(null)
  const [loading,setLoading] = useState(true)
  const [email,setEmail] = useState('')
  const [sending,setSending] = useState(false)
  const [notice,setNotice] = useState('')
  const [snapshot,setOverview] = useState<{userId:string;data:Overview}|null>(null)
  const [error,setError] = useState('')
  const [analytics,setAnalytics]=useState<{userId:string;data:Analytics}|null>(null)
  const [analyticsError,setAnalyticsError]=useState('')
  const usage=analytics&&analytics.userId===session?.user.id?analytics.data:null
  const [refresh,setRefresh] = useState(0)
  const userId=session?.user.id
  const overview=snapshot&&snapshot.userId===userId?snapshot.data:null
  useEffect(()=>{
    document.title='Journekin | Administration'
    // The operator portal must not advertise itself as the consumer mobile app.
    document.querySelector('link[rel="manifest"]')?.remove()
    let alive=true
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
      if(alive){setSession(next);setLoading(false)}
    })
    supabase.auth.getSession().then(({data,error})=>{
      if(!alive)return
      if(error)setError('Could not restore the administrator session.')
      setSession(data.session);setLoading(false)
    }).catch(()=>{if(alive){setError('Could not restore the administrator session.');setLoading(false)}})
    return()=>{alive=false;subscription.unsubscribe()}
  },[])
  useEffect(()=>{
    let alive=true
    setOverview(null);setError('')
    if(!userId)return
    supabase.rpc('journekin_admin_overview').then(({data,error})=>{
      if(!alive)return
      if(error){setError(error.code==='42501'?'This account is not a platform administrator.':'The administration service is unavailable. Try again.');return}
      if(!data||typeof data.registered_accounts!=='number'){setError('The administration service returned an invalid response.');return}
      setOverview({userId,data:data as Overview})
    },()=>{if(alive)setError('The administration service is unavailable. Try again.')})
    return()=>{alive=false}
  },[userId,refresh])
  useEffect(()=>{
    let alive=true
    setAnalytics(null);setAnalyticsError('')
    if(!userId)return
    supabase.rpc('journekin_admin_analytics').then(({data,error})=>{
      if(!alive)return
      if(error||!data||typeof data.daily_active_accounts!=='number'){setAnalyticsError('Usage measurement is unavailable.');return}
      setAnalytics({userId,data:data as Analytics})
    },()=>{if(alive)setAnalyticsError('Usage measurement is unavailable.')})
    return()=>{alive=false}
  },[userId,refresh])
  async function signIn(event:React.FormEvent){
    event.preventDefault()
    if(sending)return
    setSending(true);setNotice('');setError('')
    try{
      const redirect=adminRedirectUrl(window.location.origin)
      const result=await supabase.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:false,emailRedirectTo:redirect}})
      // Do not disclose whether an email belongs to an existing account.
      setNotice('If this account is eligible, a sign-in link will arrive by email.')
      if(result.error?.message.toLowerCase().includes('rate limit'))setNotice('Please wait before requesting another sign-in link.')
    }catch{setNotice('Sign-in is temporarily unavailable. Try again later.')}
    finally{setSending(false)}
  }
  async function signOut(){
    setOverview(null);setError('')
    const result=await supabase.auth.signOut({scope:'local'})
    if(result.error){setError('Sign-out failed. Try again.');return}
    setSession(null)
  }
  const metrics=overview?[
    ['Registered accounts',overview.registered_accounts],['Confirmed accounts',overview.confirmed_accounts],
    ['New accounts · 30 days',overview.registrations_30d],['Accounts signing in · 30 days',overview.signed_in_accounts_30d],
    ['Travel atlases',overview.atlases],['Family atlases',overview.family_atlases],
    ['Trips recorded',overview.trips],['Trip photos',overview.trip_photos],['Memories',overview.memories]
  ] as const:[]
  return <main className="platform-admin">
    <header className="platform-admin-header">
      <div><p className="auth-eyebrow">JOURNEKIN</p><h1>Administration</h1></div>
      {session&&<button type="button" className="secondary-btn" onClick={()=>void signOut()}>Sign out</button>}
    </header>
    {loading?<p role="status">Checking your session…</p>:!session?
      <section className="platform-admin-panel">
        <h2>Staff sign-in</h2><p>Platform access is restricted to authorised staff. Household administrator access does not grant platform access.</p>
        <form className="auth-form" onSubmit={signIn}>
          <label htmlFor="platform-email">Work email</label>
          <input id="platform-email" type="email" autoComplete="email" required value={email} onChange={event=>setEmail(event.target.value)}/>
          <button type="submit" className="primary-btn" disabled={sending}>{sending?'Sending…':'Send sign-in link'}</button>
        </form>
        {notice&&<p role="status">{notice}</p>}
      </section>:overview?
      <>
        <section className="platform-admin-panel">
          <div className="platform-admin-heading"><div><h2>Platform overview</h2><p>Live database totals · {new Date(overview.generated_at).toLocaleString()}</p></div><button type="button" className="secondary-btn" onClick={()=>setRefresh(r=>r+1)}>Refresh</button></div>
          <div className="platform-admin-metrics">{metrics.map(([label,value])=><article key={label}><span>{label}</span><strong>{value.toLocaleString()}</strong></article>)}</div>
          <p>Counts include existing accounts and records. Sign-ins are not monthly active users; actual usage needs a separate measurement baseline.</p>
        </section>
        <section className="platform-admin-panel"><h2>Opt-in usage measurement</h2>
          {usage?<><p>UTC date: {usage.utc_date}. Counts reflect consenting adult accounts only, not all users. Historical activity before measurement began is unavailable.</p>
          <div className="platform-admin-metrics">{[
            ['Opted-in accounts',usage.opted_in_accounts],['Active today (UTC)',usage.daily_active_accounts],['Active · rolling 30 UTC days',usage.monthly_active_accounts],
            ['Active family atlases · 30 days',usage.active_family_atlases_30d],
            ['Previous 7-day active accounts',usage.prior_week_active_accounts],
            ['Returning in latest 7 days',usage.returning_week_accounts]
          ].map(([label,value])=><article key={label}><span>{label}</span><strong>{value.toLocaleString()}</strong></article>)}</div>
          <p>Weekly return rate: {usage.prior_week_active_accounts?Math.round(100*usage.returning_week_accounts/usage.prior_week_active_accounts)+'%':'Not available — no prior-week activity'}. Active family atlases use current membership, not historical trip attribution.</p>
          <h3>Screen reach · 30 days</h3><div className="platform-admin-metrics">{['home','map','trips','passport','settings'].map(feature=><article key={feature}><span>{feature}</span><strong>{(usage.features_30d[feature]||0).toLocaleString()}</strong></article>)}</div>
          </>:<p role="status">{analyticsError||'Loading measured activity…'}</p>}
          <p>Not measured yet: acquisition, referrals, signup cohort retention, affiliate conversion, revenue and costs. No estimates are displayed. Private family content is excluded and overview access is audited.</p>
        </section>
      </>:error?
      <section className="platform-admin-panel"><h2>Access unavailable</h2><p role="alert">{error}</p><button className="secondary-btn" type="button" onClick={()=>setRefresh(r=>r+1)}>Retry</button></section>
      :<p role="status">Verifying platform permissions…</p>}
    {!session&&error&&<p role="alert">{error}</p>}
  </main>
}

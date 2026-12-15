export type PhotoCoordinates = { latitude: number; longitude: number }
export type PhotoMetadata = { coordinates?: PhotoCoordinates; date?: string }
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
export function distanceKm(a: PhotoCoordinates,b: PhotoCoordinates) {
  const rad=Math.PI/180
  const h=Math.sin((b.latitude-a.latitude)*rad/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin((b.longitude-a.longitude)*rad/2)**2
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)))
}
type MatchTrip={id:string;startDate?:string;endDate?:string;countryIds:string[]}
type MatchPlace={tripId:string;name:string;latitude:number;longitude:number}
export function suggestTrip<T extends MatchTrip>(trips:T[],places:MatchPlace[],date:string,coords:PhotoCoordinates,country:string|undefined,canonical:(id:string)=>string|undefined) {
  return trips.flatMap(trip=>{
    const start=trip.startDate||trip.endDate, end=trip.endDate||trip.startDate
    if(!date||!start||!end||date<start||date>end) return []
    const nearest=places.filter(p=>p.tripId===trip.id).map(p=>({...p,distance:distanceKm(coords,p)})).sort((a,b)=>a.distance-b.distance)[0]
    const nearby=nearest&&nearest.distance<=50
    const inCountry=Boolean(country&&trip.countryIds.some(id=>canonical(id)===country))
    if(!nearby&&!inCountry)return []
    return [{trip,place:nearby?nearest.name:undefined,score:nearby?100-nearest.distance:1}]
  }).sort((a,b)=>b.score-a.score)
}

// Read only JPEG APP1 EXIF, using bounds-checked TIFF offsets. No GPS metadata is
// sent to a service. Unsupported formats or damaged metadata simply return {}.
export function readJpegExif(buffer:ArrayBuffer):PhotoMetadata {
  try {
    const view=new DataView(buffer)
    if(view.byteLength<4||view.getUint16(0)!==0xffd8)return {}
    for(let offset=2;offset+4<=view.byteLength;){
      if(view.getUint8(offset)!==0xff)break
      const tag=view.getUint8(offset+1)
      if(tag===0xda||tag===0xd9)break
      const len=view.getUint16(offset+2),base=offset+10,end=offset+2+len
      if(len<2||end>view.byteLength)break
      if(tag===0xe1&&len>=14&&view.getUint32(offset+4)===0x45786966&&view.getUint16(offset+8)===0){
        const little=view.getUint16(base)===0x4949
        if(!little&&view.getUint16(base)!==0x4d4d)return {}
        const check=(p:number,n:number)=>{if(!Number.isSafeInteger(p)||p<base||p+n>end)throw new Error('Invalid EXIF')}
        const u16=(p:number)=>{check(p,2);return view.getUint16(p,little)}
        const u32=(p:number)=>{check(p,4);return view.getUint32(p,little)}
        if(u16(base+2)!==42)return {}
        const entries=(relative:number)=>{
          const p=base+relative, n=u16(p);check(p+2,n*12)
          const result=new Map<number,number>()
          for(let i=0;i<n;i++){const e=p+2+i*12;result.set(u16(e),e)}
          return result
        }
        const data=(e:number,size:number,count:number)=>{
          if(u32(e+4)!==count)throw new Error('Invalid EXIF count')
          const pos=size*count<=4?e+8:base+u32(e+8);check(pos,size*count);return pos
        }
        const ascii=(e:number|undefined)=>{
          if(e===undefined||u16(e+2)!==2)return ''
          const n=u32(e+4);if(n<1||n>128)return ''
          const p=data(e,1,n);return String.fromCharCode(...new Uint8Array(buffer,p,n)).replace(/\0.*$/,'')
        }
        const ratio=(e:number|undefined)=>{
          if(e===undefined||u16(e+2)!==5)return NaN
          const p=data(e,8,3), parts=[0,8,16].map(i=>u32(p+i)/u32(p+i+4))
          return parts[0]+parts[1]/60+parts[2]/3600
        }
        const first=entries(u32(base+4)),gpsPointer=first.get(0x8825),exifPointer=first.get(0x8769)
        const result:PhotoMetadata={}
        if(exifPointer!==undefined){
          const exif=entries(u32(exifPointer+8))
          const raw=ascii(exif.get(0x9003))
          const match=raw.match(/^(\d{4}):(\d{2}):(\d{2})/)
          if(match)result.date=match.slice(1).join('-')
        }
        if(gpsPointer!==undefined){
          const gps=entries(u32(gpsPointer+8)),ns=ascii(gps.get(1)),ew=ascii(gps.get(3))
          const lat=ratio(gps.get(2)),lon=ratio(gps.get(4))
          if((ns==='N'||ns==='S')&&(ew==='E'||ew==='W')&&Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=0&&lat<=90&&lon>=0&&lon<=180)result.coordinates={latitude:ns==='S'?-lat:lat,longitude:ew==='W'?-lon:lon}
        }
        return result
      }
      offset=end
    }
  } catch { /* Missing or malformed optional metadata is not fatal. */ }
  return {}
}
export async function stripPhotoMetadata(file:File):Promise<string>{
  if(!file.type.startsWith('image/'))throw new Error('Please choose a photo.')
  const url=URL.createObjectURL(file)
  try {
    const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('This photo format cannot be opened. Try JPEG or PNG.'));image.src=url})
    const scale=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight))
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Photo processing is unavailable.')
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/webp',0.9)
  } finally {URL.revokeObjectURL(url)}
}

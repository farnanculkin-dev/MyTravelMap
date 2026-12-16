const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest','utf8'))
assert.equal(manifest.display,'standalone')
assert.equal(manifest.start_url,'/')
for (const size of [192,512]) {
  const icon = manifest.icons.find(i=>i.sizes===size+'x'+size)
  assert.ok(icon)
  const png = fs.readFileSync('public'+icon.src)
  assert.equal(png.readUInt32BE(16),size)
  assert.equal(png.readUInt32BE(20),size)
}
const source=fs.readFileSync('public/sw.js','utf8')
function setup(host,network) {
  let handler
  const origin='https://'+host
  vm.runInNewContext(source,{URL,Response,fetch:network,self:{location:{hostname:host,origin},addEventListener:(name,fn)=>{if(name==='fetch')handler=fn}}})
  return (url=origin+'/',mode='navigate',method='GET')=>{
    let result
    handler({request:{url,mode,method},respondWith:p=>{result=p}})
    return result
  }
}
async function run(){
  const network=setup('journekin.com',async (request,opts)=>{assert.equal(opts.cache,'no-store');return new Response('network')})
  assert.equal(await (await network()).text(),'network')
  const offline=setup('journekin.com',async()=>{throw new Error('offline')})
  const response=await offline()
  assert.equal(response.status,503)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  assert.match(await response.text(),/You are offline/)
  assert.equal(offline('https://journekin.com/?admin=1'),undefined)
  assert.equal(offline('https://journekin.com/?code=callback'),undefined)
  assert.equal(offline('https://journekin.com/assets/example.js','cors'),undefined)
  assert.equal(offline('https://journekin.com/','navigate','POST'),undefined)
  assert.equal(offline('https://example.supabase.co/storage/v1/object/sign/x','cors'),undefined)
  assert.equal(setup('admin.journekin.com',async()=>{throw Error()})(),undefined)
  const {outputText}=ts.transpileModule(fs.readFileSync('src/lib/TripDraftStorage.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const entries=new Map();let rejectCover=false
  const module={exports:{}}
  vm.runInNewContext(outputText,{module,exports:module.exports,localStorage:{getItem:k=>entries.get(k)||null,setItem:(k,v)=>{if(rejectCover&&JSON.parse(v).coverData)throw Error('quota');entries.set(k,v)},removeItem:k=>entries.delete(k)}})
  const {tripDraftKey,emptyTripDraft,readTripDraft,writeTripDraft,clearTripDraft}=module.exports
  const key=tripDraftKey('a','atlas','trip')
  const draft={...emptyTripDraft('person'),title:'Test journey',coverData:'data:image/png;base64,abc'}
  assert.equal(writeTripDraft(key,draft),'saved')
  assert.equal(readTripDraft(key).title,'Test journey')
  assert.equal(readTripDraft(tripDraftKey('b','atlas','trip')),null)
  assert.equal(readTripDraft(tripDraftKey('a','other','trip')),null)
  rejectCover=true
  assert.equal(writeTripDraft(key,draft),'text-only')
  assert.equal(readTripDraft(key).coverData,null)
  assert.equal(readTripDraft(key).title,'Test journey')
  assert.equal(clearTripDraft(key),true)
  assert.equal(readTripDraft(key),null)
  console.log('PASS: standalone manifest/icon dimensions, network-only worker and safe offline fallback, admin/API bypass, account-scoped draft recovery and quota fallback')
}
run().catch(e=>{console.error(e);process.exitCode=1})

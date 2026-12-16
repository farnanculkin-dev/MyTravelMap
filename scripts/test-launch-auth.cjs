const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function compile(path) {return ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText}
const moduleRef={exports:{}}
vm.runInNewContext(compile('src/lib/appOrigin.ts'),{module:moduleRef,exports:moduleRef.exports,URL})
const {consumerRedirectOrigin,adminRedirectUrl,PRODUCTION_ORIGIN,ADMIN_ORIGIN,DEVELOP_REVIEW_ORIGIN}=moduleRef.exports
assert.equal(consumerRedirectOrigin(PRODUCTION_ORIGIN),PRODUCTION_ORIGIN)
assert.equal(consumerRedirectOrigin('https://www.journekin.com'),PRODUCTION_ORIGIN)
assert.equal(consumerRedirectOrigin('https://journekin.vercel.app'),'https://journekin.vercel.app')
assert.equal(consumerRedirectOrigin(DEVELOP_REVIEW_ORIGIN),DEVELOP_REVIEW_ORIGIN)
assert.equal(consumerRedirectOrigin('https://preview-123.vercel.app'),DEVELOP_REVIEW_ORIGIN)
assert.equal(consumerRedirectOrigin('http://localhost:5173'),'http://localhost:5173')
for(const bad of ['https://journekin.com.evil.example','https://evil.example','https://journekin.com@evil.example','https://evil.example/vercel.app','https://localhost.evil.example','https://evil.example?admin=1',ADMIN_ORIGIN]) assert.equal(consumerRedirectOrigin(bad),PRODUCTION_ORIGIN)
assert.equal(adminRedirectUrl(ADMIN_ORIGIN),ADMIN_ORIGIN+'/')
assert.equal(adminRedirectUrl(DEVELOP_REVIEW_ORIGIN),DEVELOP_REVIEW_ORIGIN+'/?admin=1')
assert.equal(adminRedirectUrl('http://localhost:5173'),'http://localhost:5173/?admin=1')
for(const bad of ['https://evil.example','https://admin.journekin.com.evil.example',PRODUCTION_ORIGIN])assert.equal(adminRedirectUrl(bad),ADMIN_ORIGIN+'/')
let handler
vm.runInNewContext(compile('supabase/functions/dev-review-login/index.ts'),{Deno:{serve:fn=>{handler=fn}},Response,JSON})
async function run(){
 for(const method of ['GET','POST','OPTIONS']){
  const res=await handler(new Request('https://example.test',{method,headers:{Origin:DEVELOP_REVIEW_ORIGIN}}))
  assert.equal(res.status,410)
  assert.equal(res.headers.get('Cache-Control'),'no-store')
  assert.equal(Object.keys(await res.json()).join(','),'error')
 }
 assert.ok(!fs.readFileSync('src/components/AuthScreen.tsx','utf8').includes('dev-review-login'))
 console.log('PASS: consumer/admin callback origin policy and retired review endpoint cannot issue tokens')
}
run().catch(e=>{console.error(e);process.exitCode=1})

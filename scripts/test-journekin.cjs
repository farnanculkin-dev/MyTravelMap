// Run with Node after npm install. The TypeScript compiler is already a dev dependency.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  })
  module._compile(outputText, filename)
}
const { destinations, destinationFor, destinationName, sameDestination } = require('../src/data/destinations.ts')
const { passportStats, canonicalCountry, EXPLORER_LEVELS, travelBadges } = require('../src/lib/PassportRuntime.ts')
const { suggestTrip, readJpegExif } = require('../src/lib/PhotoLocation.ts')
const all = destinations.map(d=>d.id)
assert.equal(new Set(all).size, all.length, 'Unique destination IDs')
assert.equal(passportStats(all).countries.length,195)
assert.equal(passportStats(all).regions.reduce((n,r)=>n+r.total,0),195)
assert.equal(passportStats(all).level,10)
assert.equal(passportStats(['GB-ENG','GB-SCT','GB-WLS','GB-NIR','GB','W826','FR','W250','GI']).countries.length,2)
assert.equal(passportStats(['GB-ENG','GI','W292']).others.length,1)
assert.ok(sameDestination('US','W840'))
assert.ok(sameDestination('W250','FR'))
assert.ok(!sameDestination('GB-ENG','GB-SCT'))
assert.ok(!sameDestination('GB','GB-ENG'))
assert.ok(!sameDestination('Wundefined','XK'))
assert.equal(destinationFor('VA').id,'VA')
assert.equal(destinationFor('W520').name,'Nauru')
assert.equal(destinationName('W840'),'United States')
assert.equal(destinationName('Wundefined'),'Wundefined')
assert.equal(passportStats([]).level,0)
for (let i=1;i<EXPLORER_LEVELS.length;i++) {
  const n=EXPLORER_LEVELS[i].minimum
  const sovereign=passportStats(all).countries
  assert.equal(passportStats(sovereign.slice(0,n)).level,i)
  assert.equal(passportStats(sovereign.slice(0,n-1)).level,i-1)
}
assert.equal(travelBadges(passportStats(['IE']),5,0,0,0).find(b=>b.name==='Local Discovery').earned,true)
const paris={latitude:48.8566,longitude:2.3522}
const trips=[{id:'fr',startDate:'2026-07-01',endDate:'2026-07-10',countryIds:['FR']},{id:'it',startDate:'2026-07-01',endDate:'2026-07-10',countryIds:['IT']},{id:'old',startDate:'2025-07-01',endDate:'2025-07-10',countryIds:['FR']}]
assert.deepEqual(suggestTrip(trips,[],'2026-07-05',paris,'FR',canonicalCountry).map(x=>x.trip.id),['fr'])
assert.equal(suggestTrip(trips,[],'2026-12-01',paris,'FR',canonicalCountry).length,0)
assert.deepEqual(readJpegExif(new Uint8Array([255,216,255,225,0,40]).buffer),{})
console.log('PASS: destination identity, full 195-country coverage, all level boundaries, badges, trip date/location matching, malformed EXIF')

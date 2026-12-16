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

// Synthetic EXIF APP1 fixtures test both TIFF byte orders without personal images.
function jpegFixture(little, ns='N', ew='E') {
  const b=new ArrayBuffer(220), v=new DataView(b), base=12;
  v.setUint16(0,0xffd8); v.setUint16(2,0xffe1); v.setUint16(4,214);
  v.setUint32(6,0x45786966); v.setUint16(10,0);
  const u16=(p,x)=>v.setUint16(base+p,x,little), u32=(p,x)=>v.setUint32(base+p,x,little);
  u16(0,little?0x4949:0x4d4d);u16(2,42);u32(4,8);
  const entry=(p,tag,type,count,value)=>{u16(p,tag);u16(p+2,type);u32(p+4,count);u32(p+8,value)};
  u16(8,2);entry(10,0x8769,4,1,38);entry(22,0x8825,4,1,56);u32(34,0);
  u16(38,1);entry(40,0x9003,2,20,110);u32(52,0);
  const ascii=(p,s)=>[...s].forEach((ch,i)=>v.setUint8(base+p+i,ch.charCodeAt(0)));
  ascii(110,'2026:07:05 12:34:56\0');
  u16(56,4);
  entry(58,1,2,2,0);ascii(66,ns+'\0');
  entry(70,2,5,3,132);
  entry(82,3,2,2,0);ascii(90,ew+'\0');
  entry(94,4,5,3,156);u32(106,0);
  [48,51,24,2,21,0].forEach((x,i)=>{u32(132+i*8,x);u32(136+i*8,1)});
  return b;
}
for(const little of [true,false]){
  const m=readJpegExif(jpegFixture(little));
  assert.equal(m.date,'2026-07-05');
  assert.ok(Math.abs(m.coordinates.latitude-48.8566666667)<1e-8);
  assert.equal(m.coordinates.longitude,2.35);
  const south=readJpegExif(jpegFixture(little,'S','W'));
  assert.ok(south.coordinates.latitude<0 && south.coordinates.longitude<0);
}
assert.equal(readJpegExif(jpegFixture(true,'X','E')).coordinates,undefined);
assert.equal(suggestTrip(trips,[],'2026-07-01',paris,'FR',canonicalCountry)[0].trip.id,'fr');
assert.equal(suggestTrip(trips,[],'2026-07-10',paris,'FR',canonicalCountry)[0].trip.id,'fr');
assert.equal(suggestTrip(trips,[],'2026-07-11',paris,'FR',canonicalCountry).length,0);
assert.deepEqual(suggestTrip(trips,[{tripId:'fr',name:'Paris',...paris}],'2026-07-05',paris,undefined,canonicalCountry).map(x=>x.place),['Paris']);
console.log('PASS: valid little/big-endian EXIF, hemispheres, invalid references, trip date boundaries and nearby place matching');

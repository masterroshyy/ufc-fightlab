// One-time launch ledger. This script is intentionally separate from the build.
// Never regenerate prior forecasts during deployment, tests, or a result check.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {mockBucket} from './test-client.mjs'
const file='src/irl-seed.json'
if(fs.existsSync(file))throw Error('Initial predictions have already been recorded')
const worker=fs.readFileSync('dist/server/index.js','utf8')
const {IRLStore,sportLeagues}=Function('fetch',worker.replace('export default Access','return {IRLStore,sportLeagues}'))(async()=>{throw Error('Use only the existing dated pregame dataset')})
const b=mockBucket(),ledger={}
for(const c of [{id:'ufc'},...sportLeagues]){
 const state=await(c.id==='ufc'?IRLStore.mma(b):IRLStore.sports(b,c))
 const events=Object.values(state.events)
 for(const e of events){
  assert(Date.parse(e.start)>Date.parse(e.capturedAt))
  assert(!e.settledAt)
  assert(e.rows.length>0&&e.rows.every(r=>r.p===null||Number.isFinite(r.p)&&r.p>=0&&r.p<=1))
  assert.equal(new Set(e.rows.map(r=>r.key)).size,e.rows.length)
 }
 if(events.length)ledger[c.id]=events
 console.log(c.id,events.length,events.reduce((s,r)=>s+r.rows.length,0))
}
console.log('Events',Object.values(ledger).flat().length)
fs.writeFileSync(file,JSON.stringify(ledger),{flag:'wx'})

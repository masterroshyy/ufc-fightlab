// Full worker bundle with a disposable account, an isolated bucket and a
// synthetic schedule. No live API, accounts or outside services involved.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import client,{config,mockBucket} from './test-client.mjs'
import worker from '../dist/server/index.js'
const bucket=mockBucket(),env={BUCKET:bucket}
const raw=readFileSync('dist/server/index.js','utf8')
const {IRLStore,merge,web,seed}=Function(raw.replace('export default Access','return {IRLStore,merge,web,seed}'))()
const now=Date.now()
globalThis.fetch=async()=>{throw Error('No external requests')}
const request=()=>new Request('https://test/api/evidence')
const get=async()=>{const r=await client.fetch(request(),env,{});assert.equal(r.status,200);return r.json()}
assert.equal((await worker.fetch(request(),{...env,...config()},{})).status,401)
assert.equal((await get()).rows.length,0)
const fromSeed=structuredClone(seed)
fromSeed.updated=new Date(now).toISOString()
delete fromSeed.origin
for(const [i,c] of fromSeed.cards.entries())c.date=new Date(now+(i+1)*86400000).toISOString()
for(const c of fromSeed.cards)for(const f of c.fights){
 if(f.book!=='DraftKings'||!f.odds)continue
 f.asof=fromSeed.updated
 f.propsAsOf=fromSeed.updated
 f.total={book:'DraftKings',round:1.5,asof:fromSeed.updated,prices:[-115,-105]}
}
const board=merge(null,fromSeed)
assert(Object.keys(board.boutClocks).length>0)
await bucket.put('markets.json',JSON.stringify(board))
await IRLStore.mma(bucket,{force:true})
const first=await get(),rows=first.rows
assert(rows.length>0)
assert.deepEqual([...new Set(rows.map(r=>r.kind))].sort(),['Method','Moneyline','Parlay','Round','Total'])
assert(rows.every(r=>!r.stake&&!r.owner&&!r.account&&!r.budget&&r.status==='pending'))
const rated=rows.filter(r=>r.shadow?.Elo!=null)
assert(rated.length)
await IRLStore.mma(bucket,{force:true})
assert.deepEqual((await get()).rows,rows)
const app=web['/app.js']
const elements=new Map(),doc={documentElement:{dataset:{}},querySelectorAll:()=>[],getElementById(id){if(!elements.has(id))elements.set(id,{innerHTML:'',classList:{add(){},remove(){}},querySelectorAll:()=>[]});return elements.get(id)}}
const historyDB=JSON.parse(readFileSync('src/history.json','utf8'))
const run=Function('document','data','history','queueMicrotask','apiResult',app.slice(0,app.indexOf('function trimBoard'))+`
board=data;historyDB=history;api=async()=>apiResult
return {view:Evidence.view,reload:Evidence.reload,filter:Evidence.filter}
`)(doc,board,historyDB,()=>{},first)
assert.match(run.view(),/Separate historical replay/)
await run.reload(false)
for(const market of ['Moneyline','Round','Total','Method','Parlay']){
 run.filter('market',market)
 const content=doc.getElementById('ev-report').innerHTML
 assert(!/undefined|NaN|Infinity|<script>/.test(content))
 assert(content.includes('Pre-bout price checks'))
 if(market==='Moneyline'){assert(content.includes('Parallel models'));assert(content.includes('33 of 51 winners'))}
}
console.log('Authenticated worker, all forward markets, parallel models, repeat capture, isolated archive, replay and rendered report passed.',rows.length,'rows in temporary storage.')

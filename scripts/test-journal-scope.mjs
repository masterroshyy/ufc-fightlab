// Exercise the published entry point with synthetic sessions and in-memory R2.
// No network, real accounts, credentials, or saved tickets are used.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import {config,mockBucket} from './test-client.mjs'

const env={...config(),BUCKET:mockBucket()}
const paths=['/api/journal','/api/journal/sports']
const accounts=['triage','chris','zach']
const platform='oai-authenticated-user-id',profile='X-FightLab-Account',scope='X-FightLab-Owner'
const call=(path,headers={},body)=>worker.fetch(new Request('https://local'+path,{
 headers:{'Content-Type':'application/json',...headers},
 ...(body===undefined?{}:{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)})
}),env,{})
async function expect(res,status=200){
 assert.equal(res.status,status)
 if(status===200)assert.match(res.headers.get('cache-control'),/no-store/)
 const body=await res.json()
 if(status!==200){assert(body.error);assert(!Object.hasOwn(body,'tickets'))}
 return body
}
async function login(account,user,cookie=''){
 const headers={...user?{[platform]:user}:{},cookie}
 const auth=await call('/api/access',headers,{account,pin:env['FIGHTLAB_'+account.toUpperCase()+'_PIN']})
 assert.equal(auth.status,200)
 headers.cookie=auth.headers.get('set-cookie').split(';')[0]
 const session=await expect(await call('/api/session',headers))
 assert.equal(session.account,account)
 assert.match(session.owner,/^[0-9a-f]{64}$/)
 const html=await (await call('/',headers)).text()
 assert(html.includes('data-owner="'+session.owner+'"'))
 assert(html.includes('data-identity="'+(user?'user':'pin')+'"'))
 return {...headers,[profile]:account,[scope]:session.owner}
}
const read=async(path,headers)=>expect(await call(path,headers))
const timestamp=Date.parse('2026-12-10T22:45:00Z')
function ticket(path,label){
 const base={id:timestamp,status:'Open',book:'DraftKings'}
 if(path===paths[0])return {...base,stake:10.01,d:2.3,legs:[{name:label,odds:130,book:'DraftKings'}]}
 // Stake and gross are cents. $10.01 at -115 and +130 pays $43.04
 // when the final compounded amount is rounded down to a whole cent.
 return {...base,date:new Date(timestamp).toISOString(),stake:1001,gross:4304,legs:[
  {league:'nfl',event:'nfl/11',match:'A vs B',label,odds:-115,book:'DraftKings'},
  {league:'nba',event:'nba/11',match:'C vs D',label,odds:130,book:'DraftKings'}
 ]}
}
async function race(path,headers,record){
 // Both reads see the same version before either write. This checks the
 // conditional put, including the case where no object exists yet.
 const bucket=env.BUCKET,original=bucket.get
 let reads=0,release
 const barrier=new Promise(resolve=>{release=resolve})
 bucket.get=async key=>{
  const row=await original(key)
  if(key.startsWith('journal')){
   if(++reads===2)release()
   await barrier
  }
  return row
 }
 try{
  const requests=[301,302].map(budget=>call(path,headers,{...record,budget}))
  const responses=await Promise.all(requests)
  assert.equal(reads,2)
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
  const saved=await expect(responses.find(r=>r.ok))
  await expect(responses.find(r=>!r.ok),409)
  assert.equal(saved.version,record.version+1)
  assert.equal(saved.budget,responses[0].ok?301:302)
  assert.deepEqual(saved.tickets,record.tickets)
  return saved
 }finally{bucket.get=original;release()}
}

const identities=[]
for(const user of ['member/one','member%2Fone',''])for(const account of accounts){
 const headers=await login(account,user)
 identities.push({account,user,headers,records:new Map()})
}
assert.equal(new Set(identities.map(x=>x.headers[scope])).size,identities.length)
for(const path of paths){
 await expect(await call(path),401)
 for(const [i,id] of identities.entries()){
  const {headers}=id
  const initial=await read(path,headers)
  assert.deepEqual(initial,{version:0,owner:headers[scope],budget:path===paths[0]?250:100,tickets:[]})
  const next={...initial,budget:1000+i,tickets:[ticket(path,'Selection '+i)]}
  let saved=await expect(await call(path,headers,next))
  assert.deepEqual(saved,{...next,version:1})
  const status=['Won','Void','Lost'][i%3]
  const settled={...saved,tickets:[{...saved.tickets[0],status}]}
  saved=await expect(await call(path,headers,settled))
  assert.deepEqual(saved,{...settled,version:2})
  await expect(await call(path,headers,settled),409)
  id.records.set(path,saved)
 }
 const [first,other]=identities
 const {headers}=first,record=first.records.get(path)
 // Changes to profile, platform identity, and PIN-only mode each invalidate
 // stale headers. A matching session still cannot write another owner's payload.
 for(const stale of [
  {...headers,[profile]:other.account},
  {...headers,cookie:other.headers.cookie},
  {...headers,[platform]:identities[3].user},
  {...headers,[platform]:''},
  {...headers,[scope]:identities[6].headers[scope]}
 ]){
  await expect(await call(path,stale),401)
  await expect(await call(path,stale,record),401)
 }
 for(const key of [profile,scope]){
  const incomplete={...headers};delete incomplete[key]
  await expect(await call(path,incomplete),403)
  await expect(await call(path,incomplete,record),403)
 }
 for(const owner of [undefined,other.headers[scope],identities[3].headers[scope],identities[6].headers[scope]])
  await expect(await call(path,headers,{...record,owner}),403)
 const [t]=record.tickets
 const badTickets=[{id:0},{stake:0},{status:'Pending'},{legs:[]},{legs:[null]}]
 if(path===paths[1]){
  const [leg]=t.legs
  badTickets.push({status:'Draft'},{stake:1001.5},{gross:t.gross+1},{date:'invalid'},{legs:[leg,leg]},
   ...[{league:'unknown'},{event:'nba/11'},{odds:90},{odds:-115.5},{book:'Other'}].map(changes=>({legs:[{...leg,...changes},t.legs[1]]})))
 }else badTickets.push({d:1},{legs:[{name:''}]})
 for(const invalid of ['{',{...record,budget:-5},{...record,tickets:null},{...record,tickets:[t,t]},
  ...badTickets.map(patch=>({...record,tickets:[{...t,...patch}]}))]){
  await expect(await call(path,headers,invalid),400)
 }
 assert.deepEqual(await read(path,headers),record)
 const fresh=await login('zach','race/fixture')
 const created=await race(path,fresh,{...await read(path,fresh),tickets:[ticket(path,'Concurrent')]})
 const updated=await race(path,fresh,{...created,tickets:[{...created.tickets[0],status:'Won'}]})
 assert.deepEqual(await read(path,fresh),updated)
}
// Re-open both books from new sessions. Reusing the same ticket ID across
// every account and journal must never conflate their results or bankrolls.
for(const {account,user,headers,records} of identities){
 const fresh=await login(account,user)
 assert.equal(fresh[scope],headers[scope])
 for(const path of paths)assert.deepEqual(await read(path,fresh),records.get(path))
}
const first=identities[0],changed=await login('chris',first.user,first.headers.cookie)
for(const path of paths){
 await expect(await call(path,first.headers),401)
 await expect(await call(path,first.headers,first.records.get(path)),401)
 assert.deepEqual(await read(path,changed),identities[1].records.get(path))
}
console.log('Passed: 9 identities × 2 journals, independent settlements, stale sessions, invalid entries, exact payouts, concurrent creation and updates.')

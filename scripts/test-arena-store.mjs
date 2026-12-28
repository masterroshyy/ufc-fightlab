// Exercise the real bundled worker and UI score formula against a disposable
// bucket. No external requests, live profiles, changes, or clock dependencies.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mockBucket,config} from './test-client.mjs'
import worker from '../dist/server/index.js'
const club=Function(readFileSync(new URL('../src/club.js',import.meta.url),'utf8')+';return Club')()
const bucket=mockBucket(),env={...config(),BUCKET:bucket}
const realNow=Date.now,realFetch=globalThis.fetch
const t0=realNow(),iso=stamp=>new Date(stamp).toISOString(),start=iso(t0+300000),later=iso(t0+600000),stamp=iso(t0)
let now=t0
const put=(k,data)=>bucket.put(k+'.json',JSON.stringify(data))
const read=async k=>(await bucket.get(k+'.json'))?.json()
const raw=(route,headers={},body)=>worker.fetch(new Request('https://test/api/'+route,{
 method:body===undefined?'GET':'POST',
 headers:{'Content-Type':'application/json',...headers},
 body:body===undefined?undefined:JSON.stringify(body)
}),env,{})
async function sign(account){
 const auth=await raw('access',{},{account,pin:env['FIGHTLAB_'+account.toUpperCase()+'_PIN']})
 assert.equal(auth.status,200)
 const cookie=auth.headers.get('set-cookie').split(';')[0]
 const {owner}=await (await raw('session',{cookie})).json()
 const headers={cookie,'X-FightLab-Owner':owner,'X-FightLab-Account':account}
 const ask=async(path,data,status=200)=>{
  const res=await raw('arena/'+path,headers,data)
  const value=await res.json()
  assert.equal(res.status,status,account+' '+path+' '+JSON.stringify(value))
  return value
 }
 return {ask,headers,owner,rows:async()=> (await ask('club')).rows}
}
const odds={a:-120,b:100,asof:stamp,book:'DraftKings'}
const game=(id,when=start,overrides={})=>({id,state:'pre',start:when,a:{id:'1',name:'North'},b:{id:'2',name:'South'},odds,...overrides})
const fixture=(g,league='nfl')=>({league,id:g.id,start:g.start,home:g.a.name,away:g.b.name})
const storeGames=games=>put('sport-v1/nfl/board/latest',{data:{games,checked:iso(now)}})
const forecasts=(a='North',b='South',fight)=>[a,b].map((pick,i)=>({market:'Moneyline',pick,p:i?.36:.64,j:i,...(fight?{fight}:{}),status:i?'miss':'hit'}))
const archive=(id,rows,begin=start,capturedAt=stamp)=>({events:{['event:'+id]:{start:begin,capturedAt,rows}}})
const vote=(u,x,percent,rival,status=200)=>u.ask('vote',{...x,rival,percent},status)
const find=(rows,id,duel=false)=>rows.find(r=>r.id===id&&!!r.duel===duel)
const checkPrivacy=x=>{
 for(const key of ['owner','journal','budget','stake','ticket','tickets','q','odds','secret'])assert(!Object.hasOwn(x,key),key+' crossed an account boundary.')
}
try{
 Date.now=()=>now
 globalThis.fetch=async()=>{throw Error('No external requests in this suite.')}
 const [a,b,c]=await Promise.all(['triage','chris','zach'].map(sign))
 assert.equal((await raw('arena/club')).status,401)
 assert([401,403].includes((await raw('arena/club',{...a.headers,'X-FightLab-Owner':c.owner})).status))
 assert([401,403].includes((await raw('arena/prefs',{...a.headers,'X-FightLab-Account':'chris'},{start:true})).status))
 await a.ask('prefs',{layout:['live','news','live','<unsafe>'],large:['live'],hidden:['news'],sports:['nba','ufc','foo','ufc'],pins:['ufc:1','nfl:2','nba:3','ufc:4','mlb:5','bad'],fighters:['deadbeefdeadbeef','bad'],haptic:true,start:true,owner:b.owner,tickets:['private'],mute:['cancel','final']})
 await Promise.all([a.ask('prefs',{haptic:false}),a.ask('prefs',{start:false})])
 assert.deepEqual(await a.ask('prefs'),{layout:['live','news'],large:['live'],hidden:['news'],sports:['nba','ufc'],pins:['ufc:1','nfl:2','nba:3','ufc:4'],fighters:['deadbeefdeadbeef'],haptic:false,start:false,mute:['cancel','final']})
 assert.deepEqual(await b.ask('prefs'),{})
 await a.ask('prefs',{pins:['a'.repeat(16001)]},413)
 await a.ask('slate?league=invalid',undefined,400)
 await put('history',{fighters:[{id:'0000000000000001',name:'One'},{id:'0000000000000002',name:'Two'}]})
 const pair={ids:['0000000000000001','0000000000000002'],n:3,account:'chris',ticket:{stake:100},names:['untrusted','untrusted']}
 await a.ask('pair',{...pair,n:4},400)
 await a.ask('pair',{...pair,ids:[pair.ids[0],pair.ids[0]]},400)
 await a.ask('pair',{...pair,ids:[pair.ids[0],'9999999999999999']},400)
 await a.ask('pair',pair);await a.ask('pair',pair)
 const shared=(await b.ask('club')).pairs
 assert.equal(shared.length,1)
 assert.deepEqual(shared[0].names,['One','Two'])
 assert.equal(shared[0].account,'triage')
 checkPrivacy(shared[0])
 const first=game('101'),second=game('102',later),third=game('103',later,{odds:{...odds,asof:iso(t0-181000)}}),fourth=game('104',later)
 const rows=[first,second,third,fourth]
 await storeGames([...rows,first,game('105',stamp),game('106',later,{state:'post'}),game('107',later,{dateOnly:true}),game('108',later,{cancelled:true}),game('109',later,{status:'Postponed'})])
 await put('irl/v1/nfl',archive('101',forecasts()))
 const slate=(await a.ask('slate?league=nfl')).rows
 assert.deepEqual(slate.map(x=>x.id),rows.map(x=>x.id))
 slate.forEach(checkPrivacy)
 const x=fixture(first),y=fixture(second),z=fixture(third),w=fixture(fourth)
 for(const p of [0,50,100,1.5,'56',null])await vote(a,x,p,null,400)
 await vote(a,{...x,away:'Different'},66,null,409)
 await vote(a,{...x,start:later},66,null,409)
 await vote(a,x,66,'triage',400)
 await vote(a,x,66,'unknown',400)
 await vote(a,{...x,owner:c.owner,account:'zach',grade:'b',benchmark:{model:1},budget:800},66)
 await vote(a,x,66,null,409)
 const own=find(await a.rows(),'101')
 assert.deepEqual(Object.keys(own.votes),['triage'])
 assert.equal(own.votes.triage.percent,66)
 assert.equal(own.unlocked,false)
 assert(!own.grade&&!own.benchmark)
 checkPrivacy(own);checkPrivacy(own.votes.triage)
 assert.deepEqual(find(await b.rows(),'101').votes,{})
 await vote(a,x,65,'chris',409)
 await vote(a,x,66,'chris')
 assert.equal((await c.rows()).length,1)
 const invite=find(await b.rows(),'101',true)
 assert.equal(invite.count,1)
 assert(!invite.benchmark&&!invite.unlocked)
 assert.deepEqual(invite.votes,{})
 await vote(b,x,48,'triage')
 await vote(b,x,47,null,409)
 await vote(b,x,48)
 const duel=find(await a.rows(),'101',true)
 assert(duel.unlocked)
 assert.deepEqual(duel.duel,['chris','triage'])
 assert.equal(duel.votes.chris.percent,48)
 assert.equal(find(await a.rows(),'101').unlocked,false)
 assert(!find(await c.rows(),'101',true))
 await storeGames([{...first,odds:{...odds,a:160,b:-175}},second,third,fourth])
 await vote(c,x,71)
 const all=find(await c.rows(),'101')
 assert.equal(all.count,3);assert(all.unlocked)
 assert.equal(all.benchmark.model,.64)
 assert(Math.abs(all.benchmark.market-(120/220)/(120/220+.5))<1e-9)
 await Promise.all([vote(a,y,75),vote(c,y,23)])
 assert.equal(find(await a.rows(),'102').count,2)
 assert.equal(find(await b.rows(),'102').unlocked,false)
 await vote(b,z,54,'zach')
 await vote(a,w,59)
 assert(!find(await a.rows(),'103',true))
 const card={id:'740',date:later,fights:[{id:'303',a:'Fighter A',b:'Fighter B',aid:'5',bid:'9',asof:stamp,book:'DraftKings',odds:[100,-120]}]}
 await put('markets',{cards:[card],daily:{},updated:stamp})
 // Both the public league and private challenges must respect official
 // cancellations, including updates carried outside the game list.
 const storedCard=async c=>put('markets',{cards:[c],daily:{},updated:stamp})
 for(const changed of [{...card,canceled:true},{...card,fights:[{...card.fights[0],state:'in'}]}]){
  await storedCard(changed)
  assert.deepEqual((await c.ask('slate?league=ufc')).rows,[])
 }
 await storedCard(card)
 await put('sport-v1/nfl/board/latest',{data:{games:[second,third],cancelled:[{id:second.id,start:second.start},{id:third.id,start:stamp}]}})
 assert.deepEqual((await c.ask('slate?league=nfl')).rows.map(r=>r.id),[third.id])
 await vote(b,y,51,null,409)
 await storeGames(rows)
 const mma=(await c.ask('slate?league=ufc')).rows[0]
 checkPrivacy(mma);assert.equal(mma.card,'740')
 await vote(c,mma,44)
 now=Date.parse(start)
 await vote(c,x,71,null,409)
 await storeGames([{...first,state:'post',a:{...first.a,winner:true}},second,third,fourth])
 const after=await a.rows()
 assert.equal(find(after,'101').grade,'a')
 assert.equal(find(after,'101',true).grade,'a')
 assert.equal(find(after,'102').unlocked,false)
 const grades=(await read('arena/league-v1')).rows.filter(r=>r.id==='101')
 assert.equal(grades.length,2)
 assert(grades.every(r=>r.grade==='a'))
 const challengeScores=club.scores(after.filter(r=>r.duel))
 assert.deepEqual(challengeScores.map(r=>[r.id,r.n,r.w,r.rating]),[['triage',1,1,884],['chris',1,0,730]])
 const scores=club.scores(after.filter(r=>!r.duel))
 assert.equal(scores.find(s=>s.id==='triage').w,1)
 assert.equal(scores.find(s=>s.id==='triage').rating,884)
 assert.equal(scores.find(s=>s.id==='chris').w,0)
 now=Date.parse(later)
 await vote(b,y,47,null,409)
 await storeGames([{...second,state:'post',a:{...second.a,score:14},b:{...second.b,score:14}},{...third,state:'post',b:{...third.b,winner:true}}])
 // A replacement, a shifted event or two reported winners must leave it pending.
 await put('irl/v1/nfl',archive('104',forecasts('North','West'),later))
 assert(!find(await b.rows(),'104').grade)
 await put('irl/v1/nfl',archive('104',forecasts(),start))
 assert(!find(await b.rows(),'104').grade)
 await put('irl/v1/nfl',archive('104',forecasts().map(r=>({...r,status:'hit'})),later))
 assert(!find(await b.rows(),'104').grade)
 await put('irl/v1/nfl',archive('104',forecasts(),later))
 await put('octagon/score-v1',{asof:iso(now),cards:[{id:card.id,date:later,fights:[{id:'303',names:['Fighter B','Fighter A'],state:'post',winner:0,method:'KO'}]}]})
 const lateRows=await c.rows()
 assert.equal(find(lateRows,'303').grade,'b')
 assert.equal(find(lateRows,'102').grade,'draw')
 assert.equal(find(lateRows,'103',true).grade,'b')
 assert.equal(find(lateRows,'103',true).benchmark.market,null)
 assert.equal(find(lateRows,'104').grade,'a')
 assert.deepEqual(club.scores(lateRows.filter(r=>r.id==='102'||r.id==='103')),[])
 assert(!find(await a.rows(),'103',true))
 await storeGames([]);await put('irl/v1/nfl',{});await put('octagon/score-v1',{})
 // Once a grade is saved, an empty scoreboard or a stale contradictory
 // refresh cannot undo it.
 const copy=await c.rows()
 for(const id of ['101','102','303','104'])assert.equal(find(copy,id).grade,find(lateRows,id).grade)
 assert(!JSON.stringify(copy).includes(a.owner))
 await storeGames([{...first,state:'post',b:{...first.b,winner:true}}])
 assert.equal(find(await c.rows(),'101').grade,'a')
 // Racing to lock two opposed calls for the same profile must preserve one.
 const last=game('111',iso(now+60000))
 await storeGames([last])
 const responses=await Promise.all([21,89].map(percent=>raw('arena/vote',a.headers,{...fixture(last),percent})))
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
 assert.equal((await a.rows()).filter(r=>r.id==='111').length,1)
 assert.equal(find(await b.rows(),'111').unlocked,false)
 now+=59999
 assert.equal(find(await b.rows(),'111').unlocked,false)
 now++
 assert.equal(find(await b.rows(),'111').unlocked,true)
 await vote(b,fixture(last),44,null,409)
 console.log('Arena passed authenticated profile preferences, opt-in simulation sharing, blind locks, private duels, grade persistence, score order, draws and Brier ratings.')
}finally{
 Date.now=realNow
 globalThis.fetch=realFetch
}

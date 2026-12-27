// Fork (BetLab): exercise the bundled worker with isolated profiles and
// artificial matchups. No external price feeds or real user data.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker from '../dist/server/index.js'
import {mockBucket,config} from './test-client.mjs'
const script=name=>readFileSync(new URL('../src/'+name+'.js',import.meta.url),'utf8')
const client=Function(script('report-card')+';'+script('challenge')+';return Challenge')()
const iso=ms=>new Date(ms).toISOString(),t=Date.now(),stamp=iso(t),start=iso(t+30000)
const bucket=mockBucket(),env={...config(),BUCKET:bucket}
const put=(key,v)=>bucket.put(key+'.json',JSON.stringify(v))
const raw=(path,headers={},body)=>worker.fetch(new Request('https://test/api/'+path,{
 headers:{...headers,'Content-Type':'application/json'},method:body===undefined?'GET':'POST',
 body:body===undefined?undefined:JSON.stringify(body)
}),env,{})
const endpoint='arena/challenge'
async function sign(account){
 const auth=await raw('access',{},{account,pin:env['FIGHTLAB_'+account.toUpperCase()+'_PIN']})
 assert.equal(auth.status,200)
 const cookie=auth.headers.get('set-cookie').split(';')[0]
 const {owner}=await (await raw('session',{cookie})).json()
 const headers={cookie,'X-FightLab-Owner':owner,'X-FightLab-Account':account}
 const ask=async(path=endpoint,body,status=200)=>{
  const res=await raw(path,headers,body)
  assert.equal(res.status,status,path)
  return res.json()
 }
 return {headers,owner,ask,lock:(x,percent,status)=>ask(endpoint,{...x,percent},status),
   open:async l=>(await ask(endpoint+'?league='+l)).slate,rows:async()=>(await ask()).rows}
}
const game=(id,overrides={})=>({id,state:'pre',start,a:{name:'East'},b:{name:'West'},...overrides})
const final=(id,home,away)=>game(id,{state:'post',a:{name:'East',score:home},b:{name:'West',score:away}})
const games=rows=>put('sport-v1/nfl/board/latest',{data:{games:rows}})
const pair=(p=.65,q=.35)=>[{pick:'East',p},{pick:'West',p:q}].map(r=>({...r,market:'Moneyline'}))
const archive=(id,overrides={})=>({id,start,capturedAt:stamp,rows:pair(),...overrides})
const save=events=>put('irl/v1/nfl',{events:Object.fromEntries(events.map(e=>['event:'+e.id,e]))})
const realNow=Date.now,external=globalThis.fetch
let now=t
try{
 Date.now=()=>now
 globalThis.fetch=async()=>{throw Error('Network disabled in challenge tests')}
 const [a,b]=await Promise.all(['triage','zach'].map(sign))
 assert.equal((await raw(endpoint)).status,401)
 assert([401,403].includes((await raw(endpoint,{...a.headers,'X-FightLab-Owner':b.owner})).status))
 assert([401,403].includes((await raw(endpoint,{...a.headers,'X-FightLab-Account':'zach'})).status))
 await a.ask(endpoint+'?league=unknown',undefined,400)
 const play=['01','02','03','04','05','06','07','08','09','10']
 const bad=[game('cancel',{cancelled:true}),game('live',{state:'in'}),game('past',{start:stamp}),game('tbd',{a:{name:'TBD'}}),game('date',{dateOnly:true})]
 const reject=[archive('future',{capturedAt:iso(t+1)}),archive('moved',{start:iso(t+1)}),
  archive('half',{rows:pair(.5,.5)}),archive('partial',{rows:pair().slice(0,1)}),
  archive('replaced',{rows:pair().map((r,i)=>i?{...r,pick:'North'}:r)}),
  archive('invalid',{rows:pair(.6,.8)}),archive('graded',{settledAt:stamp}),
  archive('draw',{rows:[...pair(),{pick:'Draw',market:'Moneyline',p:0}]})]
 const all=[...play.map(id=>game(id)),...bad,...reject.map(e=>game(e.id)),game('missing')]
 await games(all)
 await save([...play.map(id=>archive(id)),...bad.map(g=>archive(g.id)),...reject])
 const open=await a.open('nfl')
 assert.deepEqual(open.map(r=>r.id),play)
 for(const row of open)assert.deepEqual(Object.keys(row).sort(),['away','home','id','league','start'])
 const first=open[0]
 for(const percent of [0,50,100,3.5,'55',null])await a.lock(first,percent,400)
 for(const change of [{start:iso(t+1)},{away:'North'},{id:'missing'},{card:'1'}])await a.lock({...first,...change},55,409)
 const {row}=await a.lock({...first,owner:b.owner,account:'zach',model:.2,lockedAt:'fake',grade:'b',stake:90},68)
 assert.deepEqual(row,{...first,percent:68,model:.65,capturedAt:stamp,lockedAt:stamp})
 assert.deepEqual(await b.rows(),[])
 assert.deepEqual((await a.ask('arena/club')).rows,[])
 assert.deepEqual((await a.open('nfl')).map(r=>r.id),play.slice(1))
 await a.lock(first,68,409)
 await a.lock(first,40,409)
 await b.lock(first,38)
 assert.equal((await b.rows())[0].percent,38)
 await Promise.all([a.lock(open[1],44),a.lock(open[2],43)])
 const race=await Promise.all([18,78].map(percent=>raw(endpoint,a.headers,{...open[3],percent})))
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
 for(const r of open.slice(4,-1))await a.lock(r,60)
 assert.equal((await a.rows()).length,9)
 // Reject a late change at the moment the write would occur.
 const get=bucket.get
 bucket.get=async k=>{if(k.includes('/challenge-v1/'))now=Date.parse(start);return get(k)}
 await a.lock(open[9],72,409)
 bucket.get=get
 await a.lock(open[9],72,409)
 await games([final('01',10,4),final('02',2,3),final('03',4,4),final('04',2,5),
  game('05',{cancelled:true}),game('06',{state:'post',a:{name:'East',winner:true},b:{name:'West',winner:true}}),
  {...final('07',1,4),start:iso(t+1)}])
 const result=(id,x,y)=>archive(id,{rows:pair(.72,.28).map((r,i)=>({...r,status:i?y:x}))})
 await save([result('04','hit','miss'),result('08','miss','hit'),result('09','hit','hit')])
 const rows=await a.rows()
 assert.deepEqual(play.slice(0,-1).map(id=>rows.find(r=>r.id===id).grade),['a','b','draw',undefined,'void',undefined,undefined,'b',undefined])
 assert(rows.every(r=>r.model===.65&&r.lockedAt===stamp))
 assert.deepEqual(client.summary(rows),{n:3,you:2,model:1,pending:4})
 await games([]);await save([])
 assert.deepEqual(await a.rows(),rows)
 await put('irl/v1/nfl',{events:{},past:[{id:'09',ref:'irl/v1/nfl/archive/test'}]})
 await put('irl/v1/nfl/archive/test',[result('09','hit','miss')])
 assert.equal((await a.rows()).find(r=>r.id==='09').grade,'a')
 // A reversed UFC scoreboard must grade the same fighter on the same card.
 const card={id:'900',date:iso(now+60000),fights:[{id:'901',a:'East',b:'West',aid:'11',bid:'22'}]}
 await put('markets',{cards:[card],updated:iso(now)})
 await put('irl/v1/ufc',{events:{'event:900':{start:card.date,capturedAt:iso(now),rows:pair().map(r=>({...r,fight:'901'}))}}})
 const [fight]=await a.open('ufc')
 assert.equal(fight.card,card.id)
 for(const changed of [{...card,canceled:true},{...card,fights:[{...card.fights[0],state:'in'}]}]){
  await put('markets',{cards:[changed],updated:iso(now)})
  assert.deepEqual(await a.open('ufc'),[])
  await a.lock(fight,40,409)
 }
 await put('markets',{cards:[card],updated:iso(now)})
 await a.lock(fight,40)
 now=Date.parse(card.date)
 await put('octagon/score-v1',{asof:iso(now),cards:[{id:card.id,date:card.date,fights:[{id:'901',names:['West','East'],state:'post',winner:0}]}]})
 assert.equal((await a.rows())[0].grade,'b')
 // Adjusted cricket targets, an unconfirmed score and separate cancellations.
 now=t
 const board=(games,cancelled=[])=>put('sport-v1/bbl/board/latest',{data:{games,cancelled}})
 const snapshots=events=>put('irl/v1/bbl',{events:Object.fromEntries(events.map(e=>['event:'+e.id,e]))})
 const cancelled=id=>({id,start,state:'cancelled',status:'Canceled'})
 const slate=['01','02','03','04','05','06','07','08']
 await board(slate.map(id=>game(id)),[cancelled('08')])
 await snapshots(slate.map(id=>archive(id)))
 const cricket=await b.open('bbl')
 assert.deepEqual(cricket.map(g=>g.id),slate.slice(0,-1))
 for(const g of cricket)await b.lock(g,68)
 now=Date.parse(start)+60000
 const reduced=id=>({...final(id,155,67),b:{name:'West',score:67,winner:true}})
 await board([reduced('01'),final('02',200,103),{...final('04',110,113),status:'No result'},reduced('05'),
  reduced('06'),final('07',101,101)],[cancelled('03'),{...cancelled('05'),start:stamp}])
 await snapshots([result('01','miss','hit'),result('06','hit','miss')])
 const reviewed=(await b.rows()).filter(r=>r.league==='bbl')
 assert.deepEqual(cricket.map(g=>reviewed.find(r=>r.id===g.id).grade),['b',undefined,'void','void','b',undefined,undefined])
 console.log('Beat the Model passed private slates, locked calls, conflicts, deadlines, side reversal and matched grading.')
}finally{
 globalThis.fetch=external
 Date.now=realNow
}

import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const load=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const js=name=>load('src/'+name+'.js'),data=name=>JSON.parse(load('src/'+name+'.json'))
const src=['model','weight','endurance','app','directory','analysis','weight-ui','theory','money-math','value-screen','replay','ufc-shortlist','octagon','ringside'].map(js).join('\n;')
const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}
const document={documentElement:{dataset:{account:'triage',owner:'9'.repeat(64)}},querySelector:()=>null,getElementById:()=>null}
const db=data('history'),rounds=data('rounds'),replay=data('replay'),prices=data('seed')
const clock=Date.parse('2026-12-25T19:30Z')
let now=clock
class LocalDate extends Date{static now(){return now}}
const source={value:null}
const ctx=Function('document','localStorage','Date','db','weights','scaleLedger','roundFit','extras','replayData','source',
 src+';\n'+load('worker/octagon.js')+`
;[board,historyDB,roundDB,directory,matrix]=db
sdIndex=extras.sdIndex;mapData()
api=async()=>source.value
return {o:Octagon,r:Ringside,m:OctagonMath,feed:OctagonFeed,pre:theoretical,settle:v=>AccountJournal.apply?.(0,v)}
`)(document,storage,LocalDate,[prices,db,rounds,data('roster'),data('matrix')],data('weights'),data('weighins'),data('round-fit'),data('extras'),replay,source)
const {o,r,m,feed}=ctx
const check=html=>{
 assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]/)
 for(const a of html.matchAll(/on(?:change|click)="([^"]+)"/g))Function(a[1].replaceAll('&#39;',"'").replaceAll('&quot;','"'))
 return html
}
const start=check(r.view())
for(const part of ['Strike map','Post-fight autopsy','Similar model misses','Personal scorecards','Momentum','Finish by round','rs-chart','Fatigue estimate'])assert(start.includes(part),part)
const iso=t=>new Date(t).toISOString()
const fight=prices.cards[0].fights[0]
const f={...o.simple(fight),state:'in',r:1,clock:'1:47',winner:null}
const c={id:'9000',name:'Fighting test',date:iso(now-3600000),state:'in',fights:[f]}
const stats=(sig,attempts,kd=0)=>({sig,attempts,kd,head:sig-2,leg:1,body:1,td:0,tries:2,subs:1,ctrl:'0:17'})
const sample=(prior,r,x,y)=>{
 const doc={asof:iso(now),cards:[structuredClone(c)]}
 Object.assign(doc.cards[0].fights[0],{r,stats:[x,y],statsAt:doc.asof})
 return feed.trace(doc,prior)
}
let first=sample(null,1,stats(3,8),stats(2,7))
assert.equal(first.cards[0].fights[0].trace.length,1)
source.value=first;await o.poll(true)
let page=check(r.view())
assert(page.includes('Live estimate')&&page.includes('Fighting test'))
const initial=ctx.pre({...fight,date:c.date},5)
const q=m.liveUpdate(initial,0,[stats(16,26,1),stats(3,9)])
assert(q.p>initial.p)
assert.equal(m.liveUpdate(initial,0,null).p,m.update(initial,0,null).p)
const t=r.timing(initial,{...q,done:0})
assert(Math.abs(t.reduce((s,row)=>s+row[1],0)-1)<1e-10)
r.setDelay(60)
assert(r.masked());assert.equal(r.delay(),60)
assert.equal(r.buffer('league',{a:1}),null)
assert(!check(r.view()).includes('Fighting test'))
assert(!o.board().includes('Fighting test'))
now+=59000
assert.equal(r.buffer('league',{a:2}),null)
now+=1000
assert.deepEqual(r.buffer('league'),{a:1})
assert(check(r.view()).includes('Fighting test'))
const final=structuredClone(first)
Object.assign(final.cards[0].fights[0],{state:'post',winner:0,method:'KO/TKO',r:1})
final.asof=iso(now);final.cards[0].state='post'
source.value=final;await o.poll(true)
assert(!r.view().includes('Post-fight autopsy'))
now+=60000
assert(r.view().includes('Post-fight autopsy'))
r.setDelay(0);assert.equal(r.masked(),false)
r.protect(true)
assert(r.concealed()&&r.masked()&&r.delay()===0)
const shield=check(r.view())
assert(shield.includes('Reveal this fight')&&!shield.includes('Post-fight autopsy')&&!shield.includes('KO/TKO'))
r.reveal()
assert(check(r.view()).includes('Post-fight autopsy'))
r.protect(false)
assert.equal(r.masked(),false)
const next=sample(first,1,stats(13,28,1),stats(10,18))
now+=150000
const third=sample(next,2,stats(24,42,1),stats(24,36))
now+=120000
const fourth=sample(third,2,stats(29,52,1),stats(30,50))
const current=fourth.cards[0].fights[0]
assert.equal(current.trace.length,4)
const intervals=r.periods(current)
assert.equal(intervals.length,2)
assert.equal(r.pace(intervals,0).delta,-.5)
assert.equal(r.pace(intervals.slice(1),0),null)
const seq=r.series(current,initial,null,false)
assert.equal(seq.length,5)
assert.equal(r.series(current,initial,null,true).length,1)
assert.equal(r.timing(initial,seq.at(-1)).length,5)
const switched=structuredClone(fourth)
switched.cards[0].fights[0].ids[0]='78912'
feed.trace(switched,third)
assert.equal(switched.cards[0].fights[0].trace.length,1)
const ticket={status:'Open',stake:12,legs:[{aid:f.ids[1],bid:f.ids[0],id:f.id,event:c.id,date:c.date,rounds:5}]}
const changed=structuredClone(ticket);changed.legs[0].aid='7777'
assert.equal(r.matchTickets(c,f,[ticket,{...ticket,status:'Won'},changed]).length,1)
assert.equal(r.matchTickets(c,{...f,n:3},[ticket]).length,0)
source.value=fourth
await o.poll(true)
assert(check(r.view()).includes('−50%')||r.view().includes('-50%'))
source.value={...fourth,stale:true}
await o.poll(true)
assert(check(r.view()).includes('paused'))
r.select('event',prices.cards[0].id)
assert(check(r.view()).includes('Scheduled'))
r.select('event','')
let count=0
for(const row of replay.rows){
 const b=db.fights.find(v=>v.id===row.id)
 if(!b||rounds[b.id]?.length!==b.r)continue
 const past={b,rows:rounds[b.id],replay:row,side:0}
 const fight={state:'post',n:b.n}
 const pre=o.before({},fight,past),pts=r.series(fight,pre,past,false)
 assert.equal(pts.length,b.r)
 assert(Math.abs(row.p-pts[0].p)<1e-5)
 for(const p of pts){
  assert(p.p>=0&&p.p<=1&&p.finish>=0&&p.finish<=1)
  const bars=r.timing(pre,p)
  assert.equal(bars.length,b.n-p.done+1)
  assert(Math.abs(bars.reduce((s,x)=>s+x[1],0)-1)<1e-6)
 }
 count++
}
assert(count>800)
console.log('Ringside passes for '+count+' archived bouts, live updates, round pacing, scrub controls, delay transitions, stale guards, ticket IDs and replacement opponents.')

// Forward observations are generated only by the authenticated worker.
// First publication is fixed. Quotes and grades have separate fields so
// neither a later forecast nor a changed price can overwrite a prediction.
const EvidenceStore=(()=>{
 const path='evidence/ufc-v1.json',day=86400000
 const date=Date.parse,iso=t=>new Date(t).toISOString()
 const code=f=>[f.id,f.aid,f.bid].join('-')
 const valid=n=>Number.isSafeInteger(n)&&Math.abs(n)>=100&&Math.abs(n)<=100000
 const decimal=n=>1+(n>0?n/100:100/-n)
 const fair=(prices,j)=>{
  if(!Array.isArray(prices)||!prices.length||!prices.every(valid)||!valid(prices[j]))return null
  const implied=prices.map(p=>1/decimal(p)),sum=implied.reduce((s,p)=>s+p,0)
  return sum>=.99999&&sum<=1.5?implied[j]/sum:null
 }
 const fresh=(at,now)=>date(at)<=now&&now-date(at)<180000
 const allowed=f=>!f.manual&&!f.suspended&&!f.isSuspended&&!f.cancelled&&!f.closed&&!f.saved&&f.active!==false&&f.available!==false&&(!f.state||f.state==='pre')
 const pair=f=>f.book==='DraftKings'&&f.odds?.length===2&&f.odds.every(valid)
 // Keep a distinct schedule only when the provider supplies one. Card dates
 // are never converted into fabricated individual start times.
 function clocks(previous={},board={},now=Date.now()){
  const out=Object.fromEntries(Object.entries(previous||{}).filter(([,r])=>date(r.card)>now-120*day))
  if(board.origin==='saved'||board.stale)return out
  const progress=board.remaining||[]
  for(const c of [...board.cards||[],...progress])for(const f of c.fights||[]){
   if(!f.id||!f.aid||!f.bid||f.aid===f.bid||!Number.isFinite(date(c.date)))continue
   const id=code(f),current=out[id],prior=current?.card===c.date&&current.event===c.id?current:null
   if(prior&&date(prior.checked)>date(board.updated))continue
   const boutStart=date(f.boutStart)>date(c.date)&&date(f.boutStart)<=date(c.date)+12*3600000?f.boutStart:null
   const until=date(boutStart||c.date)
   const active=allowed(f)&&until>now&&fresh(board.updated,now)&&
    (date(c.date)>now||(progress.includes(c)&&fresh(board.calendarAsOf,now)&&date(board.calendarAsOf)>=date(c.date)))
   const q=active&&pair(f)&&fresh(f.asof,now)&&date(f.asof)<until&&
    (date(c.date)>now||date(f.asof)>=date(c.date))?{at:f.asof,odds:f.odds.slice(),source:f.source}:null
   const last=prior?.last&&date(prior.last.at)<until?prior.last:null
   out[id]={event:c.id,card:c.date,boutStart,checked:board.updated,names:[f.a,f.b],
    current:!!q,last:q&&(!last||date(last.at)<=date(q.at))?q:last,
    state:!allowed(f)?'Closed':!active?'Unconfirmed':q?'Observed':'No live quote'}
  }
  return out
 }
 function quote(f,r,now){
  if(!f||!allowed(f)||!pair(f)||!fresh(f.asof,now))return null
  let values,j=r.j,at=f.asof,source=f.source,open=null
  if(r.kind==='Moneyline'){
   values=f.odds
   if(f.open?.length===2&&f.open.every(valid))open={price:f.open[j],p:fair(f.open,j)}
  }else if(r.kind==='Method'){
   if(!fresh(f.propsAsOf,now)||!Array.isArray(f.props))return null
   values=[0,1].flatMap(i=>[0,1,2].map(k=>f.props[k]?.[i]))
   j=3*r.j+r.method;at=f.propsAsOf;source=f.propsSource
  }else if(r.kind==='Total'){
   const t=f.total
   if(t?.book!=='DraftKings'||t.round!==r.line||!fresh(t.asof,now)||t.prices?.length!==2)return null
   values=t.prices;at=t.asof;source=t.source
  }else return null
  if(!valid(values?.[j]))return null
  return {price:values[j],p:fair(values,j),at,source,open}
 }
 const lead=xs=>xs.slice().sort((a,b)=>b.p-a.p||a.key.localeCompare(b.key))[0]
 function inputRows(ev,c,now){
  const output=[],priced=new Set()
  if(ev.start!==c.date||!(date(ev.start)>now))return output
  for(const b of ev.bouts){
   const f=c.fights.find(f=>String(f.id)===b.id&&code(f)===[b.id,...b.ids].join('-'))
   if(!f||!allowed(f)||!pair(f)||!fresh(f.asof,now)||![3,5].includes(f.rounds))continue
   priced.add(b.id)
   const rows=ev.rows.filter(r=>r.fight===b.id)
   function emit(kind,r){
    if(!r||!Number.isFinite(r.p)||r.p<0||r.p>1)return
    const x={kind,fight:b.id,booking:code(f),pick:r.pick,matchup:b.names.join(' vs '),p:r.p,j:r.j,method:r.method,n:b.n,line:r.line}
    if(kind==='Moneyline'){
     const shadow=Object.fromEntries(Object.entries(b.shadow||{}).filter(([label,p])=>label.length<70&&Number.isFinite(p)&&p>=0&&p<=1)
      .map(([label,p])=>[label,r.j?1-p:p]))
     const blended=rows.find(v=>v.market==='DK blend ML'&&v.j===r.j)
     if(blended)shadow['DK blend']=blended.p
     if(Object.keys(shadow).length)x.shadow=shadow
    }
    const q=quote(f,x,now)
    output.push({...x,open:q?.open||null,entry:q,last:q,boutStart:f.boutStart||null})
   }
   emit('Moneyline',lead(rows.filter(r=>r.market==='Moneyline')))
   emit('Method',lead(rows.filter(r=>r.market==='Winner by method')))
   emit('Round',lead(rows.filter(r=>r.market==='Win in round')))
   // Match Octagon's constant-risk interpolation at the half-round boundary.
   const line=f.total?.round
   if(line>0&&line<b.n&&line%1===.5&&fresh(f.total.asof,now)&&f.total.book==='DraftKings'&&f.total.prices?.length===2&&f.total.prices.every(valid)){
    const rounds=rows.filter(x=>x.market==='Win in round')
    if(rounds.length===b.n*2){
     const survival=i=>1-rounds.filter(r=>r.method-9<=i).reduce((s,r)=>s+r.p,0)
     const over=Math.sqrt(Math.max(0,survival(Math.floor(line))*survival(Math.ceil(line))))
     emit('Total',{pick:(over>=.5?'Over ':'Under ')+line+' rounds',p:Math.max(over,1-over),line,j:+(over<.5)})
    }
   }
  }
  // Keep one representative two-leg call per event, never manufacture a
  // combined DK quote by multiplying the underlying prices.
  const combo=lead(ev.rows.filter(r=>r.market==='Parlay'&&r.legs?.length===2&&r.legs.every(l=>l.method===-1&&priced.has(l.fight))))
  if(combo)output.push({kind:'Parlay',fight:'card',pick:combo.pick,matchup:c.name,p:combo.p,legs:combo.legs,
   bookings:combo.legs.map(l=>code(c.fights.find(f=>String(f.id)===l.fight)))})
  return output
 }
 function grade(r,result){
  const o=result.outcomes[r.fight]
  if(r.kind==='Total'){
   if(o?.void||o?.n&&o.n!==r.n)return {status:'void',actual:o.actual}
   if(!Number.isFinite(o?.elapsed))return
   const d=o.elapsed-r.line*300
   return {status:d===0?'push':(d>0)===(r.j===0)?'hit':'miss',actual:o.actual}
  }
  const [v]=IRLMMA.grade({rows:[r],bouts:[{id:r.fight,n:r.n}]},result)
  return {status:v.status,actual:v.actual}
 }
 function update(doc,{board,forecasts=[],results=[],now=Date.now()}){
  let changed=false
  const records=doc.records||(doc.records={})
  const good=board&&board.origin!=='saved'&&!board.stale&&fresh(board.updated,now)
  const cards=good?[...board.cards||[],...board.remaining||[]]:[]
  const current=new Map(cards.map(c=>[String(c.id),c]))
  const scores=new Map(results.filter(x=>x.outcomes&&date(x.start)<=now).map(x=>[String(x.id),x]))
  const version='2.0'
  for(const ev of forecasts){
   const c=current.get(ev.id)
   if(!c||!date(c.date)||date(c.date)<=now)continue
   for(const x of inputRows(ev,c,now)){
    const key=[ev.id,ev.start,x.kind,x.booking||x.fight].join('/')
    if(records[key])continue
    records[key]={...x,event:ev.id,card:c.name,start:c.date,at:iso(now),version,status:'pending'}
    changed=true
   }
  }
  for(const r of Object.values(records)){
   const c=current.get(r.event),result=scores.get(r.event)
   if(r.status==='pending'&&c){
    const keys=r.bookings||[r.booking]
    if(c.date!==r.start||keys.some(k=>c.fights.some(f=>String(f.id)===k.split('-')[0]&&code(f)!==k))){
     r.status='void';r.actual='Booking changed';r.settled=iso(now);r.replaced=true;changed=true;continue
    }
    const f=c.fights.find(x=>code(x)===r.booking)
    if(f){
     const q=quote(f,r,now),cut=date(f.boutStart||c.date)
     if(f.boutStart&&r.boutStart!==f.boutStart){r.boutStart=f.boutStart;changed=true}
     if(q&&date(q.at)<cut&&cut>now&&(!r.last||date(q.at)>date(r.last.at))&&
       (date(c.date)>now||board.remaining?.includes(c)&&fresh(board.calendarAsOf,now)&&date(q.at)>=date(c.date))){
      r.last=q;changed=true
     }
    }
   }
   if(!result||r.replaced||!(date(r.at)<Math.min(date(r.start),date(result.start)))||Math.abs(date(r.start)-date(result.start))>3600000)continue
   const final=grade(r,result)
   if(!final||final.status==='pending'||r.status===final.status&&r.actual===final.actual)continue
   Object.assign(r,final,{settled:iso(now)});changed=true
  }
  if(changed)doc.updated=iso(now)
  return changed
 }
 async function record(b,args){
  if(!b)return
  for(let i=0;i<4;i++){
   const prior=await b.get(path),doc=prior?await prior.json():{}
   if(!update(doc,args))return
   const written=await b.put(path,JSON.stringify(doc),{onlyIf:prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}})
   if(written)return
  }
  throw Error('Concurrent evidence refresh')
 }
 async function route(b){
  const doc=await read(b,'evidence/ufc-v1')
  return json({updated:doc?.updated||null,rows:Object.values(doc?.records||{})})
 }
 return {clocks,record,route,update,quote,inputRows,fair}
})()

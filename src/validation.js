// Each forecast has one score per contest. Grade all outcomes together,
// including a draw. Half the sum preserves the usual binary Brier scale.
const Validation=(()=>{
 const version='40.0'
 const winner=r=>r.market==='Moneyline'||r.market==='Outright'
 const prob=p=>Number.isFinite(p)&&p>=0&&p<=1
 const sum=xs=>xs.reduce((s,x)=>s+x,0)
 const vector=p=>p.every(prob)&&Math.abs(sum(p)-1)<1e-5
 const brier=(p,y)=>sum(p.map((x,i)=>(x-Number(i===y))**2))/2
 const mean=(rs,k)=>rs.length?sum(rs.map(r=>r[k]))/rs.length:null
 const ordered=(a,b)=>Date.parse(a.start)-Date.parse(b.start)||String(a.id).localeCompare(String(b.id))
 function scoreRows(events,kind){
  const rows=[]
  for(const ev of events){
   if(!ev.settledAt||!(Date.parse(ev.capturedAt)<Date.parse(ev.start)))continue
   const groups=new Map(),base=new Map()
   for(const r of ev.rows||[]){
    if(r.market==='Baseline ML')base.set(r.fight+':'+r.j,r.p)
    if(!winner(r))continue
    const key=r.fight||''
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(r)
   }
   for(const [fight,batch] of groups){
    const field=batch[0].market==='Outright'
    if(field){
     const ids=new Set(batch.map(r=>r.entrant))
     if(ids.size!==batch.length||ids.size<2||ids.has(undefined))continue
    }else{
     const ix=batch.map(x=>x.j??x.side)
     if(kind&&ix.length!==(['soccer','rugby'].includes(kind)?3:2))continue
     if(![2,3].includes(ix.length)||!ix.every((_,i)=>ix.includes(i)))continue
    }
    const y=batch.findIndex(r=>r.status==='hit')
    const ps=batch.map(r=>r.p)
    if(!vector(ps)||y<0||!batch.every((r,j)=>j===y||r.status==='miss'))continue
    const old=batch.map(r=>r.control??base.get(r.fight+':'+r.j)),next=batch.map(r=>r.challenger??r.p)
    const raw=batch.map(r=>Math.abs(r.price)>=100&&Number.isFinite(r.price)?r.price<0?-r.price/(100-r.price):100/(100+r.price):null)
    const margin=sum(raw)
    const leader=ps.indexOf(Math.max(...ps))
    rows.push({start:ev.start,id:ev.id,fight,version:ev.version||'Earlier',
     p:ps[leader],hit:Number(leader===y),actual:brier(ps,y),
     base:vector(old)?brier(old,y):null,next:vector(next)?brier(next,y):null,
     market:raw.every(prob)?brier(raw.map(x=>x/margin),y):null})
   }
  }
  return rows
 }
 function paired(events,archived=[],kind){
  const rows=[...archived,...scoreRows(events,kind)].filter(r=>r.base!=null&&r.next!=null).sort(ordered)
  const sample=rows.filter(r=>r.version===version)
  const loses=rs=>mean(rs,'next')-mean(rs,'base')>.006
  const rollback=sample.length>=120&&loses(sample.slice(-120,-60))&&loses(sample.slice(-60))
  const groups=Array.from(new Set(rows.map(r=>r.version))).map(v=>{
   const rs=rows.filter(r=>r.version===v),matched=rs.filter(r=>r.market!=null)
   return {version:v,n:rs.length,old:mean(rs,'base'),candidate:mean(rs,'next'),used:mean(rs,'actual'),
     mk:mean(matched,'market'),vs:mean(matched,'actual'),priced:matched.length,
     delta:pairedLoss(rs.map(r=>({id:r.id,loss:r.next-r.base}))),
     marketDelta:pairedLoss(matched.map(r=>({id:r.id,loss:r.actual-r.market})))}
  })
  return {rollback,groups,reviewed:sample.length}
 }
 // Cluster uncertainty by event so bouts on one card are not treated as
 // independent cards. Do not report a precise interval for tiny samples.
 function bounds(rs,key,min=0){
  const clusters=new Map(),m=mean(rs,key)
  for(const r of rs)clusters.set(r.id,(clusters.get(r.id)||0)+r[key]-m)
  const k=clusters.size
  if(k<10)return null
  const radius=1.96*Math.sqrt(k/(k-1)*sum([...clusters.values()].map(x=>x*x)))/rs.length
  return [Math.max(min,m-radius),Math.min(1,m+radius)]
 }
 function pairedLoss(rows){
  return {mean:mean(rows,'loss'),interval:bounds(rows,'loss',-1)}
 }
 function report(rows){
  const rs=rows.slice().sort(ordered)
  const bins=Array.from({length:10},(_,i)=>{
   const xs=rs.filter(r=>Math.min(9,Math.floor(r.p*10))===i)
   return {i,n:xs.length,p:mean(xs,'p'),rate:mean(xs,'hit')}
  }).filter(x=>x.n)
  const trend=[]
  for(let end=rs.length;end>=30&&trend.length<6;end-=30){
   const part=rs.slice(end-30,end)
   trend.unshift({start:part[0].start,end:part.at(-1).start,brier:mean(part,'actual'),rate:mean(part,'hit')})
  }
  const delta=trend.length<2?null:trend.at(-1).brier-trend.at(-2).brier
  return {n:rs.length,events:new Set(rs.map(x=>x.id)).size,rate:mean(rs,'hit'),expected:mean(rs,'p'),
   brier:mean(rs,'actual'),interval:bounds(rs,'actual'),accuracyInterval:bounds(rs,'hit'),
   error:rs.length?sum(bins.map(x=>x.n*Math.abs(x.p-x.rate)))/rs.length:null,bins,trend,delta,flag:delta!=null&&delta>.03}
 }
 function movements(events,now=Date.now()){
  const list=[]
  for(const ev of events){
   const {first,latest}=ev.frames||{}
   if(!first||!latest||ev.settledAt||!(Date.parse(first.at)<Date.parse(latest.at)&&Date.parse(latest.at)<=now&&now<Date.parse(ev.start)))continue
   if(ev.dateOnly&&now>=Date.parse(ev.start.slice(0,10)+'T00:00Z')-14*3600000)continue
   const was=new Map((first.probabilities||first.r).map(([key,name,p])=>[key,{name,p}]))
   for(const x of ev.rows||[]){
    if(!winner(x)||x.secondary||!prob(x.p))continue
    const old=was.get(x.key)
    if(!old||old.name!==x.pick||!prob(old.p))continue
    const delta=Math.abs(x.p-old.p)
    if(delta<.03-1e-9)continue
    list.push({id:ev.id,fight:x.fight,title:x.matchup||ev.title,pick:x.pick,was:old.p,p:x.p,delta,first:first.at,at:latest.at,start:ev.start})
   }
  }
  return list.sort((a,b)=>b.delta-a.delta).slice(0,20)
 }
 function record(ev,old,at){
  const frames=old&&old.start===ev.start&&old.title===ev.title&&
   JSON.stringify(old.sides)===JSON.stringify(ev.sides)&&JSON.stringify(old.bouts?.map(x=>x.ids))===JSON.stringify(ev.bouts?.map(x=>x.ids))?{...old.frames}:{}
  const r=ev.rows.filter(r=>['Moneyline','Outright','Spread','Total'].includes(r.market)&&!r.secondary&&Number.isFinite(r.p)).map(x=>
   [x.key,x.pick,+x.p.toFixed(5),x.price??null,x.line??null])
  if(!r.length)return frames
  const gap=(Date.parse(ev.start)-at)/60000
  if(gap<=0)return frames
  // Save alternate sides as well, so a change of favorite compares the
  // same selection to itself. The snapshot table still presents leaders.
  const probabilities=ev.rows.filter(winner).filter(x=>prob(x.p)).map(x=>[x.key,x.pick,+x.p.toFixed(5)])
  const snap={at:new Date(at).toISOString(),r,probabilities,version:ev.version}
  if(!frames.first)frames.first=snap
  if(gap<=1440&&gap>60&&!frames.day)frames.day=snap
  if(gap<=60&&gap>5&&!frames.hour)frames.hour=snap
  frames.latest=snap
  return frames
 }
 function card(data){
  const tests=data.validation?.groups||[]
  if(!tests.length)return ''
  const f=n=>n==null?'—':n.toFixed(4)
  const range=x=>!x?'—':f(x.mean)+(x.interval?' ['+x.interval.map(f).join(', ')+']':'')
  return '<section class="irla-card"><h3>Version history · winner forecasts</h3>'+
   grid(['Version','Count','Prior','Candidate','Used','DK matched','Used / market'],tests.map(x=>[esc(x.version),x.n,f(x.old),f(x.candidate),f(x.used),x.priced,f(x.vs)+' / '+f(x.mk)]))+
   grid(['Version','Candidate minus prior','Used minus market'],tests.map(x=>[esc(x.version),range(x.delta),range(x.marketDelta)]))+
   '<p>Negative differences favor the first model. Approximate 95% intervals in brackets account for multiple contests on the same event and require at least ten events.</p>'+
   '<p>Half the sum of squared probability errors across every outcome, including draws. Lower is better. Only complete, settled comparisons enter this record. The market column uses matched, margin-adjusted prices.</p>'+
   (data.league==='ufc'?'':sub(data.learning?.rollback?'Previous model restored after two consecutive 60-game windows of higher error. Both models continue to run.':'Automatic review compares two consecutive 60-game windows. A candidate more than 0.006 worse in both windows reverts to the prior engine.'))+'</section>'
 }
 function history(ev){
  if(!ev.frames)return ''
  const seen=new Set(),rows=[]
  for(const [k,label] of [['first','First seen'],['day','Within 24h'],['hour','Within 1h'],['latest','Last seen']]){
   const x=ev.frames[k]
   if(!x||seen.has(x.at))continue
   seen.add(x.at)
   for(const [key,name,p,price,line] of x.r)rows.push([label,esc(when(x.at,'stamp')),esc(name)+(line!=null?' · '+line:''),pct(p),price==null?'—':am(price),esc(x.version||'—')])
  }
  return !rows.length?'':'<details class="irl-box"><summary>Pregame snapshots · '+seen.size+' recorded</summary>'+grid(['Window','Observed ET','Lead pick','Chance','DK','Version'],rows)+sub('Only actual pre-event observations appear. Last seen can precede the market close.')+'</details>'
 }
 return {version,paired,pairedLoss,scoreRows,report,movements,record,card,history}
})()

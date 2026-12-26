// Score identical binary questions on the same event, even when the two
// versions would choose different sides. The first side is fixed before play.
const Validation=(()=>{
 const version='33.1'
 function paired(events){
  const rows=[]
  for(const ev of events){
   if(!ev.settledAt||!(Date.parse(ev.capturedAt)<Date.parse(ev.start)))continue
   for(const r of ev.rows){
    if(r.market!=='Moneyline'||(r.j??r.side)!==0||!['hit','miss'].includes(r.status))continue
    const batch=ev.rows.filter(q=>q.market===r.market&&r.fight===q.fight)
    const base=ev.rows.find(q=>q.market==='Baseline ML'&&q.fight===r.fight&&q.j===0)
    const prev=r.control??base?.p,proposed=r.challenger??r.p,y=+(r.status==='hit')
    if(![prev,proposed].every(p=>Number.isFinite(p)&&p>=0&&p<=1))continue
    const raw=batch.every(x=>Number.isFinite(x.price)&&Math.abs(x.price)>=100)?batch.map(x=>x.price<0?-x.price/(100-x.price):100/(x.price+100)):[]
    const fair=raw.length>1?raw[batch.indexOf(r)]/raw.reduce((s,v)=>s+v,0):null
    rows.push({start:ev.start,id:ev.id,version:ev.version||'Earlier',base:(prev-y)**2,next:(proposed-y)**2,
     market:fair==null?null:(fair-y)**2,actual:(r.p-y)**2})
   }
  }
  rows.sort((a,b)=>a.start.localeCompare(b.start))
  const mean=(rs,key)=>rs.length?rs.reduce((s,x)=>s+x[key],0)/rs.length:null
  // Require two separate, consecutive losing windows and a minimum difference.
  // Never change the MMA or field model on the basis of a team-sport control.
  const sample=rows.filter(r=>r.version===version)
  const loses=rs=>mean(rs,'next')-mean(rs,'base')>.006
  const rollback=sample.length>=120&&loses(sample.slice(-120,-60))&&loses(sample.slice(-60))
  const groups=Array.from(new Set(rows.map(r=>r.version))).map(v=>{
   const rs=rows.filter(r=>r.version===v),matched=rs.filter(r=>r.market!=null)
   return {version:v,n:rs.length,old:mean(rs,'base'),candidate:mean(rs,'next'),used:mean(rs,'actual'),
     mk:mean(matched,'market'),vs:mean(matched,'actual'),priced:matched.length}
  })
  return {rollback,groups}
 }
 function record(ev,old,at){
  const frames=old&&old.start===ev.start&&old.title===ev.title&&
   JSON.stringify(old.sides)===JSON.stringify(ev.sides)&&JSON.stringify(old.bouts?.map(x=>x.ids))===JSON.stringify(ev.bouts?.map(x=>x.ids))?{...old.frames}:{}
  const r=ev.rows.filter(r=>['Moneyline','Outright','Spread','Total'].includes(r.market)&&!r.secondary&&Number.isFinite(r.p)).map(x=>
   [x.key,x.pick,+x.p.toFixed(5),x.price??null,x.line??null])
  if(!r.length)return frames
  const gap=(Date.parse(ev.start)-at)/60000
  if(gap<=0)return frames
  const snap={at:new Date(at).toISOString(),r,version:ev.version}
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
  return '<section class="irla-card"><h3>Version history · winner forecasts</h3>'+
   grid(['Version','Count','Prior','Candidate','Used','DK matched','Used / market'],tests.map(x=>[esc(x.version),x.n,f(x.old),f(x.candidate),f(x.used),x.priced,f(x.vs)+' / '+f(x.mk)]))+
   '<p>Mean squared error on the first listed side, lower is better. Market comparisons use the same complete two-sided or three-sided quotes with the margin removed. Counts exclude pushes and voids. Only the current review window is included.</p>'+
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
 return {version,paired,record,card,history}
})()

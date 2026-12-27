// Fork (BetLab): only compare the two predictions locked for the same contest.
// The external paper ledger is a separate population, never a source of user calls.
const ReportCard=(()=>{
 let job=0,sport='all',entries=null
 const clear=()=>typeof Viewing==='undefined'||!Viewing.on()
 const prob=x=>Number.isFinite(x)&&x>=0&&x<=1
 const count=x=>Number.isSafeInteger(x)&&x>=0
 const range=p=>Math.min(9,Math.floor(p*100/10+1e-10))
 function compare(rows,filter='all',now=Date.now()){
  const scored=[],seen=new Set()
  let pending=0,excluded=0
  for(const r of rows){
   if(!r||filter!=='all'&&filter!==r.league)continue
   const start=Date.parse(r.start),lock=Date.parse(r.lockedAt)
   const key=JSON.stringify([r.league,r.id])
   if(!r.id||!r.home||!r.away||!r.league||!(Date.parse(r.capturedAt)<=lock&&lock<start)||seen.has(key)||
      !Number.isInteger(r.percent)||r.percent<1||r.percent>99||r.percent===50||
      !prob(r.model)||r.model===.5){excluded++;continue}
   seen.add(key)
   if(!r.grade){pending++;continue}
   if(start>now||!['a','b'].includes(r.grade)){excluded++;continue}
   scored.push({start,lock,user:r.percent/100,model:r.model,y:+(r.grade==='a')})
  }
  scored.sort((a,b)=>b.start-a.start||b.lock-a.lock)
  return {scored,pending,excluded}
 }
 function stats(rows,side){
  const bins=new Map(),n=rows.length
  let wins=0,brier=0,total=0
  for(const r of rows){
   const p=r[side],c=Math.max(p,1-p),hit=Number((p>.5)===(r.y===1))
   const band=range(c),b=bins.get(band)||{n:0,w:0,sum:0}
   wins+=hit;brier+=(p-r.y)**2;total+=c
   b.n++;b.w+=hit;b.sum+=c;bins.set(band,b)
  }
  return {n,wins,accuracy:n?wins/n:null,brier:n?brier/n:null,confidence:n?total/n:null,
   bins:[...bins].sort(([a],[b])=>a-b).map(([band,b])=>({band,n:b.n,confidence:b.sum/b.n,accuracy:b.w/b.n}))}
 }
 function table(title,heads,rows){
  return '<table aria-label="'+esc(title)+'"><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+
   '</tr></thead><tbody>'+rows.map(([name,...cells])=>'<tr><th scope="row">'+esc(name)+'</th>'+cells.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 }
 function calibration(name,x){
  const body=x.bins.map(b=>[b.band*10+(b.band===9?'–100%':'–<'+(b.band+1)*10+'%'),b.n,pct(b.confidence),pct(b.accuracy)])
  const gap=x.confidence-x.accuracy
  const reading=x.n<10?'':sub(Math.abs(gap)<.0005?'Average confidence matched accuracy.':'Average confidence was '+N(100*Math.abs(gap),1)+' percentage points '+(gap>0?'above':'below')+' accuracy.')
  return panel(name+' calibration',sub('Average confidence '+pct(x.confidence)+' · Correct '+pct(x.accuracy))+reading+
   table(name+' confidence vs accuracy',['Range','Calls','Mean','Correct'],body))
 }
 function tally(name,x){
  return '<div><small>'+name+'</small><strong>'+pct(x.accuracy)+'</strong><div class="rc-bar" aria-hidden="true"><i style="width:'+pct(x.accuracy)+'"></i></div>'+
   '<b>'+x.wins+' of '+x.n+' correct</b><small>Brier '+N(x.brier,3)+'</small></div>'
 }
 function trend(scored){
  const n=Math.min(10,Math.floor(scored.length/2))
  if(n<3)return sub('Trends appear after six graded matchups.')
  const rows=[['You','user'],['BetLab','model']].map(([label,k])=>{
   const recent=stats(scored.slice(0,n),k),older=stats(scored.slice(n,n*2),k)
   return [label,pct(older.accuracy),pct(recent.accuracy),pp(recent.accuracy-older.accuracy)]
  })
  return '<h4>Accuracy trend</h4>'+table('Accuracy by event start time',['Calls','Prior '+n,'Last '+n,'Change'],rows)+
   '<small>Ordered by event start. Change is in percentage points.</small>'
 }
 function personal(data){
  if(!data)return panel('Private challenges',sub('Couldn’t load your predictions. Tap Refresh to try again.'))
  const {scored,pending,excluded}=compare(data,sport)
  const n=scored.length,me=stats(scored,'user'),model=stats(scored,'model')
  const summary='<small>'+n+' graded · '+pending+' pending'+(excluded?' · '+excluded+' excluded':'')+'</small>'
  if(!n)return panel('Private challenges',summary+sub(pending?'Your forecasts are locked. The first confirmed winner will unlock your comparison.':excluded?'Ties, voids and incomplete or even forecasts don’t count toward accuracy.':'Pick a winner in Beat the Model and set your confidence before seeing BetLab’s forecast. Return after the result to compare your predictions.'))
  const duel='<div class="rc-score">'+tally('You',me)+tally('BetLab',model)+'</div>'
  const key='Both records use the same matchups. If your predictions are well calibrated, about 7 of every 10 calls at 70% confidence should be correct. A lower Brier score means less error, with a larger penalty for confident misses.'
  return panel('Private challenges',summary+duel+(n<30?sub('Small sample. A few results can move these rates sharply.'):'')+trend(scored))+
   '<div class="rc-pair">'+calibration('Your',me)+calibration('Model',model)+'</div>'+
   sub(key+' Ties, voids and incomplete or even forecasts are excluded.')
 }
 // Best Bets supports historical accuracy and Brier, but its settlement rows
 // do not include the original model probabilities needed to plot calibration.
 const laneKey=row=>row.lane==='fightlab'?'ufc':row.lane
 function published(feed,filter){
  const metrics=feed?.metrics,lanes=Array.isArray(metrics?.lanes)?metrics.lanes:[]
  const rows=[]
  function add(name,v,error){
   if(!count(v?.wins)||!count(v.losses))return
   const n=v.wins+v.losses
   if(!n)return
   rows.push([name,v.wins+' / '+n,pct(v.wins/n),prob(error)?N(error,3):'—'])
  }
  if(filter==='all')add('Overall',metrics,metrics?.brier_model)
  for(const lane of lanes)if(lane&&(filter==='all'||laneKey(lane)===filter))add(lane.sport||lane.lane,lane,lane.brier)
  if(!rows.length&&Array.isArray(feed?.settled)){
   const played=feed.settled.filter(r=>r&&['win','loss'].includes(r.result)&&(filter==='all'||laneKey(r)===filter))
   const wins=played.filter(r=>r.result==='win').length
   add(filter==='all'?'Overall':played[0]?.sport,{wins,losses:played.length-wins},null)
  }
  if(!rows.length)return panel('Best Bets · paper record',sub('No graded paper picks available for this selection.'))
  const asof=Number.isFinite(Date.parse(feed.generated_at))?' · '+when(feed.generated_at)+' · '+when(feed.generated_at,'time')+' ET':''
  return panel('Best Bets · paper record','<small>Saved engine results'+asof+'</small>'+
   table('Published paper results',['Sport','Wins','Win rate','Brier'],rows)+
   sub('These are paper picks, separate from your private challenges. Win rate excludes pushes. Small samples can swing sharply after a single result.'))
 }
 function snapshot(){
  return (typeof Engine!=='undefined'&&Engine.feed)||globalThis.ENGINE_FEED_SNAPSHOT
 }
 function draw(){
  const body=el('rc-body')
  if(!body||!clear())return
  body.innerHTML=personal(entries)+published(snapshot(),sport)
 }
 function select(value){sport=value;draw()}
 async function load(id=++job){
  const box=el('rc-root')
  if(!box||id!==job||!clear())return
  box.setAttribute('aria-busy','true')
  let rows=null
  try{
   const result=await api('arena/challenge')
   if(Array.isArray(result?.rows))rows=result.rows
  }catch{}
  if(id!==job||el('rc-root')!==box||!clear())return
  entries=rows
  const feed=snapshot(),lanes=feed?.metrics?.lanes
  const ids=new Set((entries||[]).map(v=>v?.league))
  if(Array.isArray(lanes))for(const l of lanes)if(l&&(l.wins||l.losses))ids.add(laneKey(l))
  if(Array.isArray(feed?.settled))for(const r of feed.settled)if(r&&['win','loss'].includes(r.result))ids.add(laneKey(r))
  const choices=[['all','All sports'],...Arena.leagues().filter(([id])=>ids.has(id))]
  if(!choices.some(([k])=>k===sport))sport='all'
  if(!box.querySelector('select')){
   box.innerHTML='<div class="ar-controls"><select aria-label="Report sport" onchange="ReportCard.select(this.value)"></select>'+
    btn('Refresh','ReportCard.load()','subtle')+btn('Beat the Model',"Arena.open('challenge')",'primary')+
    '</div><div id="rc-body" aria-live="polite"></div>'
  }
  const selector=box.querySelector('select')
  selector.innerHTML=opts(choices,sport)
  draw()
  box.setAttribute('aria-busy','false')
 }
 function view(){
  const id=++job
  entries=null
  if(!clear())return ''
  queueMicrotask(()=>load(id))
  return '<div id="rc-root" class="ar-space">'+sub('Loading your predictions…')+'</div>'
 }
 return {view,load,select,compare,stats}
})()

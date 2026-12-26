// Read-only league comparison. Archived grades and replays stay separate.
const Observatory=(()=>{
 const leagues=[{id:'ufc',kind:'mma',label:'UFC'},...sportLeagues]
 const byId=new Map(leagues.map(x=>[x.id,x]))
 const hidden=()=>typeof Viewing!=='undefined'&&(Viewing.blind()||Viewing.safe())
 const field=c=>c.kind==='golf'||c.kind==='racing'
 const saved=new Map(),replays=new Map(),ttl=180000
 const rate=n=>Number.isFinite(n)?pct(n):'—'
 const loss=n=>Number.isFinite(n)?n.toFixed(4):'—'
 const signed=n=>(n>0?'+':'')+loss(n)
 const stamp=t=>t?esc(when(t,'stamp'))+' ET':'—'
 const mark=n=>Number.isFinite(n)?(n>0?'+':'')+N(n*100,1)+' pp':'—'
 const label=x=>x.label||x.id
 let chosen='ufc',mode='all',loading=false,refreshAt=0,fieldJob=0,working='',tableOpen=false
 const mount=id=>typeof document==='undefined'?null:document.getElementById(id)
 const live=id=>mount(id)?.isConnected===true
 const count=()=>[...saved.values()].filter(x=>!x.failed).length
 function changes(){
  if(hidden())return []
  const now=Date.now()
  return [...saved.values()].flatMap(x=>x.failed?[]:(x.changes||[]).filter(g=>
    Date.parse(g.start)>now&&Date.parse(g.at)<=now&&now-Date.parse(g.at)<=3*3600000)
   .map(g=>({...g,league:x.league,label:g.pick+' '+mark(g.p-g.was)})))
   .sort((a,b)=>b.delta-a.delta)
 }
 function movementRows(list){
  return list.map(g=>btn(byId.get(g.league).label+' · '+g.pick+'  '+rate(g.was)+' → '+rate(g.p)+' ('+mark(g.p-g.was)+')',
   "Observatory.match("+JSON.stringify(g.league)+","+JSON.stringify(g.id)+","+JSON.stringify(g.fight||'')+")",'text ob-move')+
   '<small>'+esc(g.title)+' · '+stamp(g.first)+' to '+stamp(g.at)+'</small>').join('')
 }
 function watchContent(){
  const list=changes().slice(0,3),n=count()
  return '<div class="ob-watch"><b>Across competitions</b><small>Winner forecasts moving at least 3 points since first capture. Last update within 3 hours.</small>'+
   (list.length?movementRows(list):sub(!n&&loading?'Checking saved forecasts…':'No recent shifts in '+n+' loaded competitions.'))+
   btn('Compare models','Observatory.go()','text')+'</div>'
 }
 function detail(c,d){
  if(d?.failed)return sub('Could not load this record. Refresh to try again.')
  if(!d)return sub('Reading saved forecasts…')
  const r=d.report,range=(xs,fn)=>xs?'95% range '+xs.map(fn).join(' – '):'Interval pending'
  const tile=(k,v,n)=>'<div><small>'+k+'</small><strong>'+v+'</strong><small>'+n+'</small></div>'
  const bars=r.trend.map(x=>'<div><b>'+loss(x.brier)+'</b><i style="height:'+Math.max(2,Math.round(72*x.brier))+'px"></i><small>'+esc(when(x.end))+'</small></div>').join('')
  const warning=d.restored?'Previous engine restored after two weaker 60-game windows.':r.flag?'Review this model. Its last 30 decisions scored more than 0.03 worse than the preceding 30.':''
  return '<div class="ob-stamp"><span>'+r.events+' graded events · '+d.upcoming+' upcoming · Last capture '+stamp(d.capture)+'</span>'+
   '<a href="#irl/'+c.id+'">Results archive ↗</a></div>'+
   (d.pendingArchives?sub('Partial coverage. '+d.pendingArchives+' older events still need archive recovery.'):'')+
   (warning?'<p class="ob-warn">'+warning+'</p>':'')+
   '<div class="ob-tiles">'+tile('Winner forecasts',r.n,r.n?'Recorded before play':'Awaiting settled results')+
   tile('Hit rate',rate(r.rate),range(r.accuracyInterval,rate))+tile('Brier score',loss(r.brier),range(r.interval,loss))+
   tile('Calibration error',rate(r.error),'Expected '+rate(r.expected))+'</div>'+
   (r.n?'<details><summary>Calibration and trend</summary>'+grid(['Confidence','Count','Predicted','Observed'],r.bins.map(b=>[b.i*10+'–'+(b.i+1)*10+'%',b.n,rate(b.p),rate(b.rate)]))+
    (bars?'<div class="ob-bars">'+bars+'</div>'+sub('Brier score for each group of 30 decisions, oldest to newest. Lower is better.'):'')+
    sub(r.delta==null?'Trend comparison needs 60 decisions.':'Latest 30 vs previous 30 · '+signed(r.delta))+ '</details>':
    sub('No complete winner forecasts are graded yet. Missing data is excluded from the comparison.'))+
   (d.comparison.groups.length?'<details><summary>Versions and matched markets</summary>'+Validation.card({league:c.id,validation:d.comparison,learning:{rollback:d.restored}})+'</details>':'')+
   (field(c)?'<div class="ob-field" id="ob-field">'+replayContent(c)+'</div>':'')+
   (changes().some(x=>x.league===c.id)?'<details><summary>Model watch</summary>'+movementRows(changes().filter(x=>x.league===c.id))+'</details>':'')
 }
 function comparison(){
  const rows=leagues.filter(x=>{
   const d=saved.get(x.id)
   return mode==='all'||mode==='rated'&&d?.report?.n||mode==='review'&&(d?.report?.flag||d?.restored)||mode==='field'&&field(x)
  })
  const data=rows.map(c=>{
   const d=saved.get(c.id),r=d?.report
   const status=d?.failed?'Unavailable':!r?'Fetching':d.restored?'Prior restored':r.flag?'Review':r.delta!=null?signed(r.delta):r.n?'Under 60':'Awaiting results'
   return [btn(label(c),"Observatory.pick('"+c.id+"')",c.id===chosen?'primary':'text'),r?.n??'—',rate(r?.rate),loss(r?.brier),rate(r?.error),status]
  })
  return '<div class="ar-controls">'+[['all','All'],['rated','With results'],['field','Golf & racing'],['review','Needs review']].map(([k,s])=>btn(s,"Observatory.filter('"+k+"')",mode===k?'primary':'subtle')).join('')+'</div>'+
   (data.length?grid(['Competition','Count','Hit rate','Brier','Cal. error','30 vs 30'],data):sub('No matching records.'))
 }
 function panelBody(){
  const c=byId.get(chosen)
  return '<div class="ob-toolbar"><div><small>Forward record · '+count()+' of '+leagues.length+' loaded</small><h2>Model intelligence</h2></div><div class="ar-controls">'+
   '<select aria-label="Model competition" onchange="Observatory.pick(this.value)">'+opts(leagues.map(x=>[x.id,label(x)]),chosen)+'</select>'+
   btn(loading?'Loading…':'Refresh','Observatory.refresh()','subtle')+'</div></div>'+
   detail(c,saved.get(chosen))+
   '<details id="ob-compare" '+(tableOpen?'open':'')+' ontoggle="Observatory.toggle(this.open)"><summary>Compare all '+leagues.length+' competitions</summary><div id="ob-table">'+comparison()+'</div></details>'+
   '<details><summary>How to read these numbers</summary>'+sub('Each complete matchup or field counts once. The hit rate uses the highest forecast. Brier scores use half the sum of squared errors for all possible winners, including draws. Calibration error is the average absolute gap between predictions and hit rates across ten probability bands, weighted by count.')+
   sub('Compare a competition against its own history. Field sizes and draw rules change the difficulty. Approximate 95% intervals group outcomes by event and require at least ten events. The 30-decision warning is a review signal. Automatic team-model reversion has separate two-window safeguards.')+'</details>'
 }
 function paint(force=false){
  const a=mount('ob-models'),w=mount('ob-watch')
  if(hidden()){
   if(w)w.innerHTML=''
   if(a)a.innerHTML=''
   return
  }
  if(a?.isConnected){
   if(force||!a.querySelector('.ob-toolbar'))a.innerHTML=panelBody()
   else{
    const progress=a.querySelector('.ob-toolbar small')
    if(progress)progress.textContent='Forward record · '+count()+' of '+leagues.length+' loaded'
    const table=mount('ob-table')
    if(table&&tableOpen)table.innerHTML=comparison()
   }
  }
  if(w?.isConnected)w.innerHTML=watchContent()
 }
 async function load(force=false){
  if(loading||hidden()||(!live('ob-models')&&!live('ob-watch'))||!force&&Date.now()<refreshAt)return
  loading=true
  const queue=[chosen,...leagues.map(c=>c.id).filter(id=>id!==chosen)]
  const worker=async()=>{
   while(queue.length&&!hidden()&&(live('ob-models')||live('ob-watch'))){
    const id=queue.shift()
    try{
     const d=await api('irl/'+id+'?observatory=1')
     if(!d?.report||d.league!==id)throw Error('Missing grade history')
     saved.set(id,d)
    }catch{saved.set(id,{league:id,failed:true})}
    if(id===chosen||queue.length%6===0)paint(id===chosen)
   }
  }
  try{
   await Promise.all(Array.from({length:3},worker))
   if(!queue.length)refreshAt=Date.now()+(count()===leagues.length?ttl:60000)
  }finally{loading=false;paint(true)}
 }
 function view(){
  if(hidden())return ''
  queueMicrotask(()=>load())
  return '<section id="ob-models" class="panel ob-models">'+panelBody()+'</section>'
 }
 function watch(){
  if(hidden())return ''
  queueMicrotask(()=>load())
  return '<div id="ob-watch">'+watchContent()+'</div>'
 }
 function pick(id){
  if(hidden()||!byId.has(id))return
  if(id!==chosen){working='';fieldJob++}
  chosen=id;paint(true)
  mount('ob-models')?.scrollIntoView?.({block:'start',behavior:'smooth'})
 }
 function go(id){
  if(hidden())return
  if(byId.has(id))pick(id)
  Arena.open('models')
 }
 function match(league,id,fight){
  if(hidden()||!byId.has(league))return
  if(league==='ufc')return Arena.fight(fight)
  Sports.open(league,'board',id)
 }
 function replayContent(c){
  const result=replays.get(c.id),busy=working===c.id
  const lead='<div class="ob-toolbar"><b>Historical field replay</b>'+btn(busy?'Simulating…':result?'Run again':'Compare both engines','Observatory.replay()','subtle')+'</div>'
  if(!result||busy)return lead+sub(busy?'Walking through earlier finishes…':'Compare both versions on the same recorded fields. Replays stay separate from forward results.')
  if(result.failed)return lead+sub('Saved field data could not be loaded.')
  const rows=result.tests,avg=LeagueModel.avg
  if(!rows.length)return lead+sub('Too few complete fields with at least five returning entrants.')
  const top=rows.filter(x=>x.current.top!=null)
  const delta=Validation.pairedLoss(rows.map(r=>({id:r.id,loss:r.current.brier-r.old.brier})))
  const scores=['current','old'].map(k=>[k==='current'?'Current':'Prior',rate(avg(rows.map(x=>x[k].hit))),loss(avg(rows.map(x=>x[k].brier))),top.length?loss(avg(top.map(x=>x[k].top))):'—'])
  return lead+grid(['Engine','Winner hit rate','Brier','Top 5 MSE'],scores)+
   sub('Current minus prior Brier · '+signed(delta.mean)+(delta.interval?' · approximate 95% interval ['+delta.interval.map(loss).join(', ')+']':' · fewer than ten events for an interval'))+
   sub(rows.length+' of '+result.available+' fields qualified · '+result.runs+' trials per model and event. Top five covers '+top.length+' fields with exactly five qualifying places. Each event has equal weight.')+
   sub('Historical participant lists may differ from the original entry lists. Only earlier finishes inform both models. These samples cannot establish a durable edge.')+
   '<details><summary>Inspect individual events</summary>'+grid(['Event','Entrants','Returning','Winner','Current pick','Prior pick'],rows.map(x=>[esc(x.title),x.n,x.known,esc(x.winner),esc(x.current.leader)+' · '+rate(x.current.p),esc(x.old.leader)+' · '+rate(x.old.p)]))+'</details>'
 }
 async function replay(){
  const c=byId.get(chosen)
  if(hidden()||!field(c)||working===chosen)return
  working=chosen
  const uid=++fieldJob
  paint(true)
  try{
   const board=await api('sports/'+c.id+'/board?cached=1')
   const task=LeagueModel.fieldReplay(c,board.events||[])
   for(;;){
    if(uid!==fieldJob||hidden()||!live('ob-models'))return
    const stop=performance.now()+10
    do{
     const step=task.next()
     if(step.done){replays.set(c.id,step.value);return}
    }while(performance.now()<stop)
    await new Promise(resolve=>setTimeout(resolve,0))
   }
  }catch{replays.set(c.id,{failed:true})}
  finally{if(uid===fieldJob){working='';paint(true)}}
 }
 function filter(k){mode=k;const box=mount('ob-table');if(box&&!hidden())box.innerHTML=comparison()}
 return {view,watch,changes,pick,filter,go,match,replay,refresh:()=>load(true),toggle:v=>{tableOpen=v;if(v)filter(mode)}}
})()

// The public comparison has no journal reads. Risk scenarios use the active
// profile in memory only, and never submit a grade, selection or transaction.
const Evidence=(()=>{
 const markets=['Moneyline','Method','Total','Round','Parlay']
 const labels={Moneyline:'Winner',Method:'Winner & method',Total:'Total rounds',Round:'Winner & round',Parlay:'Two-leg parlay'}
 const onMarket={Moneyline:'Highest win probability per bout. Market comparisons remove the margin from each matched two-sided line.',
  Method:'Highest of six winner and method outcomes. A market probability requires all six DraftKings prices.',
  Round:'The most likely fighter and finishing round, including the chance of reaching a decision as a losing outcome. Specific round prices may be unavailable.',
  Total:'The favored side at the first posted half-round line. The model assumes constant risk within each round. An exact boundary is excluded as a push.',
  Parlay:'Highest modeled two-favorite probability among the ranked two-leg moneyline combinations. No combined price is inferred.'}
 const sum=(xs,fn=x=>x)=>xs.reduce((s,x)=>s+fn(x),0)
 const avg=(xs,fn)=>xs.length?sum(xs,fn)/xs.length:null
 const rated=r=>['hit','miss'].includes(r.status)
 const y=r=>+(r.status==='hit')
 const brier=(rs,get=r=>r.p)=>avg(rs,r=>(get(r)-y(r))**2)
 const loss=(rs,get=r=>r.p)=>avg(rs,r=>-Math.log(Math.max(1e-12,y(r)?get(r):1-get(r))))
 const usd=v=>v==null?'—':dollars(v/100)
 const stamp=d=>d?when(d,'stamp')+' ET':'—'
 const score=n=>n==null?'—':N(n,4)
 const safeLabel=l=>String(l.label||l.name||'Selection')
 const uid=l=>l.league?l.event:'ufc/'+String(l.id)
 const label=l=>l.match||(l.a&&l.b?l.a+' vs '+l.b:l.other?l.name+' vs '+l.other:safeLabel(l))
 const rng=()=>{let seed=6373;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
 const sorted=xs=>xs.sort((a,b)=>a-b)
 const qtile=(xs,p)=>xs[Math.floor((xs.length-1)*p)]
 const metric=(name,v,hint='',tone='')=>'<div class="ev-m"><small>'+esc(name)+'</small><b class="'+tone+'">'+esc(v)+'</b>'+(hint?'<small>'+esc(hint)+'</small>':'')+'</div>'
 const bar=(p,tone='')=>'<div class="ev-line '+tone+'"><i style="width:'+Math.max(0,Math.min(100,(p||0)*100))+'%"></i></div>'
 const action=(name,code,cl='subtle')=>btn(name,'Evidence.'+code,cl)
 const badge=()=>'<div class="ev-hint"><span>Only moneyline singles qualify for a cash plan. Props and parlays stay paper-only.</span>'+btn('Forward results',"Arena.open('evidence')",'text')+'</div>'
 let cache=null,attempt=0,market='Moneyline',version='all',period=0,count=12,focus='all',loading=false,failed=false
 // Resample full fight cards, not individual picks. A paired comparison uses
 // the same card and the same question for the model and the market.
 function interval(rows,fn){
  const blocks=new Map()
  for(const r of rows){
   if(!blocks.has(r.event))blocks.set(r.event,{n:0,s:0})
   const x=blocks.get(r.event);x.n++;x.s+=fn(r)
  }
  const xs=[...blocks.values()]
  if(xs.length<10)return null
  const rnd=rng(),runs=[]
  for(let i=0;i<1000;i++){
   let n=0,s=0
   for(let j=0;j<xs.length;j++){const x=xs[Math.floor(rnd()*xs.length)];s+=x.s;n+=x.n}
   runs.push(s/n)
  }
  sorted(runs)
  return [qtile(runs,.025),qtile(runs,.975)]
 }
 // v39 stored the entry as a placeholder in last. Compare only a genuinely
 // later observation before the verified cutoff, including unchanged prices.
 function later(r){
  const q=r.last,t=Date.parse(q?.at),cut=Date.parse(r.boutStart||r.start)
  if(Number.isSafeInteger(q?.price)&&dec(q.price)&&t>Date.parse(r.entry?.at||r.at)&&t<cut&&t<=Date.now())
   return {...q,gap:(cut-t)/60000}
 }
 const minutes=v=>v<1?'<1 min':Math.floor(v)+' min'
 function report(rows){
  const rs=rows.filter(rated),priced=rs.filter(r=>Number.isFinite(r.entry?.price)&&dec(r.entry.price))
  const clv=priced.filter(later),lags=sorted(clv.map(r=>later(r).gap))
  const returns=r=>y(r)*dec(r.entry.price)-1
  const match=k=>{
   const qs=rs.filter(r=>Number.isFinite(r[k]?.p)&&(k!=='last'||later(r)))
   const price=r=>r[k].p
   return {n:qs.length,model:brier(qs),market:brier(qs,price),log:loss(qs),logMarket:loss(qs,price),
    ci:interval(qs,r=>(r.p-y(r))**2-(price(r)-y(r))**2)}
  }
  const bins=Array.from({length:10},(_,i)=>{
   const picks=rs.filter(r=>Math.min(9,Math.floor(10*r.p))===i)
   return {n:picks.length,i,expected:avg(picks,r=>r.p),actual:avg(picks,y)}
  }).filter(b=>b.n)
  return {n:rs.length,cards:new Set(rs.map(r=>r.event)).size,pending:rows.filter(r=>r.status==='pending').length,
   expected:avg(rs,r=>r.p),wins:sum(rs,y),accuracy:avg(rs,y),brier:brier(rs),log:loss(rs),accRange:interval(rs,y),
   roi:avg(priced,returns),roiRange:interval(priced,returns),priced:priced.length,clv:avg(clv,r=>dec(r.entry.price)/dec(r.last.price)-1),
   clvN:clv.length,entryOnly:priced.length-clv.length,medianGap:lags.length?qtile(lags,.5):null,within15:lags.filter(t=>t<=15).length,bins,comparison:['open','entry','last'].map(match)}
 }
 function shadow(rows){
  const closed=rows.filter(rated),keys=[...new Set(rows.flatMap(x=>Object.keys(x.shadow||{})))]
  if(!keys.length)return ''
  const samples=keys.map(k=>{
   const match=closed.filter(r=>Number.isFinite(r.shadow?.[k])),p=r=>r.shadow[k]
   return [esc(k),match.length,score(brier(match,p)),score(brier(match)),score(loss(match,p)),pct(avg(match,r=>+(p(r)>=.5===!!y(r))))]
  })
  return '<details class="ev-box"><summary>Parallel models · '+keys.length+' tracked</summary>'+grid(['Model','Graded','Brier','Main model','Log loss','Hit rate'],samples)+sub('Each row compares the same graded fights. The main model score uses just that row’s sample. Parallel estimates are recorded before the card and cannot change a ticket.')+'</details>'
 }
 const age=t=>Math.floor((Date.now()-Date.parse(t))/1000)
 let followRequest=null
 function follow(id,a,b,side,targetPrice){
  followRequest={id:String(id),a,b,side,targetPrice}
 }
 function clearWatch(){followRequest=null;draw()}
 function watchCard(){
  if(!followRequest)return ''
  const {id,a,b,side,targetPrice}=followRequest
  const ls=[...board?.cards||[],...board?.remaining||[]].flatMap(c=>c.fights.filter(f=>String(f.id)===id&&(!a||a===f.a&&b===f.b)).map(f=>({c,f})))
  const {f,c}=ls.length===1?ls[0]:{}
  const key=f?[f.id,f.aid,f.bid].join('-'):''
  const x=board?.boutClocks?.[key],cut=x?.boutStart||c?.date
  const live=board?.origin!=='saved'&&!board?.stale&&f&&x?.card===c.date&&x.current&&x.last&&age(x.last.at)>=0&&age(x.last.at)<180&&Date.parse(cut)>Date.now()
  const j=side==='b'?1:0,amount=live?x.last.odds[j]:null
  const pick=j?(f?.b||b):(f?.a||a)
  const heading=pick?esc(pick)+' · DraftKings alert':'DraftKings price alert'
  const state=!f?'The original matchup is no longer listed.':!live?'No fresh pre-bout price can be confirmed.':targetPrice==null?'Latest observed price':amount>=targetPrice?'Target still met':'Price moved below target'
  return '<div id="ev-watch">'+panel(heading,'<div class="ev-columns">'+metric('Current price',am(amount),state)+
   metric('Target',am(targetPrice),cut?(x?.boutStart?'Scheduled bout · ':'Card fallback · ')+stamp(cut):'Check the current booking')+'</div>'+
   sub('Matchup · '+esc([a||f?.a,b||f?.b].filter(Boolean).join(' vs ')||'Unavailable')+(live?' · Observed '+esc(stamp(x.last.at)):'')+'. Verify availability in DraftKings.'),action('Dismiss','clearWatch()','text'))+'</div>'
 }
 function clocks(){
  const now=Date.now(),liveBoard=typeof board!=='undefined'?board:null,seen=new Set()
  if(!liveBoard)return ''
  const rows=[]
  for(const c of [...liveBoard.remaining||[],...liveBoard.cards||[]]){
   for(const f of c.fights){
    const key=[f.id,f.aid,f.bid].join('-'),x=liveBoard.boutClocks?.[key]
    if(!x||x.card!==c.date||seen.has(key))continue
    seen.add(key)
    const d=x.boutStart||x.card,exact=!!x.boutStart
    const live=liveBoard.origin!=='saved'&&!liveBoard.stale&&x.current&&x.last&&age(x.last.at)>=0&&age(x.last.at)<180&&Date.parse(d)>now
    const state=Date.parse(d)<=now?'Window closed':live?'Checked '+age(x.last.at)+'s ago':liveBoard.origin==='saved'?'Saved only':x.current?'Expired':x.state
    rows.push([esc(f.a+' vs '+f.b),esc(stamp(d)),exact?'Bout schedule':'Card fallback',live?x.last.odds.map(am).join(' / '):'—',esc(state)])
   }
  }
  return '<details id="ev-clocks" class="ev-box"'+(liveBoard.remaining?.length?' open':'')+'><summary>Pre-bout price checks · '+rows.length+' tracked</summary>'+
   sub('A separate start requires a unique time and pre-fight status from the provider. Without both, tracking stops at card start. In-progress cards only show verified future bouts. Quotes expire after three minutes.')+
   (rows.length?grid(['Matchup','Cutoff ET','Clock','DK pair','Status'],rows):note('No verified bout clocks in this snapshot.'))+'</details>'
 }
 const subset=()=> (cache?.rows||[]).filter(r=>(version==='all'||String(r.version)===version)&&(!period||Date.parse(r.at)>=Date.now()-period*86400000))
 const selected=()=>subset().filter(r=>r.kind===market)
 const ledgerRows=()=>selected().filter(r=>focus==='all'||focus==='graded'&&rated(r)||focus===r.status)
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 function entry(r){
  const last=later(r)
  const quote=q=>q?.price?am(q.price)+(q.p!=null?' · '+pct(q.p):''):'—'
  const status={pending:'Pending',hit:'Hit',miss:'Miss',void:'Void',push:'Push'}[r.status]||'Pending'
  return '<details class="ev-record"><summary><span>'+esc(r.pick)+'<small>'+esc(r.matchup)+' · '+esc(when(r.start))+'</small></span><b>'+pct(r.p)+'</b><span class="'+(r.status==='hit'?'green':r.status==='miss'?'red':'')+'">'+status+'</span></summary>'+
   '<div class="ev-columns"><div>'+kv('Frozen',esc(stamp(r.at)))+kv('Forecast version',esc(r.version))+kv('Cutoff',esc(stamp(r.boutStart||r.start)))+kv('Clock',r.boutStart?'Individual bout':'Card start')+'</div><div>'+
   kv('DK opener',quote(r.open))+kv('First observation',quote(r.entry))+kv('Later quote',last?quote(last):r.entry?'Entry only':'—')+kv('Later quote time',esc(stamp(last?.at)))+kv('Before cutoff',last?esc(minutes(last.gap)):'—')+'</div></div>'+
   (r.shadow?'<details class="ev-shadow"><summary>Frozen parallel estimates</summary>'+grid(['System','For this selection'],Object.entries(r.shadow).map(([key,p])=>[esc(key),pct(p)]))+'</details>':'')+
   (r.actual?sub('Result · '+esc(r.actual)):sub('Awaiting a confirmed outcome.'))+
   (r.entry?.at?sub('Entry price seen '+esc(stamp(r.entry.at))+' via DraftKings on ESPN.'):sub('No matched price at capture. Excluded from paper returns.'))+'</details>'
 }
 // The historical subset is explicitly labeled and never joined to forward rows.
 function replay(){
  if(typeof FightReplay==='undefined'||typeof weights==='undefined'||typeof historyDB==='undefined'||!historyDB?.fights||!weights?.cases)return ''
  const openings=new Map(weights.cases.filter(x=>x[4]===1&&dec(x[2])&&dec(x[3])).map(x=>[x[0],[x[2],x[3]]]))
  const rows=[]
  for(const r of FightReplay.rows()){
   if(!openings.has(r.id)||![1,-1].includes(r.f.w))continue
   const prices=openings.get(r.id),j=+(r.p<.5),p=j?1-r.p:r.p
   const fair=(1/dec(prices[j]))/(1/dec(prices[0])+1/dec(prices[1]))
   rows.push({event:r.f.e,p,open:{p:fair},day:r.date,status:j===1-r.y?'hit':'miss',price:prices[j]})
  }
  if(!rows.length)return ''
  const model=brier(rows),book=brier(rows,r=>r.open.p)
  const accuracy=avg(rows,y)
  const returns=avg(rows,r=>y(r)?MoneyMath.gain(100,r.price)/100:-1)
  return '<div class="ev-history"><div class="eyebrow">Separate historical replay · moneylines</div>'+
   '<h3>'+sum(rows,y)+' of '+rows.length+' winners · '+pct(accuracy)+'</h3>'+
   '<p>Only archived DraftKings openers from '+esc(when(rows.at(-1).day))+' through '+esc(when(rows[0].day))+'. These retrospective results never enter the forward totals.</p>'+
   '<div class="ev-columns"><div>'+kv('Model Brier',score(model))+bar(model/.5)+'</div><div>'+kv('Market Brier',score(book))+bar(book/.5,'alt')+'</div></div>'+
   '<div class="ev-axis"><span>Lower is better · $1 per model favorite · '+pct(returns,2)+' paper ROI</span>'+btn('Review replay',"go('audit')",'text')+'</div></div>'
 }
 function content(){
  const rows=subset(),chosen=selected(),r=report(chosen),logs=ledgerRows()
  const versions=[...new Set((cache?.rows||[]).map(x=>String(x.version)))]
  const ci=(xs,fmt=pct)=>xs?fmt(xs[0])+' to '+fmt(xs[1]):'Needs 10 graded cards'
  const set=(name,values,v)=>'<select aria-label="'+name+'" onchange="Evidence.filter(this.dataset.field,this.value)" data-field="'+({Window:'period',Version:'version',Outcome:'focus'}[name])+'">'+opts(values,v)+'</select>'
  const identity='<div class="ev-head"><div><div class="eyebrow">UFC · DraftKings only</div><h2>Forward scorecard</h2><p>First published call for each market. Frozen before the card.</p></div><div class="ev-actions">'+
   set('Window',[[0,'All dates'],[30,'Last 30 days'],[90,'Last 90 days'],[365,'Last year']],period)+set('Version',[['all','All versions'],...versions.map(x=>[x,'v'+x])],version)+action(loading?'Checking…':'Refresh','reload()')+'</div></div>'
  const nav='<div class="ev-nav">'+markets.map(k=>'<button aria-pressed="'+(k===market)+'" onclick="Evidence.filter(\'market\',\''+k+'\')"><small>'+esc(labels[k])+'</small><b>'+rows.filter(x=>x.kind===k&&rated(x)).length+' graded</b><small>'+(k==='Moneyline'?'Winner model':'Paper only')+'</small></button>').join('')+'</div>'
  const blank=!cache&&!failed?'Reading recorded estimates…':failed?'Could not refresh the archive. '+(cache?'The earlier snapshot remains below.':'Try refreshing again.'):!chosen.length?'No eligible forecasts in this view yet. Recording starts when the worker sees a fresh two-sided DraftKings quote before the card. Old results cannot be backfilled.':''
  const metrics='<div class="ev-metrics">'+
   metric('Graded',r.n+' / '+chosen.length,r.pending+' pending · '+(chosen.length-r.n-r.pending)+' void or push')+
   metric('Hit rate',pct(r.accuracy),'Expected '+pct(r.expected))+
   metric('Brier error',score(r.brier),'Log loss '+score(r.log))+
   metric('Paper ROI',pct(r.roi),r.priced+' priced outcomes',color(r.roi))+
   metric('Line value',pct(r.clv),r.clvN+' later observations',color(r.clv))+'</div>'
  const paired=grid(['DK reference','Paired','Model Brier','DK Brier','Model log loss','DK log loss','95% Brier gap'],r.comparison.map((x,i)=>[['Posted opener','At capture','Latest later quote'][i],x.n,score(x.model),score(x.market),score(x.log),score(x.logMarket),ci(x.ci,score)]))
  const bins=r.bins.map(x=>'<div class="ev-bin"><b>'+x.i*10+'–'+(x.i+1)*10+'%</b><span>'+bar(x.expected)+bar(x.actual,'alt')+'</span><span>'+pct(x.expected)+' / '+pct(x.actual)+'</span><small>'+x.n+' calls</small></div>').join('')
  return identity+watchCard()+clocks()+nav+(blank?note(blank):'')+(market==='Moneyline'&&!r.n?replay():'')+metrics+
   '<div class="ev-hint"><span>'+esc(onMarket[market])+'</span><b>'+esc(cache?.updated?'Updated '+stamp(cache.updated):'No archive timestamp')+'</b></div>'+
   panel('Model vs. DraftKings',paired+
    '<div class="ev-hint"><b>'+r.clvN+' of '+r.priced+' graded entry prices rechecked</b><span>'+r.entryOnly+' entry only · '+r.within15+' within 15 minutes of cutoff'+
    (r.medianGap!=null?' · Median lead '+esc(minutes(r.medianGap)):'')+'</span></div>'+sub('Lower scores are better. Each pair covers the same selections with the sportsbook margin removed. Negative gaps favor the model. A later quote requires a second observation before the cutoff, even if odds are unchanged. A provider’s official closing price may differ. The paired table also requires a complete set of prices.'))+
   panel('Calibration',bins||sub('Forecast bands will appear after results are confirmed.'),
    '<span class="ev-legend"><i></i>Model <i></i>Actual</span>')+
   '<div class="ev-columns">'+metric('95% hit rate interval',ci(r.accRange),r.cards+' graded cards')+metric('95% paper ROI interval',ci(r.roiRange),'One equal paper unit per priced call')+'</div>'+
   (market==='Moneyline'?shadow(chosen):'')+
   panel('Forecast ledger',logs.slice(0,count).map(entry).join('')+(logs.length>count?action('Show 12 more','more()'):'')+(!logs.length?sub('No matching observations.'):''),
    '<div class="ev-actions">'+set('Outcome',[['all','All results'],['pending','Pending'],['graded','Graded'],['hit','Hit'],['miss','Miss'],['void','Void'],['push','Push']],focus)+(logs.length?action('CSV','csv()'):'')+'</div>')+
   '<details class="ev-box"><summary>How to read the scorecard</summary>'+sub('Every row starts with a verified DraftKings winner pair. A different market can still lack a quote. Unpriced calls count for forecast accuracy only. No sportsbook account or private bet history is used.')+
   sub('An opener is the provider’s posted price. The first observation is the price when FightLab froze the call. Line value uses entry decimal odds divided by the later decimal odds, minus one. A positive value means the entry would have paid more.')+
   sub('The 95% intervals use 1,000 resamples of whole cards after ten distinct graded cards, preserving dependencies within each event. The selected window uses freeze time. Paper results assume one unit on every priced call in the selected market. They exclude pushes, voids, fees and the ability to execute a quote.')+
   sub('Brier is the mean squared probability error. Log loss penalizes confident misses more heavily. The ledger tests the forecast, independently of any personal picks or bet-sizing rule.')+'</details>'
 }
 function draw(){const n=el('ev-report');if(n)n.innerHTML=content()}
 function filter(k,v){
  if(k==='market'&&markets.includes(v))market=v
  if(k==='period')period=Number(v)
  if(k==='version')version=v
  if(k==='focus')focus=v
  count=12;draw()
 }
 async function reload(recheck=true){
  if(loading)return
  const id=++attempt
  loading=true;failed=false;draw()
  try{
   if(recheck)await refresh(false)
   const x=await api('evidence')
   if(!Array.isArray(x.rows))throw Error('Invalid response')
   if(id===attempt)cache=x
  }catch{failed=true}
  finally{loading=false;draw()}
 }
 function tick(){
  if(document.hidden)return
  const watched=el('ev-watch')
  if(watched&&followRequest)watched.outerHTML=watchCard()
  const box=el('ev-clocks')
  if(!box||!box.open)return
  const next=clocks()
  if(next)box.outerHTML=next.replace('class="ev-box"><summary>','class="ev-box" open><summary>')
 }
 if(typeof window!=='undefined'&&window.location&&document.addEventListener)setInterval(tick,15000)
 function view(){
  queueMicrotask(()=>{if(el('ev-report'))reload(false)})
  return '<div id="ev-report" class="ev">'+content()+'</div>'
 }
 function csv(){
  const lines=[['Card','Bout','Card start','Bout start','Version','Captured','Market','Selection','Model probability','DK open','Open probability','DK entry','Entry seen','Entry probability','DK later','Later seen','Later probability','Minutes to cutoff','Grade','Actual']]
  for(const r of ledgerRows())lines.push([r.card,r.matchup,r.start,r.boutStart,r.version,r.at,r.kind,r.pick,r.p,r.open?.price,r.open?.p,r.entry?.price,r.entry?.at,r.entry?.p,later(r)?.price,later(r)?.at,later(r)?.p,later(r)?.gap,r.status,r.actual])
  const cell=v=>typeof v==='number'?String(v):'"'+(/^[\s]*[=+@-]/.test(v||'')?"'":'')+String(v??'').replace(/"/g,'""')+'"'
  const url=URL.createObjectURL(new Blob([lines.map(l=>l.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='FightLab-forward-'+market+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 // All money below is integer cents. A ticket can be linked to several
 // matchups, but its stake and payout enter the portfolio exactly once.
 const stakeSum=ts=>sum(ts,t=>t.risk)
 function dependencies(ts){
  const groups=new Map()
  ts.forEach((t,i)=>{
   const used=new Set()
   for(const [n,l] of t.legs.entries()){
    const id=uid(l)
    if(!groups.has(id))groups.set(id,{id,title:label(l),league:l.league||'ufc',refs:[],risk:0,tickets:[]})
    const x=groups.get(id)
    x.refs.push({i,n,l})
    if(used.has(id))continue
    used.add(id);x.risk+=t.risk;x.tickets.push(i)
   }
  })
  return [...groups.values()].sort((a,b)=>b.risk-a.risk||b.tickets.length-a.tickets.length)
 }
 const matchName=l=>l.a&&l.b?[l.a,l.b]:l.j===2?String(l.other||'').split(' vs '):
  (l.j===1?[l.other,l.name]:[l.name,l.other]).map((s,i)=>String(s||'Side '+(i+1)).split(' · ')[0])
 function outcomes(group){
  const {refs,league}=group
  const base=[['pending','Unresolved'],['void','Void / refund']]
  if(league!=='ufc'){
   if(refs.every(x=>!x.l.manual&&!x.l.prop&&['a','b','draw','spreadA','spreadB','over','under'].includes(x.l.key)))return [...base,['score','Enter final score']]
   return [...base,['manual','Set selection results']]
  }
  const l=refs[0].l
  if(refs.some(x=>!selection(x.l)||x.l.aid&&l.aid&&[x.l.aid,x.l.bid].join()!==[l.aid,l.bid].join()))return [...base,['manual','Set selection results']]
  const sides=matchName(l),props=refs.some(x=>x.l.method>=0)
  const detailed=refs.some(x=>x.l.method>=10),n=refs.find(x=>x.l.rounds)?.l.rounds===5?5:3
  return [...base,...['a','b'].flatMap((k,i)=>{
   const name=sides[i]||'Side '+(i+1)
   if(!props)return [[k,name+' wins']]
   return [[k+'2',name+' by decision'],[k+'t',name+' by early technical decision'],...[0,1].flatMap(m=>
    Array.from({length:detailed?n:1},(_,j)=>[k+m+(detailed?j+1:''),name+(m?' by submission':' by KO/TKO/DQ')+(detailed?' · R'+(j+1):'')]))]
  }),['draw','Draw at final bell'],['nc','No contest']]
 }
 function resolveLeg(l,state={}){
  const {result:o,a,b,manual}=state
  const verdict=ok=>ok?'won':'lost'
  if(!o||o==='pending')return 'pending'
  if(o==='void'||o==='nc')return 'void'
  if(o==='manual')return manual?.get(safeLabel(l))||'pending'
  if(l.manual||l.prop)return 'pending'
  if(o==='score'){
   if(!['a','b','draw','spreadA','spreadB','over','under'].includes(l.key))return 'pending'
   if(![a,b].every(n=>Number.isFinite(n)&&n>=0))return 'pending'
   if(l.key==='draw')return verdict(a===b)
   if(['a','b'].includes(l.key))return a===b&&!l.threeWay?'void':verdict(l.key==='a'?a>b:b>a)
   if(!Number.isFinite(l.line))return 'pending'
   const x=['over','under'].includes(l.key)?(a+b-l.line)*(l.key==='over'?1:-1):(a-b)*(l.key==='spreadA'?1:-1)+l.line
   return x===0?'void':verdict(x>0)
  }
  const [side,how,r]=o,method=l.method??-1
  if(!ufcTypes.has(method)||![4,5].includes(method)&&![0,1].includes(l.j))return 'pending'
  if(method===4||method===5)return verdict((method===4)===(o==='draw'||how==='2'))
  if(o==='draw')return method===-1?'void':'lost'
  if(l.j!==+(side==='b'))return 'lost'
  if(method===-1)return 'won'
  if(method===3)return verdict(how==='0'||how==='1')
  if(method>=10)return verdict(Number(r)===method-9)
  return verdict(method===(how==='t'?2:Number(how)))
 }
 // Classify only structured, unsettled legs. Names on a matchup describe
 // involvement, while a direct stake requires a selection on that participant.
 const foldName=name=>String(name||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'')
 function propInfo(l){
  if(!l.prop||!['over','under'].includes(l.key))return
  const m=String(l.label||'').match(/^(.+?) · (.+) (over|under) ([+-]?\d+(?:\.\d+)?)$/i)
  if(m&&m[3].toLowerCase()===l.key&&Number.isFinite(+m[4]))return {name:m[1],market:m[2],line:+m[4]}
 }
 function parties(l){
  if(l.manual)return []
  const prop=propInfo(l)
  if(l.prop)return prop?[{name:prop.name,direct:true,role:'Player'}]:[]
  const sides=l.league?[l.a,l.b]:matchName(l)
  const side=l.league?['a','spreadA'].includes(l.key)?0:['b','spreadB'].includes(l.key)?1:-1:l.j
  return sides.map((name,j)=>({name,identity:j?l.bid:l.aid,direct:j===side,role:l.league?'Side':'Fighter'}))
   .filter(x=>typeof x.name==='string'&&foldName(x.name)&&!/^Side [12]$/.test(x.name))
 }
 function exposure(tickets){
  const groups=new Map(),unknown=[]
  tickets.forEach((t,i)=>{
   t.legs.forEach((l,j)=>{
    if(t.grades?.[j]&&t.grades[j]!=='pending')return
    const names=parties(l)
    if(!names.length)unknown.push({i,j})
    for(const a of names){
     const league=l.league||'ufc',key=JSON.stringify([league,a.role,a.identity?'id/'+a.identity:'name/'+foldName(a.name)])
     if(!groups.has(key))groups.set(key,{league,name:a.name,role:a.role,tickets:[],risk:0,direct:0,backed:[],events:new Set()})
     const g=groups.get(key)
     if(!g.tickets.includes(i)){g.tickets.push(i);g.risk+=t.risk}
     if(a.direct&&!g.backed.includes(i)){g.backed.push(i);g.direct+=t.risk}
     g.events.add(uid(l))
    }
   })
  })
  return {rows:[...groups.values()].sort((a,b)=>b.risk-a.risk||b.direct-a.direct||a.name.localeCompare(b.name)),unknown}
 }
 const ufcTypes=new Set([-1,0,1,2,3,4,5,10,11,12,13,14])
 function selection(l){
  if(l.manual||!uid(l))return
  if(!l.league){
   const method=l.method??-1
   if(!l.id||!ufcTypes.has(method)||([4,5].includes(method)?l.j!==2:![0,1].includes(l.j)))return
   if(method>=10&&(![3,5].includes(l.rounds)||method-9>l.rounds))return
   return {type:'fight',side:l.j,method}
  }
  const line=l.line
  if(l.prop){
   const p=propInfo(l)
   if(p)return {type:'prop',market:[foldName(p.name),p.market.toLowerCase()],side:l.key,line:p.line}
  }else if(['a','b','draw'].includes(l.key))return {type:'winner',side:l.key}
  else if(['spreadA','spreadB'].includes(l.key)&&Number.isFinite(line))return {type:'spread',side:l.key==='spreadA'?'a':'b',line}
  else if(['over','under'].includes(l.key)&&Number.isFinite(line))return {type:'total',side:l.key,line}
 }
 function incompatible(a,b){
  const x=a.bet,y=b.bet
  if(x.type==='fight'&&y.type==='fight'){
   const n=a.l.rounds||b.l.rounds||3
   const refs=[a,b].map(v=>({...v,l:{...v.l,rounds:n}}))
   const opts=outcomes({league:'ufc',refs})
   if(opts.some(([o])=>refs.every(z=>resolveLeg(z.l,{result:o})==='won')))return ''
   if(x.side!==y.side&&x.side<2&&y.side<2)return 'Opposite winners'
   return 'Incompatible method, round or distance'
  }
  if(x.type===y.type&&['prop','total'].includes(x.type)&&x.side!==y.side&&JSON.stringify(x.market)===JSON.stringify(y.market)){
   const [over,under]=x.side==='over'?[x,y]:[y,x]
   if(over.line>=under.line)return x.type==='prop'?'Opposing player totals':'Opposing totals'
  }
  if([x,y].every(z=>['winner','spread'].includes(z.type))&&x.side!==y.side){
   if(x.type===y.type&&x.type==='winner')return 'Opposite winners'
   if((x.line||0)+(y.line||0)<=0)return 'Incompatible sides or spreads'
  }
  return ''
 }
 function contradictions(tickets){
  const pairs=[],review=[]
  for(const group of dependencies(tickets)){
   const unique=new Map(),sides=[new Set(),new Set()],rounds=new Set()
   for(const ref of group.refs){
    const {l,i,n}=ref
    if(tickets[i].grades?.[n]&&tickets[i].grades[n]!=='pending')continue
    const bet=selection(l)
    if(!bet){review.push(ref);continue}
    if(!l.prop){
     if(!l.league&&l.rounds)rounds.add(l.rounds)
     if(l.aid)sides[0].add(String(l.aid))
     if(l.bid)sides[1].add(String(l.bid))
    }
    const key=JSON.stringify(bet)
    if(!unique.has(key))unique.set(key,{l,bet,tickets:new Set(),refs:[]})
    const x=unique.get(key);x.tickets.add(i);x.refs.push(ref)
   }
   const entries=[...unique.values()]
   if(sides.some(s=>s.size>1)||rounds.size>1){
    for(const x of entries)review.push(...x.refs)
    continue
   }
   for(const [i,a] of entries.entries())for(const b of entries.slice(i+1)){
    const reason=incompatible(a,b)
    if(!reason)continue
    const ids=[...new Set([...a.tickets,...b.tickets])]
    const onRow=x=>({label:safeLabel(x.l),tickets:[...x.tickets],risk:sum([...x.tickets],j=>tickets[j].risk)})
    pairs.push({reason,title:group.title,league:group.league,left:onRow(a),right:onRow(b),risk:sum(ids,j=>tickets[j].risk)})
   }
  }
  return {pairs:pairs.sort((a,b)=>b.risk-a.risk),review}
 }
 function riskChecks(tickets){
  const {pairs,review}=contradictions(tickets),people=exposure(tickets),total=stakeSum(tickets)
  const bubbles=ids=>ids.map(i=>'<span class="ev-ticket '+(tickets[i].preview?'ev-add':'')+'">T'+(i+1)+'</span>').join(' ')
  const row=z=>'<div><small>'+esc(z.label)+'</small><b>'+usd(z.risk)+'</b><div class="ev-links">'+bubbles(z.tickets)+'</div></div>'
  const results=pairs.map(x=>'<details class="ev-record"><summary><span>'+esc(x.title)+'<small>'+esc(x.reason)+'</small></span><b>'+esc(x.league.toUpperCase())+'</b><span>'+usd(x.risk)+'</span></summary>'+
    '<div class="ev-columns">'+row(x.left)+row(x.right)+'</div></details>').join('')
  const info=results||sub('No mutually exclusive selections detected among supported open legs.')
  const warnings=review.length?'<details class="ev-box"><summary>Review '+review.length+' unresolved or unmatched legs</summary>'+
   review.map(r=>'<small>T'+(r.i+1)+' · '+esc(safeLabel(r.l))+'</small>').join('')+'</details>':''
  const peopleRows=people.rows.map(x=>[esc(x.name)+'<br><small>'+esc(x.league.toUpperCase())+' · '+x.events.size+' event'+(x.events.size===1?'':'s')+'</small>',
   usd(x.direct),usd(x.risk),pct(x.risk/Math.max(1,total),1)+bar(x.risk/Math.max(1,total)),bubbles(x.tickets)])
  return panel('Opposing selections · '+pairs.length,info+warnings+sub('Both sides cannot win together under standard settlement. These may be intentional hedges. Linked stakes overlap and are not projected losses. Refunds and pushes can change the result.'))+
   panel('Athlete and team exposure',(peopleRows.length?grid(['Participant','Direct','Linked','Share','Tickets'],peopleRows):sub('No matched participants.'))+
    sub('Direct counts selections on the participant. Linked includes opponents and totals. Each open or preview stake counts once per participant, even on a parlay. Rows overlap. Player props use the recorded player name.'+
    (people.unknown.length?' '+people.unknown.length+' unidentified legs excluded.':'')))
 }
 function scenario(tickets,states){
  const rows=tickets.map(t=>{
   const grades=t.legs.map((l,i)=>t.grades?.[i]&&t.grades[i]!=='pending'?t.grades[i]:resolveLeg(l,states.get(uid(l))))
   const result=BankDesk.projected(t,grades)
   if(result.status==='Won'&&!grades.includes('void')){
    const precise=BankDesk.returned(t.risk,t.legs.map(l=>l.odds))
    if(precise!=null&&Math.abs(precise-t.risk*t.d)<1&&t.ticketOdds==null)result.value=precise
   }
   const net=result.value==null?null:result.value-t.risk
   return {t,grades,net,status:result.status==='Won'&&net==null?'Needs price':result.status}
  })
  const locked=sum(rows,x=>x.net??0),remaining=sum(rows,x=>x.net==null?x.t.risk:0)
  return {rows,locked,remaining,partial:rows.some(x=>x.net==null),voided:rows.filter(x=>x.status==='Void').length}
 }
 function before(k,rows,legs,amount){
  const base=stakeSum(rows),add=Math.round(amount*100),events=new Set(legs.map(uid))
  const overlap=rows.filter(t=>t.legs.some(l=>events.has(uid(l))))
  const preview=contradictions(overlap.concat({k,legs,risk:add})).pairs.filter(x=>x.left.tickets.includes(overlap.length)||x.right.tickets.includes(overlap.length))
  return '<div class="ev-before"><small>Open stakes across sports</small><b>'+usd(base)+' → '+usd(base+add)+'</b>'+
   (overlap.length?'<small>'+overlap.length+' linked · '+usd(stakeSum(overlap)+add)+' after adding this slip</small>':'')+
   (preview.length?'<small>'+preview.length+' opposing selection'+(preview.length===1?'':'s')+' · '+esc(preview[0].reason)+'. Check any intended hedge.</small>':'')+
   btn('Test outcomes',"Arena.open('risk')",'text')+'</div>'
 }
 // Preserve within-day dependency by resampling a complete day, not tickets.
 const dayKey=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 function curve(records,horizon=30,stress=0){
  const days=new Map()
  for(const t of records){
   if(!['Won','Lost','Cashed out'].includes(t.status))continue
   const time=Number(t.settledAt||t.placedAt||t.id)
   if(!(time>0&&time<8640000000000000))continue
   const k=dayKey.format(time)
   days.set(k,(days.get(k)||0)+t.profit)
  }
  const sample=[...days.values()],rnd=rng(),n=sample.length
  if(n<5)return {n}
  const simulations=[],timeline=Array.from({length:horizon+1},()=>[])
  for(let i=0;i<2000;i++){
   let total=-stress,high=0,peak=stress
   timeline[0].push(total)
   for(let t=1;t<=horizon;t++){
    total+=sample[Math.floor(rnd()*n)]
    high=Math.max(high,total);peak=Math.max(peak,high-total);timeline[t].push(total)
   }
   simulations.push(peak)
  }
  sorted(simulations)
  const bands=timeline.map(xs=>{sorted(xs);return [.05,.5,.95].map(v=>qtile(xs,v))})
  return {n,bands,median:qtile(simulations,.5),adverse:qtile(simulations,.95)}
 }
 function rangeChart(bands){
  const max=Math.max(100,...bands.flat()),min=Math.min(0,...bands.flat())
  const point=(i,v)=>[N(12+i/(bands.length-1)*576,1),N(10+130*(max-v)/(max-min),1)].join(',')
  const path=k=>bands.map((xs,i)=>point(i,xs[k]))
  const zero=point(0,0).split(',')[1]
  return '<svg class="ev-chart" viewBox="0 0 600 156" role="img" aria-label="Simulated cumulative net, median and fifth to ninety-fifth percentile band"><line x1="12" y1="'+zero+'" x2="588" y2="'+zero+'" stroke="var(--soft)" stroke-dasharray="4 6"/>'+
   '<polygon points="'+path(0).concat(path(2).reverse()).join(' ')+'" fill="var(--g)" opacity=".14"/><polyline points="'+path(1).join(' ')+'" fill="none" stroke="var(--g)" stroke-width="3"/></svg>'+
   '<div class="ev-axis"><span>Start '+usd(bands[0][1])+'</span><span>Day '+(bands.length-1)+' · '+usd(bands.at(-1)[0])+' to '+usd(bands.at(-1)[2])+'</span></div>'
 }
 // The optional practice book is isolated from real accounts and limits.
 function example(){
  const a={id:'ex1',j:0,a:'Blue',b:'Red',name:'Blue',method:-1,odds:120}
  const b={id:'ex2',j:0,a:'Silver',b:'Gold',name:'Silver',method:-1,odds:100}
  const c={league:'nfl',event:'nfl/example',match:'East vs West',a:'East',b:'West',label:'East ML',key:'a',odds:-125}
  const d={league:'nba',event:'nba/example',match:'North vs South',a:'North',b:'South',label:'Over 212.5',key:'over',line:212.5,odds:-110}
  const row=(risk,legs)=>({risk,legs,d:legs.reduce((s,l)=>s*dec(l.odds),1),k:+!!legs[0].league})
  const open=[row(1000,[a]),row(500,[{...a,name:'Blue by KO/TKO',method:0,odds:300}]),row(300,[a,b]),row(500,[c]),row(200,[c,d])]
  const preview=[{...row(200,[{...a,j:1,name:'Red',odds:-150}]),preview:'Example slip'}]
  const settled=[-700,480,200,-100,380,-600,300,200,-400,420,80,100,-220,-130,140].map((profit,i)=>({profit,status:profit>0?'Won':'Lost',id:Date.UTC(2025,0,i+1)}))
  return {open,preview,settled}
 }
 let practice=false,include=true,horizon=30,stress=false,states=new Map(),groups=[],previewIndex=0
 function portfolio(){
  if(practice)return example()
  const all=BankDesk.records(),preview=[]
  if(typeof slip!=='undefined'&&slip.length&&stake>0&&calc().d){
   preview.push({...BankDesk.packed(0,{legs:slip,stake,d:calc().d}),preview:'UFC slip'})
  }
  const sports=typeof Sports!=='undefined'&&Sports.riskSlip?.()
  if(sports?.legs?.length&&sports.stake>0&&sports.gross>0)preview.push({...BankDesk.packed(1,sports),preview:'Sports slip'})
  for(const t of all)if(t.status==='Draft')preview.push({...t,preview:'Draft '+(preview.length+1)})
  return {open:all.filter(t=>t.status==='Open'),preview,settled:all.filter(t=>['Won','Lost','Cashed out'].includes(t.status))}
 }
 function controls(x,i,tickets){
  const value=states.get(x.id)||{},choices=outcomes(x),extra=[]
  const prompt=(k,title)=>'<label>'+esc(title)+'<input type="number" min="0" step="any" inputmode="decimal" value="'+(Number.isFinite(value[k])?value[k]:'')+'" onchange="Evidence.setScore('+i+',\''+k+'\',this.value)"></label>'
  const l=x.refs[0].l
  if(value.result==='score')extra.push(prompt('a',l.a||'First team'),prompt('b',l.b||'Second team'))
  if(value.result==='manual')for(const name of new Set(x.refs.map(y=>safeLabel(y.l)))){
   const index=x.refs.findIndex(y=>safeLabel(y.l)===name)
   extra.push('<label>'+esc(name)+'<select onchange="Evidence.setLeg('+i+','+index+',this.value)">'+opts([['pending','Pending'],['won','Won'],['lost','Lost'],['void','Void']],value.manual?.get(name))+'</select></label>')
  }
  const linked=x.tickets.map(n=>'<span class="ev-ticket '+(tickets[n].preview?'ev-add':'')+'">T'+(n+1)+'</span>').join('')
  const ratio=x.risk/Math.max(1,stakeSum(tickets))
  return '<div class="ev-dep"><div><small>'+esc(x.league.toUpperCase())+' · '+x.tickets.length+' ticket'+(x.tickets.length>1?'s':'')+'</small><strong>'+esc(x.title)+'</strong><div class="ev-links">'+linked+'</div></div>'+
   '<div class="ev-share"><b>'+usd(x.risk)+'</b><small>'+pct(ratio,0)+' of open stakes</small>'+bar(ratio,x.tickets.length>1?'alt':'')+'</div>'+
   '<div><select aria-label="'+esc('Outcome for '+x.title)+'" onchange="Evidence.setOutcome('+i+',this.value)">'+opts(choices,value.result||'pending')+'</select>'+
   (extra.length?'<div class="ev-custom">'+extra.join('')+'</div>':'')+'</div></div>'
 }
 function limits(d,forecast){
  const row=(title,limit,used,add=0)=>'<div><div class="ev-axis"><b>'+esc(title)+'</b><span>'+usd(used+add)+' / '+usd(limit)+'</span></div>'+bar((used+add)/limit,used+add>=limit?'danger':'')+'</div>'
  const caps=d.caps.map(([name,max,value])=>row(name,max,value,name==='Daily net loss'?0:forecast?.risk||0))
  const single=Number.isFinite(d.single)?kv('Per ticket',usd(d.single)):''
  return panel('Limits across sports',(d.reason?note(esc(d.reason)):'')+single+
   (caps.length?'<div class="ev-caps">'+caps.join('')+'</div>':sub('No daily, weekly or open-stake limits set.'))+
   sub('Limits apply to this profile across sports. Only settled losses count toward the daily loss limit. Planning limits do not change sportsbook settings.'),
   btn('Edit limits','BankDesk.settings()','subtle'))
 }
 function riskContent(){
  const ready=AccountJournal.ready(0)&&AccountJournal.ready(1)
  const head='<div class="ev-head"><div><div class="eyebrow">'+(practice?'Sample tickets · isolated':'Private · all sports')+'</div><h2>Portfolio risk</h2><p>Test one outcome across every linked ticket.</p></div><div class="ev-actions">'+
   action(practice?'Return to my tickets':'Try example','demo()')+(practice?'':action('Refresh','syncRisk()'))+'</div></div>'
  if(!ready&&!practice)return head+note('Waiting for both journals before combining open positions. Refresh to retry or explore the example.')
  const {open,preview,settled}=portfolio(),beforeSum=stakeSum(open)
  if(previewIndex>=preview.length)previewIndex=0
  const candidate=preview[previewIndex],next=include?candidate:null,after=next?open.concat(next):open
  groups=dependencies(after)
  const beforeMax=dependencies(open)[0]?.risk||0,total=stakeSum(after)
  const primary=groups[0],linked=groups.filter(x=>x.tickets.length>1)
  const results=scenario(after,states),base=scenario(open,states)
  const charts=curve(settled,horizon,stress?total:0)
  const select=preview.length?'<label class="ev-choice">Compare open tickets with<select onchange="Evidence.preview(this.value)">'+opts([[-1,'Open tickets only'],...preview.map((t,i)=>[i,t.preview+' · '+usd(t.risk)+' · '+t.legs.map(safeLabel).join(' + ')])],next?previewIndex:-1)+'</select></label>':sub('To test a new position, add a stake to a slip or save a draft.')
  const flow=(l,v,w,caption)=>metric(l,usd(v)+(next?' → '+usd(w):''),caption)
  const snapshot='<div class="ev-metrics ev-trio">'+flow('Open stakes',beforeSum,total,open.length+' open'+(next?' + 1 preview':''))+
   flow('Largest linked stake',beforeMax,primary?.risk||0,primary?.title||'No open events')+flow('Resolved net',base.locked,results.locked,usd(results.remaining)+' still unresolved')+'</div>'
  const warning=next&&!practice&&next.risk>Math.min(BankDesk.available(next.k).room,BankDesk.available(next.k).single)?note('This preview exceeds available funds or a personal limit. No ticket was added.'):''
  const source=practice?'<div class="ev-hint"><b>Practice example</b><span>Illustrative matchups, balances and outcomes. No journal changes.</span></div>':''
  const rows=results.rows.map(({t,grades,status,net},i)=>['<span class="ev-ticket '+(t.preview?'ev-add':'')+'">T'+(i+1)+'</span>'+(t.preview?' Preview':''),
   t.legs.map((l,j)=>esc(safeLabel(l))+' <small>'+esc(grades[j])+'</small>').join('<br>'),usd(t.risk),esc(status),'<b class="'+color(net)+'">'+usd(net)+'</b>'])
  const profiles=groups.length?panel('Matchup dependencies',sub('A parlay links the full stake to each event. Rows overlap. Change a result to reprice every affected ticket below.')+
   groups.map((x,i)=>controls(x,i,after)).join(''),action('Reset results','reset()','text'))+
   panel('What each ticket returns',grid(['Ticket','Leg results','Stake','Status','Net'],rows)+
    '<div class="ev-hint"><b>'+esc(results.partial?'Net so far':'Net after stakes')+' '+usd(results.locked)+'</b><span>'+usd(results.remaining)+' unresolved · '+results.voided+' refunded</span></div>'+
    sub('A loss ends its ticket. Voided legs drop out at the remaining leg prices. Manual markets need a result per selection. Two-way ties are treated as refunds. Check the book’s actual grading.')):
   panel('No open positions',sub('Your own ticket map will appear here. Try three linked fight bets and two sports tickets without touching your journal.'),action('Load example','demo()','primary'))
  const history=BankDesk.summarize(settled)
  const stressControl='<div class="ev-actions"><select aria-label="Drawdown horizon" onchange="Evidence.setDays(this.value)">'+opts([[7,'7 days'],[30,'30 days'],[90,'90 days']],horizon)+'</select></div>'
  const chart=panel('Drawdown scenarios',
   '<div class="ev-hint"><span>Largest historical drop <b>'+usd(history.draw)+'</b> · '+charts.n+' active days</span><label class="ev-check"><input type="checkbox" '+(stress?'checked':'')+' onchange="Evidence.stress(this.checked)">Start with all stakes lost</label></div>'+
   (charts.bands?'<div class="ev-columns">'+metric('Median peak-to-trough drop',usd(charts.median),'2,000 simulated paths')+metric('95th percentile drop',usd(charts.adverse),'5% of paths fall further')+'</div>'+
    rangeChart(charts.bands)+sub('The line shows median cumulative net. The band spans the 5th to 95th percentiles. Whole settled days are sampled with replacement at their original dollar sizes, preserving same-day results. This scenario is conditional on past results repeating.'):
    sub('Five different settlement days are needed to resample your history. The example has enough days to try this now.'))+
   sub('The stress option subtracts all open and preview stakes before the first simulated day. Opposing tickets may make this deliberately conservative assumption impossible in practice.'),stressControl)
  return head+source+select+snapshot+warning+(linked.length?'<div class="ev-hint"><b>'+linked.length+' shared matchup'+(linked.length===1?'':'s')+'</b><span>'+esc(linked[0].title)+' appears on '+linked[0].tickets.length+' tickets with '+usd(linked[0].risk)+' linked.</span></div>':'')+
   (after.length?riskChecks(after):'')+profiles+(practice?'':limits(BankDesk.riskState(),next))+chart
 }
 function risk(){
  if(!practice&&(!AccountJournal.ready(0)||!AccountJournal.ready(1)))queueMicrotask(()=>{if(el('ev-risk'))syncRisk()})
  return '<div class="ev" id="ev-risk">'+riskContent()+'</div>'
 }
 function repaint(){
  const n=el('ev-risk');if(!n)return
  const focused=document.activeElement,fields=Array.from(n.querySelectorAll('select,input')),index=fields.indexOf(focused)
  n.innerHTML=riskContent()
  if(index>=0)n.querySelectorAll('select,input')[index]?.focus({preventScroll:true})
 }
 async function syncRisk(){
  await Promise.allSettled([AccountJournal.load(0,false),AccountJournal.load(1,false)])
  states.clear();repaint()
 }
 // Resolve only the active profile's journal and the original book. A ticket
 // id is local to the book. Never redirect a missing alert to a different one.
 let alertRead=0
 async function ticket(k,id){
  const request=++alertRead
  const shield=()=>typeof Viewing!=='undefined'&&(Viewing.blind()||Viewing.safe())
  if(![0,1].includes(k)||!Number.isSafeInteger(+id)||+id<=0||shield())return
  practice=false;states.clear()
  await AccountJournal.load(k,false)
  if(request!==alertRead||!el('ev-risk')||shield())return
  repaint()
  if(!AccountJournal.ready(k))return popup('Ticket alert',sub('Could not verify this profile’s journal. Refresh the journal and try again.'))
  const matches=BankDesk.records(k,false).filter(t=>t.id===+id)
  if(matches.length!==1)return popup('Ticket alert',sub('The original ticket is no longer available for this profile.'))
  const t=matches[0]
  const lines=t.legs.map((l,i)=>[esc(safeLabel(l)),esc(am(l.odds)),esc(t.grades?.[i]||'Unconfirmed')])
  return popup('Ticket alert',kv('Journal',k?'Sports':'UFC')+kv('Recorded',esc(stamp(new Date(t.placedAt||t.id).toISOString())))+
   kv('Current status',esc(t.status))+kv('Stake',usd(t.risk))+grid(['Selection','Price','Grade'],lines)+
   sub('Journal checked '+esc(stamp(new Date().toISOString()))+'. Outcomes reflect the saved ticket.'))
 }
 function demo(){practice=!practice;states.clear();previewIndex=0;include=true;stress=false;repaint()}
 function setOutcome(i,v){
  const g=groups[i];if(!g||!outcomes(g).some(x=>x[0]===v))return
  states.set(g.id,{result:v,manual:new Map()});repaint()
 }
 function setLeg(i,n,v){
  const g=groups[i];states.get(g.id)?.manual?.set(safeLabel(g.refs[n].l),v);repaint()
 }
 function setScore(i,k,v){
  const state=states.get(groups[i].id)
  if(state&&['a','b'].includes(k))state[k]=v===''?null:Number(v)
  repaint()
 }
 function preview(i){include=+i>=0;previewIndex=include?+i:0;repaint()}
 function setDays(v){if([7,30,90].includes(+v))horizon=+v;repaint()}
 return {view,follow,clearWatch,filter,report,interval,reload,csv,badge,more:()=>{count+=12;draw()},before,risk,dependencies,resolveLeg,scenario,curve,example,
  syncRisk,ticket,exposure,contradictions,demo,preview,setOutcome,setLeg,setScore,setDays,reset:()=>{states.clear();repaint()},stress:v=>{stress=!!v;repaint()}}
})()

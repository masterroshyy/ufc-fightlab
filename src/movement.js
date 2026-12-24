// Keep every book and every pairing separate. The archive stores the two prices in UFCStats fighter order.
const FightLines=(()=>{
 const state={source:'current',search:'',sort:'move',filter:'all',season:'',limit:18}
 let groups,showing,focused
 const valid=q=>Array.isArray(q)&&q.length===2&&q.every(x=>Number.isFinite(x)&&Math.abs(x)>=100)
 const probability=(a,b)=>noVig([a,b],0)
 const point=(label,q,time=null)=>({label,q,t:time,p:probability(...q)})
 const side=(p,j)=>j?1-p:p
 const price=(s,j)=>s.range?s.range[j].map(am).join(' to '):am(s.q[j])
 const book=x=>x.bfo?'BestFightOdds':'DraftKings'
 const meta=x=>esc(x.event)+' · '+when(x.date)
 const shift=x=>x.delta<0?1:0
 const compactName=s=>s.split(' ').slice(1).join(' ')||s
 function done(x){
  const first=x.series[0],end=x.series.at(-1)
  x.first=first;x.end=end;x.delta=x.series.length>1?end.p-first.p:null
  x.flip=!!(first&&end&&(first.p-.5)*(end.p-.5)<0)
  x.search=norm([...x.names,x.event,x.div].join(' '))
  return x
 }
 function collect(){
  const live=[],past=[],bfo=[],seen=new Set()
  function track(f,key,upcoming){
   if(!f?.a||!f.b||f.book&&f.book!=='DraftKings')return
   const series=[]
   if(valid(f.open))series.push(point('Opener',f.open))
   const {ticks,days}=DailyLine.load(f,key,upcoming)
   for(const tick of ticks)series.push({...tick,label:series.length?'Observed':'First seen'})
   if(!series.length)return
   const d={key,days,names:[f.a,f.b],id:f.id,date:f.date,event:f.eventName||'UFC',div:f.division||'',upcoming,series,href:f.source,active:upcoming&&valid(f.odds),asof:f.asof}
   ;(upcoming?live:past).push(done(d))
  }
  for(const c of board.cards)for(const f of c.fights){
   const key=f.id+'-'+f.aid+'-'+f.bid
   seen.add(key);track({...f,date:c.date,eventName:c.name},key,true)
  }
  for(const [key,f] of Object.entries(board.tracked||{}))if(!seen.has(key))track(f,key,false)
  const idx=new Map(historyDB.fights.map(f=>[f.id,f]))
  const archive=typeof lineArchive==='undefined'?{}:lineArchive
  for(const src of ['dk','bfo'])for(const [id,a,b,c,d,e,g] of archive[src]||[]){
   const f=idx.get(id)
   if(!f||!valid([a,b])||!valid([c,d]))continue
   const ev=historyDB.events[f.e],isRange=src==='bfo',names=[f.a,f.b].map(i=>historyDB.fighters[i].name)
   const series=[point('Opener',[a,b])]
   // Average each side’s implied probability at its two closing bounds, then normalize.
   // Averaging American odds directly would fail across the -100 / +100 boundary.
   if(isRange){
    if(!valid([e,g]))continue
    const x=1/dec(c)+1/dec(e),y=1/dec(d)+1/dec(g)
    series.push({label:'Closing range',range:[[c,e],[d,g]],p:x/(x+y)})
   }else series.push(point('Close',[c,d]))
   const href=isRange?'https://doi.org/10.5281/zenodo.23458636':'https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/'+e+'/competitions/'+g+'/odds'
   ;(isRange?bfo:past).push(done({id,key:src+"-"+id,names,event:ev.name,date:ev.date,div:f.div,series,bfo:isRange,href,actual:f}))
  }
  return {current:live,dk:past,bfo}
 }
 function rail(x,j){
  const start=100*side(x.first.p,j),end=100*side(x.end.p,j)
  return `<span class="ml-rail" aria-hidden="true"><i style="left:${Math.min(start,end)}%;width:${Math.abs(end-start)}%"></i>${x.delta!=null?'<b style="left:'+start+'%"></b>':''}<em style="left:${end}%"></em></span>`
 }
 function quoteRow(x,j){
  const d=x.delta==null?null:j?-x.delta:x.delta
  const fighter=x.upcoming&&byName&&resolve(x.names[j])
  return `<div class="ml-side ${j?'ml-b':'ml-a'}"><span class="ml-name">${esc(x.names[j])} ${fighter?rankChip(fighter,x.div):''}</span>
  <span class="ml-money">${x.delta!=null?price(x.first,j)+' <small>→</small> ':''}<b>${price(x.end,j)}</b></span>
  ${rail(x,j)}<b class="ml-prob">${pct(side(x.end.p,j))}</b><span class="ml-change ${d>.00049?'ml-up':''}">${d==null?'—':pp(Math.abs(d)<.0005?0:d)}</span></div>`
 }
 function summary(x,short=false){
  if(x.delta==null)return 'One quote only'
  if(Math.abs(x.delta)<.0005)return 'Little or no change'
  const name=esc(short?compactName(x.names[shift(x)]):x.names[shift(x)])
  return (x.flip?'Favorite changed to ':'Toward ')+name+' · '+pp(Math.abs(x.delta))
 }
 function detail(n){
  const x=showing[n]
  if(!x)return
  const names=x.names.map(esc)
  const timeline=x.series.map((s,i)=>{
   const label=s.t?(s.label==='First seen'?'First seen · ':'')+when(s.t,'stamp')+' ET':s.label
   return [label,price(s,0),pct(s.p),price(s,1),pct(1-s.p),s.range?'—':pct(1/dec(s.q[0])+1/dec(s.q[1])-1)]
  })
  const result=x.actual?(x.actual.w?esc(x.names[+(x.actual.w===-1)])+' won · '+esc(x.actual.method)+' · R'+x.actual.r:resultLabel(x.actual)):''
  const caution=x.bfo&&Math.abs(x.delta)>.25?note('Unusually large move. Historical opening prices may include reporting errors or reversed sides. Check the archive before drawing conclusions.'):''
  const info=x.actual?'The archive supplies endpoints without observation times.':x.active?'Latest price checked '+when(x.asof,'stamp')+' ET.':'No current quote. The last captured price may differ from the final line.'
  popup('Moneyline movement',`<div class="ml-wrap">
   <span class="eyebrow">${book(x)} · ${when(x.date)}</span>
   <h3>${names.join(' vs ')}</h3>${sub(esc(x.event)+' · '+esc(x.div))}
   <div class="ml-insight">${summary(x)}${x.delta==null?'':x.first.t?' from first quote':' from open'}</div>
   ${DailyLine.create('dialog',x)}
   <div class="ml-bout">${quoteRow(x,0)+quoteRow(x,1)}</div>
   ${note(info+' '+explanation(x.bfo))}${caution}
   <details class="dc-log"><summary>All observations and sportsbook margin</summary>${grid(['Price',names[0],'No vig',names[1],'No vig','Hold'],timeline)}</details>
   ${result?kv('Result',result):''}
   <div class="actions">${x.actual?btn('Review fight',"boutDetail("+JSON.stringify(x.id)+")",'subtle'):x.upcoming?btn('Open matchup','openSim(all().find(f=>f.id==='+JSON.stringify(x.id)+'))','subtle','sim'):''}
   ${x.href?link(x.href,x.bfo?'Archive source':'ESPN price source'):''}</div></div>`,true)
 }
 const resultLabel=f=>f.w===0?'Draw':'No contest'
 function explanation(bfo){
  return bfo?'BestFightOdds aggregates books. We average implied probability at the low and high of each closing range, then normalize the pair. No single book need have offered both prices.':'ESPN supplies the current DraftKings prices and undated openers. Earlier observations include LineSmart and WiseGuyTeam snapshots. When there is no opener, the first observed price is the starting point. Prices between checks are unknown.'
 }
 function movers(moves){
  if(!moves.length)return ''
  const top=moves.slice(0,8),scale=Math.max(.01,Math.abs(moves[0].delta))
  const bars=top.map(x=>{
   const j=shift(x),names=x.names.map(compactName),d=Math.abs(x.delta)
   const label=k=>esc(names[0]===names[1]?x.names[k]:names[k])
   return `<button class="ml-move ${j?'ml-b':'ml-a'}" onclick="FightLines.detail(${showing.indexOf(x)})" title="${esc(x.names.join(' vs '))} · ${when(x.date)}">
    <span class="${!j&&d>.00049?'ml-favored':''}">${label(0)}</span>
    <i><em style="${j?'left':'right'}:50%;width:${d*50/scale}%"></em></i>
    <span class="${j&&d>.00049?'ml-favored':''}">${label(1)}</span>
    <b class="${d>.00049?'ml-favored':''}">${x.flip?'↺ ':''}${N(d*100,1)} pp</b>
   </button>`
  }).join('')
  return `<section class="ml-movers"><div class="row btw"><h3>Biggest line moves</h3><small>${top.length} of ${num(moves.length)} matchups</small></div>
   <p class="muted">Bars point toward the fighter who gained since the opener or first quote. A ↺ marks a change of favorite.</p>
   ${bars}
   <div class="ml-scale"><span>← ${N(scale*100,1)} pp</span><span>0</span><span>${N(scale*100,1)} pp →</span></div>
  </section>`
 }
 // One row per matchup. Empty dates stay empty rather than carrying a previous price forward.
 function heatmap(){
  if(state.source!=='current')return ''
  const eligible=showing.filter(f=>f.days?.length),fights=eligible.slice(0,12)
  if(!fights.length)return ''
  const to=Math.max(...fights.map(f=>DailyLine.prepare(f,'7').to)),days=Array.from({length:7},(_,i)=>to-6+i)
  const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
  const date=n=>fmt.format(n*86400000)
  const head=days.map(day=>`<span>${new Date(day*86400000).getUTCDate()}</span>`).join('')
  const rows=fights.map(f=>{
   const cells=days.map(day=>{
    const observed=f.days.find(p=>p.day===day),move=observed?observed.p-f.first.p:null
    const label=move==null?'—':Math.abs(move)<.0005?'0.0':N(100*move,1)
    const title=date(day)+' · '+(move==null?'No observation':pp(move))
    const tone=move==null||Math.abs(move)<.0005?'':move>0?'mh-gain':'mh-loss'
    const ink=move==null?0:Math.min(.35,.065+Math.abs(move)*3.3)
    return `<span class="${tone}" title="${esc(title)}" style="--opacity:${ink}">${label}</span>`
   }).join('')
   return `<button class="mh-row" onclick="FightLines.detail(${showing.indexOf(f)})" title="${esc(f.names.join(' vs '))}"><span><b>${esc(compactName(f.names[0]))}</b><small>${esc(compactName(f.names[1]))}</small></span>${cells}</button>`
  }).join('')
  return `<section class="ml-heat"><div class="row btw"><h3>Seven-day heatmap</h3><small>${date(days[0])} – ${date(to)} ET</small></div>
   <p class="muted">No-vig shift in percentage points for the first fighter since the opener or first quote. A dash means no saved quote.${eligible.length>12?' First 12 of '+eligible.length+' matchups.':''}</p>
   <div class="mh-row mh-head"><span>Matchup</span>${head}</div>${rows}
   <div class="mh-key"><b>First fighter gains</b><span></span><b>Second fighter gains</b></div></section>`
 }
 function mainGraph(){
  const n=Math.max(0,showing.findIndex(x=>x.key===focused)),x=showing[n]
  const options=showing.slice(0,state.source==='current'?showing.length:Math.max(state.limit,80,n+1))
  const menu='<select aria-label="Chart matchup" onchange="FightLines.pick(this.value)">'+opts(options.map((m,i)=>[i,m.names.join(' vs ')+(m.upcoming?'':' · '+when(m.date))]),n)+'</select>'
  return DailyLine.create('main',x,menu)
 }
 function pick(i){
  if(!showing[i])return
  focused=showing[i].key
  el('dc-main').outerHTML=mainGraph()
 }
 function forPrice(f){
  const key=f.id+'-'+f.aid+'-'+f.bid
  const {ticks,days}=DailyLine.load(f,key)
  if(!days.length)return ''
  const card=board.cards.find(c=>c.fights.some(b=>b.id===f.id))
  const x={key,days,series:ticks,names:[f.a,f.b],upcoming:true,event:card?.name||'UFC',date:card?.date}
  return '<div class="ml-wrap">'+DailyLine.create('dialog',x)+'</div>'
 }
 function body(){
  const s=state,rows=groups[s.source],term=norm(s.search)
  const filtered=rows.filter(x=>(!term||x.search.includes(term))&&(!s.season||x.date?.startsWith(s.season))&&(s.filter==='all'||s.filter==='swing'&&Math.abs(x.delta)>=.03||s.filter==='flip'&&x.flip||s.filter==='tracked'&&x.series.length>=3))
  const moves=filtered.filter(x=>x.delta!=null).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)),strong=moves[0]
  const dir=s.source==='current'?1:-1
  const byDate=(a,b)=>dir*((a.date||'').localeCompare(b.date||''))
  showing=filtered.sort(s.sort==='move'?(a,b)=>(b.delta==null?-1:Math.abs(b.delta))-(a.delta==null?-1:Math.abs(a.delta))||byDate(a,b):byDate)
  if(!showing.length)return note('No matching prices. Try another event, year or movement filter.')
  const best=strong?'<button type="button" onclick="FightLines.detail('+showing.indexOf(strong)+')"><span>Largest shift from '+(strong.first.t?'first quote':'open')+'</span><strong>'+summary(strong,true)+'</strong></button>':''
  const stats=`<div class="ml-stats"><div><span>Matchups</span><strong>${num(showing.length)}</strong></div><div><span>Two or more quotes</span><strong>${num(moves.length)}</strong></div><div><span>Favorite flips</span><strong>${num(filtered.filter(x=>x.flip).length)}</strong></div>${best}</div>`
  const cards=showing.slice(0,s.limit).map((x,i)=>`<button type="button" class="ml-card" onclick="FightLines.detail(${i})">
   <span class="ml-top"><span>${meta(x)}</span><b>${x.bfo?'Opener → closing range':x.actual?'Opener → close':x.delta==null?x.first.label:(x.first.t?'First seen':'Opener')+(x.active?' → latest':' → last seen')}</b></span>
   ${quoteRow(x,0)+quoteRow(x,1)}
   ${DailyLine.spark(x)}
   <span class="ml-bottom"><strong>${summary(x)}</strong><span>${x.days?.length?x.days.length+(x.days.length===1?' day':' days'):x.series.length+' prices'} · View chart</span></span></button>`).join('')
  const map=heatmap()
  return mainGraph()+stats+(map?'<div class="ml-market">'+map+movers(moves)+'</div>':movers(moves))+'<div class="ml-help"><span>○ Start &nbsp; ● End &nbsp; │ 50%</span><span>No-vig probability · change in percentage points</span></div><div class="ml-cards">'+cards+'</div>'+(showing.length>s.limit?btn('Show more matchups','FightLines.more()','subtle full'):'')
 }
 function view(){
  groups=collect()
  const s=state,archive=s.source==='bfo'
  const years=[...new Set(groups[s.source].map(x=>x.date?.slice(0,4)).filter(Boolean))].sort().reverse()
  const select=(key,label,values)=>'<select aria-label="'+label+'" onchange="FightLines.update(\''+key+'\',this.value)">'+opts(values,s[key])+'</select>'
  const tabs=[['current','Upcoming'],['dk','DraftKings history'],['bfo','Market archive']].map(([k,l])=>`<button type="button" aria-pressed="${s.source===k}" onclick="FightLines.source('${k}')">${l} <b>${num(groups[k].length)}</b></button>`).join('')
  const filtering=s.search||s.season||s.filter!=='all'||s.sort!=='move'
  return `<div id="movement" class="ml-wrap"><div class="ml-bar"><div class="ml-tabs">${tabs}</div>
   <button type="button" class="ml-filter${filtering?' applied':''}" aria-label="Search and filter matchups" aria-controls="ml-filters" aria-expanded="${!!filtering}" onclick="FightLines.filters(this)">${icon('filter',18)}<span>Filters</span></button></div>
   <div id="ml-filters" ${filtering?'':'hidden'}><div class="filters"><input aria-label="Find a fighter or event" type="search" placeholder="Fighter, division or event" value="${esc(s.search)}" oninput="FightLines.update('search',this.value)">
   ${years.length>1?select('season','Year',[['','All years'],...years]):''}
   ${select('filter','Line movement',[['all','All movements'],['flip','Favorite flips'],['swing','3+ point shifts'],...(groups[s.source].some(x=>x.series.length>2)?[['tracked','3+ observations']]:[])])}
   ${select('sort','Order',[['move','Biggest moves'],['date',s.source==='current'?'Soonest first':'Newest first']])}</div>
   </div>
   <div id="movement-rows">${body()}</div>
   ${sub(archive?'BestFightOdds multi-book ranges · '+link('https://doi.org/10.5281/zenodo.23458636','Bair, UFC Data v0.1.1')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+' · Matched to UFCStats and reordered by fighter. Historical prices may include reversed sides or feed errors. Treat extreme moves cautiously.':'DraftKings · '+(s.source==='current'?'Choose a matchup, then tap or drag across the chart to inspect daily prices.':'Historical openers and closes, plus saved quotes from past listings.'))}

   ${note(explanation(archive)+' A higher no-vig probability means the line moved toward that fighter. The prices do not reveal bet counts, wager amounts or why the line moved.')}
  </div>`
 }
 function filters(button){
  const panel=el('ml-filters')
  panel.hidden=!panel.hidden
  button.setAttribute('aria-expanded',String(!panel.hidden))
 }
 function update(k,v){
  state[k]=v;state.limit=18
  el('movement-rows').innerHTML=body()
  const button=document.querySelector('.ml-filter')
  if(button)button.classList.toggle('applied',!!(state.search||state.season||state.filter!=='all'||state.sort!=='move'))
 }
 function source(k){Object.assign(state,{source:k,season:'',limit:18,search:'',filter:'all'});el('movement').outerHTML=view()}
 function more(){state.limit+=24;el('movement-rows').innerHTML=body()}
 return {view,detail,update,source,more,pick,forPrice,filters}
})()
function movementView(){return FightLines.view()}

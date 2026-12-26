// Hash navigation keeps every final shareable inside the locked dashboard.
const IRL=(()=>{
 const leagues=[{id:'ufc',label:'UFC / MMA'},...sportLeagues]
 let historyEvent=null,seq=0,archive=null,shown=24,query='',mode='all',lastRoute='',cachedFinal=null
 const link=(id,code='',day='')=>'#irl/'+id+(code?'/'+encodeURIComponent(code):'')+(day?'/'+day:'')
 const archiveLink=(id,label='Results archive')=>'<a class="btn irl-index-link" href="'+link(id)+'">'+icon('audit',18)+esc(label)+'</a>'
 const compare=(id,code,day='')=>'<a class="btn irl-compare" href="'+esc(link(id,code,day))+'">'+icon('audit',18)+'Compare to IRL</a>'
 function finalButton(c,g){
  if(g.state!=='post'||!(Date.parse(g.start)<=Date.now()))return ''
  const result=IRLSports.results(c,{games:[g],events:[g]})[0]
  if(!result)return ''
  cachedFinal={id:result.id,league:c.id,title:result.title,label:c.label,summary:result.summary,start:result.start,rows:[]}
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(g.start)).replaceAll('-','')
  return '<div class="irl-action">'+compare(c.id,result.id,day)+archiveLink(c.id)+'</div>'
 }
 function item(ev){
  const stat=ev.n?'<strong>'+ev.hits+' / '+ev.n+'</strong> correct':ev.capturedAt?'<strong>'+ev.size+'</strong> forecasts':'Result only'
  const s=ev.pending?' · '+ev.pending+' pending':''
  return `<article class="irla-item">
   <div class="irla-name"><small>${esc(when(ev.start,'date'))}</small><h3>${esc(ev.title)}</h3><p>${esc(ev.summary||'Final')}</p></div>
   <div class="irla-stat">${stat}${s}${ev.n?'<div class="irla-rail"><i style="width:'+ev.hits/ev.n*100+'%"></i></div>':''}</div>
   ${compare(archive.league,ev.id)}</article>`
 }
 function filter(reset=true){
  const target=el('irla-list')
  if(!archive||!target)return
  if(reset)shown=24
  const search=norm(query)
  const rows=archive.completed.filter(ev=>(!search||norm(ev.title+' '+ev.summary+' '+when(ev.start)).includes(search))&&
   (mode==='all'||mode==='saved'&&ev.capturedAt||mode==='pending'&&ev.pending))
  target.innerHTML=(rows.slice(0,shown).map(item).join('')||'<div class="irla-none">'+(archive.completed.length?'No results match these filters.':'No finals reported yet. Completed events will appear here.')+'</div>')+
   (rows.length>shown?'<div class="irla-more">'+btn('Show more results','IRL.more()','subtle')+'</div>':'')
  el('irla-count').textContent=num(rows.length)+' event'+(rows.length===1?'':'s')
 }
 function more(){shown+=24;filter(false)}
 function find(s){query=s;filter()}
 function view(s){mode=s;filter()}
 function trend(completed){
  const events=completed.filter(e=>e.n&&Number.isFinite(e.expected)).slice(0,30).reverse()
  if(events.length<2)return ''
  const series=events.map((e,i)=>{
   const span=events.slice(Math.max(0,i-4),i+1),total=k=>span.reduce((s,x)=>s+x[k],0)
   return {x:i*600/(events.length-1),e,actual:total('hits')/total('n'),forecast:total('expected')/total('n')}
  })
  const y=n=>142-134*n
  const line=k=>`<polyline fill="none" stroke="var(--${k==='actual'?'g':'sky'})" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" points="${series.map(p=>p.x+','+y(p[k])).join(' ')}"/>`
  const last=series.at(-1)
  return `<div class="irla-trend"><div class="irl-line"><h3>Forecast vs. hit rate</h3>
   <span class="irl-key"><span>Forecast ${pct(last.forecast)}</span><span>Actual ${pct(last.actual)}</span></span></div>
   <div class="irla-plot"><div><span>100%</span><span>50%</span><span>0%</span></div>
    <svg viewBox="-3 0 606 150" preserveAspectRatio="none" role="img" aria-label="Average confidence and actual hit rate over ${events.length} events">
     <path d="M0 8H600 M0 75H600 M0 142H600" stroke="var(--line)" vector-effect="non-scaling-stroke"/>
     ${line('forecast')}${line('actual')}
     ${series.map((p,i)=>`<a href="${esc(link(archive.league,p.e.id))}"><title>${esc(p.e.title)} · ${pct(p.forecast)} forecast · ${pct(p.actual)} actual</title><circle fill="var(--g)" cx="${p.x}" cy="${y(p.actual)}" r="3"/><rect fill="transparent" x="${p.x-300/(events.length-1)}" width="${600/(events.length-1)}" height="150"/></a>`).join('')}
    </svg></div>
   <div class="irl-line"><small>${esc(when(events[0].start))}</small><small>${esc(when(last.e.start))}</small></div>
   <p>Each point includes up to five consecutive events, weighted by graded picks. Select a point to open that event.</p></div>`
 }
 function index(data){
  archive=data
  const {learning,completed,upcoming,watching}=data
  const n=learning.n,hits=Object.values(learning.markets).reduce((a,r)=>a+r.hits,0)
  const buckets=Object.entries(learning.markets).sort((a,b)=>b[1].n-a[1].n)
  const boardLink=data.league==='ufc'?'#card':'#sport/'+data.league+'/board'
  const f=completed.filter(x=>x.capturedAt).length
  return `<div class="irla">
   <div class="irla-header"><div><a href="${boardLink}">${icon('card',16)} ${esc(data.label)} ${data.league==='ufc'?'fight card':'scoreboard'}</a><h1>Results archive</h1></div>
    <div class="irla-nav"><select aria-label="Results by sport" onchange="location.hash='irl/'+this.value">${opts(leagues.map(c=>[c.id,c.label]),data.league)}</select>
    ${btn('Refresh','IRL.refresh()','subtle','sync')}</div></div>
   <section class="irla-card">
   <div class="irla-metrics">
    <div><small>Hit rate</small><strong>${n?pct(hits/n):'—'}</strong><span>${n?num(hits)+' of '+num(n)+' calls correct':'No graded picks yet'}</span></div>
    <div><small>Compared</small><strong>${num(f)}</strong><span>Finals with predictions</span></div>
    <div><small>Tracking</small><strong>${num(upcoming)}</strong><span>Upcoming events saved</span></div>
    <div><small>Awaiting final</small><strong>${num(watching)}</strong><span>Start time has passed</span></div>
   </div>
   ${trend(completed)}
   ${n?`<details class="irla-marks"><summary>Performance by market</summary>
    ${grid(['Market','Graded','Avg. forecast','Hit rate','Events'],buckets.map(([k,r])=>[esc(k),num(r.n),pct(r.expected/r.n),pct(r.hits/r.n),num(r.events)]))}
    <p>Only the top calls count. Alternate outcomes, reference prices, pushes, voids and pending results stay out of these rates. Probability adjustments start at 10 graded calls across at least three events in a market.</p></details>`:
     `<div class="irla-info">${icon('info',18)}<span>${data.next?'Next saved forecast · '+esc(data.next.title)+' · '+esc(when(data.next.start))+'<br>':''}Only predictions saved before the start are graded. Older results without predictions stay out of the hit rate.</span></div>`}
   </section>
   ${typeof Validation!=='undefined'?Validation.card(data):''}
   <section class="irla-history"><div class="irla-filters"><div><h2>Completed</h2><span id="irla-count" aria-live="polite"></span></div>
    <div class="irla-controls"><label>${icon('search',19)}<input type="search" aria-label="Search completed events" placeholder="Find an event" value="${esc(query)}" oninput="IRL.find(this.value)"></label>
     <select aria-label="Prediction coverage" onchange="IRL.view(this.value)">${opts([['all','All results'],['saved','With forecasts'],['pending','Pending grades']],mode)}</select></div></div>
     <div id="irla-list"></div></section>
   </div>`
 }
 function route(hash,force=false){
  const m=/^irl\/([-a-z0-9]+)(?:\/([A-Za-z0-9_.:%-]{1,190}))?(?:\/(20\d{6}))?$/.exec(hash)
  if(!m||!leagues.some(c=>c.id===m[1]))return false
  if(!force&&lastRoute===hash&&active==='irl')return true
  const id=m[1],day=m[3]||''
  let code=''
  try{code=decodeURIComponent(m[2]||'')}catch{return false}
  if(!/^[-a-zA-Z0-9_.:]{0,165}$/.test(code))return false
  if(!archive||id!==archive.league){query='';mode='all';shown=24}
  lastRoute=hash
  modal.close();active='irl';Sports.archiveNav(id)
  main.setAttribute('data-page','irl');main.removeAttribute?.('data-league')
  if(typeof ProfitDesk!=='undefined')ProfitDesk.mount(false)
  if(typeof DKCards!=='undefined')DKCards.mount(false)
  const title=code?'Compare to IRL':'Results archive'
  document.title=title+' • FightLab'
  main.innerHTML='<div class="loading" role="status"><span></span>Checking results…</div>'
  window.scrollTo(0,0)
  const job=++seq
  const ready=()=>seq===job&&active==='irl'
  historyEvent=null
  const show=(event,learning)=>{
   if(id==='ufc'&&code.startsWith('stats-')&&!historyDB)historyEvent=()=>show(event,learning)
   main.innerHTML=IRLView.render(event,learning,link(id))+
   '<div class="irla-foot">'+archiveLink(id)+btn('Check results','IRL.refresh()','subtle','sync')+'</div>'}
  const data=new URLSearchParams({id:code,day,sync:force?'1':'0'})
  api('irl/'+id+'?'+data).then(result=>{
   if(!ready())return
   if(code)show(result.event,result.learning)
   else{main.innerHTML=index(result);filter(false)}
  }).catch(error=>{
   if(!ready())return
   if(error.message==='Final result not available yet.'&&cachedFinal?.league===id&&cachedFinal.id===code)return show(cachedFinal,{})
   main.innerHTML=pageTitle(title,esc(error.message||'No result available yet.'),btn('Retry','IRL.refresh()','subtle','sync'))+(code?archiveLink(id):'')
  })
  return true
 }
 function refresh(){route(lastRoute,true)}
 return {route,refresh,archiveLink,compare,finalButton,more,find,view,hydrate(){historyEvent?.();historyEvent=null}}
})()

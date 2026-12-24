// A calendar day is the local date of a valid two-sided observation.
// Keep the bookmaker opener (usually undated) outside of the calendar series.
const DailyLine=(()=>{
 const dateET=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const shortDate=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
 const day=86400000,epoch=t=>{
  const v=Object.fromEntries(dateET.formatToParts(new Date(t)).map(k=>[k.type,k.value]))
  return Date.UTC(v.year,v.month-1,v.day)/day
 }
 const dateLabel=n=>shortDate.format(new Date(n*day))
 const slots=new Map(),colors=['var(--g)','var(--p)']
 const valid=q=>Array.isArray(q)&&q.length===2&&q.every(v=>Number.isFinite(v)&&Math.abs(v)>=100)
 const money=(s,j)=>s.range?s.range[j].map(am).join(' to '):am(s.q[j])
 const market=(s,j)=>j===0?s.p:1-s.p
 const scale=(s,j,metric)=>metric==='novig'||s.range?market(s,j):1/dec(s.q[j])
 function load(f,key,live=true){
  const dated=new Map()
  function add(row,via){
   const [t,a,b,url]=row,ms=Date.parse(t),q=[a,b]
   if(!Number.isFinite(ms)||!valid(q)||!String(t).includes('T'))return
   dated.set(ms,{t,q,p:noVig(q,0),day:epoch(ms),via,url:url||null})
  }
  for(const r of priceSnapshots[key]||[])add(r,r[3].includes('linesmart.app')?'LineSmart':'WiseGuyTeam')
  for(const r of board.history?.[key]||[])add(r,'FightLab')
  for(const r of board.daily?.[key]||[])add(r,'FightLab')
  if(live&&f.book==='DraftKings'&&valid(f.odds))add([f.asof,...f.odds],'FightLab')
  const ticks=Array.from(dated.values()).sort((x,y)=>Date.parse(x.t)-Date.parse(y.t))
  const daily=new Map()
  for(const p of ticks)daily.set(p.day,p)
  return {ticks,days:[...daily.values()]}
 }
 function prepare(x,period){
  const ds=x.days||[],archive=ds.length===0
  if(archive){
   return {rows:x.series.map((s,i)=>({...s,day:i})),from:0,to:Math.max(1,x.series.length-1),archive:true,missing:false}
  }
  const to=x.upcoming?Math.max(epoch(Date.now()),ds.at(-1).day):ds.at(-1).day
  const from=period==='all'?ds[0].day:to-(+period-1)
  const rows=ds.filter(p=>p.day>=from&&p.day<=to)
  return {rows,from,to,archive:false,missing:to-from+1>rows.length}
 }
 // The x-axis uses calendar distance, even across daylight saving changes.
 function layout(data,side,metric,mini=false){
  const {rows,from,to,archive}=data,sides=side===2?[0,1]:[side]
  let sample=rows.flatMap(p=>sides.map(j=>scale(p,j,metric)))
  let max=Math.max(...sample),min=Math.min(...sample)
  const range=Math.min(.998,Math.max(mini ? .026 : .042,(max-min)*1.39))
  const lo=Math.max(0.001,Math.min(.999-range,(min+max-range)/2)),hi=lo+range
  const X=d=>to===from?50:100*(d-from)/(to-from)
  const Y=v=>100*(hi-v)/range
  const lines=sides.map(j=>{
   const pts=rows.map(p=>[X(p.day),Y(scale(p,j,metric))])
   const runs=[],bridges=[]
   for(let i=0;i<pts.length;i++){
    const gap=i>0&&(archive||rows[i].day-rows[i-1].day>1)
    if(!i||gap)runs.push([])
    if(gap)bridges.push([pts[i-1],pts[i]])
    runs.at(-1).push(pts[i])
   }
   return {j,pts,runs,bridges}
  })
  return {lines,lo,hi,X,Y}
 }
 const path=pts=>pts.map(([x,y],k)=>(k?'L':'M')+x.toFixed(3)+' '+y.toFixed(3)).join(' ')
 function traces(plot,id,mini=false){
  return plot.lines.map(({j,pts,runs,bridges})=>{
   const ink=colors[j],grad='dayFill'+id+'_'+j
   const solid=runs.filter(run=>run.length>1)
   const fill=mini?'':`<defs><linearGradient id="${grad}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${ink}" stop-opacity=".2"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></linearGradient></defs>`+solid.map(run=>`<path d="${path(run)} V100 H${run[0][0]} Z" fill="url(#${grad})"/>`).join('')
   const stroke=(p,skip)=>`<path d="${path(p)}" vector-effect="non-scaling-stroke" fill="none" stroke="${ink}" stroke-width="${mini?1.6:skip?1.6:2.45}" stroke-linecap="round" stroke-linejoin="round" ${skip?'stroke-dasharray="4 5" opacity=".62"':''}/>`
   return fill+solid.map(run=>stroke(run,false)).join('')+bridges.map(run=>stroke(run,true)).join('')
  }).join('')
 }
 function spark(x,side=2){
  const data=prepare(x,'all')
  if(data.rows.length<2)return ''
  const plot=layout(data,side,'novig',true)
  const marks=plot.lines.map(({j,pts})=>pts.filter((p,i)=>pts.length<25||!i||i===pts.length-1).map(([a,b])=>`<i style="left:${a}%;top:${b}%;background:${colors[j]}"></i>`).join('')).join('')
  return `<span class="dc-spark" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${traces(plot,'',true)}</svg>${marks}</span>`
 }
 function create(id,x,controls=''){
  const old=slots.get(id),same=old?.x.key===x.key||!!(id==='main'&&x.upcoming&&old?.x.upcoming)
  const cfg={id,x,controls,side:same?old.side:0,metric:x.bfo?'novig':same&&!old.x.bfo?old.metric:'line',period:same?old.period:'all'}
  slots.set(id,cfg)
  return '<section class="dc" id="dc-'+id+'">'+draw(cfg)+'</section>'
 }
 function control(id,k,val,title,on){
  return `<button type="button" aria-pressed="${on}" onclick="DailyLine.set('${id}','${k}','${val}')">${title}</button>`
 }
 function draw(cfg){
  const {id,x,period,side,metric,controls}=cfg
  const data=prepare(x,period),{rows,archive,from,to,missing}=data
  cfg.data=data;cfg.index=rows.length-1
  const single=archive&&rows.length===1
  const header=`<div class="dc-h"><h3>${icon('odds',19)}${single?'Opening line':archive?'Opening and closing lines':'Daily line movement'}</h3>${controls}</div>`
  const mode=x.bfo?'<span class="mini">No vig · multi-book</span>':'<div class="dc-toggle">'+[['line','Moneyline'],['novig','No vig']].map(([m,label])=>control(id,'metric',m,label,metric===m)).join('')+'</div>'
  const ranges=archive?'<span class="mini">'+(single?'Undated opener':'Endpoints only')+'</span>':'<div class="dc-toggle">'+['7','30','90','all'].map(r=>control(id,'period',r,r==='all'?'All':r+'D',period===r)).join('')+'</div>'
  const options=`<div class="dc-options">${mode}${ranges}</div>`
  if(!rows.length)return header+options+note('No observed prices in this period. Choose All to see earlier dates.')
  const first=rows[0],end=rows.at(-1),names=x.names.map(esc)
  const plot=cfg.plot=layout(data,side,metric)
  const fighter=(j)=>{
   const move=market(end,j)-market(first,j)
   const compare=rows.length<2?'One observation':(Math.abs(move)<.0005?'Flat':pp(move))+(archive?' · no vig from open':' · no vig since '+dateLabel(first.day))
   return `<button class="dc-fighter" style="--ink:${colors[j]}" type="button" aria-pressed="${side===j||side===2}" onclick="DailyLine.set('${id}','side','${j}')">
   <span>${names[j]}</span><div><strong>${metric==='line'?money(end,j):pct(market(end,j),2)}</strong><small>${compare}</small></div></button>`
  }
  const readout=`<div class="dc-fighters">${fighter(0)}${fighter(1)}<button class="dc-both" aria-pressed="${side===2}" type="button" onclick="DailyLine.set('${id}','side','2')">Both</button></div>`
  const yAxis=[0,25,50,75,100].map(i=>{
   const v=plot.hi-(plot.hi-plot.lo)*i/100
   const label=metric==='line'?Math.abs(v-.5)<.001?'EVEN':am(american(1/v)):pct(v,1)
   return `<div class="dc-grid" style="top:${i}%"><span>${label}</span></div>`
  }).join('')
  const n=single?1:Math.min(5,to-from+1),ticks=Array.from({length:n},(_,i)=>n===1?from:Math.round(from+(to-from)*i/(n-1)))
  const xAxis=ticks.map((d,i)=>`<span class="dc-axis ${i===0&&n>1?'dc-first':i===n-1&&n>1?'dc-last':n>3&&i%2?'dc-skip':''}" style="left:${plot.X(d)}%">${archive?esc(rows[d]?.label||''):dateLabel(d)}</span>`).join('')
  const marks=plot.lines.map(({j,pts})=>pts.map(([a,b],k)=>{
   if(pts.length>58&&k>0&&k!==pts.length-1&&rows[k].day===rows[k-1].day+1&&rows[k+1].day===rows[k].day+1)return ''
   return `<i class="dc-dot ${k===pts.length-1?'dc-end':''}" style="--ink:${colors[j]};left:${a}%;top:${b}%"></i>`
  }).join('')).join('')
  const flags=plot.lines.map(({j})=>`<i class="dc-cursor-dot" data-j="${j}" style="--ink:${colors[j]}"></i>`).join('')
  const plotBody=`<div class="dc-stage"><div class="dc-plot" role="slider" aria-label="Inspect saved moneyline prices" aria-valuemin="1" aria-valuemax="${rows.length}" aria-valuenow="${rows.length}" tabindex="0"
   onpointermove="DailyLine.track('${id}',event)" onpointerdown="if(event.isPrimary)this.setPointerCapture?.(event.pointerId);DailyLine.track('${id}',event)" onkeydown="DailyLine.key('${id}',event)">
   ${yAxis}${xAxis}<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${traces(plot,id)}</svg>${marks}
   <span class="dc-hair" hidden>${flags}</span></div></div>`
  const caption=single?'Only an undated opening quote is available.':archive?'Only opening and closing prices are available. The dashed line connects the endpoints.':
  (rows.length===1?'One day recorded in this window. ':'')+(plot.lines.some(l=>l.bridges.length)?'Dashed lines span dates without a saved quote. ':'')+'Last observed quote each day, Eastern time.'
  const axisNote=metric==='line'?'Higher on the chart means a higher implied chance.':'No vig removes the sportsbook margin.'
  const stats=`<div class="dc-read" aria-live="polite">${valueText(cfg,end)}</div>`
  const origin=archive?'':`<span>${rows.length} day${rows.length===1?'':'s'} recorded · ${when(first.t)}${rows.length===1?'':' – '+when(end.t)}</span>`
  const big=archive?'':`<details><summary>Daily prices and sources</summary>${historyTable(x,rows)}</details>`
  return header+`<div class="dc-caption">${esc(x.event)} · ${x.bfo?'BestFightOdds':'DraftKings'} · ${when(x.date)}</div>`+readout+options+plotBody+stats+
   `<div class="dc-meta">${origin}<span>${caption} ${axisNote} Changes are in no-vig percentage points.</span></div>${big}`
 }
 function source(row){
  return row.url?link(row.url,esc(row.via)):esc(row.via||'FightLab')+' · ESPN'
 }
 function historyTable(x,rows){
  const reversed=rows.slice().reverse()
  return grid(['Last seen · ET',...x.names.map(esc),'No vig · A / B','Source'],reversed.map(p=>[when(p.t,'stamp'),money(p,0),money(p,1),pct(p.p)+' / '+pct(1-p.p),source(p)]))+
  note('Opening lines without a date are excluded from daily results. Earlier DraftKings prices may come from independent snapshots. Linked pages can update after collection.')
 }
 function valueText(cfg,p){
  const date=cfg.data.archive?p.label:when(p.t,'stamp')+' ET'
  const rows=cfg.data.rows,prior=rows[rows.indexOf(p)-1]
  const change=j=>{
   if(!prior||cfg.data.archive)return ''
   const difference=market(p,j)-market(prior,j)
   return ' <em>'+(Math.abs(difference)<.0005?'0.0 pp':pp(difference))+'</em>'
  }
  const origin=cfg.data.archive?'Undated · no-vig %':esc(p.via)+' · no-vig %'+(prior?' vs '+dateLabel(prior.day):'')
  return `<strong>${esc(date)}</strong>${[0,1].map(j=>`<span style="--ink:${colors[j]}"><b>${money(p,j)}</b> · ${pct(market(p,j))}${change(j)}</span>`).join('')}<small>${origin}</small>`
 }
 function set(id,k,v){
  const cfg=slots.get(id)
  cfg[k]=k==='side'?+v:v
  el('dc-'+id).innerHTML=draw(cfg)
 }
 function inspect(c,i){
  const p=c.data.rows[i]
  if(!p)return
  c.index=i
  const box=el('dc-'+c.id),plot=box.querySelector('.dc-plot'),hair=box.querySelector('.dc-hair'),read=box.querySelector('.dc-read')
  hair.hidden=false;hair.style.left=c.plot.X(p.day)+'%'
  hair.querySelectorAll('.dc-cursor-dot').forEach(dot=>{dot.style.top=c.plot.Y(scale(p,+dot.dataset.j,c.metric))+'%'})
  read.innerHTML=valueText(c,p)
  plot.setAttribute('aria-valuenow',i+1)
  plot.setAttribute('aria-valuetext',read.textContent)
 }
 function track(id,e){
  const c=slots.get(id),{rows,from,to}=c.data
  const rect=e.currentTarget.getBoundingClientRect()
  const day=from+(to-from)*Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))
  let nearest=0
  for(let i=1;i<rows.length;i++)if(Math.abs(day-rows[i].day)<=Math.abs(day-rows[nearest].day))nearest=i
  if(nearest!==c.index||e.currentTarget.querySelector('.dc-hair').hidden)inspect(c,nearest)
 }
 function key(id,e){
  const c=slots.get(id)
  const next={ArrowLeft:c.index-1,ArrowDown:c.index-1,ArrowRight:c.index+1,ArrowUp:c.index+1,Home:0,End:c.data.rows.length-1}[e.key]
  if(next!=null){e.preventDefault();inspect(c,next)}
 }
 return {load,prepare,layout,create,spark,track,set,key}
})()

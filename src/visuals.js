// Interactions for the event header, style comparison, fight progression, and backtest.
function timeToEvent(t){
 const minutes=Math.max(0,Math.ceil((Date.parse(t)-Date.now())/60000))
 const h=Math.floor(minutes/60)
 return minutes?'Event starts in '+(h>=24?Math.floor(h/24)+'d ':'')+(h?h%24+'h ':'')+minutes%60+'m':'Scheduled start reached'
}
let eventTimer
function syncClock(){
 if(typeof window==='undefined')return
 clearInterval(eventTimer)
 const target=main.querySelector('[data-event-clock]')
 if(target)eventTimer=setInterval(()=>{target.textContent=timeToEvent(target.dataset.eventClock)},30000)
}
function keepTabsVisible(){
 if(typeof window==='undefined')return
 for(const current of main.querySelectorAll('.tabs .active')){
  const parent=current.parentElement
  if(parent.scrollWidth>parent.clientWidth){
   const delta=current.getBoundingClientRect().left-parent.getBoundingClientRect().left
   parent.scrollLeft+=delta+(current.clientWidth-parent.clientWidth)/2
  }
 }
}
const StyleMap=(()=>{
 const axes=[
 ['sl','Volume','Sig. strikes landed per minute',false],
 ['acc','Accuracy','Sig. strikes landed per attempt',true],
 ['def','Defense','Opponent significant strikes avoided',true],
 ['tdd','TD defense','Opponent takedown attempts defended',true],
 ['ctrl','Control','Share of measured time in control',true],
 ['td','Takedowns','Successful takedowns per 15 minutes',false]
 ]
 const cache=new WeakMap()
 function dataset(){
  if(!cache.has(roster)){
   const group=roster.filter(z=>z.s.n>=3)
   cache.set(roster,axes.map(([k])=>group.map(z=>z.s[k]).filter(Number.isFinite).sort((a,b)=>a-b)))
  }
  return cache.get(roster)
 }
 // Empirical percentile ranks with ties given their midpoint.
 function rank(v,s){
  if(!Number.isFinite(v)||!s.length)return null
  let p=0
  for(const x of s){if(x>v)break;p+=x===v?.5:1}
  return p/s.length
 }
 const xy=(i,r)=>[170+Math.sin(i*Math.PI/3)*r,132-Math.cos(i*Math.PI/3)*r]
 const coord=(i,r)=>xy(i,r).map(v=>v.toFixed(2)).join(',')
 function view(f){
  const z=sides(f),sets=dataset(),values=z.map(t=>axes.map(([k],i)=>rank(t.s[k],sets[i])))
  if(!values.some(v=>v.some(Number.isFinite)))return ''
  const grid=[25,50,75,100].map(r=>`<polygon points="${axes.map((_,i)=>coord(i,r)).join(' ')}" fill="#ffffff02" stroke="#ffffff24"/>`).join('')
  const lines=axes.map((_,i)=>`<path d="M170 132 L${coord(i,100)}" stroke="#ffffff24"/>`).join('')
  const fighters=values.map((list,j)=>{
   const color=j?'var(--p)':'var(--g)'
   const poly=list.every(Number.isFinite)?`<polygon points="${list.map((v,i)=>coord(i,v*100)).join(' ')}" stroke="${color}" fill="${color}" fill-opacity=".14" stroke-width="2.3" stroke-linejoin="round"/>`:''
   const dots=list.map((v,i)=>Number.isFinite(v)?`<circle cx="${xy(i,v*100)[0]}" cy="${xy(i,v*100)[1]}" fill="${color}" r="3.5" stroke="#11151b"/>`:'').join('')
   return `<g class="radarSide" data-side="${j}">${poly}${dots}</g>`
  }).join('')
  const labels=axes.map(([,label],i)=>{
   const [x,y]=xy(i,121)
   return `<text x="${x}" y="${y+4}" text-anchor="middle">${label}</text>`
  }).join('')
  const compare=z.map((v,i)=>`<button aria-pressed="true" onclick="StyleMap.focus(this,${i})">${esc(last(v))}</button>`).join('')
  const stats=axes.map(([k,l,key,percent],i)=>`<button class="ra-metric" title="${key}" aria-pressed="${!i}" onclick="StyleMap.select(this,${i})"><b>${(percent?pct:N)(z[0].s[k])}</b><span>${l}</span><b>${(percent?pct:N)(z[1].s[k])}</b></button>`).join('')
  const facts=axes.map(([,label,desc],i)=>`<div class="ra-fact" ${i?'hidden':''}>${desc}<small>${sets[i].length.toLocaleString('en-US')} qualified fighters · percentile ranks</small><div>${values.map((v,j)=>`<span>${esc(last(z[j]))} <b>${v[i]==null?'—':N(v[i]*100,0)+'/100'}</b></span>`).join('')}</div></div>`).join('')
  return panel('Fighting styles',`<div class="radarWrap"><div class="radarControls">${compare}</div><div class="ra-pair"><svg role="img" aria-label="Career percentile comparison. Tap a metric for exact ranks." viewBox="0 0 340 264">${grid}${lines}${fighters}${labels}</svg><div class="ra-metrics">${stats}${facts}</div></div></div>`+
   note('Tap a name to isolate a fighter or a measure to see both ranks. Distance from center shows career percentile among UFC fighters with at least three measured bouts and data for that metric. Missing stats leave a shape open. Different divisions and eras are pooled. These are descriptive ranks.'),'','radarPanel')
 }
 function focus(node,j){
  const root=node.closest('.radarWrap'),sides=[...root.querySelectorAll('.radarSide')]
  const both=sides[1-j].style.opacity==='0.08'
  root.querySelectorAll('.radarControls button').forEach((b,i)=>{
   b.setAttribute('aria-pressed',both||i===j)
   sides[i].style.opacity=both||i===j?1:.08
  })
 }
 function select(node,j){
  const root=node.closest('.radarWrap')
  root.querySelectorAll('.ra-metric').forEach((t,i)=>t.setAttribute('aria-pressed',i===j))
  root.querySelectorAll('.ra-fact').forEach((t,i)=>t.hidden=i!==j)
 }
 return {view,focus,select}
})()

// Exact conditional forecasts by bell. No play-by-play score or simulated damage is inferred.
const BellChart=(()=>{
 let timer=null,run=0,step=0
 const halt=()=>{clearInterval(timer);timer=null}
 function view(){
  halt();run=currentClock;step=0
  return '<section class="panel bellChart" id="bellChart">'+draw()+'</section>'
 }
 function draw(){
  const r=clocks[run],p=[...r.m.remaining,r.m.decision]
  const reach=[1]
  for(const h of r.m.hazards)reach.push(reach.at(-1)*h[4])
  const fraction=i=>100*i/r.len
  const span=Math.min(.5,Math.max(.1,Math.ceil(Math.max(...p.map(x=>Math.abs(x-.5)))*10+.15)/10))
  const y=v=>(.5+span-v)*50/span
  const names=clockSides.map(z=>esc(last(z)))
  const info=[0,1].map(j=>`<div><span>${names[j]}</span><strong>${pct(j?1-p[step]:p[step],1)}</strong></div>`)
  const grid=[0,50,100].map(i=>`<div class="bellRule" style="top:${i}%"><span>${pct(.5+span-i/50*span,0)}</span></div>`).join('')
  const lines=[0,1].map(j=>{
   const points=p.map((v,i)=>fraction(i)+','+y(j?1-v:v)).join(' ')
   return `<polyline vector-effect="non-scaling-stroke" points="${points}" fill="none" stroke="var(--${j?'p':'g'})" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>`
  }).join('')
  const stage=i=>i===r.len?'Cards':'R'+(i+1)
  const taps=p.map((v,i)=>`<button aria-label="${stage(i)} · ${pct(reach[i])} reach this stage" aria-pressed="${step===i}" onclick="BellChart.pick(${run},${i})" style="left:${fraction(i)}%;width:${100/r.len}%"><i style="top:${y(v)}%"></i><i style="top:${y(1-v)}%"></i><span>${stage(i)}</span></button>`).join('')
  const action=timer?'Pause':'Play'
  const formats=clocks.map((v,j)=>`<button aria-pressed="${j===run}" onclick="BellChart.pick(${j},0)">${v.len} RD</button>`).join('')
  const caption=step===0?'Opening bell':step===r.len?'At the scorecards':'Start of round '+(step+1)
  return `<div class="sectiontitle"><h3>Win chance by round</h3><div class="cbuttons">${formats}</div></div>
   <div class="bellRead">${info[0]}<button onclick="BellChart.play()">${timer?'Ⅱ':icon('sim',14)} ${action}</button>${info[1]}</div>
   <div class="bellStage"><div class="bellPlot">${grid}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${taps}</div></div>
   <div class="bellCaption" aria-live="polite"><b>${caption}</b><span>${pct(reach[step])} reach this stage</span></div>`+
    note('Tap a stage to see estimated win chances if the fight reaches it. The model knows only that the fight continued. It has no live scorecard or damage data.')
 }
 function paint(){const root=el('bellChart');if(!root)return halt();root.innerHTML=draw()}
 function pick(j,i,keep=false){
  if(!keep)halt()
  run=j;step=i
  if(clocks[j]&&el('simclock'))clockPick(j,i,true)
  paint()
 }
 function sync(j,i){if(!el('bellChart'))return;halt();run=j;step=i;paint()}
 function play(){
  if(timer){halt();paint();return}
  if(step>=clocks[run].len)step=0
  timer=setInterval(()=>{
   if(!el('bellChart')||active!=='sim')return halt()
   if(step+1>=clocks[run].len)halt()
   pick(run,step+1,true)
  },1500)
  pick(run,step,true)
 }
 return {view,play,pick,sync,halt}
})()


// Every point includes only predictions in the selected historical subset.
const ResultsPlot=(()=>{
 let group=[],mode='accuracy',pos=0
 function series(){
  if(mode==='reliability'){
   const stops=[.5,.55,.6,.65,.7,.75]
   return stops.map((v,i)=>{
    const hi=stops[i+1]||1.00001
    const rs=group.filter(x=>{const p=Math.max(x.p,1-x.p);return p>=v&&p<hi})
    const s=FightReplay.score(rs)
    const tag=N(v*100,0)+(hi>1?'%+':'–'+N(hi*100,0)+'%')
    return s?{tag,v:[s.acc,s.conf],n:s.n,range:[s.lo,s.hi]}:null
   }).filter(Boolean)
  }
  const map=new Map()
  for(const r of group){
   const k=r.date.slice(0,7)
   if(!map.has(k))map.set(k,[])
   map.get(k).push(r)
  }
  let toDate=[]
  return [...map].map(([k,rs])=>{
   toDate=toDate.concat(rs)
   const a=FightReplay.score(toDate),b=FightReplay.score(toDate,r=>r.base),metric=mode==='accuracy'?'acc':'brier'
   const tag=new Date(k+'-15').toLocaleString('en-US',{month:'short',year:'numeric',timeZone:'UTC'})
   return {tag,v:[a[metric],b[metric]],n:a.n}
  })
 }
 let values=[]
 function build(rs){
  group=rs.slice().reverse()
  return '<section class="panel reportPlot" id="reportPlot">'+draw()+'</section>'
 }
 function read(i){
  const t=values[i],labels=mode==='reliability'?['Actual','Forecast']:['Round model','Baseline']
  return `<div><strong>${t.tag}</strong><small>${num(t.n)} fights</small></div>${t.v.map((v,j)=>`<div><small>${labels[j]}</small><strong class="${j?'purple':'green'}">${mode==='error'?N(v,4):pct(v)}</strong></div>`).join('')}`
 }
 function draw(){
  values=series()
  const isCal=mode==='reliability',isError=mode==='error'
  pos=values.length-1
  const scores=values.flatMap(t=>t.range||t.v),min=Math.min(...scores),max=Math.max(...scores)
  const unit=isError?.05:.1,lo=Math.max(0,Math.floor((min-.015)/unit)*unit),hi=Math.min(1,Math.ceil((max+.015)/unit)*unit)
  const X=i=>values.length===1?50:i*100/(values.length-1),Y=v=>(hi-v)*100/(hi-lo)
  const lines=[0,1].map(j=>`<polyline fill="none" stroke="var(--${j?'p':'g'})" stroke-width="${j?2:2.6}" vector-effect="non-scaling-stroke" ${j?'stroke-dasharray="4 4"':''} stroke-linejoin="round" points="${values.map((t,i)=>X(i)+','+Y(t.v[j])).join(' ')}"/>`).reverse().join('')
  const grid=[0,25,50,75,100].map(i=>`<div class="bellRule" style="top:${i}%"><span>${isError?N(hi-(hi-lo)*i/100,3):pct(hi-(hi-lo)*i/100,1)}</span></div>`).join('')
  const axis=[...new Set([0,Math.floor(pos/2),pos])].map(i=>`<span class="rp-axis" style="left:${X(i)}%">${values[i].tag}</span>`).join('')
  const markers=values.map((t,i)=>`<span class="rp-sample" data-current="${pos===i}" style="left:${X(i)}%">${t.range?`<i style="top:${Y(t.range[1])}%;height:${Y(t.range[0])-Y(t.range[1])}%"></i>`:''}${t.v.map((v,j)=>`<b class="${j?'purple':'green'}" style="top:${Y(v)}%"></b>`).join('')}</span>`).join('')
  const options=[['accuracy','Accuracy'],['error','Brier'],['reliability','Calibration']].map(([m,s])=>`<button aria-pressed="${mode===m}" onclick="ResultsPlot.set('${m}')">${s}</button>`).join('')
  const message=isCal?'Each band groups similarly rated favorites. Compare actual wins with the average prediction. Vertical bars show 95% Wilson intervals.':(isError?'Lower Brier scores mean smaller probability errors. ':'')+'Each month includes all qualifying fights to date within the filters. Drag to compare both models.'
  return `<div class="sectiontitle"><h3>${isCal?'Favorite win rate by forecast':'Historical performance'}</h3><div class="cbuttons">${options}</div></div><div class="reportNumbers" aria-live="polite">${read(pos)}</div>
  <div class="reportArea"><div class="timeline" role="slider" tabindex="0" aria-label="Inspect historical results" aria-valuemin="1" aria-valuenow="${pos+1}" aria-valuemax="${values.length}" onpointerdown="ResultsPlot.point(event)" onpointermove="ResultsPlot.point(event)" onkeydown="ResultsPlot.key(event)">${grid}<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${markers}${axis}</div></div>${note(message)}`
 }
 function set(key){mode=key;el('reportPlot').innerHTML=draw()}
 function focus(n){
  if(n===pos||n<0||n>=values.length)return
  pos=n
  const e=el('reportPlot')
  e.querySelector('.reportNumbers').innerHTML=read(pos)
  e.querySelectorAll('.rp-sample').forEach((t,i)=>t.dataset.current=i===pos?'true':'false')
  e.querySelector('.timeline').setAttribute('aria-valuenow',pos+1)
  e.querySelector('.timeline').setAttribute('aria-valuetext',e.querySelector('.reportNumbers').innerText)
 }
 function point(e){
  const r=e.currentTarget.getBoundingClientRect()
  focus(Math.round((values.length-1)*Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))))
 }
 function key(e){
  const n={Home:0,End:values.length-1,ArrowRight:pos+1,ArrowLeft:pos-1}[e.key]
  if(n!=null){e.preventDefault();focus(n)}
 }
 return {set,point,key,build}
})()


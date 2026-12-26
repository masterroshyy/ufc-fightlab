 // Embedded in Sports so game selection, sim and market models use one forecast.
 const WX=WeatherModel
 const weatherCache=new Map(),cases=new Map(),queue=[]
 let wxActive=0,wxOpened='',wxEdit='',wxFrame=null,wxTimer=0
 const wxKey=g=>[c.id,g.id,g.id==='custom'?'':g.start,g.venue,g.city,g.region,g.country,g.lat,g.lon,g.indoor,g.dateOnly,g.a?.id,g.b?.id,!!g.neutral&&!solo()].join('|')
 const weatherSport=()=>WX.timed.has(c.kind)||c.kind==='hockey'&&me()?.indoor===false
 const wxHeading=()=>weatherSport()?'Weather & factors':'Matchup factors'
 function wxRedraw(){
  clearTimeout(wxTimer)
  wxTimer=setTimeout(()=>{
   if(!current()||!state||!['board','sim'].includes(tab)&&!(tab==='odds'&&marketMode==='edge'||tab==='bets'&&['plays','optimizer'].includes(betsMode)))return
   const id=document.activeElement?.id
   renderPage()
   if(id?.startsWith('wx-'))el(id)?.focus({preventScroll:true})
  },90)
 }
 function wxNext(){
  while(queue.length&&wxActive<4){
   const {id,url,key,g,record}=queue.shift()
   if(!current()||id!==uid&&c.id!==key.split('|')[0]){if(weatherCache.get(key)===record)weatherCache.delete(key);continue}
   wxActive++
   api(url).then(w=>{
    const age=Date.now()-Date.parse(w.checked)
    if(w.start!==g.start||w.venue!==(g.venue||'')||!(age>=-60000&&age<16*60000))throw Error('Changed event')
    record.data=w
    record.until=Date.parse(w.checked)+(w.rows?15:2)*60000
    if(record.until<=Date.now())throw Error('Expired')
   }).catch(()=>{record.data={reason:'unavailable'};record.until=Date.now()+120000}).finally(()=>{
    wxActive--
    if(current()&&c.id===key.split('|')[0]&&(!['board','sim'].includes(tab)||wxFrame?.key===key))wxRedraw()
    wxNext()
   })
  }
 }
 function wxForecast(g,force=false){
  const key=wxKey(g),roof=WX.roofFor(c,g)
  if(roof==='fixed')return {roof,reason:'covered'}
  if(g.id==='custom')return {roof:'open',reason:'custom'}
  if(g.dateOnly)return {roof,reason:'time'}
  if(!future(g)||Date.parse(g.start)-Date.now()>7*86400000)return {roof,reason:'range'}
  let record=weatherCache.get(key)
  if(!record||record.until<=Date.now()||force&&record.data){
   record={until:Date.now()+120000,data:null}
   weatherCache.set(key,record)
   const url=path('weather',g.id)+'?day='+day.replaceAll('-','')+(force?'&sync=1':'')
   queue.push({id:uid,url,key,g,record})
   wxNext()
  }
  return {roof,...(record.data||{reason:'loading'})}
 }
 function wxContext(g,auto=false){
  const key=wxKey(g),forecast=wxForecast(g),settings=auto?{}:cases.get(key)||{}
  const values={...WX.summary(forecast.rows),...settings}
  const effect=WX.effect(c.kind,forecast.roof,values,settings)
  return {key,forecast,settings,values,effect,manual:!!Object.keys(settings).length}
 }
 function wxProjection(g,options={}){
  const ctx=wxContext(g)
  const m=M.forecast(state.model,g,{...options,factors:ctx.effect})
  return {m,widget:weatherWidget(g,m,ctx,options)}
 }
 function wxToggle(){
  if(!wxFrame)return
  wxOpened=wxOpened===wxFrame.key?'':wxFrame.key
  renderPage()
  el('wx-toggle')?.focus({preventScroll:true})
 }
 function wxShow(id){
  const game=state.games.find(x=>getId(x)===id)
  if(!game)return
  wxOpened=wxKey(game)
  pick(id)
 }
 function wxChange(key,v){
  if(!wxFrame)return
  const {g}=wxFrame,k=wxFrame.key
  if(key==='reload'){
   wxForecast(g,true)
   invalidateGame('game'+g.id)
  }else if(key==='reset')cases.delete(k)
  else if(key==='edit')wxEdit=wxEdit===k?'':k
  else{
   const set={...cases.get(k)}
   if(v==='')delete set[key]
   else if(['roof','direction'].includes(key))set[key]=v
   else if(Number.isFinite(+v))set[key]=+v
   if(Object.keys(set).length)cases.set(k,set)
   else cases.delete(k)
  }
  renderPage()
  el('wx-'+key)?.focus({preventScroll:true})
 }
 const wxUnit=()=>({baseball:'runs',soccer:'goals',hockey:'goals',tennis:'sets'})[c.kind]||'points'
 const wxDelta=(x,n=1)=>Math.abs(x)<.5*10**(-n)?N(0,n):pos(x)+N(x,n)
 const wxDegree=x=>x==null?'—':Math.round(x)+'°F'
 const wxSpeed=x=>x==null?'—':Math.round(x)+' mph'
 const wxRoof=r=>({open:'Open air',fixed:'Covered',retractable:'Retractable · status unknown',unknown:'Roof unconfirmed'})[r]
 const wxSymbol=(k,n=24)=>{
  const d={cloud:'M6 18a4.5 4.5 0 1 1 1-8.9A6 6 0 0 1 18.5 11a3.5 3.5 0 0 1-.5 7H6ZM16 3v1m5 2-1 1M10 3l1 1',wind:'M2 8h10a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M4 16h9a3 3 0 1 1-3 3',rain:'M5 15a4 4 0 1 1 1-8A6 6 0 0 1 17.5 8 3.5 3.5 0 1 1 19 15M9 14l-2 5m7-5-3 8m7-4-1 3',therm:'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0ZM12 9v9m0 0h.01'}[k]
  return `<svg aria-hidden="true" width="${n}" height="${n}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
 }
 function weatherWidget(g,m,ctx,options={}){
  const {forecast:w,settings,values:v,effect:f,manual,key}=ctx
  wxFrame={key,g}
  const show=wxOpened===key
  const has=!!w.rows,scored=WX.scored.has(c.kind)
  const roof=g.id==='custom'?'Unscheduled':wxRoof(w.roof)
  const summary={covered:weatherSport()?'Covered · weather excluded':'Rest, venue & availability',range:'Forecast opens 7 days before play',custom:'Test a scenario',time:'Start time pending',location:'Location unverified',loading:'Checking forecast…',unavailable:'Forecast unavailable'}[w.reason]
  const info=settings.roof==='closed'?'Closed roof · weather excluded':(weatherSport()&&manual&&f.exposed||has&&!manual)?[wxDegree(v.temp),wxSpeed(v.wind),!f.exposed?roof:v.chance!=null?Math.round(v.chance)+'% precip.':''].filter(x=>x&&x!=='—').join(' · ')||'Scenario inputs':summary||roof
  const change=manual?'What-if':!m||has&&!scored?'Context only':f.changes.length?'Scoring '+wxDelta((f.scale-1)*100)+'%':has&&!f.exposed?'Excluded':has&&scored?'No change':''
  const head=`<div class="fh-wx"><button id="wx-toggle" class="wx-toggle" type="button" aria-expanded="${show}" aria-controls="wx-content" onclick="Sports.wxToggle()"><span class="wx-name">${weatherSport()?wxSymbol('cloud'):icon('tune',20)}${wxHeading()}</span><span class="wx-brief">${e(info)}</span>${change?`<b>${e(change)}</b>`:''}${icon('down',17)}</button></div>`
  if(!show)return `<section class="wx">${head}<div id="wx-content" hidden></div></section>`
  const source=w.source==='Open-Meteo'?link('https://open-meteo.com/','Open-Meteo'):link('https://www.weather.gov/','National Weather Service')
  const refresh=['loading','custom','covered','time','range'].includes(w.reason)?'':action('Refresh',`wxChange('reload')`,'text','sync')
  const desc={covered:'Outdoor conditions are excluded from this projection.',range:'Check again within seven days of the start.',custom:'No scheduled venue for this pairing. Use a what-if scenario below.',time:'An exact start time is needed to match an hourly forecast.',location:'No reliable location match. You can enter a scenario below.',loading:'Checking conditions for the scheduled start…',unavailable:'The forecast could not be verified. No automatic weather adjustment.'}[w.reason]
  const detail=`<div class="wx-place"><div><strong>${e(g.venue||g.city||(g.id==='custom'?'Custom matchup':'Venue pending'))}</strong><small>${e([g.id==='custom'?'':smalldate(g),weatherSport()?roof:'Indoor sport',g.a&&!solo()&&g.neutral?'Neutral site':''].filter(Boolean).join(' · '))}</small></div>${refresh}</div>`
  const current=has?wxHours(w)+`<small class="wx-source">${source} · ${e(w.precision)} ${w.place&&w.place!==g.venue?'· '+e(w.place):''} · Checked ${textDate(w.checked)}</small>`:`<p>${e(desc)}</p>`
  const impacts=wxExplanation(g,ctx)
  const base=m&&(f.scale!==1||f.shift)?M.forecast(state.model,g,options):m
  const compare=m?wxComparison(g,base,m,ctx):field()?'<p>Event conditions are context only. The field model uses finishing history.</p>':'<p>There is too little matchup history to estimate a change in odds.</p>'
  return `<section class="wx">${head}<div id="wx-content">${detail}${current}${impacts}${compare}${m?wxControls(g,ctx):''}${g.a?wxOther(g,m):''}</div></section>`
 }
 function wxHours(w){
  const cardinal=v=>v==null?'':['N','NE','E','SE','S','SW','W','NW'][Math.round(v/45)%8]
  const stat=WX.summary(w.rows)
  const item=(k,label,x,meta)=>`<div>${wxSymbol(k,20)}<small>${label}</small><strong>${x}</strong><small>${meta}</small></div>`
  return `<div class="wx-metrics">${item('therm','Temperature',wxDegree(stat.temp),'Window average')}${item('wind','Wind',wxSpeed(stat.wind),stat.gust!=null?'Gusts to '+wxSpeed(stat.gust):'Sustained')}${item('rain','Precipitation',stat.chance===null?'—':Math.round(stat.chance)+'%',stat.snow>0?'Snow possible':'Peak chance')}</div>
   <div class="wx-hours"><div><small>Hour · ET</small><small>Temp.</small><small>Wind · mph</small><small>Precip.</small></div>${w.rows.map(r=>`<div><b>${when(r.time,'time')}</b><span>${wxDegree(r.temp)}</span><span>${cardinal(r.bearing)} ${Math.round(r.wind)}</span><span>${r.mm==null?r.chance==null?'—':r.chance+'%':N(r.mm,1)+' mm'}</span></div>`).join('')}</div>`
 }
 function wxExplanation(g,ctx){
  const {effect:f,manual,settings,values:v,forecast:w}=ctx
  const lines=[]
  if(manual)lines.push('Your scenario applies only to this matchup and its simulation.')
  if(!f.exposed&&w.roof!=='fixed')lines.push(settings.roof==='closed'?'Closed roof selected. Weather effects are off.':'Weather stays out of the model until you select open air.')
  if(f.exposed){
   if(f.changes.length)lines.push(f.changes.map(x=>x.label+' '+wxDelta(x.value*100)+'%').join(' · ')+'. The model scales both teams’ expected scoring equally.')
   if(v.wind>=15||v.gust>=25)lines.push(({football:'Wind can disrupt deep passes and long kicks. Gusts are flagged separately to avoid counting wind twice.',soccer:'Crosses and long balls are more sensitive to gusts.',baseball:'Ball flight depends on wind direction. Choose in or out only if you know the park orientation.',rugby:'Gusts complicate high balls and kicks at goal.',tennis:'Wind can disrupt the ball toss and first-serve placement.',racing:'Crosswinds can affect handling and braking.',golf:'Check tee times for differences in wind exposure.'})[c.kind]||'Wind may affect ball control.')
   if(v.mm>=.5||settings.mm==null&&v.chance>=55)lines.push(({football:'Wet conditions can affect grip and footing. The model uses precipitation amount, not chance alone.',baseball:'Rain delays could shorten a starter’s outing.',tennis:'Rain can interrupt play or trigger a roof closure.',cricket:'Rain may shorten the innings and change the chase target.',racing:'Wet tires, stoppages and pit timing can change the race order.',golf:'Rain can soften greens and reduce rollout.'})[c.kind]||'A wet surface can change traction and ball speed.')
   if(v.temp>=90)lines.push('Heat may affect pace and endurance. Check substitutions and recovery time.')
   if(v.temp!=null&&v.temp<=32)lines.push('Freezing conditions can affect grip and footing. No separate cold penalty.')
   if(v.snow>0&&settings.mm==null)lines.push('Snow is possible. Liquid equivalent is already included in precipitation.')
   if(!WX.scored.has(c.kind))lines.push('Weather alone does not identify which competitor benefits. No automatic win adjustment.')
   if(!lines.length&&w.rows)lines.push('These conditions do not trigger a scoring adjustment.')
  }
  if(settings.shift)lines.push('Your adjustment for '+g.a.name+' is '+wxDelta(settings.shift,2)+(solo()||c.kind==='cricket'?' in log odds.':' '+wxUnit()+' of margin.'))
  if(f.exposed&&w.rows&&v.mm==null&&['football','rugby','soccer','lacrosse'].includes(c.kind))lines.push('Precipitation amount unavailable. The scoring adjustment uses wind only.')
  const rule=({football:'Sustained wind above 10 mph reduces scoring by 0.4% per extra mph, capped at 6%. Precipitation adds up to a 2.4% reduction at 2 mm per hour.',baseball:'Each degree above or below 70°F changes scoring by 0.2%, capped at ±4%. A manually specified in/out wind above 5 mph adds up to ±3.5%.'})[c.kind]||'Wind above 15 mph and precipitation over 1 mm per hour each reduce scoring by up to 2%.'
  return (lines.length?`<div class="wx-reasons">${lines.map(x=>`<p>${e(x)}</p>`).join('')}</div>`:'')+(WX.scored.has(c.kind)&&w.roof!=='fixed'?`<details class="wx-rule"><summary>How weather enters the model</summary><p>${rule} Inputs average the first ${['soccer','rugby','lacrosse'].includes(c.kind)?'two':'three'} hourly windows from the start hour. These are sensitivity assumptions, excluded from the historical accuracy report.</p></details>`:'')
 }
 function wxComparison(g,base,m,ctx){
  const dk=inUse(g.odds)?g.odds:null
  const validML=dk&&ownOdds(dk.a)&&ownOdds(dk.b)&&(m.draws?ownOdds(dk.draw):!dk.draw)
  const fair=p=>p>0&&p<1?am(american(1/p)):'—'
  const row=(name,x,y,book,prob=true,spread=false,type='')=>{
   const val=z=>prob?`${pct(z)}<small>${fair(z)}</small>`:spread?wxDelta(z,2):N(z,2)
   const shift=prob?wxDelta((y-x)*100,1)+' pp':wxDelta(y-x,2)
   const hint=[type|| (spread?'spread':'total'),type==='b'?g.b.name:g.a.name,wxUnit(),dk?.spread,dk?.total]
   return `<div data-guide-row="${e(JSON.stringify(hint))}"><b>${e(name)}</b><span>${val(x)}</span><strong>${val(y)}</strong><span>${shift}</span>${dk?`<span>${book}</span>`:''}</div>`
  }
  let rows=''
  if(!m.single){
   rows+=row('Total '+wxUnit(),M.avg(base.totals),M.avg(m.totals),N(dk?.total,1),false)
   rows+=row((g.a.abbr||'First side')+' spread',-M.avg(base.margins),-M.avg(m.margins),Number.isFinite(dk?.spread)?fmtLine(dk.spread):'—',false,true)
  }
  for(const i of m.draws?[0,2,1]:[0,1]){
   const key=['a','b','draw'][i]
   rows+=row(i===2?'Draw':g[key].abbr||g[key].name,base.probs[i],m.probs[i],validML?am(dk[key]):'—',true,false,key)
  }
  if(dk&&!m.single)for(const k of ['under','over','spreadA']){
   const x=estimate(g,k,base),y=estimate(g,k,m)
   if(!x||!y||Math.max(x.push,y.push)>=1)continue
   const name=k==='spreadA'?(g.a.abbr||'Home')+' '+fmtLine(dk.spread):marketLabel(g,k)
   rows+=row(name,x.p/(1-x.push),y.p/(1-y.push),am(dk[k]),true,false,k)
  }
  return `<div class="wx-section"><h4>Impact on outcomes & fair odds</h4><div class="wx-compare ${dk?'wx-book':''}"><div><small>Market</small><small>Base</small><small>${ctx.manual?'What-if':'Adjusted'}</small><small>Change</small>${dk?'<small>DK</small>':''}</div>${rows}</div>
   <small>${num(m.runs)} paired trials · Fair American odds appear below each probability. Pushes are excluded. ${m.single?'':'The model spread uses the opposite sign of the projected margin. '} Changes use percentage points (pp) or scoring units.</small>
   ${dk?`<small>DraftKings · ${currentQuote(g)?'Checked':'Saved'} ${textDate(dk.asof)}. The book may already reflect weather. Its prices stay unchanged.</small>`:'<small>No DraftKings line available for comparison.</small>'}</div>`
 }
 function wxControls(g,ctx){
  const {key,settings,forecast:w}=ctx,edit=wxEdit===key
  const choose=(title,k,choices,auto='Forecast')=>`<label>${e(title)}<select id="wx-${k}" onchange="Sports.wxChange('${k}',this.value)">${opts([['',auto],...choices],settings[k]??'')}</select></label>`
  const custom=w.reason==='custom'||!w.rows,controls=[],out=w.roof!=='fixed'
  if(edit){
   if(out){
    controls.push(choose('Roof','roof',[...(w.roof==='open'?[]:[['open','Open air']]),['closed','Closed']],'Auto · '+wxRoof(w.roof)))
    if(WX.scored.has(c.kind)&&settings.roof!=='closed'){
     controls.push(choose('Wind','wind',[0,5,10,12,15,18,20,25,30,35,40,50].map(x=>[x,wxSpeed(x)]),custom?'Unspecified':'Forecast'))
     if(c.kind==='baseball'){
      controls.push(choose('Temperature','temp',[30,40,50,60,70,80,90,100,110].map(x=>[x,wxDegree(x)]),custom?'Unspecified':'Forecast'),choose('Wind direction','direction',[['in','Blowing in'],['out','Blowing out']],'Unknown'))
     }else controls.push(choose('Precipitation','mm',[[0,'Dry'],[.5,'Light · 0.5 mm/h'],[2,'Steady · 2 mm/h'],[5,'Heavy · 5 mm/h']],custom?'Unspecified':'Forecast'))
    }
   }
   const log=solo()||c.kind==='cricket',step=log?.15:['soccer','hockey','baseball'].includes(c.kind)?.25:1
   controls.push(choose((g.a.abbr||g.a.name)+(log?' · log odds':' · margin'), 'shift',[-5,-4,-3,-2,-1,1,2,3,4,5].map(i=>[N(i*step,2),wxDelta(i*step,step===1?0:2)]),'No change'))
  }
  return `<div class="wx-actions"><button type="button" class="btn" id="wx-edit" aria-expanded="${edit}" onclick="Sports.wxChange('edit')">${icon('tune')} ${edit?'Hide settings':'Test a what-if'}</button>${ctx.manual?action('Reset to model',"wxChange('reset')",'text'):''}</div>${edit?`<div class="wx-fields">${controls.join('')}</div><small>Use the first side’s adjustment to test an absence, rest difference or matchup concern. Positive values favor that side. What-ifs stay on this matchup and its simulator until reset or reload. The value screen and optimizer use forecasts only.</small>`:''}`
 }
 function wxOther(g,m){
  if(g.id==='custom')return ''
  const gaps=WX.gaps(g,state.model.history,state.games)
  const days=gaps.map((x,i)=>`<span>${label(i?g.b:g.a)} <b>${x==null?'Unknown':N(x,1)+' d'}</b></span>`).join('')
  let injuries=''
  if(home()&&c.id!=='cfl'){
   loadGameInfo(g)
   const d=extra.get('game'+g.id)
   const valid=d?.game?.start===g.start&&d.game?.a?.id===g.a.id&&d.game?.b?.id===g.b.id
   const rows=valid?d.injuries||[]:[]
   injuries=`<h4>Player availability</h4>${rows.length?`<small>ESPN · ${d.origin==='saved'?'Saved':'Checked'} ${textDate(d.checked)}</small><div class="wx-inj">${rows.slice(0,6).map(x=>`<div><span>${e([x.team,x.position,x.name].filter(Boolean).join(' · '))}</span><b>${e(x.status||'Listed')}</b></div>`).join('')}</div>`:`<small>${d===null?'Checking injury reports…':'No verified injury report here. Check final lineups.'}</small>`}${rows.length>6?action('All '+rows.length+' reports',`wxGameData('${sid(g.id)}')`,'text'):''}`
  }
  const flags=[]
  if(!g.dateOnly&&gaps.every(x=>x!=null)){
   const short=c.kind==='football'?5.5:['basketball','hockey','baseball','tennis'].includes(c.kind)?1.35:3
   for(const [i,x] of gaps.entries())if(x<short)flags.push((i?g.b:g.a).name+' has a short turnaround.')
   if(Math.abs(gaps[0]-gaps[1])>1.4)flags.push((gaps[0]>gaps[1]?g.a:g.b).name+' has '+N(Math.abs(gaps[0]-gaps[1]),1)+' more days between starts.')
  }
  const tip=({baseball:'Check starting pitchers and bullpen workload.',football:'Check the starting quarterback, offensive line and kicker.',hockey:'Check the starting goalies.',soccer:'Check the starting XI, suspensions and rotation.',tennis:'Check court surface and recent match length.',cricket:'Check the toss and final XI.',basketball:'Check minutes limits and back-to-backs.'})[c.kind]||'Check lineup changes and travel.'
  return `<div class="wx-section"><h4>Time since last recorded start</h4><div class="wx-gaps">${days}</div>${flags.length?`<p class="wx-alert">${e(flags.join(' '))}</p>`:''}<small>${e(g.neutral||solo()?'No home advantage.':m?.home?'Home advantage is in the base model.':'')} Short rest can adjust sport models. Injuries require manual scenarios. ${e(tip)}</small>${injuries}</div>`
 }
 function wxGameData(id){pick(id);wxOpened='';focusView('box')}
 function wxRank(g){
  if(!WX.scored.has(c.kind))return ''
  const x=wxContext(g,true),w=x.forecast
  const tag=w.roof==='fixed'?'Covered':w.reason==='loading'?'Checking weather':!w.rows?'No forecast':!x.effect.exposed?'Roof unknown':x.effect.changes.length?'Scoring '+wxDelta((x.effect.scale-1)*100)+'%':'Weather checked'
  return `<small class="wx-tag">${e(tag)}</small>`
 }
 function wxPending(){
  return WX.scored.has(c.kind)&&state?.games.some(g=>currentQuote(g)&&weatherCache.get(wxKey(g))?.data===null)
 }
 const weatherActions={wxToggle,wxChange,wxShow,wxGameData}


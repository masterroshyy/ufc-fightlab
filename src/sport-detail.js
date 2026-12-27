
 function table(head,rows){return grid(head.map(e),rows)}
 function statsTable(values,limit=28){
  return `<div class="sp-stats">${(values||[]).slice(0,limit).map(x=>`<div title="${e(x.description||x.label)}"><small>${e(x.label)}</small><b>${e(x.value)}</b>${x.rank?badge(x.rank):''}</div>`).join('')}</div>`
 }
 function face(x,mode='player'){
  const key=mode==='team'?`team('${sid(x.id)}')`:`player('${sid(x.id)}','${sid(x.teamId)}')`
  return `<button class="sp-name" onclick="Sports.${key}">${portrait(x,'',mode!=='team')}<span>${e(x.name)}<small>${e([x.position,x.team||x.country].filter(Boolean).join(' · '))}</small></span></button>`
 }
 function horizontal(a,b,left,right,title){
  const share=a+b>0?a/(a+b):.5
  return `<div class="sp-track-row"><div class="sp-info"><b>${left}</b><small>${e(title)}</small><b>${right}</b></div><div class="sp-split"><i style="width:${share*100}%"></i><i style="width:${100-share*100}%"></i></div></div>`
 }

 // Simulator edits are in-memory and keyed to one ordered pairing.
 let scenarioKey='',engOpen='',playerChoice={},inputJob=0
 function resetScenario(){
  sim.scenario={};sim.loss=[0,0];playerChoice={};inputJob++
 }
 function scenarioInput(k,v){
  if(k==='reset')resetScenario()
  else{
   const spec=SportEngines.specs(c).find(([name,,,,,,both])=>k===name+'0'||k===name+'1'||both&&k===name)
   if(!spec)return
   if(k==='cut'&&v!==''&&(+v>=state.fieldPlayers.filter(p=>p.finishes?.length).length||sim.scenario.rounds===2)){
    notify('Choose three or four rounds and a cut smaller than the projected field.');renderPage();return
   }
   if(k==='rounds'&&+v===2)delete sim.scenario.cut
   if(v==='')delete sim.scenario[k]
   else if(!Number.isFinite(+v)||+v<spec[3]||+v>spec[4]||spec[5]===1&&!Number.isInteger(+v)){notify('Enter a value from '+spec[3]+' to '+spec[4]+'.');renderPage();return}
   else sim.scenario[k]=+v
  }
  engOpen=scenarioKey;renderPage()
  el('eng-'+k)?.focus?.({preventScroll:true})
 }
 function toggleEngine(on){engOpen=on?scenarioKey:''}
 function engineControls(g){
  const specs=SportEngines.specs(c)
  if(!specs.length)return ''
  const fields=specs.map(([key,name,unit,lo,hi,step,both])=>{
   const input=i=>{
    const k=key+i
    return '<input '+(both?'class="eng-wide" ':'')+'type="number" inputmode="decimal" aria-label="'+e((i===''?'':sides(g)[i].name+' · ')+name+' '+unit)+'" id="eng-'+k+'" min="'+lo+'" max="'+hi+'" step="'+step+'" placeholder="Auto" value="'+(sim.scenario?.[k]??'')+'" onchange="Sports.scenarioInput(\''+k+'\',this.value)">'
   }
   return '<span>'+e(name)+(unit?'<br><small>'+e(unit)+'</small>':'')+'</span>'+(both?input(''):input(0)+input(1))
  })
  return `<details ${engOpen===scenarioKey?'open':''} ontoggle="if(this.isConnected) Sports.toggleEngine(this.open)"><summary>Change matchup inputs</summary>
   <p class="eng-meta">Blank inputs use the model. Adjustments apply only in this simulator. Rates, counts and percentages here are what-if assumptions. Changes in pp use percentage points.</p>
   <div class="eng-form"><b>Factor</b>${sides(g).map(x=>'<b>'+label(x)+'</b>').join('')}${fields.join('')}</div>
   ${lineupControls(g)}
   ${action('Reset changes',"scenarioInput('reset')",'subtle','sync')}</details>`
 }
 async function lineup(i,kind,id){
  if(![0,1].includes(i)||!['out','in'].includes(kind))return
  const side=i?sim.two:sim.one,k=i+kind,job=uid,token=++inputJob
  const info=playerChoice[k]={id,token}
  if(kind==='out')sim.loss[i]=0
  engOpen=scenarioKey
  const athlete=athletes().find(p=>getId(p)===id&&String(p.teamId)===side)
  if(!athlete||!id){renderPage();return}
  info.loading=true;renderPage()
  const p=await profileData(athlete)
  if(job!==uid||playerChoice[k]?.token!==token||!current())return
  info.loading=false
  if(getId(p)!==id||p.teamId&&String(p.teamId)!==side)info.error=true
  else{
   const rows=SportEngines.player(c,p)
   const metric=name=>rows.find(x=>x.label===name)?.mean
   Object.assign(info,{pts:metric('points'),mins:metric('minutes'),reb:metric('rebounds'),ast:metric('assists'),stale:p.stale,at:rows[0]?.at})
   if(kind==='out'&&Number.isFinite(info.pts))sim.loss[i]=Math.min(14,info.pts*.23)
  }
  if(tab==='sim')renderPage()
 }
 function lineupControls(g){
  if(c.kind!=='basketball')return ''
  const all=athletes()
  const blocks=sides(g).map((t,i)=>{
   const team=all.filter(p=>String(p.teamId)===getId(t))
   if(!team.length)return ''
   const chosen=playerChoice[i+'out'],replacement=playerChoice[i+'in']
   const select=(kind,other,what)=>'<span>'+e(what)+'</span><select class="eng-wide" aria-label="'+e(t.name+' '+what)+'" onchange="Sports.lineup('+i+',\''+kind+'\',this.value)">'+opts([['','Select player'],...team.filter(x=>getId(x)!==other?.id).map(x=>[x.id,x.name]).sort((x,y)=>x[1].localeCompare(y[1]))],playerChoice[i+kind]?.id||'')+'</select>'
   let summary=''
   if(chosen?.loading||replacement?.loading)summary='Checking game logs…'
   else if(chosen?.id){
    if(!Number.isFinite(chosen.pts))summary='Too few recorded appearances with points. No adjustment applied.'
    else{
     summary='Scoring change −'+N(sim.loss[i],1)+' points. '+(chosen.stale?'Saved logs':'Last appearance')+' · '+when(chosen.at)+'.'
     if(replacement?.id){
      if([chosen.mins,replacement.mins,replacement.pts].every(v=>Number.isFinite(v)&&v>0)){
       const extra=Math.max(0,Math.min((c.id==='nba'?48:40)-replacement.mins,chosen.mins*.35))
       const factor=1+extra/replacement.mins
       const est=(v,k)=>Number.isFinite(v)?' · '+N(v*factor,1)+' '+k:''
       summary+=' Replacement · '+N(replacement.mins+extra,1)+' min'+est(replacement.pts,'PTS')+est(replacement.reb,'REB')+est(replacement.ast,'AST')+'.'
      }else summary+=' No estimate for replacement minutes.'
     }
    }
   }
   return '<h4>'+e(t.name)+'</h4><div class="eng-form">'+select('out',replacement,'Unavailable')+select('in',chosen,'More minutes')+'</div>'+(summary?'<p class="eng-meta">'+e(summary)+'</p>':'')
  }).join('')
  return blocks?'<h4>Rotation test</h4><p class="eng-meta">An absent player costs 23% of their recent points in this scenario. A replacement absorbs up to 35% of the vacated minutes at their usual rates. This is an illustration, separate from archived forecasts.</p>'+blocks:''
 }
 function playerProjection(x){
  if(typeof SportEngines==='undefined'||!x.logs?.length)return ''
  const rows=SportEngines.player(c,x)
  if(!rows.length)return ''
  const fmt=x=>x.charAt(0).toUpperCase()+x.slice(1)
  const values=rows.map(r=>{
   const line=/^(anytime touchdown|double double|triple double|home runs|goals)$/.test(r.label)?.5:Math.floor(r.mean)+.5
   return [e(fmt(r.label)),r.n,N(r.mean,2),N(line,1),pct(SportEngines.over(r,line).p)]
  })
  return '<details class="eng-player" open><summary>Player projections</summary>'+table(['Metric','Games','Mean','Test line','Over'],values)+
   sub('Through '+e(when(rows[0].at))+'. Last 5–20 available appearances per stat. Each older result has 6% less weight. Over rates include one neutral observation. Test lines are illustrative. Role, minutes and opponents can change.'+(c.kind==='football'?' An anytime TD counts recorded rushing and receiving scores.':''))+'</details>'
 }
 function enginePanel(g,m){
  const x=m.engine
  if(!x)return m.rollback?note('The previous model is active after the accuracy review.')+(tab==='sim'?engineControls(g):''):''
  const scenario=x.scenario||tab==='sim'&&!!sim.loss?.some(Boolean)
  const cards=x.readings.map(([name,v,unit])=>'<div><small>'+e(name)+'</small><strong>'+(unit==='probability'?pct(v):N(v,1)+' '+e(unit))+'</strong></div>')
  const actionBtn=tab==='sim'?badge(scenario?'Scenario':'Baseline',scenario?'sp-lime':''):action('Test matchup',`simulateGame('${sid(g.id)}')`,'text','sim')
  const max=Math.max(.001,...x.series.map(z=>z[1]))
  const chart=x.series.length?'<div class="eng-series">'+x.series.map(([k,v])=>'<div title="'+e(k)+' · '+pct(v)+'"><div><i style="height:'+v*100/max+'%"></i></div><small>'+e(k)+'</small></div>').join('')+'</div>':''
  return `<section class="sp-box eng-panel"><div class="eng-tag"><h3>${e(x.title)}</h3>${actionBtn}</div>
   <div class="eng-statgrid">${cards.join('')}</div>${chart}
   ${x.detail?.length?table(x.detail[0],x.detail.slice(1).map(row=>row.map(e))):''}
   <div class="eng-notes">${x.notes.map(t=>'<p>'+e(t)+'</p>').join('')}</div>
   <p class="eng-meta">${e(x.version)} · ${num(m.runs)} trials. These are simulated outcomes. Secondary markets are uncalibrated.</p>
   ${tab==='sim'?engineControls(g):''}</section>`
 }
 function modelDetails(g,m){
  const [a,b]=[m.a,m.b]
  const f=m.single&&m.kind!=='tennis'
  const unit=m.kind==='soccer'||m.kind==='hockey'?'goals':m.kind==='baseball'?'runs':m.kind==='tennis'?'sets':'points'
  const win=m.probs[0]>m.probs[1]?g.a:g.b
  const margin=m.scores[0]-m.scores[1]
  const band=[...m.margins].sort((a,b)=>a-b)
  const noteLine=m.kind==='tennis'?'Set wins are sampled until one player wins the match.':m.kind==='boxing'?'The win model uses reported results and records. Stoppage and scorecard probabilities are estimates.':m.kind==='cricket'?'Win estimates use results, including the declared winner in rain-adjusted games.':m.draws?'Draws are modeled as a separate result.':'Tied simulations use a tiebreak. Two-way projections assume a decisive result.'
  const side=s=>`<div class="sp-mini-title">${portrait(s)}${label(s)}</div>`
  const summary=f?bar('Model lean',m.probs[0]===m.probs[1]?'Even':label(win)):bar('Mean '+unit,N(m.scores[0],1)+' – '+N(m.scores[1],1))
  const mainStats=kpi([summary,bar('Fair ML · '+(g.a.abbr||'Side 1'),am(american(1/m.probs[0]))),bar('Fair ML · '+(g.b.abbr||'Side 2'),am(american(1/m.probs[1]))),bar('Sample sizes',a.n+' / '+b.n)])
  const bars=horizontal(a.rating,b.rating,Math.round(a.rating),Math.round(b.rating),'Form rating')+horizontal(a.recent,b.recent,a.form.length?pct(a.recent,0):'—',b.form.length?pct(b.recent,0):'—','Recent win share')+(f?'':horizontal(a.attack,b.attack,N(a.attack,1),N(b.attack,1),'Adjusted '+unit+' for')+horizontal(a.defense,b.defense,N(a.defense,1),N(b.defense,1),'Adjusted '+unit+' allowed'))
  let body=mainStats+`<div class="sp-two">${panel('Matchup factors',`<div class="sp-info">${side(g.a)}${side(g.b)}</div>`+bars)}
   ${f?panel('Model inputs',kv(e(g.a.name),e(g.a.record||g.a.country||'—'))+kv(e(g.b.name),e(g.b.record||g.b.country||'—'))+kv('Ranking input',m.ranked?'Available':'Unavailable')+kv('Scenario adjustment',N(m.adjust,2))):
   panel('Winning margin',distribution(m,g,unit)+sub(`For ${e(g.a.name)}, the middle 80% of margins span ${band[Math.floor(.1*band.length)]} to ${band[Math.floor(.9*band.length)]} ${unit}.`))}</div>`
  const reasons=[]
  if(Math.abs(a.rating-b.rating)>=8)reasons.push(`The rating gap favors ${e(a.rating>b.rating?g.a.name:g.b.name)} by ${Math.round(Math.abs(a.rating-b.rating))} points.`)
  if(a.form.length&&b.form.length&&Math.abs(a.recent-b.recent)>.04)reasons.push(`Recent form favors ${e(a.recent>b.recent?g.a.name:g.b.name)}.`)
  if(m.home)reasons.push('Home advantage shifts the projected margin by '+N(m.home,2)+' '+unit+' toward '+e(g.a.name)+'.')
  if(m.ranked)reasons.push('The comparison includes the listed rankings.')
  if(Math.min(a.n,b.n)<5)reasons.push('At least one side has fewer than five prior results. Treat this as a low-data scenario.')
  return enginePanel(g,m)+body+(f?'':scoreMap(g,m))+panel('How to read this matchup',sub(reasons.join(' ')+' '+noteLine)+(!f&&['soccer','baseball','hockey','tennis'].includes(c.kind)?`<h4>Most frequent scores</h4><div class="sp-wrap">${Object.entries(m.dist).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([score,n])=>badge(score+' · '+pct(m.scoreProbs?.[score]??n/m.runs))).join('')}</div>`:'')+note('Estimates use the available result sample. Check injuries, lineups and settlement rules separately.'),action('Model report',`open('${c.id}','report')`,'text'))
 }
 const plotTones=['var(--g)','var(--sky)','var(--p)']
 const plotPoint=(tip,on=false)=>`tabindex="${on?0:-1}" class="${on?'sp-picked':''}" aria-label="${e(tip)}" data-tip="${e(tip)}" onpointerenter="Sports.tip(this)" onfocus="Sports.tip(this)" onclick="Sports.tip(this)" onkeydown="Sports.pointKey(event,this)"`
 function pointKey(event,node){
  const cells=[...node.closest('.sp-plot').querySelectorAll('[data-tip]')]
  const index=cells.indexOf(node),stride=Number(node.closest('.sp-matrix')?.style.getPropertyValue('--n'))||1
  const next={ArrowRight:index+1,ArrowLeft:index-1,ArrowDown:index+stride,ArrowUp:index-stride,Home:0,End:cells.length-1}[event.key]
  if(!Number.isInteger(next))return
  event.preventDefault()
  if(cells[next])cells[next].focus({preventScroll:true})
 }
 function distribution(m,g,unit){
  const range=Math.max(1,...Object.keys(m.diff).map(x=>Math.abs(+x))),max=Math.max(...Object.values(m.diff))
  const left=g.b.abbr||g.b.name,right=g.a.abbr||g.a.name
  const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
  let selected=''
  const bars=Array.from({length:range*2+1},(_,i)=>{
   const n=i-range,v=m.diff[n]||0
   const lo=Math.ceil((n-.5)*m.bin),hi=Math.ceil((n+.5)*m.bin)-1
   const text=lo===hi?signed(lo):signed(lo)+' to '+signed(hi)
   const tip=right+' '+text+' · '+pct(v/m.runs,2)+' · '+num(v)+' of '+num(m.runs)
   const peak=v===max&&!selected
   if(peak)selected=tip
   const tone=lo>=1?0:hi<=-1?1:2
   return `<button type="button" ${plotPoint(tip,peak)} style="--bar:${plotTones[tone]};--level:${100*v/max}%"><i></i></button>`
  }).join('')
  return `<div class="sp-plot sp-margins" role="group" aria-label="${e(right)} margin in ${unit}">
   <div class="sp-info sp-ends"><small>${e(left)} wins</small><small>${e(right)} wins</small></div>
   <div class="sp-hist sp-bins">${bars}</div>
   <div class="sp-info sp-axis"><small>−${range*m.bin}</small><small>0</small><small>+${range*m.bin}</small></div>
   <small class="sp-tip" aria-live="polite">${e(selected)}</small>
  </div>`
 }
 function results(games){
  return table(['Date','Matchup','Final'],games.map(g=>[e(when(g.start)),e(g.a.name)+' vs '+e(g.b.name),activeScore(g.a)+' – '+activeScore(g.b)]))
 }
 function matchHistory(g){
  const pair=state.model.history.filter(r=>[r.a.id,r.b.id].includes(g.a.id)&&[r.a.id,r.b.id].includes(g.b.id)&&Date.parse(r.start)<Date.parse(g.start)).reverse()
  const head=panel('Previous meetings',pair.length?results(pair.slice(0,10)):sub('No earlier meetings in the available results.'))
  return head+'<div class="sp-two">'+sides(g).map(x=>{
   const f=[...state.model.history].reverse().filter(a=>Date.parse(a.start)<Date.parse(g.start)&&sides(a).some(b=>getId(b)===getId(x))).slice(0,8).map(a=>{
    const j=getId(a.a)===getId(x)?0:1,team=sides(a)[j],opp=sides(a)[1-j],win=M.final(a,c)
    return {date:a.start,opp,win:j?1-win:win,for:team.score,against:opp.score,scoreText:team.scoreText}
   })
   return panel(e(x.name),f.length?table(['Date','Opponent','Result'],f.slice(0,8).map(o=>[e(when(o.date)),e(o.opp.abbr||o.opp.name),badge((o.win===1?'W':o.win===0?'L':'D')+' '+(o.scoreText||o.for)+'–'+(o.opp.scoreText||o.against),o.win===1?'sp-lime':'')])):sub('Earlier results unavailable.'),formChips(f))
  }).join('')+'</div>'
 }
 const apiGet=(url,version)=>api(url).then(v=>{if(version!==uid)throw Error('Changed league');return v})
 const gameRequests=new Map()
 function invalidateGame(key){
  const old=extra.get(key)
  gameRequests.delete(key)
  if(old?.game)extra.set(key,{...old,needsRefresh:true})
  else extra.delete(key)
 }
 function sameGame(g,d){
  return d?.game&&getId(d.game)===getId(g)&&sides(g).every((side,i)=>getId(side)===getId(sides(d.game)[i]))&&
   (!g.start||!d.game.start||Date.parse(g.start)===Date.parse(d.game.start))
 }
 function loadGameInfo(g){
  const key='game'+g.id,job=uid
  const old=extra.get(key)
  if(!extra.has(key)||old?.needsRefresh){
   const interim=sameGame(g,old)?{...old,needsRefresh:false,updating:true}:null
   extra.set(key,interim)
   const request=apiGet(path('game',g.id),job).catch(()=>false)
   gameRequests.set(key,request)
   request.then(async d=>{
    const idle=ViewPosition.idle()
    if(idle)await idle
    if(gameRequests.get(key)!==request)return
    gameRequests.delete(key)
    if(uid!==job||extra.get(key)!==interim||!current())return
    // A failed refresh may keep the previous box score as a labelled
    // snapshot. It must never be presented as a live recap.
    const older=interim&&Date.parse(d?.checked)<Date.parse(interim.checked)
    if(!older&&sameGame(g,d))for(const list of [d.players,d.leaders,d.injuries,d.inactive])rememberPhotos(list)
    extra.set(key,interim&&(!sameGame(g,d)||older)?{...interim,updating:false,origin:'saved'}:d)
    if(tab==='board'&&me()?.id===g.id){
     if(isResult(g)&&main.contains(el('sp-report'))){
      const restore=ViewPosition.capture(el('sp-stage'))
      if(openRecap)updateRecap(g)
      if(detail==='box'||detail==='overview'&&home())updateReport(g)
      restore?.()
     }else if(detail==='box'||isResult(g))refreshMatch(g)
     else if(future(g))wxRedraw()
    }else if(tab==='sim'&&wxFrame?.g?.id===g.id)wxRedraw()
   })
  }
 }
 function boxView(g){
  loadGameInfo(g)
  const d=extra.get('game'+g.id)
  if(d===null)return loading('game details')
  if(!d)return empty('Event details unavailable','The league has not provided this game’s box score or preview.')
  const same=sameGame(g,d)
  if(!same)return note('The game report does not match this fixture. Try refreshing the scoreboard.')
  const lag=d.origin==='saved'||d.game.state!==g.state||g.state==='in'&&(!freshStamp(d.checked)||sides(g).some((x,i)=>x.score!==sides(d.game)[i].score))
  let html=periodPanel(d.periods)
  const {players=[],injuries=[],leaders=[],stats=[]}=d
  if(stats.length)html+=panel('Team statistics',table([g.a.name,'Metric',g.b.name],stats.map(x=>[e(x.a),e(x.label),e(x.b)])))
  if(leaders.length)html+=panel('Leaders',table(['Athlete','Category','Value'],leaders.map(x=>[face(x),e(x.label),e(x.value)])))
  if(injuries.length)html+=panel('Injury report',table(['Athlete','Status','Detail','Reported'],injuries.map(x=>[face(x),e(x.status),e(x.detail),e(x.date?when(x.date):'—')])))
  if(players.length)for(const t of sides(g)){
   const roster=players.filter(x=>String(x.teamId)===String(t.id)||x.team===t.abbr)
   const heads=[...new Set(roster.flatMap(x=>x.stats.map(v=>v.label)))].slice(0,24)
   if(roster.length)html+=panel(e(t.name),table(['Athlete',...heads],roster.map(x=>[face(x),...heads.map(k=>e(x.stats.find(v=>v.label===k)?.value??'—'))])))
  }
  if(!html)html=panel('Team pages',sub('Open a roster to see season statistics and recent results.')+`<div class="sp-wrap">${sides(g).map(x=>face(x,'team')).join('')}</div>`)
  return (lag?note('Last available game report · '+textDate(d.checked)+'. Statistics may trail the score.'):'')+html
 }
 function allTeams(){
  const result=new Map((directory?.teams||[]).map(t=>[getId(t),t]))
  for(const g of state?.games||[])for(const t of sides(g))if(!result.has(getId(t)))result.set(getId(t),t)
  for(const t of state?.model.ratings.values()||[])if(!result.has(getId(t.team)))result.set(getId(t.team),t.team)
  return [...result.values()]
 }
 function athletes(includeSearch=false){
  const records=solo()?(data?.players||[]):[...directory?.players||[],...teamData.values()].flatMap(x=>x.players||[x])
  const index=new Map()
  for(const x of records)index.set(getId(x),x)
  if(solo())for(const g of state?.games||[])for(const side of sides(g))if(!index.has(getId(side)))index.set(getId(side),{...side,photo:side.logo})
  // Search may return former athletes. Keep those results out of current
  // rankings, roster counts, prop matching and simulator selections.
  if(includeSearch)for(const p of extra.get('results')||[])if(!index.has(getId(p)))index.set(getId(p),p)
  return [...index.values()]
 }
 async function loadDirectory(force=false){
  if(solo()||!force&&loadedDir&&Date.now()-lastDirectory<1800000)return
  loadedDir=true;lastDirectory=Date.now()
  const job=uid
  const repaint=()=>{if(uid===job&&['players','teams','sim','odds'].includes(tab))renderPage()}
  if(!directory)apiGet(path('directory')+'?cached=1',job).then(d=>{if(!directory){directory=d;rememberPhotos(d.players);repaint()}}).catch(()=>{})
  try{directory=await apiGet(path('directory')+(force?'?sync=1':''),job);rememberPhotos(directory.players)}catch{if(uid===job)directory||={teams:[],players:[]}}
  repaint()
 }
 function search(){open(c.id,'players');el('sp-query')?.focus()}
 function filterPlayers(v){
  matchSearch=v
  clearTimeout(searchTimer)
  extra.delete('results')
  drawNames()
  if(v.trim().length<3||c.kind==='boxing'||focusTeam)return
  const job=uid
  searchTimer=setTimeout(async()=>{
   try{
    const x=await apiGet(path('search')+'?q='+encodeURIComponent(v),job)
    if(matchSearch===v&&tab==='players'&&!focusTeam){extra.set('results',x.players);rememberPhotos(x.players);drawNames()}
   }catch{}
  },420)
 }
 function drawNames(){
  const node=el('sp-names')
  if(node)ViewPosition.paint(node,playerResults())
 }
 async function selectTeam(id){
  focusTeam=id;matchSearch='';extra.delete('results')
  renderPage()
  if(!id||teamData.has(id))return
  try{
   const d=await apiGet(path('team',id),uid)
   teamData.set(id,d);rememberPhotos(d.players)
   if(tab==='players')renderPage()
  }catch{if(focusTeam===id)notify('Live roster unavailable')}
 }
 // Fork (BetLab): profile-local shortcuts. Store only a scoped identity,
 // never a stat line, a forecast or a photo. A pin cannot enter a model.
 function pinnedPlayers(){
  const list=get('athlete-pins',[])
  return Array.isArray(list)?list.filter(p=>p&&leagues.has(p.league)&&typeof p.id==='string'&&p.id&&sid(p.id)===p.id&&typeof p.name==='string'&&p.name):[]
 }
 function pinned(x,pins=pinnedPlayers()){
  return pins.some(p=>p.league===c.id&&p.id===getId(x)&&norm(p.name)===norm(x.name))
 }
 function pinPlayer(button){
  const x=selectedPlayer
  if(!x||!getId(x)||!x.name||!c||button.dataset.league!==c.id||button.dataset.id!==getId(x))return
  const list=pinnedPlayers(),on=pinned(x,list)
  const updated=list.filter(p=>p.league!==c.id||p.id!==getId(x))
  if(!on)updated.unshift({league:c.id,id:getId(x),name:x.name})
  if(!save('athlete-pins',updated))return notify('Could not save this shortcut on this device.')
  button.setAttribute('aria-pressed',String(!on))
  button.textContent=on?'Pin athlete':'Unpin athlete'
  if(tab==='players')drawNames()
  notify(on?'Removed from pinned athletes':'Pinned to Athletes and Search on this device.')
 }
 function pinControl(x){
  if(!getId(x)||!x.name||x.name==='Athlete'||sid(x.id)!==getId(x))return ''
  const on=pinned(x)
  return '<button class="btn subtle" data-league="'+e(c.id)+'" data-id="'+sid(x.id)+'" aria-pressed="'+on+'" onclick="Sports.pinPlayer(this)">'+(on?'Unpin athlete':'Pin athlete')+'</button>'
 }
 function playerResults(){
  const term=norm(matchSearch)
  const all=athletes(true).filter(x=>(!focusTeam||String(x.teamId)===focusTeam)&&(!term||norm([x.name,x.team,x.position,x.country,x.division].join(' ')).includes(term)))
  const preferred=x=>compare.some(p=>p.id===x.id)?1:0
  const pins=pinnedPlayers().filter(p=>p.league===c.id),index=new Map(all.map(x=>[getId(x),x]))
  const shortcuts=pins.map(p=>index.get(p.id)).filter(x=>x&&pinned(x,pins))
  const rail=shortcuts.length?'<div class="bl-pins"><h4>Pinned athletes</h4><div>'+shortcuts.map(x=>face(x)).join('')+'</div></div>':''
  all.sort((a,b)=>preferred(b)-preferred(a)||(a.rank||9999)-(b.rank||9999)||a.name.localeCompare(b.name))
  if(!all.length)return !directory&&!solo()?loading('rosters'):empty('No matching athletes','Choose a team for the full available roster, or try another name.')
  const n=extra.get('limit')||72
  return rail+`<div class="sp-info"><small>${num(all.length)} indexed · showing ${Math.min(all.length,n)}</small><small>${e(directory?.rosterChecked?'Roster index · '+when(directory.rosterChecked):'')}</small></div><div class="sp-players">${all.slice(0,n).map(x=>`<div class="sp-player-card">${face(x)}<div>${x.rank?badge('#'+x.rank):x.number?badge('#'+x.number):''}<button class="sp-compare ${preferred(x)?'sp-on':''}" title="Compare athletes" aria-label="Compare ${e(x.name)}" onclick="Sports.comparePlayer('${sid(x.id)}')">${icon(preferred(x)?'x':'plus',17)}</button></div></div>`).join('')}</div>${all.length>n?action('Show more','showMore()','subtle'):''}`
 }
 function showMore(){extra.set('limit',(extra.get('limit')||72)+100);drawNames()}
 function playersPage(){
  const choices=home()?`<select aria-label="Team" onchange="Sports.selectTeam(this.value)">${opts([['','All teams'],...allTeams().sort((a,b)=>a.name.localeCompare(b.name)).map(t=>[t.id,t.name])],focusTeam)}</select>`:''
  return `<div class="sp-toolbar"><div class="sp-input">${icon('search')}<input type="search" id="sp-query" placeholder="Search names, teams or positions" aria-label="Find athlete" value="${e(matchSearch)}" oninput="Sports.filterPlayers(this.value)"></div>${choices}${compare.length?action('Compare '+compare.length+'/2','comparison()',compare.length===2?'primary':''):'<small>Add two athletes with + to compare</small>'}</div><div id="sp-names">${playerResults()}</div>`
 }
 function standings(){
  if(solo()){
   const players=field()?state.fieldPlayers:athletes()
   const list=[...players].sort((a,b)=>(a.rank||99999)-(b.rank||99999)||(b.formScore||0)-(a.formScore||0))
   return panel('Athlete rankings',table(['Rank','Athlete','Record / starts','Key statistics'],list.map(x=>[e(x.rank??'—'),face(x),e(x.record||x.logs?.length||'—'),e((x.stats||[]).slice(0,4).map(s=>s.label+' '+s.value).join(' · '))])),badge(list.length+' athletes'))
  }
  if(!directory)return loading('standings')
  const teams=directory.teams?.length?directory.teams:allTeams()
  const categories=[...new Set(teams.map(t=>t.group).filter(Boolean))]
  const values=[...new Set(teams.flatMap(t=>(t.stats||[]).map(s=>s.label)))].slice(0,14)
  const stat=(t,key)=>t.stats?.find(s=>s.label===key)?.value
  const rank=t=>{
   const v=sortBy==='rank'?(t.rank?-t.rank:null):sortBy==='form'?state?.model.ratings.get(getId(t))?.rating:parseFloat(stat(t,sortBy))
   return Number.isFinite(v)?v:-Infinity
  }
  const sorted=teams.filter(t=>standingsGroup==='all'||t.group===standingsGroup).sort((a,b)=>sortBy==='rank'?String(a.group||'').localeCompare(String(b.group||''))||rank(b)-rank(a):rank(b)-rank(a))
  const groups=categories.length?`<select aria-label="Group" onchange="Sports.sortTable(this.value,null)">${opts([['all','All divisions'],...categories],standingsGroup)}</select>`:''
  const toolbar=`<div class="sp-toolbar">${groups}<select aria-label="Sort metric" onchange="Sports.sortTable(null,this.value)">${opts([['rank','League order'],['form','Form rating'],...values],sortBy)}</select>${badge((directory.season||c.label)+' · '+sorted.length+' teams')}</div>`
  const historyOnly=sorted.length>0&&sorted.every(t=>!t.rank&&!t.record&&!t.stats?.length)
  const messages=['Form runs from oldest to newest.']
  if(historyOnly)messages.push('Season standings are unavailable. Records cover completed games in the model sample, which may span multiple seasons.')
  if(sorted.some(t=>t.partialStats))messages.push('Some season statistics were omitted because the source values conflict.')
  const labels=historyOnly?['Team','Sample W–L–D','Form','Rating']:['Rank','Team',c.kind==='rugby'?'Record or streak':'Record','Form','Rating',...values,'Group']
  return toolbar+panel(historyOnly?'Recorded results':'Season table',table(labels,sorted.map(t=>{
   const st=state?.model.ratings.get(getId(t))
   const form=st?.n?formChips(st.form):'—',rating=st?.n?Math.round(st.rating):'—'
   if(historyOnly)return [face(t,'team'),st?.n?[st.w,st.n-st.w-st.d,st.d].join('–'):'—',form,rating]
   return [e(t.rank||'—'),face(t,'team'),e(t.record||'—'),form,rating,...values.map(k=>e(stat(t,k)??'—')),e(t.group)]
  })),sub(messages.join(' ')))
 }
 function sortTable(group,metric){if(group)standingsGroup=group;if(metric)sortBy=metric;renderPage()}
 async function team(id){
  const job=uid,token=++sideModal
  let t=allTeams().find(t=>getId(t)===id)
  const render=(d,pending)=>{
   const club={...t,...d?.team}
   const members=d?.players?.length?d.players:athletes().filter(x=>x.teamId===id)
   const r=state?.model.ratings.get(id)
   const follow=favorites.includes(c.id+':'+id)
   const games=(state?.games||[]).filter(g=>future(g)&&sides(g).some(x=>getId(x)===id)).slice(0,5)
   popup(e(club.name||'Team profile'),`<div class="sp"><div class="sp-bio">${portrait(club,'sp-big')}<div><h2>${e(club.name)}</h2>${sub(e([club.record,club.group].filter(Boolean).join(' · ')))}${formChips(r?.form||[])}</div>${action(follow?'★ Following':'☆ Follow',`follow('${sid(id)}')`,follow?'primary':'')}</div>
   ${statsTable(t?.stats)}${t?.partialStats||club.partialStats?sub('Conflicting season statistics were omitted.'):''}${games.length?'<h4>Upcoming</h4>'+games.map(g=>action(g.name+' · '+smalldate(g),`pick('${sid(g.id)}')`,'text')).join('<br>'):''}
   ${pending?loading('team statistics'):''}
   ${d?.games?.length?'<h4>Recent results</h4>'+table(['Date','Opponent','Result','Score'],d.games.slice(0,8).map(x=>[e(when(x.date)),e(x.opponent),e(x.result),e(x.score)])):''}
   ${d?.team?.stats?.length?'<details><summary>Team statistics</summary>'+statsTable(d.team.stats,80)+'</details>':''}
   <h4>Roster · ${members.length}</h4><div class="sp-players">${members.map(p=>face(p)).join('')}</div>${club.link?link(club.link,'Team source'):''}</div>`,true,c.id+'/team/'+id)
  }
  render(teamData.get(id),!teamData.has(id))
  if(teamData.has(id))return
  try{
   const d=await apiGet(path('team',id),job)
   teamData.set(id,d);rememberPhotos(d.players)
   if(sideModal===token&&modal.open)render(d,false)
  }catch{if(sideModal===token&&modal.open)render(null,false)}
 }
 function follow(id){
  const k=c.id+':'+id
  favorites=favorites.includes(k)?favorites.filter(v=>v!==k):[...favorites,k]
  save('favorites',favorites);team(id);renderPage()
 }
 function bioCard(x){
  return `<div class="sp-bio">${portrait(x,'sp-big',true)}<div><h2>${e(x.name)}</h2><p>${e([x.number?'#'+x.number:'',x.position,x.team||x.country,x.rank?'Rank '+x.rank:'',x.record].filter(Boolean).join(' · '))}</p><small>${e([x.age?x.age+' years':'',x.height,x.weight,x.experience,x.birthplace].filter(Boolean).join(' · '))}</small></div></div>`
 }
 function profileData(x){
  const key='p'+x.id
  if(extra.has(key))return Promise.resolve(extra.get(key))
  const job=uid
  return apiGet(path('player',x.id)+'?team='+sid(x.teamId),job).then(d=>{
   if(getId(d)!==getId(x))return x
   const p={...x,...Object.fromEntries(Object.entries(d).filter(([k,v])=>v!=null&&v!==''&&(!Array.isArray(v)||v.length)))}
   if(solo())p.stats=[...new Map([...(x.stats||[]),...(d.stats||[])].map(v=>[v.label,v])).values()]
   rememberPhotos([p]);extra.set(key,p);return p
  }).catch(()=>x)
 }
 function logChart(x,key,limit=10,line=null){
  const rows=(x.logs||[]).slice(0,20)
  // Fork (BetLab): a squad number identifies a player, not a result.
  const keys=[...new Set(rows.flatMap(g=>g.stats?.filter(s=>!/^\s*(?:jersey(?: number)?|shirt(?: number)?|position|squad number)\s*$/i.test(s.label)&&Number.isFinite(parseFloat(s.value))&&/^-?[\d.]+%?$/.test(s.value)).map(s=>s.label)||[]))]
  const col=(keys.includes(key)?key:null)||(keys.includes('Finish')?'Finish':keys.includes('PTS')?'PTS':null)||keys.find(k=>/^(PTS|G|YDS|H|R1|REB|Goals|Runs|Points|Finish)$/i.test(k))||keys[0]
  if(!col)return ''
  const scale=rows.map(g=>[g,parseFloat(g.stats?.find(s=>s.label===col)?.value)]).filter(x=>Number.isFinite(x[1])).reverse()
  if(!scale.length)return ''
  if(home()){
   const usable=scale.slice(-limit)
   const nums=usable.map(([,n])=>n)
   const average=M.avg(nums)
   if(line===null||!Number.isFinite(line))line=Math.floor(average)+.5
   const bot=Math.min(0,...nums,line),top=Math.max(1,...nums,line)
   const high=nums.filter(n=>n>line).length,low=nums.filter(n=>n<line).length
   const tip=(g,v)=>e(when(g.date)+' · '+g.opponent+' · '+v+' '+col)
   const values=usable.map(([g,v])=>`<span tabindex="0" role="img" aria-label="${tip(g,v)}" data-tip="${tip(g,v)}" onpointerenter="Sports.tip(this)" onfocus="Sports.tip(this)" onclick="Sports.tip(this)" style="height:${Math.max(1.8,(v-bot)*100/(top-bot))}%;background:${v>line?'linear-gradient(var(--g),color-mix(in srgb,var(--g) 64%,#274448))':v<line?'linear-gradient(var(--sky),color-mix(in srgb,var(--sky) 52%,#21385d))':'var(--p)'}"><b>${v}</b></span>`).join('')
   return `<div class="sp-log sp-plot"><div class="sp-toolbar"><h4>Game trend</h4><div class="sp-wrap"><select id="sp-column" aria-label="Chart metric" onchange="Sports.metric(this.value)">${opts(keys,col)}</select>
    <select aria-label="Games" id="sp-limit" onchange="Sports.reline()">
    ${opts([[5,'Last 5'],[10,'Last 10'],[20,'Last 20']],limit)}</select>
    <label>Test line <input type="number" aria-label="Test line" id="sp-target" step="0.5" value="${line}" onchange="Sports.reline()"></label></div></div>
    <div class="sp-key"><span><i style="background:var(--g)"></i>Over <b>${high} / ${nums.length}</b> ${pct(high/nums.length,0)}</span><span><i style="background:var(--sky)"></i>Under <b>${low} / ${nums.length}</b></span>${nums.length-low-high?badge('Equal '+(nums.length-low-high)):''}<span>Mean <b>${N(average,1)}</b></span></div>
    <div class="sp-hist sp-trend">${values}<i style="bottom:${(line-bot)*100/(top-bot)}%"></i></div>
    <div class="sp-info"><small>${e(when(usable[0][0].date))}</small><small>${e(when(usable.at(-1)[0].date))}</small></div>
    <small class="sp-tip">Select a bar for the opponent and result.</small>
    ${note('Recorded games with this stat, oldest to newest. The editable line starts near the average and is not a sportsbook quote.')}</div>`
  }
  const hi=Math.max(1,...scale.map(x=>Math.abs(x[1])))
  return `<div class="sp-info"><h4>Game trend</h4><select aria-label="Chart metric" onchange="Sports.metric(this.value)">${opts(keys,col)}</select></div>
   <div class="sp-hist sp-trend">${scale.map(([g,v])=>`<span style="height:${Math.max(2,Math.abs(v)/hi*100)}%" title="${e(when(g.date)+' · '+g.opponent+' · '+v)}"><b>${v}</b></span>`).join('')}</div>
   <div class="sp-info"><small>${e(when(scale[0]?.[0].date))}</small><small>Mean ${N(M.avg(scale.map(x=>x[1])),1)} · ${e(col)}</small><small>${e(when(scale.at(-1)?.[0].date))}</small></div>`
 }
 let selectedPlayer
 function metric(v){el('sp-trend').innerHTML=logChart(selectedPlayer,v,Number(el('sp-limit')?.value)||10)}
 function reline(){
  const v=el('sp-target').valueAsNumber
  if(!Number.isFinite(v)||Math.abs(v)>1e5)return
  el('sp-trend').innerHTML=logChart(selectedPlayer,el('sp-column').value,+el('sp-limit').value,v)
 }
 function canDuel(...players){
  if(!solo())return false
  const options=field()?state?.fieldPlayers:athletes()
  return players.every(x=>options?.some(p=>getId(p)===getId(x)))
 }
 function profileView(x,pending){
  if(field()&&x.logs)x={...x,logs:x.logs.map(g=>!g.rank?g:{...g,stats:[{label:'Finish',value:String(g.rank).replace(/^T/,'')},...(g.stats||[]).filter(v=>v.label!=='Finish')]})}
  if(c.kind==='football'&&x.logs)x={...x,logs:x.logs.map(g=>{
   let block=''
   const values=g.stats||[]
   return {...g,stats:values.map(s=>{
    if(['CAR','REC','CMP','C/ATT','ATT'].includes(s.label))block=({CAR:'Rush',REC:'Rec',CMP:'Pass','C/ATT':'Pass',ATT:block||'Pass'})[s.label]
    return block&&values.filter(t=>t.label===s.label).length>1?{...s,label:block+' '+s.label}:s
   })}
  })}
  // Preserve numeric zero. Blank source fields should not create empty columns
  // or count as observations in a player's trend line.
  if(x.logs)x={...x,logs:x.logs.map(g=>({...g,stats:(g.stats||[]).filter(s=>s.label&&String(s.value??'').trim())}))}
  selectedPlayer=x
  const logs=x.logs||[],headers=[...new Set(logs.flatMap(x=>x.stats?.map(k=>k.label)||[]))].slice(0,22)
  const relevant=props?.rows?.filter(r=>norm(r.name)===norm(x.name))||[]
  return `<div class="sp">${bioCard(x)}${x.stale?badge('Saved profile · '+textDate(x.checked)):''}<div class="sp-wrap">${pinControl(x)}${action('Compare',`comparePlayer('${sid(x.id)}',true)`,'subtle','plus')}${x.teamId&&home()?action('Team roster',`team('${sid(x.teamId)}')`):''}${canDuel(x)?action('Simulate',`duel('${sid(x.id)}')`,'primary','sim'):''}${x.link?link(x.link,'Profile source'):''}</div>
  ${(x.injuries||[]).map(v=>note(e(v))).join('')}${x.stats?.length?`<h4>${e(x.season||'Statistics')}</h4>`+statsTable(x.stats,64):''}
  ${pending?loading('profile'):!x.stats?.length&&!logs.length?sub('No detailed statistics returned for this athlete.'):''}
  ${relevant.length?'<h4>DraftKings player lines</h4>'+propsTable(relevant):''}
  ${playerProjection(x)}<div id="sp-trend">${logChart(x)}</div>
  ${logs.length?'<h4>Recent appearances</h4>'+table(['Date','Opponent / event','Result','Score',...headers],logs.slice(0,45).map(g=>[e(when(g.date)),e(g.opponent),e(g.result),e(g.score),...headers.map(k=>e(g.stats?.find(x=>x.label===k)?.value??'—'))])):''}
  ${x.career?.length?'<details><summary>Career totals</summary>'+statsTable(x.career,80)+'</details>':''}
  ${x.seasons?.length?'<details><summary>Season splits</summary>'+x.seasons.slice(0,22).map(r=>'<h4>'+e(r.label)+'</h4>'+statsTable(r.stats)).join('')+'</details>':''}
  ${x.news?.length?'<h4>Latest coverage</h4>'+x.news.map(a=>'<p>'+link(a.link,a.title)+'</p>').join(''):''}</div>`
 }
 async function player(id,teamId=''){
  const token=++sideModal
  let x=extra.get('p'+id)||athletes(true).find(x=>getId(x)===id)
  if(!x){
   // The box score can arrive before any directory data. Use its identity,
   // never its game totals, while an individual profile is still loading.
   const report=extra.get('game'+selected)
   const groups=field()?[state?.events.find(ev=>getId(ev)===pickedEvent)?.field]:
    report&&me()&&sameGame(me(),report)?[report.players,report.leaders,report.injuries]:[]
   const row=groups.flatMap(group=>group||[]).find(p=>getId(p)===id&&(!teamId||String(p.teamId)===String(teamId)))
   x={id,teamId,name:row?.name||'Athlete',photo:row?.photo||'',team:row?.team,position:row?.position}
  }
  const scope=c.id+'/player/'+id
  popup('Athlete profile',profileView(x,true),true,scope)
  const detail=await profileData(x)
  if(token===sideModal&&modal.open)popup('Athlete profile',profileView(detail,false),true,scope)
 }
 function comparePlayer(id,fromModal=false){
  const p=extra.get('p'+id)||athletes(true).find(x=>getId(x)===id)||(getId(selectedPlayer)===id?selectedPlayer:null)
  if(!p)return
  if(compare.find(x=>x.id===p.id))compare=compare.filter(x=>x.id!==p.id)
  else compare=[...compare.slice(-1),p]
  if(fromModal){modal.close();open(c.id,'players')}
  else renderPage()
  if(compare.length===2)comparison()
 }
 async function comparison(){
  if(compare.length!==2){notify('Add another athlete with +');return}
  const token=++sideModal
  popup('Athlete comparison',loading('athletes'),true)
  const [a,b]=await Promise.all(compare.map(profileData))
  if(token!==sideModal||!modal.open)return
  const fields=[...new Set([...(a.stats||[]),...(b.stats||[])].map(v=>v.label))]
  const basic=['age','height','weight','position','country','rank','record'].filter(k=>a[k]||b[k])
  const common=fields.flatMap(k=>{
   const val=p=>p.stats?.find(x=>x.label===k)?.value
   const l=val(a),r=val(b)
   if(![l,r].every(v=>v!=null&&/^\d+(\.\d+)?%?$/.test(String(v)))||String(l).endsWith('%')!==String(r).endsWith('%')||+parseFloat(l)+parseFloat(r)===0)return []
   return [horizontal(parseFloat(l),parseFloat(r),e(l),e(r),k)]
  }).slice(0,6)
  const rows=[...basic.map(k=>[e(a[k]??'—'),e(k),e(b[k]??'—')]),...fields.map(k=>[e(a.stats?.find(x=>x.label===k)?.value??'—'),e(k),e(b.stats?.find(x=>x.label===k)?.value??'—')])]
  popup('Athlete comparison',`<div class="sp"><div class="sp-two">${bioCard(a)}${bioCard(b)}</div>${common.length?panel('Shared statistics',`<div class="sp-info"><b>${e(a.name)}</b><b>${e(b.name)}</b></div>`+common.join('')+sub('Bars show relative values. Stat definitions, seasons and sample sizes may differ.')):''}${table([a.name,'Metric',b.name],rows)}${canDuel(a,b)?action('Simulate matchup',`duel('${sid(a.id)}','${sid(b.id)}')`,'primary'):''} ${action('Clear comparison','clearPair()')}</div>`,true)
 }
 function clearPair(){compare=[];modal.close();renderPage()}


 function lineGraph(series,labels,format=x=>N(x,1),caption=''){
  const all=series.flatMap(r=>r.values.filter(Number.isFinite))
  if(!all.length||labels.length<2)return ''
  const floor=Math.min(...all),ceil=Math.max(...all),pad=Math.max((ceil-floor)*.12,.2)
  const form=/^(Rolling win|Share of each field)/.test(caption),score=caption.startsWith('Cumulative score'),timing=caption.startsWith('Lap times')
  const low=form||score?0:Math.max(0,timing?floor-pad:Math.min(99.8,floor-pad))
  const high=form?100:score?Math.max(1,Math.ceil(ceil+pad)):Math.max(low+.2,timing?ceil+pad:Math.min(100,ceil+pad))
  const px=i=>56+(i/(labels.length-1))*532,py=v=>18+(high-v)/(high-low)*144
  const chartId='chart'+Math.floor(Math.random()*1e8)
  const mark=series.map((s,j)=>{
   const values=s.values.flatMap((v,i)=>Number.isFinite(v)?[[v,i]]:[])
   if(!values.length)return ''
   const id=chartId+'g'+j,tone=plotTones[j]
   const segments=[]
   for(const entry of values){
    if(!segments.length||entry[1]!==segments.at(-1).at(-1)[1]+1)segments.push([])
    segments.at(-1).push(entry)
   }
   return `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${tone}" stop-opacity=".24"/><stop offset="1" stop-color="${tone}" stop-opacity=".005"/></linearGradient></defs>${segments.map(segment=>{
    const coords=segment.map(([v,i])=>px(i)+','+py(v)).join(' ')
    return `<polygon points="${px(segment[0][1])},162 ${coords} ${px(segment.at(-1)[1])},162" fill="url(#${id})"/>
    <polyline points="${coords}" stroke="${tone}" stroke-width="2.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`
   }).join('')}
    ${values.map(([v,i])=>`<circle data-dot="${i}" cx="${px(i)}" cy="${py(v)}" r="${i===values.at(-1)[1]?4.5:values.length>30?1.5:3.5}" fill="${tone}" stroke="#101923" stroke-width="1.3"></circle>`).join('')}`
  }).join('')
  const width=532/(labels.length-1)
  const details=labels.map((l,i)=>l+' · '+series.map(v=>v.label+' '+(Number.isFinite(v.values[i])?format(v.values[i]):'—')).join(' · '))
  return `<div class="sp-plot sp-linechart"><div class="sp-key">${series.map((v,i)=>`<span><i style="background:${plotTones[i]}"></i>${e(v.label)} <b>${e(format(v.values.filter(Number.isFinite).at(-1)))}</b></span>`).join('')}</div>
  <svg role="group" aria-label="${e(caption)}" viewBox="0 0 610 196">
   ${[0,1,2,3,4].map(i=>`<path d="M56 ${18+i*36}H589" stroke="#465670" stroke-opacity=".5" stroke-dasharray="4 5"/><text x="48" y="${23+i*36}" text-anchor="end">${e(format(high-(high-low)*i/4))}</text>`).join('')}
   ${mark}${labels.map((l,i)=>`<g role="img" data-index="${i}" ${plotPoint(details[i],i===labels.length-1)}><line x1="${px(i)}" x2="${px(i)}" y1="8" y2="162"/><rect x="${i?px(i)-width/2:47}" width="${!i||i===labels.length-1?9+width/2:width}" y="5" height="160" fill="transparent"/></g>`).join('')}
   <text x="56" y="187">${e(labels[0])}</text><text x="588" y="187" text-anchor="end">${e(labels.at(-1))}</text>
  </svg><small class="sp-tip" aria-live="polite">${e(details.at(-1))}</small><small class="sp-caption">${e(caption)}</small></div>`
 }
 function tip(x){
  const panel=x.closest('.sp-plot')
  if(!panel)return
  const prior=panel.querySelector('.sp-picked')
  if(prior!==x){
   if(prior){prior.classList.remove('sp-picked');if(prior.hasAttribute('onkeydown'))prior.setAttribute('tabindex','-1')}
   x.classList.add('sp-picked')
   x.setAttribute('tabindex','0')
  }
  panel.querySelector('.sp-tip').textContent=x.dataset.tip
  if(x.dataset.index!=null){
   panel.querySelectorAll('[data-dot].is-marked').forEach(el=>el.classList.remove('is-marked'))
   panel.querySelectorAll('[data-dot="'+Number(x.dataset.index)+'"]').forEach(el=>el.classList.add('is-marked'))
  }
 }
 function teamTrend(g){
  const logs=sides(g).map(t=>M.stat(state.model,t).form.filter(q=>!g.start||Date.parse(q.date)<Date.parse(g.start)).slice(0,12).reverse())
  const min=Math.min(...logs.map(l=>l.length))
  if(min<2)return ''
  const values=logs.map((l,i)=>({label:sides(g)[i].abbr||sides(g)[i].name,values:l.slice(-min).map((_,n)=>100*M.avg(l.slice(-min).slice(0,n+1).slice(-5).map(x=>x.win)))}))
  return panel('Form over time',lineGraph(values,Array.from({length:min},(_,i)=>'Game '+(i+1)),v=>Math.round(v)+'%','Rolling win share over the last five results. Draws count as half.'))
 }
 function calendarList(){
  const events=state.events.filter(x=>x.state!=='post'&&Date.parse(x.end||x.start)>Date.now()).slice(0,14)
  if(!events.length)return ''
  return `<div class="sp-rail">${events.map(x=>`<a href="${e(/^https:\/\//.test(x.link)?x.link:'#sport/'+c.id+'/board')}" target="_blank" rel="noopener"><small>${e(when(x.start))}</small><strong>${e(x.name)}</strong><small>${e(x.venue||x.status)}</small></a>`).join('')}</div>`
 }
 function lapGraph(p){
  const times=p?.telemetry?.times||[]
  if(times.length<2)return ''
  const labels=Array.from({length:Math.min(200,times.at(-1)[0])},(_,i)=>'Lap '+(i+1))
  const values=new Map(times)
  return lineGraph([{label:p.name,values:labels.map((_,i)=>values.get(i+1))}],labels,t=>N(t,2)+'s','Lap times in seconds. Gaps indicate missing timing or reported pit laps.')
 }
 function lapDriver(index){
  const ev=state.events.find(x=>getId(x)===pickedEvent)
  const panel=el('eng-laps')
  if(panel&&ev?.field?.[index])panel.innerHTML=lapGraph(ev.field[index])
 }
 function fieldExtras(ev){
  const rows=ev.field||[],racing=c.kind==='racing'
  if(racing){
   const drivers=rows.map((p,i)=>[p,i]).filter(([p])=>p.telemetry?.times?.length>=2)
   const selector=drivers.length?'<label>Compare lap times<select onchange="Sports.lapDriver(this.value)">'+opts(drivers.map(([p,i])=>[i,p.name]),drivers[0][1])+'</select></label><div id="eng-laps">'+lapGraph(drivers[0][0])+'</div>':''
   const hasQ=rows.some(p=>p.qualifying)
   if(!hasQ&&!ev.telemetry)return ''
   const telemetry=ev.telemetry?sub('OpenF1 · '+e(when(ev.telemetry.checked,'full'))+'. Timed laps exclude reported stops and pit exits. Stints start on the lap shown. Missing reports are left blank.')+selector:''
   const tableRows=rows.map(p=>{
    const t=p.telemetry
    return [face(p),e(p.qualifying||'—'),e(p.rank||'—'),...(ev.telemetry?[e(t?.team||'—'),e(t?.stints?.map(([n,tyre])=>(n??'—')+' '+tyre).join(' · ')||'—'),e(t?.pits?.join(', ')||'—'),t?.times?.length?N(Math.min(...t.times.map(x=>x[1])),3)+' s':'—']:[])]
   })
   return panel(ev.telemetry?'Race timing & strategy':'Qualifying order',telemetry+table(['Driver','Qualifying','Position',...(ev.telemetry?['Team','Tire stints','Stops','Fastest timed lap']:[])],tableRows))
  }
  const cards=rows.filter(x=>x.cards?.length)
  if(!cards.length)return ''
  const totals=cards.map(p=>{
   const count=key=>p.cards.every(x=>Number.isFinite(x[key]))?p.cards.reduce((s,x)=>s+x[key],0):'—'
   return [face(p),count('holes'),count('strokes'),count('birdies'),count('bogeys')]
  })
  return panel('Scorecards',sub('Totals use reported holes only. Birdie or better and bogey or worse require a score relative to par on every reported hole.')+table(['Golfer','Holes','Strokes','Under par holes','Over par holes'],totals))
 }
 function fieldPage(){
  const ev=state.events.find(x=>getId(x)===pickedEvent)
  if(!ev)return empty('No listed events','Check the athlete rankings or run a comparison.',action('Rankings',`open('${c.id}','teams')`))
  const fieldRows=ev.field||[]
  const eventStatus=r=>r.state==='in'&&!liveNow(r)?'Last report · '+textDate(r.checked||data.checked):r.status||r.state
  const row=(r,i)=>`<button class="sp-game ${getId(r)===pickedEvent?'sp-selected':''}" onclick="Sports.chooseEvent('${sid(r.id)}')"><small>${e(when(r.start))} · ${e(eventStatus(r))}</small><strong>${e(r.name)}</strong><small>${e(r.venue)}</small></button>`
  const leaders=fieldRows.filter(x=>x.rank).slice(0,3)
  const listing=fieldRows.length?panel(ev.state==='pre'?'Entry list':'Leaderboard',table(['Rank','Athlete','Score','Rounds'],fieldRows.map(p=>[e(p.rank||'—'),face(p),e(p.score??'—'),e(p.rounds?.join('  /  ')||'—')]))):empty('Entry list pending','Compare athletes using previous finishes while the official field is pending.',action('Open simulator',`open('${c.id}','sim')`,'primary','sim'))
  return `<div class="sp-layout"><aside class="sp-box sp-aside"><h3 class="sp-asidehead">Calendar</h3><div id="sp-list">${state.events.map(row).join('')}</div></aside><div class="sp-stage" id="sp-stage">
   <div class="sp-field-hero">${venueArt(c.kind)}${badge(eventStatus(ev))}<h1>${e(ev.name)}</h1><p>${e([when(ev.start),ev.venue].filter(Boolean).join(' · '))}</p>
    <div class="sp-podium">${leaders.map(p=>`<button onclick="Sports.player('${sid(p.id)}')">${portrait(p,'sp-big')}<strong>${e(p.rank)} · ${e(p.name)}</strong><small>${e(p.score??'')}</small></button>`).join('')}</div>
    ${link(ev.link,'Event coverage')}</div>${typeof MatchFocus!=='undefined'?action('Event focus','focusEvent()','subtle mf-launch'):''}${typeof Pulse!=='undefined'?Pulse.fieldTools(ev):''}${liveRecap(ev)}${IRL.finalButton(c,ev)}${future(ev)?weatherWidget(ev,null,wxContext(ev)):''}${fieldProjector(ev)}${fieldExtras(ev)}${listing}</div></div>`
 }
 function chooseEvent(id){selectedByUser=true;pickedEvent=id;renderPage();ViewPosition.reveal(el('sp-stage'))}
 function duel(a,b){
  sim.one=a;sim.two=b||'';sim.adjust=0;sim.neutral=true;open(c.id,'sim')
 }
 function simulateGame(id){
  const g=state.games.find(x=>getId(x)===id)
  sim.one=getId(g.a);sim.two=getId(g.b);sim.neutral=!!g.neutral||solo();sim.adjust=0;sim.seed=1;sim.runs=10000;sim.window=12;sim.bestOf=0;sim.surface='';open(c.id,'sim')
 }
 function updateSim(key,value){
  if(key==='one'||key==='two'||key==='surface')sim[key]=value
  else if(key==='neutral')sim[key]=!!Number(value)
  else if(key==='swap')[sim.one,sim.two]=[sim.two,sim.one]
  else if(key==='run')sim.seed++
  else sim[key]=Number(value)
  renderPage()
  if(key==='run'&&el('sp-simstage')?.querySelector('.sp-probs')){notify(num(sim.runs)+' new simulations complete');ViewPosition.reveal(el('sp-simstage'))}
 }
 function simPage(){
  const teams=home()?new Map(state.games.flatMap(g=>sides(g).map(t=>[getId(t),t])).reverse()):null
  const options=field()?state.fieldPlayers:solo()?athletes():allTeams().map(t=>{
   const s=teams.get(getId(t))
   return s?{...t,record:s.record||t.record,color:s.color||t.color,rank:s.rank||t.rank,logo:s.logo||t.logo}:t
  })
  if(!options.length)return empty('No eligible competitors','Try the latest board.',action('Latest',"changeDate('')"))
  const game=c.kind==='boxing'&&!sim.one?state.games.find(x=>future(x)&&M.forecast(state.model,x,{runs:1}))||me():me()
  const first=options.find(x=>getId(x)===sim.one)||options.find(x=>getId(x)===getId(game?.a))||(field()&&options.find(x=>x.finishes.length))||options[0]
  const rest=options.filter(x=>getId(x)!==getId(first))
  const second=rest.find(x=>getId(x)===sim.two)||rest.find(x=>getId(x)===getId(game?.b))||(field()&&rest.find(x=>x.finishes.length))||rest[0]
  if(!second)return empty('One competitor available','Select another league or circuit.')
  sim.one=getId(first);sim.two=getId(second)
  if(c.kind==='tennis'&&scenarioKey.split('/').slice(2).join('/')!==[sim.one,sim.two].join('/')){sim.bestOf=0;sim.surface=''}
  const choices=options.map(x=>[x.id,x.name]).sort((a,b)=>a[1].localeCompare(b[1]))
  const choose=(title,k,options)=>`<label>${title}<select onchange="Sports.updateSim('${k}',this.value)">${opts(options,sim[k])}</select></label>`
  const step=solo()||c.kind==='cricket'?.15:['soccer','hockey','baseball'].includes(c.kind)?.25:1
  const fields=choose(solo()?'Athlete 1':'Team 1','one',choices)+action('Swap sides',"updateSim('swap')",'text','sync')+choose(solo()?'Athlete 2':'Team 2','two',choices.filter(([x])=>String(x)!==sim.one))+(home()&&c.kind!=='cricket'?choose('Venue','neutral',[[0,'First team at home'],[1,'Neutral venue']].map(([i,name])=>[i,name])).replace('value="'+Number(sim.neutral)+'" ','value="'+Number(sim.neutral)+'" selected '):'')+
   (c.kind==='tennis'?choose('Match format','bestOf',[[0,'Automatic'],[3,'Best of three'],[5,'Best of five']])+choose('Surface','surface',[['','Automatic'],['hard','Hard'],['grass','Grass'],['clay','Clay']]):'')+
   choose('Recent form window','window',[5,10,12,20].map(n=>[n,'Last '+n]))+
   (field()?'':choose(step===.15?'First side · log-odds adjustment':'First side · margin adjustment','adjust',[-5,-4,-3,-2,-1,0,1,2,3,4,5].map(i=>[+(i*step).toFixed(2),i?pos(i)+N(i*step,step===1?0:2):'Baseline'])))+
   (['cbb','wcbb'].includes(c.id)&&typeof SportEngines!=='undefined'?action('Tournament simulator',"openBracket()",'subtle'):'')+
   choose('Iterations','runs',[[1000,'1,000'],[10000,'10,000'],[50000,'50,000']])+
   action('Run again',"updateSim('run')",'primary','sim')
  const g={a:first,b:second,start:new Date().toISOString(),id:'custom',neutral:solo()||sim.neutral}
  const fits=q=>q&&future(q)&&getId(q.a)===sim.one&&getId(q.b)===sim.two&&(solo()||!!q.neutral===!!sim.neutral)
  const matching=fits(me())?me():state.games.find(fits)
  if(matching){g.a={...first,...matching.a};g.b={...second,...matching.b};Object.assign(g,{...matching,a:g.a,b:g.b,neutral:g.neutral})}
  const key=[c.id,g.id,sim.one,sim.two].join('/')
  if(key!==scenarioKey){scenarioKey=key;resetScenario();engOpen=''}
  const {m,widget}=field()?{m:fieldForecast(g),widget:''}:wxProjection(g,sim)
  const out=m?(field()?fieldComparison(g,m):modelDetails(g,m)+teamTrend(g)+matchHistory(g)):empty('Too little matchup data','Choose two ranked competitors or two with completed results in this sample.')
  return `<div class="sp-layout"><div class="sp-box sp-controls"><h3>Matchup settings</h3>${fields}</div><div class="sp-stage" id="sp-simstage">${stage(g,m,true)}${widget}${out}</div></div>`
 }
 let bracketField=null
 function openBracket(){
  if(!['cbb','wcbb'].includes(c.id))return
  const pool=Array.from(state.model.ratings.values()).filter(t=>t.n>=3).map(t=>({id:String(t.team.id),name:t.team.name,rating:t.rating}))
   .sort((x,y)=>y.rating-x.rating)
  if(pool.length<64)return notify('64 teams with three recorded games each are needed.')
  const order=[1,16,8,9,5,12,4,13,6,11,3,14,7,10,2,15]
  const field=[0,1,2,3].flatMap(region=>order.map(seed=>({...pool[(seed-1)*4+region],seed,region})))
  bracketField={id:c.id,pool,field,locked:{},region:0}
  renderBracket()
 }
 function bracketEdit(type,index,value){
  if(bracketField?.id!==c.id)return
  const {field,pool,locked}=bracketField
  if(type==='region')bracketField.region=index
  if(type==='clear')bracketField.locked={}
  if(type==='pick'&&index%2===0){
   if(value==='')delete locked[index]
   else if([index,index+1].includes(Number(value)))locked[index]=Number(value)
  }
  if(type==='team'){
   const t=pool.find(q=>q.id===value),swap=field.findIndex(q=>q.id===value)
   if(!t||!field[index])return
   if(swap===index)return
   const remap=(x,y)=>({...x,id:y.id,name:y.name,rating:y.rating})
   if(swap>=0){field[swap]=remap(field[swap],field[index]);delete locked[swap-swap%2]}
   field[index]=remap(field[index],t)
   delete locked[index-index%2]
  }
  renderBracket(true)
 }
 function renderBracket(keep=false){
  const {pool,field,locked,region}=bracketField
  const projected=SportEngines.bracket(field,locked)
  const leaders=[...projected].sort((x,y)=>y.p-x.p).slice(0,4)
  const ranked=[...pool].sort((a,b)=>a.name.localeCompare(b.name)).map(t=>[t.id,t.name])
  const roundNames=['32','16','8','4','2','Champion']
  const regionStart=region*16
  const switches=[0,1,2,3].map(x=>action('Region '+(x+1),"bracketEdit('region',"+x+")",region===x?'primary':'subtle')).join('')
  const pairs=Array.from({length:8},(_,i)=>{
   const off=regionStart+i*2
   const pair=[field[off],field[off+1]]
   return '<div class="eng-pair">'+pair.map((t,j)=>`<label>${t.seed}<select aria-label="Seed ${t.seed}" onchange="Sports.bracketEdit('team',${off+j},this.value)">${opts(ranked,t.id)}</select></label>`).join('')+`<label>Win<select aria-label="Opening result ${i+1}" onchange="Sports.bracketEdit('pick',${off},this.value)">${opts([['','Simulate'],...pair.map((t,j)=>[off+j,t.name])],locked[off]??'')}</select></label></div>`
  }).join('')
  const body=`<div class="sp" id="eng-bracket">${sub('Hypothetical 64-team field, seeded by recorded form ratings. Edit the teams or lock first-round winners. Neutral-court ratings determine the probability of every route to the title. This is not an official draw.')}
    ${kpi(leaders.map(x=>bar(x.team.name,pct(x.p,2))))}<div class="sp-wrap">${switches}${action('Unlock picks',"bracketEdit('clear',0)",'text')}</div>
    ${table(['Team',...roundNames],projected.slice(regionStart,regionStart+16).map(x=>[x.team.seed+' · '+e(x.team.name),...x.advance.map(v=>pct(v,1))]))}
    <h4>Opening games</h4>${pairs}</div>`
  const current=el('eng-bracket')
  if(keep&&current&&modal.contains?.(current))current.outerHTML=body
  else popup('Tournament simulator',body,true)
 }
 function fieldSettings(){
  const manual={}
  for(const [key,,,,,,both] of SportEngines.specs(c)){
   if(both)manual[key]=sim.scenario?.[key]
   else [sim.one,sim.two].forEach((id,i)=>{
    if(!manual[id])manual[id]={}
    manual[id][key]=sim.scenario?.[key+i]
   })
  }
  return {c,manual,window:sim.window,seed:sim.seed,runs:sim.runs,adjust:0}
 }
 function fieldForecast(g){
  const pair=sides(g).map(x=>state.fieldPlayers.find(p=>p.id===x.id))
  if(pair.some(v=>!v?.finishes.length))return null
  return M.headToHead(pair,fieldSettings())
 }
 function fieldMethod(){
  return 'Finishing strength shrinks toward the field average over three prior starts. '+(c.kind==='racing'?
   'Race simulations use prior finishes, venue history and reported qualifying order when available. F1 also uses earlier same-lap timing differences when available. Caution periods and major delays are modeled assumptions. A positive pace gain helps. Extra pit time hurts.':
   'Golf uses reported round scores relative to the field, recent finishes and prior results at the same venue. Positive changes save strokes. Default tournaments have four rounds and no cut. A simulated cut keeps the selected number of players through two rounds. The model omits ties.')
 }
 function fieldPool(ev){
  if(!ev)return state.fieldPlayers.filter(p=>p.finishes.length)
  const map=new Map(state.fieldPlayers.map(p=>[getId(p),p]))
  const list=(ev.field||[]).map(p=>map.get(getId(p)))
  if(list.some(p=>!p)||new Set(list.map(getId)).size!==list.length||list.filter(p=>p.finishes.some(x=>Date.parse(x.date)<Date.parse(ev.start))).length<5)return []
  return list
 }
 function fieldProjector(ev){
  if(ev&&!future(ev))return ''
  const all=fieldPool(ev)
  if(all.length<5)return ''
  const intro=ev?'The '+all.length+' listed entrants compete using prior results. Players with no previous finishes start at field average.':
   'All '+all.length+' competitors with a recorded finish compete together. The two selected athletes keep your adjustments. This field is hypothetical.'
  return panel((ev?'Listed field':'Hypothetical field')+' · 5,000 trials',sub(intro)+'<div id="eng-field">'+action('Project field',"runField()",'primary','sim')+'</div>')
 }
 function runField(){
  const slot=el('eng-field')
  const ev=tab==='board'?state.events.find(x=>getId(x)===pickedEvent):null
  if(!field()||!slot||tab!=='sim'&&(!ev||!future(ev)))return
  const all=fieldPool(ev)
  if(all.length<5)return
  const iter=M.fieldTrials(all,5000,ev?{c,g:ev}:fieldSettings())
  slot.innerHTML='<progress id="eng-field-bar" class="eng-meter" aria-label="Projecting field" max="1" value="0"></progress>'
  const tick=()=>{
   if(slot!==el('eng-field')||slot.isConnected===false)return
   const end=performance.now()+8
   do{
    const step=iter.next()
    if(step.done){
     const rows=step.value,cut=rows.some(x=>x.cut!==null)
     slot.innerHTML=table(['Athlete','Prior starts','Win','Top 3','Top 5','Top 10','Top 20',...(cut?['Make cut']:[])],rows.map(x=>[face(x),x.starts,...[x.win,x.podium,x.top,x.ten,x.twenty,...(cut?[x.cut]:[])].map(p=>pct(p,2))]))+
      sub(fieldMethod()+' These are uncalibrated simulations. A displayed zero means no such finish occurred in this sample.')
     return
    }
    const meter=el('eng-field-bar')
    if(meter)meter.value=step.value
   }while(performance.now()<end)
   setTimeout(tick,0)
  }
  tick()
 }
 function fieldComparison(g,m){
  const racing=c.kind==='racing'
  const metrics=m.pair.map(p=>p.finishes.slice(0,sim.window))
  const rows=metrics.map(f=>{
   const data=racing?f.map(q=>q.qualifying).filter(Number.isFinite):f.flatMap(q=>q.relative||[])
   return [f.length,N(M.avg(f.map(q=>q.r)),1),f.filter(q=>q.r<=5).length,f.filter(q=>q.r===1).length,data.length?N(M.avg(data),2):'—']
  })
  const labels=['Starts','Average finish','Top fives','Wins',racing?'Average qualifying':'Strokes saved vs. field / round']
  return '<section class="sp-box eng-panel"><div class="eng-tag"><h3>Finishing form</h3>'+badge(Object.keys(sim.scenario||{}).length?'Scenario':'Baseline')+'</div>'+
    table([g.a.name,'Recent results',g.b.name],labels.map((label,i)=>[rows[0][i],label,rows[1][i]]))+sub(fieldMethod())+engineControls(g)+'</section>'+
    finishTrend(m.pair)+fieldProjector(null)
 }

 const replayCache=new Map()
 let pendingReplay
 function replayPage(){
  const history=state.model.history
  const key=c.id+':'+history.map(g=>[g.id,g.start,g.a.id,g.b.id,g.a.score,g.b.score,g.a.winner,g.b.winner].join('/')).join(',')
  if(replayCache.has(key))return replayCache.get(key)
  if(typeof window.requestAnimationFrame!=='function'||!history.length)return M.build(c,history,Date.now(),'compare')
  if(pendingReplay?.key!==key){
   const task={key,job:uid,iter:M.replay(c,history,Date.now(),'compare'),progress:0}
   pendingReplay=task
   const tick=()=>{
    if(task!==pendingReplay)return
    if(task.job!==uid||!current()||tab!=='report'){pendingReplay=null;return}
    const end=performance.now()+7
    do{
     const step=task.iter.next()
     if(step.done){
      if(replayCache.size>=3)replayCache.delete(replayCache.keys().next().value)
      replayCache.set(key,step.value);pendingReplay=null
      renderPage();return
     }
     task.progress=step.value
    }while(performance.now()<end)
    const bar=el('eng-progress')
    if(bar)bar.value=task.progress
    setTimeout(tick,0)
   }
   window.requestAnimationFrame(tick)
  }
  return null
 }
 function compareReport(rows){
  if(!rows.length||typeof SportEngines==='undefined')return ''
  const k=rows.length,was=rows.filter(x=>x.previous===x.result).length,now=rows.filter(x=>x.correct).length
  const changed=rows.filter(x=>x.previous!==x.pick)
  const metrics=table(['Version','Correct','Hit rate','Brier'],[
   [e(SportEngines.version),num(now),pct(now/k),N(M.avg(rows.map(x=>x.brier)),4)],
   ['Previous',num(was),pct(was/k),N(M.avg(rows.map(x=>x.previousBrier)),4)]
  ])
  const margin=c.kind!=='football'?'':table(['Winning margin','Actual','New','Previous'],[3,7].map((n,i)=>[n+' points',pct(rows.filter(x=>x.actualMargin===n).length/k),pct(M.avg(rows.map(x=>x.margins[i]))),pct(M.avg(rows.map(x=>x.oldMargins[i]))) ]))
  return panel('Same games, two models',metrics+margin+sub(num(changed.length)+' picks changed. Both versions use the same earlier results. Small changes can reflect random simulation error.'))
 }
 function reportPage(){
  if(field()){
   const events=state.events.filter(v=>v.state==='post'&&v.field?.length).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
   const rows=[]
   for(let i=1;i<events.length;i++){
    const current=events[i]
    const pool=M.fieldForm(events.slice(0,i),[]).filter(p=>p.finishes.length&&current.field.some(x=>x.id===p.id))
    if(pool.length<5)continue
    const top=pool.sort((a,b)=>b.formScore-a.formScore)[0]
    const actual=current.field.find(r=>r.id===top.id)
    rows.push([e(current.name),e(top.name),pool.length,e(actual.rank||'—')])
   }
   return kpi([bar('Completed events',events.length),bar('Athletes indexed',state.fieldPlayers.length),bar('Historical comparisons',rows.length)])+
   (typeof Observatory!=='undefined'?panel('Two-engine replay',sub('Replay the same past fields with current and prior engines using earlier results.')+btn('Compare both models',"Observatory.go('"+c.id+"')",'subtle')):'')+
   panel('Past field comparisons',sub('Each row ranks returning participants with finishes available before the event. New entrants are excluded. The table compares the highest-rated entrant to the actual finish.')+table(['Event','Form leader','Returning field','Finish'],rows.reverse()))+
   panel('Method',sub('These comparisons track the finishing-form baseline. '+fieldMethod()))
  }
  if(!reportData)reportData=replayPage()
  if(!reportData)return panel('Comparing model versions',sub('Replaying '+num(state.model.history.length)+' completed games using prior results.')+'<progress class="eng-meter" aria-label="Historical replay" id="eng-progress" max="1" value="0"></progress>')
  const r=reportData.tests
  const value=r.length?pct(M.avg(r.map(x=>+x.correct))):'—'
  const bins=Array.from({length:6},(_,i)=>r.filter(x=>Math.min(5,Math.max(0,Math.floor(Math.max(...x.p)*10)-4))===i))
  return kpi([bar('Completed games',num(reportData.history.length)),bar('Walk-forward tests',num(r.length)),bar('Winner accuracy',value,'green'),bar('Brier score',r.length?N(M.avg(r.map(x=>x.brier)),3):'—')])+
   compareReport(r)+panel('Forecast calibration',sub('Picks are grouped by model confidence. Draws count in competitions with three outcomes.')+
   (r.length?`<div class="sp-key sp-cal-key"><span><i style="background:var(--g)"></i>Predicted</span><span><i style="background:var(--sky)"></i>Observed</span></div>`:'')+
    (r.length?bins.map((b,i)=>{
     if(!b.length)return ''
     const predicted=M.avg(b.map(x=>Math.max(...x.p))),actual=M.avg(b.map(x=>+x.correct))
     return `<div class="sp-cal"><small>${i?40+i*10+'–'+(50+i*10)+'%':'Below 50%'} <b>${num(b.length)} ${b.length===1?'pick':'picks'}</b></small><div><i style="width:${predicted*100}%"></i><i style="width:${actual*100}%"></i></div><b><span aria-label="Predicted ${pct(predicted)}">${pct(predicted)}</span><span aria-label="Observed ${pct(actual)}">${pct(actual)}</span></b></div>`
    }).join(''):note('Too few opponents with three prior results each.'))+note('The closer the two bars, the better the model matched results in that range. Small groups are less reliable. Lower Brier scores mean smaller probability errors.'))+
   panel('Method and limits',sub('Each test uses earlier calendar days only. Both competitors need three previous recorded results. The replay excludes current standings, ranks, weather, manual scenarios and odds. It uses 600 trials per event. Live projections can also use available records and rankings. Results describe this sample. They do not measure betting returns.')+
    sub(({soccer:'Poisson goal draws include a regulation draw.',hockey:'Poisson scores include a simulated tiebreak.',baseball:'A variable scoring rate allows extra variation in run totals.',boxing:'The model samples a winner using available results and records.',cricket:'Declared match winners account for adjusted totals.',tennis:'Serve and return rates drive service games. Known match formats and tournament names determine set count.'})[c.kind]||'Scoring simulations use regularized offense and defense, a shared pace term and sport-specific scoring variation.')+
    sub('Ratings start at 1,500 and adjust after each result. Recent performance is weighted toward the latest games. Limited history, absences, unusual rules and venue changes can move actual results away from these estimates.'))+
   (r.length?panel('Most recent tests',table(['Date','Fixture','Pick','Confidence','Actual'],r.slice(-40).reverse().map(x=>{const names=[x.g.a.name,x.g.b.name,'Draw'];return [e(when(x.g.start)),e(x.g.name),e(names[x.pick]),pct(x.p[x.pick]),badge(names[x.result],x.correct?'sp-lime':'')]}))):'')
 }
 async function loadNews(force=false){
  if(!force&&loadedNews&&Date.now()-lastNews<900000)return
  loadedNews=true;lastNews=Date.now();const job=uid
  try{articles=await apiGet(path('news')+(force?'?sync=1':''),job)}catch{if(job===uid)articles={...articles,articles:articles?.articles||[],origin:'saved',stale:true}}
  if(job===uid&&tab==='news')renderPage()
 }
 function newsPage(){
  if(!articles)return loading('coverage')
  const rows=articles.articles.filter(x=>newsMode==='latest'||Date.parse(x.date)>Date.now()-604800000)
  const story=(x,i)=>`<a class="sp-story ${i===0?'sp-lead':''}" target="_blank" rel="noopener" href="${e(/^https:\/\//.test(x.link)?x.link:'#')}">${x.image?.startsWith('https://')?`<img loading="lazy" src="${e(x.image)}" alt="" onerror="this.remove()">`:''}<div><small>${e(x.source)} · ${textDate(x.date)}</small><h3>${e(x.title)}</h3>${x.description&&x.description!==x.title?sub(e(x.description)):''}</div></a>`
  return switcher([['latest','Latest stories'],['week','7-day recap']],newsMode,'changeNews')+
    (newsMode==='week'&&rows.length?panel('This week in '+e(c.label),rows.slice(0,6).map(x=>`<p>${link(x.link,x.title)} · ${e(when(x.date))}</p>`).join('')):'')+
    (rows.length?`<div class="sp-stories">${rows.map(story).join('')}</div>`:empty('Coverage unavailable','There are no dated stories in this window.'))
 }
 function changeNews(mode){newsMode=mode;renderPage()}
 const detailActions={pinnedPlayers,pinPlayer,runField,lapDriver,openBracket,bracketEdit,lineup,scenarioInput,toggleEngine,tip,pointKey,reline,player,team,selectTeam,metric,filterPlayers,sortTable,follow,showMore,comparePlayer,comparison,clearPair,duel,simulateGame,updateSim,chooseEvent,changeNews}


 // Every cell is an exhaustive pair of score ranges, including both tails.
 function scoreMap(g,m){
  const tennis=m.kind==='tennis'
  const n=tennis?1+Math.max(...Object.keys(m.dist).flatMap(k=>k.split('–').map(Number))):7
  const w=({basketball:8,football:7,rugby:7,lacrosse:3,baseball:2})[m.kind]||1
  const shift=m.scores.map(x=>Math.max(0,Math.round(x-(n*w-1)/2)))
  const box=(score,k)=>Math.max(0,Math.min(n-1,Math.floor((score-shift[k])/w)))
  const name=(i,k)=>{
   const lo=i*w+shift[k],hi=lo+w-1
   if(!i&&shift[k])return '≤'+hi
   if(i===n-1&&!tennis)return lo+'+'
   return w===1?lo:lo+'–'+hi
  }
  const grid=Array(n*n).fill(0)
  for(const [key,count] of Object.entries(m.dist)){
   const [x,y]=key.split('–').map(Number)
   grid[box(x,0)*n+box(y,1)]+=(m.scoreProbs?.[key]??count/m.runs)*m.runs
  }
  const high=Math.max(...grid)
  const describe=(i,j,v)=>[g.a.abbr||g.a.name,name(i,0),'·',g.b.abbr||g.b.name,name(j,1),'·',pct(v/m.runs,2)].join(' ')
  const best=grid.indexOf(high)
  const cells=Array.from({length:n},(_,i)=>{
   const r=n-i-1
   return `<small>${name(r,0)}</small>`+Array.from({length:n},(_,j)=>{
    const v=grid[r*n+j],tip=describe(r,j,v)
    return `<button type="button" ${plotPoint(tip,r*n+j===best)} style="--level:${v?Math.round(8+92*Math.sqrt(v/high)):0}%"${v/high>.68?' data-bright="true"':''}>${v/high>.45?'<span>'+N(v/m.runs*100,1)+'%</span>':''}</button>`
   }).join('')
  }).join('')+'<i></i>'+Array.from({length:n},(_,i)=>`<small>${name(i,1)}</small>`).join('')
  const top=[...m.totals].sort((a,b)=>a-b)
  const line=Number.isFinite(g.odds?.total)?g.odds.total:top[Math.floor(top.length/2)]
  const [{p:over},{p:under}]=IRLSports.line(m,'Total',line,state.model.learning)
  const counts=top.length
  const cut=v=>top[Math.floor(counts*v)]
  const tiles=tennis?Object.entries(m.dist).sort((a,b)=>b[1]-a[1]).map(([k,v])=>kv(k+' sets',pct(m.scoreProbs?.[k]??v/m.runs))).join(''):
   kv('10th percentile',cut(.1))+kv('Median total',cut(.5))+kv('90th percentile',cut(.9))+`<div class="sp-total">${Number.isFinite(g.odds?.total)?currentQuote(g)?'DraftKings total':'Saved DK total':'At the median'} <strong>${line}</strong></div><div class="sp-split"><i style="width:${under*100}%"></i><i style="width:${Math.max(0,1-under-over)*100}%"></i><i style="width:${over*100}%"></i></div><div class="sp-info"><small>Under ${pct(under)}</small>${under+over<.99999?`<small>Exact ${pct(1-under-over)}</small>`:''}<small>Over ${pct(over)}</small></div>`
  return `<div class="sp-two">${panel(tennis?'Set combinations':'Score heatmap',`<div class="sp-plot"><div class="sp-info"><small>↑ ${label(g.a)}</small><span class="sp-scale">Rare <i></i> Frequent</span><small>${label(g.b)} →</small></div><div class="sp-matrix" role="group" aria-label="Simulated score frequencies" style="--n:${n}">${cells}</div><small class="sp-tip" aria-live="polite">${e(describe(Math.floor(best/n),best%n,high))}</small></div>`)}${panel(tennis?'Match outcomes':'Combined score',tiles+sub(tennis?'Numbers show sets won by each player, in displayed order.':'The middle 80% of simulated totals fall between the two outer percentiles.'))}</div>`
 }
 function periodPanel(periods){
  if(periods?.length!==2)return ''
  const len=Math.max(...periods.map(x=>x.scores.length))
  if(!len)return ''
  const unit=c.kind==='baseball'?'Inning':c.kind==='hockey'?'Period':['football','basketball'].includes(c.kind)&&!['cbb'].includes(c.id)?'Quarter':'Period'
  const labels=Array.from({length:len},(_,i)=>unit+' '+(i+1))
  const lines=periods.map(p=>{
   let sum=0
   return {label:p.team,values:p.scores.map(s=>s!==''&&Number.isFinite(+s)?(sum+=+s):null)}
  })
  const chart=len>=2&&c.kind!=='cricket'&&lines.every(l=>l.values.length&&l.values.some(Number.isFinite))?lineGraph(lines,labels,v=>N(v,1),'Cumulative score by '+unit.toLowerCase()+'.'):''
  return panel('Scoring breakdown',chart+table(['Team',...labels],periods.map(p=>[e(p.team),...p.scores.map(e)])))
 }
 function finishTrend(pair){
  const played=pair.map(p=>p.finishes.slice(0,sim.window).reverse())
  const n=Math.max(...played.map(f=>f.length))
  if(n<2)return ''
  const series=played.map((f,i)=>({label:pair[i].name,values:[...Array(n-f.length).fill(null),...f.map(q=>100*(q.n-q.r)/(q.n-1))]}))
  return panel('Field beaten',lineGraph(series,Array.from({length:n},(_,i)=>i===n-1?'Latest':(n-1-i)+' starts ago'),v=>N(v,0)+'%','Share of each field beaten, from earlier starts to the latest.'))
 }


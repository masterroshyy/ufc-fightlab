
 function table(head,rows){return grid(head.map(e),rows)}
 function statsTable(values,limit=28){
  return `<div class="sp-stats">${(values||[]).slice(0,limit).map(x=>`<div title="${e(x.description||x.label)}"><small>${e(x.label)}</small><b>${e(x.value)}</b>${x.rank?badge(x.rank):''}</div>`).join('')}</div>`
 }
 function face(x,mode='player'){
  const key=mode==='team'?`team('${sid(x.id)}')`:`player('${sid(x.id)}','${sid(x.teamId)}')`
  return `<button class="sp-name" onclick="Sports.${key}">${portrait(x)}<span>${e(x.name)}<small>${e([x.position,x.team||x.country].filter(Boolean).join(' · '))}</small></span></button>`
 }
 function horizontal(a,b,left,right,title){
  const share=a+b>0?a/(a+b):.5
  return `<div class="sp-track-row"><div class="sp-info"><b>${left}</b><small>${e(title)}</small><b>${right}</b></div><div class="sp-split"><i style="width:${share*100}%"></i><i style="width:${100-share*100}%"></i></div></div>`
 }
 function modelDetails(g,m){
  const [a,b]=[m.a,m.b]
  const f=m.single&&m.kind!=='tennis'
  const unit=m.kind==='soccer'||m.kind==='hockey'?'goals':m.kind==='baseball'?'runs':m.kind==='tennis'?'sets':'points'
  const win=m.probs[0]>m.probs[1]?g.a:g.b
  const margin=m.scores[0]-m.scores[1]
  const band=[...m.margins].sort((a,b)=>a-b)
  const noteLine=m.kind==='tennis'?'Set wins are sampled until one player wins the match.':m.kind==='boxing'?'The win model uses available bout results and records. It does not estimate round or finish.':m.kind==='cricket'?'Win estimates use results, including the declared winner in rain-adjusted games.':m.draws?'Draws are modeled as a separate result.':'Tied simulations use a tiebreak. Two-way projections assume a decisive result.'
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
  return body+(f?'':scoreMap(g,m))+panel('How to read this matchup',sub(reasons.join(' ')+' '+noteLine)+(!f&&['soccer','baseball','hockey','tennis'].includes(c.kind)?`<h4>Most frequent scores</h4><div class="sp-wrap">${Object.entries(m.dist).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([score,n])=>badge(score+' · '+pct(n/m.runs))).join('')}</div>`:'')+note('Estimates use the available result sample. Check injuries, lineups and settlement rules separately.'),action('Model report',`open('${c.id}','report')`,'text'))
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
 function loadGameInfo(g){
  const key='game'+g.id,job=uid
  if(!extra.has(key)){
   extra.set(key,null)
   apiGet(path('game',g.id),job).catch(()=>false).then(d=>{
    if(uid!==job)return
    extra.set(key,d)
    if(tab==='board'&&me()?.id===g.id&&(detail==='box'||isResult(g)))renderPage()
    else if(tab==='board'||tab==='sim')wxRedraw()
   })
  }
 }
 function boxView(g){
  loadGameInfo(g)
  const d=extra.get('game'+g.id)
  if(d===null)return loading('game details')
  if(!d)return empty('Event details unavailable','The league has not provided this game’s box score or preview.')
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
  return html
 }
 function allTeams(){
  const result=new Map((directory?.teams||[]).map(t=>[getId(t),t]))
  for(const g of state?.games||[])for(const t of sides(g))if(!result.has(getId(t)))result.set(getId(t),t)
  for(const t of state?.model.ratings.values()||[])if(!result.has(getId(t.team)))result.set(getId(t.team),t.team)
  return [...result.values()]
 }
 function athletes(){
  const records=solo()?(data?.players||[]):[...directory?.players||[],...teamData.values()].flatMap(x=>x.players||[x])
  const index=new Map()
  for(const x of records)index.set(getId(x),x)
  if(solo())for(const g of state?.games||[])for(const side of sides(g))if(!index.has(getId(side)))index.set(getId(side),{...side,photo:side.logo})
  for(const p of extra.get('results')||[])if(!index.has(getId(p)))index.set(getId(p),p)
  return [...index.values()]
 }
 async function loadDirectory(force=false){
  if(loadedDir||solo())return
  loadedDir=true
  const job=uid
  const repaint=()=>{if(uid===job&&['players','teams','sim','odds'].includes(tab))renderPage()}
  if(!directory)apiGet(path('directory')+'?cached=1',job).then(d=>{if(!directory){directory=d;repaint()}}).catch(()=>{})
  try{directory=await apiGet(path('directory')+(force?'?sync=1':''),job)}catch{if(uid===job)directory||={teams:[],players:[]}}
  repaint()
 }
 function search(){open(c.id,'players');el('sp-query')?.focus()}
 function filterPlayers(v){
  matchSearch=v
  clearTimeout(searchTimer)
  extra.delete('results')
  drawNames()
  if(v.trim().length<3||solo()||focusTeam)return
  const job=uid
  searchTimer=setTimeout(async()=>{
   try{
    const x=await apiGet(path('search')+'?q='+encodeURIComponent(v),job)
    if(matchSearch===v&&tab==='players'){extra.set('results',x.players);drawNames()}
   }catch{}
  },420)
 }
 function drawNames(){
  const node=el('sp-names')
  if(node)node.innerHTML=playerResults()
 }
 async function selectTeam(id){
  focusTeam=id;matchSearch='';extra.delete('results')
  renderPage()
  if(!id||teamData.has(id))return
  try{teamData.set(id,await apiGet(path('team',id),uid));if(tab==='players')renderPage()}catch{if(focusTeam===id)notify('Live roster unavailable')}
 }
 function playerResults(){
  const term=norm(matchSearch)
  const all=athletes().filter(x=>(!focusTeam||String(x.teamId)===focusTeam)&&(!term||norm([x.name,x.team,x.position,x.country,x.division].join(' ')).includes(term)))
  const preferred=x=>compare.some(p=>p.id===x.id)?1:0
  all.sort((a,b)=>preferred(b)-preferred(a)||(a.rank||9999)-(b.rank||9999)||a.name.localeCompare(b.name))
  if(!all.length)return !directory&&!solo()?loading('rosters'):empty('No matching athletes','Choose a team for the full available roster, or try another name.')
  const n=extra.get('limit')||72
  return `<div class="sp-info"><small>${num(all.length)} indexed · showing ${Math.min(all.length,n)}</small><small>${e(directory?.rosterChecked?'Roster index · '+when(directory.rosterChecked):'')}</small></div><div class="sp-players">${all.slice(0,n).map(x=>`<div class="sp-player-card">${face(x)}<div>${x.rank?badge('#'+x.rank):x.number?badge('#'+x.number):''}<button class="sp-compare ${preferred(x)?'sp-on':''}" title="Compare athletes" aria-label="Compare ${e(x.name)}" onclick="Sports.comparePlayer('${sid(x.id)}')">${icon(preferred(x)?'x':'plus',17)}</button></div></div>`).join('')}</div>${all.length>n?action('Show more','showMore()','subtle'):''}`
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
  const rank=(t)=>sortBy==='rank'?-(t.rank||999):sortBy==='form'?state?.model.ratings.get(getId(t))?.rating||0:parseFloat(stat(t,sortBy))||0
  const sorted=teams.filter(t=>standingsGroup==='all'||t.group===standingsGroup).sort((a,b)=>sortBy==='rank'?String(a.group||'').localeCompare(String(b.group||''))||rank(b)-rank(a):rank(b)-rank(a))
  const groups=categories.length?`<select aria-label="Group" onchange="Sports.sortTable(this.value,null)">${opts([['all','All divisions'],...categories],standingsGroup)}</select>`:''
  const toolbar=`<div class="sp-toolbar">${groups}<select aria-label="Sort metric" onchange="Sports.sortTable(null,this.value)">${opts([['rank','League order'],['form','Form rating'],...values],sortBy)}</select>${badge((directory.season||c.label)+' · '+sorted.length+' teams')}</div>`
  return toolbar+panel('Season table',table(['Rank','Team','Record','Form','Rating',...values,'Group'],sorted.map(t=>{
   const st=state?.model.ratings.get(getId(t))
   return [e(t.rank||'—'),face(t,'team'),e(t.record||'—'),st?formChips(st.form):'—',st?Math.round(st.rating):'—',...values.map(k=>e(stat(t,k)??'—')),e(t.group)]
  })),sub('Form runs from oldest to newest.'))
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
   ${statsTable(t?.stats)}${games.length?'<h4>Upcoming</h4>'+games.map(g=>action(g.name+' · '+smalldate(g),`pick('${sid(g.id)}')`,'text')).join('<br>'):''}
   ${pending?loading('team statistics'):''}
   ${d?.games?.length?'<h4>Recent results</h4>'+table(['Date','Opponent','Result','Score'],d.games.slice(0,8).map(x=>[e(when(x.date)),e(x.opponent),e(x.result),e(x.score)])):''}
   ${d?.team?.stats?.length?'<details><summary>Team statistics</summary>'+statsTable(d.team.stats,80)+'</details>':''}
   <h4>Roster · ${members.length}</h4><div class="sp-players">${members.map(p=>face(p)).join('')}</div>${club.link?link(club.link,'Team source'):''}</div>`,true)
  }
  render(teamData.get(id),!teamData.has(id))
  if(teamData.has(id))return
  try{
   const d=await apiGet(path('team',id),job)
   teamData.set(id,d)
   if(sideModal===token&&modal.open)render(d,false)
  }catch{if(sideModal===token&&modal.open)render(null,false)}
 }
 function follow(id){
  const k=c.id+':'+id
  favorites=favorites.includes(k)?favorites.filter(v=>v!==k):[...favorites,k]
  save('favorites',favorites);team(id);renderPage()
 }
 function bioCard(x){
  return `<div class="sp-bio">${portrait(x,'sp-big')}<div><h2>${e(x.name)}</h2><p>${e([x.number?'#'+x.number:'',x.position,x.team||x.country,x.rank?'Rank '+x.rank:'',x.record].filter(Boolean).join(' · '))}</p><small>${e([x.age?x.age+' years':'',x.height,x.weight,x.experience,x.birthplace].filter(Boolean).join(' · '))}</small></div></div>`
 }
 function profileData(x){
  const key='p'+x.id
  if(extra.has(key))return Promise.resolve(extra.get(key))
  const job=uid
  return apiGet(path('player',x.id)+'?team='+sid(x.teamId),job).then(d=>{
   const p={...x,...Object.fromEntries(Object.entries(d).filter(([k,v])=>v!=null&&v!==''&&(!Array.isArray(v)||v.length)))}
   if(solo())p.stats=[...new Map([...(x.stats||[]),...(d.stats||[])].map(v=>[v.label,v])).values()]
   extra.set(key,p);return p
  }).catch(()=>x)
 }
 function logChart(x,key,limit=10,line=null){
  const rows=(x.logs||[]).slice(0,20)
  const keys=[...new Set(rows.flatMap(g=>g.stats?.filter(s=>Number.isFinite(parseFloat(s.value))&&/^-?[\d.]+%?$/.test(s.value)).map(s=>s.label)||[]))]
  const col=key||(keys.includes('Finish')?'Finish':keys.includes('PTS')?'PTS':null)||keys.find(k=>/^(PTS|G|YDS|H|R1|REB|Goals|Runs|Points|Finish)$/i.test(k))||keys[0]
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
  selectedPlayer=x
  const logs=x.logs||[],headers=[...new Set(logs.flatMap(x=>x.stats?.map(k=>k.label)||[]))].slice(0,22)
  const relevant=props?.rows?.filter(r=>norm(r.name)===norm(x.name))||[]
  return `<div class="sp">${bioCard(x)}${x.stale?badge('Saved profile · '+textDate(x.checked)):''}<div class="sp-wrap">${action('Compare',`comparePlayer('${sid(x.id)}',true)`,'subtle','plus')}${x.teamId&&home()?action('Team roster',`team('${sid(x.teamId)}')`):''}${solo()?action('Simulate',`duel('${sid(x.id)}')`,'primary','sim'):''}${x.link?link(x.link,'Profile source'):''}</div>
  ${(x.injuries||[]).map(v=>note(e(v))).join('')}${x.stats?.length?`<h4>${e(x.season||'Statistics')}</h4>`+statsTable(x.stats,64):''}
  ${pending?loading('profile'):!x.stats?.length&&!logs.length?sub('No detailed statistics returned for this athlete.'):''}
  ${relevant.length?'<h4>DraftKings player lines</h4>'+propsTable(relevant):''}
  <div id="sp-trend">${logChart(x)}</div>
  ${logs.length?'<h4>Recent appearances</h4>'+table(['Date','Opponent / event','Result','Score',...headers],logs.slice(0,45).map(g=>[e(when(g.date)),e(g.opponent),e(g.result),e(g.score),...headers.map(k=>e(g.stats?.find(x=>x.label===k)?.value??'—'))])):''}
  ${x.career?.length?'<details><summary>Career totals</summary>'+statsTable(x.career,80)+'</details>':''}
  ${x.seasons?.length?'<details><summary>Season splits</summary>'+x.seasons.slice(0,22).map(r=>'<h4>'+e(r.label)+'</h4>'+statsTable(r.stats)).join('')+'</details>':''}
  ${x.news?.length?'<h4>Latest coverage</h4>'+x.news.map(a=>'<p>'+link(a.link,a.title)+'</p>').join(''):''}</div>`
 }
 async function player(id,teamId=''){
  const token=++sideModal
  const x=athletes().find(x=>getId(x)===id)||extra.get('p'+id)||{id,teamId,name:'Athlete'}
  popup('Athlete profile',profileView(x,true),true)
  const detail=await profileData(x)
  if(token===sideModal&&modal.open)popup('Athlete profile',profileView(detail,false),true)
 }
 function comparePlayer(id,fromModal=false){
  const p=extra.get('p'+id)||athletes().find(x=>getId(x)===id)||selectedPlayer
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
  popup('Athlete comparison',`<div class="sp"><div class="sp-two">${bioCard(a)}${bioCard(b)}</div>${common.length?panel('Shared statistics',`<div class="sp-info"><b>${e(a.name)}</b><b>${e(b.name)}</b></div>`+common.join('')+sub('Bars show relative values. Stat definitions, seasons and sample sizes may differ.')):''}${table([a.name,'Metric',b.name],rows)}${solo()?action('Simulate matchup',`duel('${sid(a.id)}','${sid(b.id)}')`,'primary'):''} ${action('Clear comparison','clearPair()')}</div>`,true)
 }
 function clearPair(){compare=[];modal.close();renderPage()}


 function lineGraph(series,labels,format=x=>N(x,1),caption=''){
  const all=series.flatMap(r=>r.values.filter(Number.isFinite))
  if(!all.length||labels.length<2)return ''
  const floor=Math.min(...all),ceil=Math.max(...all),pad=Math.max((ceil-floor)*.12,.2)
  const form=/^(Rolling win|Share of each field)/.test(caption),score=caption.startsWith('Cumulative score'),low=form||score?0:Math.max(0,Math.min(99.8,floor-pad)),high=form?100:score?Math.max(1,Math.ceil(ceil+pad)):Math.max(low+.2,Math.min(100,ceil+pad))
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
 function fieldPage(){
  const ev=state.events.find(x=>getId(x)===pickedEvent)
  if(!ev)return empty('No listed events','Check the athlete rankings or run a comparison.',action('Rankings',`open('${c.id}','teams')`))
  const fieldRows=ev.field||[]
  const row=(r,i)=>`<button class="sp-game ${getId(r)===pickedEvent?'sp-selected':''}" onclick="Sports.chooseEvent('${sid(r.id)}')"><small>${e(when(r.start))} · ${e(r.status||r.state)}</small><strong>${e(r.name)}</strong><small>${e(r.venue)}</small></button>`
  const leaders=fieldRows.filter(x=>x.rank).slice(0,3)
  const listing=fieldRows.length?panel(ev.state==='pre'?'Entry list':'Leaderboard',table(['Rank','Athlete','Score','Rounds'],fieldRows.map(p=>[e(p.rank||'—'),face(p),e(p.score??'—'),e(p.rounds?.join('  /  ')||'—')]))):empty('Entry list pending','Compare athletes using previous finishes while the official field is pending.',action('Open simulator',`open('${c.id}','sim')`,'primary','sim'))
  return `<div class="sp-layout"><aside class="sp-box sp-aside"><h3 class="sp-asidehead">Calendar</h3><div id="sp-list">${state.events.map(row).join('')}</div></aside><div class="sp-stage" id="sp-stage">
   <div class="sp-field-hero">${venueArt(c.kind)}${badge(ev.status||ev.state)}<h1>${e(ev.name)}</h1><p>${e([when(ev.start),ev.venue].filter(Boolean).join(' · '))}</p>
    <div class="sp-podium">${leaders.map(p=>`<button onclick="Sports.player('${sid(p.id)}')">${portrait(p,'sp-big')}<strong>${e(p.rank)} · ${e(p.name)}</strong><small>${e(p.score??'')}</small></button>`).join('')}</div>
    ${link(ev.link,'Event coverage')}</div>${future(ev)?weatherWidget(ev,null,wxContext(ev)):''}${listing}</div></div>`
 }
 function chooseEvent(id){pickedEvent=id;renderPage();if(window.innerWidth<930)el('sp-stage')?.scrollIntoView({behavior:'smooth'})}
 function duel(a,b){
  sim.one=a;sim.two=b||'';sim.adjust=0;sim.neutral=true;open(c.id,'sim')
 }
 function simulateGame(id){
  const g=state.games.find(x=>getId(x)===id)
  sim.one=getId(g.a);sim.two=getId(g.b);sim.neutral=!!g.neutral||solo();sim.adjust=0;sim.seed=1;sim.runs=10000;sim.window=12;sim.bestOf=3;open(c.id,'sim')
 }
 function updateSim(key,value){
  if(key==='one'||key==='two')sim[key]=value
  else if(key==='neutral')sim[key]=!!Number(value)
  else if(key==='swap')[sim.one,sim.two]=[sim.two,sim.one]
  else if(key==='run')sim.seed++
  else sim[key]=Number(value)
  renderPage()
  if(key==='run'&&el('sp-simstage')?.querySelector('.sp-probs')){notify(num(sim.runs)+' new simulations complete');if(innerWidth<930)el('sp-simstage')?.scrollIntoView({behavior:'smooth'})}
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
  const choices=options.map(x=>[x.id,x.name]).sort((a,b)=>a[1].localeCompare(b[1]))
  const choose=(title,k,options)=>`<label>${title}<select onchange="Sports.updateSim('${k}',this.value)">${opts(options,sim[k])}</select></label>`
  const step=solo()||c.kind==='cricket'?.15:['soccer','hockey','baseball'].includes(c.kind)?.25:1
  const fields=choose(solo()?'Athlete 1':'Team 1','one',choices)+action('Swap sides',"updateSim('swap')",'text','sync')+choose(solo()?'Athlete 2':'Team 2','two',choices.filter(([x])=>String(x)!==sim.one))+(home()&&c.kind!=='cricket'?choose('Venue','neutral',[[0,'First team at home'],[1,'Neutral venue']].map(([i,name])=>[i,name])).replace('value="'+Number(sim.neutral)+'" ','value="'+Number(sim.neutral)+'" selected '):'')+
   (c.kind==='tennis'?choose('Match format','bestOf',[[3,'Best of three'],[5,'Best of five']]):'')+
   choose('Recent form window','window',[5,10,12,20].map(n=>[n,'Last '+n]))+
   choose(step===.15?'First side · log-odds adjustment':'First side · margin adjustment','adjust',[-5,-4,-3,-2,-1,0,1,2,3,4,5].map(i=>[+(i*step).toFixed(2),i?pos(i)+N(i*step,step===1?0:2):'Baseline']))+
   choose('Iterations','runs',[[1000,'1,000'],[10000,'10,000'],[50000,'50,000']])+
   action('Run again',"updateSim('run')",'primary','sim')
  const g={a:first,b:second,start:new Date().toISOString(),id:'custom',neutral:solo()||sim.neutral}
  const fits=q=>q&&future(q)&&getId(q.a)===sim.one&&getId(q.b)===sim.two&&(solo()||!!q.neutral===!!sim.neutral)
  const matching=fits(me())?me():state.games.find(fits)
  if(matching){g.a={...first,...matching.a};g.b={...second,...matching.b};Object.assign(g,{...matching,a:g.a,b:g.b,neutral:g.neutral})}
  const {m,widget}=field()?{m:fieldForecast(g),widget:''}:wxProjection(g,sim)
  const out=m?(field()?fieldComparison(g,m):modelDetails(g,m)+teamTrend(g)+matchHistory(g)):empty('Too little matchup data','Choose two ranked competitors or two with completed results in this sample.')
  return `<div class="sp-layout"><div class="sp-box sp-controls"><h3>Matchup settings</h3>${fields}</div><div class="sp-stage" id="sp-simstage">${stage(g,m,true)}${widget}${out}</div></div>`
 }
 function fieldForecast(g){
  const pair=sides(g).map(x=>state.fieldPlayers.find(p=>p.id===x.id))
  if(pair.some(v=>!v?.finishes.length))return null
  return M.headToHead(pair,sim)
 }
 function fieldComparison(g,m){
  const metrics=m.pair.map(p=>p.finishes.slice(0,sim.window))
  const rows=metrics.map(f=>[f.length,N(M.avg(f.map(q=>q.r)),1),f.filter(q=>q.r<=5).length,f.filter(q=>q.r===1).length])
  const all=state.fieldPlayers.filter(p=>p.finishes.length)
  const field=all.length?M.fieldRace(all):[]
  return panel('Finishing form',table([g.a.name,'Recent results',g.b.name],['Starts','Average finish','Top fives','Wins'].map((label,i)=>[rows[0][i],label,rows[1][i]]))+sub('Head-to-head estimates compare field-adjusted finishing positions. The scenario adjustment applies to the first athlete.'))+
   finishTrend(m.pair)+panel('Hypothetical field · 5,000 runs',sub('All '+all.length+' athletes with recorded finishes compete together. These estimates use up to 12 results per athlete.')+table(['Athlete','Starts','Win','Top 5'],field.slice(0,40).map(x=>[face(x),x.finishes.length,pct(x.win),pct(x.top)])))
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
   panel('Past field comparisons',sub('Each row ranks returning participants with finishes available before the event. New entrants are excluded. The table compares the highest-rated entrant to the actual finish.')+table(['Event','Form leader','Returning field','Finish'],rows.reverse()))+
   panel('Method',sub('Finishes are converted to a fraction of the field beaten and shrunk toward 50% over three prior starts. The full-field simulation samples a weighted finishing order without replacement. The estimates omit equipment changes, incidents and course-specific details.'))
  }
  if(!reportData)reportData=M.build(c,state.model.history,Date.now(),true)
  const r=reportData.tests
  const value=r.length?pct(M.avg(r.map(x=>+x.correct))):'—'
  const bins=Array.from({length:6},(_,i)=>r.filter(x=>Math.min(5,Math.max(0,Math.floor(Math.max(...x.p)*10)-4))===i))
  return kpi([bar('Completed games',num(reportData.history.length)),bar('Walk-forward tests',num(r.length)),bar('Winner accuracy',value,'green'),bar('Brier score',r.length?N(M.avg(r.map(x=>x.brier)),3):'—')])+
   panel('Forecast calibration',sub('Picks are grouped by model confidence. Draws count in competitions with three outcomes.')+
   (r.length?`<div class="sp-key sp-cal-key"><span><i style="background:var(--g)"></i>Predicted</span><span><i style="background:var(--sky)"></i>Observed</span></div>`:'')+
    (r.length?bins.map((b,i)=>{
     if(!b.length)return ''
     const predicted=M.avg(b.map(x=>Math.max(...x.p))),actual=M.avg(b.map(x=>+x.correct))
     return `<div class="sp-cal"><small>${i?40+i*10+'–'+(50+i*10)+'%':'Below 50%'} <b>${num(b.length)} ${b.length===1?'pick':'picks'}</b></small><div><i style="width:${predicted*100}%"></i><i style="width:${actual*100}%"></i></div><b><span aria-label="Predicted ${pct(predicted)}">${pct(predicted)}</span><span aria-label="Observed ${pct(actual)}">${pct(actual)}</span></b></div>`
    }).join(''):note('Too few opponents with three prior results each.'))+note('The closer the two bars, the better the model matched results in that range. Small groups are less reliable. Lower Brier scores mean smaller probability errors.'))+
   panel('Method and limits',sub('Each test uses earlier calendar days only. Both competitors need three previous recorded results. The replay excludes current standings, ranks, weather, manual scenarios and odds. It uses 600 trials per event. Live projections can also use available records and rankings. Results describe this sample. They do not measure betting returns.')+
    sub(({soccer:'Poisson goal draws include a regulation draw.',hockey:'Poisson scores include a simulated tiebreak.',baseball:'A variable scoring rate allows extra variation in run totals.',boxing:'The model samples a winner using available results and records.',cricket:'Declared match winners account for adjusted totals.',tennis:'The model samples individual sets. The replay uses a best-of-three baseline.'})[c.kind]||'Scoring simulations use regularized offense and defense, a shared pace term and sport-specific scoring variation.')+
    sub('Ratings start at 1,500 and adjust after each result. Recent performance is weighted toward the latest games. Limited history, absences, unusual rules and venue changes can move actual results away from these estimates.'))+
   (r.length?panel('Most recent tests',table(['Date','Fixture','Pick','Confidence','Actual'],r.slice(-40).reverse().map(x=>{const names=[x.g.a.name,x.g.b.name,'Draw'];return [e(when(x.g.start)),e(x.g.name),e(names[x.pick]),pct(x.p[x.pick]),badge(names[x.result],x.correct?'sp-lime':'')]}))):'')
 }
 async function loadNews(force=false){
  if(loadedNews)return
  loadedNews=true;const job=uid
  try{articles=await apiGet(path('news')+(force?'?sync=1':''),job)}catch{if(job===uid)articles={articles:[]}}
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
 const detailActions={tip,pointKey,reline,player,team,selectTeam,metric,filterPlayers,sortTable,follow,showMore,comparePlayer,comparison,clearPair,duel,simulateGame,updateSim,chooseEvent,changeNews}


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
   grid[box(x,0)*n+box(y,1)]+=count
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
  const under=top.filter(x=>x<line).length/m.runs,over=top.filter(x=>x>line).length/m.runs
  const counts=top.length
  const cut=v=>top[Math.floor(counts*v)]
  const tiles=tennis?Object.entries(m.dist).sort((a,b)=>b[1]-a[1]).map(([k,v])=>kv(k+' sets',pct(v/m.runs))).join(''):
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


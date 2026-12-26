
let directory={fighters:[]},movement=[],currentTab='Current roster',lineups=[],careerLinks={},externalLogs={},importedRows={},sdIndex={}
const isListed=z=>z.current&&!z.current.conflict&&z.current.status!=='Suspended'
// Official divisional and pound-for-pound lists are separate. Zero means champion.
// No rank is inferred from a world ranking, a forecast, an archival bout or an Elo.
const rankCode=(d)=>{
 const label=String(d||'').trim().replace(/^(?:women[’']?s|w)\s+/i,'')
 const key=({strawweight:'SW',flyweight:'FLW',bantamweight:'BW',featherweight:'FW',lightweight:'LW',welterweight:'WW',middleweight:'MW',lightheavyweight:'LHW',heavyweight:'HW'})[norm(label)]
 return key?(FightWeight.female(d)?'W':'')+key:''
}
function ufcRank(z,division=''){
 const c=z?.current
 if(!c)return null
 const valid=n=>Number.isInteger(n)&&n>=0
 const preferred=rankCode(division)||rankCode(c.rankDiv)||rankCode(c.div)
 const listed=(c.ranks||[]).filter(x=>valid(x.rank))
 const entry=listed.find(x=>rankCode(x.div)===preferred)||
  (valid(c.rank)?{rank:c.rank,div:c.rankDiv||c.div}:listed[0])
 if(!entry&&!isListed(z))return null
 const div=entry?.div||c.div||'',code=rankCode(div),rank=entry?.rank??null
 const kind=rank===0?'champ':rank==null?'nr':'top'
 const title=kind==='champ'?'Champion':kind==='nr'?'Unranked':'#'+rank
 const full='UFC '+div+' '+title
 const different=entry&&(code!==rankCode(c.div)||code!==preferred||listed.length>1)
 return {rank,div,code,kind,title,full,different}
}
function rankChip(z,division='',mode='slim'){
 const r=ufcRank(z,division)
 if(!r)return ''
 const expanded=mode==='hero'||mode==='bio'
 const code=r.code&&r.kind!=='nr'&&(expanded||r.different)?r.code+' ':''
 const label=r.kind==='champ'?code+'Champ':r.kind==='nr'?(expanded?'Unranked':'NR'):code+r.title
 const crown=r.kind==='champ'&&expanded?icon('crown',13):''
 return '<span class="ufcRank ur-'+r.kind+'" title="'+esc(r.full)+'" aria-label="'+esc(r.full)+'">'+crown+esc(label)+'</span>'
}
function poundBadge(z){
 const p=z.current?.p4p
 return Number.isInteger(p)&&p>0?'<span class="ufcRank ur-p4p" title="UFC pound-for-pound #'+p+'">P4P #'+p+'</span>':''
}
function rankStrip(z,division='',mode='hero'){
 const rows=mode==='bio'&&z.current?.ranks?.length?z.current.ranks.map(r=>r.div):[division]
 const badges=rows.map(d=>rankChip(z,d,mode)).join('')+poundBadge(z)
 return badges?'<div class="rankStrip">'+badges+'</div>':''
}
function rankAria(z,division=''){
 const rank=ufcRank(z,division),p=z.current?.p4p
 return esc((rank?', '+rank.full:'')+(p?', UFC pound-for-pound #'+p:''))
}
function rankName(z,division=''){
 const r=ufcRank(z,division)
 return r?esc(((r.different&&r.code)?r.code+' ':'')+r.title):'—'
}
const recordOf=z=>z.fm?.record||sdIndex[z.id]?.record||z.current?.record||z.record||(z.bouts.length?shortRec(z.s)+' UFC':'—')
function directoryLink(index,extra,byId){
 const portraits=extras.portraits
 for(let z of roster){
  if(z.id==='6506c1d34da9c013')byName.set('gsp',z)
  let meta=portraits[z.id]
  if(meta){z.espn=meta[0];z.country=meta[1]}
 }
 for(let row of directory.fighters){
  let z=byId.get(row.uid)||resolve(row.name)||extra(row.name)
  z.current=row;z.espn=row.espn||z.espn;z.country=row.country||z.country;z.record=row.record||z.record
  if(!z.nick)z.nick=row.nick
  byName.set(norm(row.name),z)
 }
 for(let name of Object.keys(importedRows))if(!Array.isArray(importedRows[name]))delete importedRows[name]
}
const rosterPageSize=45
let rosterCfg={search:'',div:'',style:'',scope:'',sort:'booking'},shown=rosterPageSize
function filterRoster(term){
 const v=norm(term);return roster.filter(z=>(z.bouts.length||z.upcoming||z.current||z.fm||v.length>2)&&(!v||[z.name,z.nick,z.alias,z.id==='6506c1d34da9c013'?'GSP':'',z.fm?.name,z.current?.name,z.current?.watchName,z.country,z.fm?.team].some(t=>norm(t).includes(v))))
}
function directoryTab(t){currentTab=t;shown=rosterPageSize;rosterCfg={search:'',div:'',style:'',scope:'',sort:t==='Archive'?'count':t==='Current roster'?'booking':'champion'};render()
 const tabs=$('.rf-tabs'),button=$('.rf-tabs .active')
 if(tabs&&button&&button.offsetLeft!=null)tabs.scrollLeft=button.offsetLeft-(tabs.offsetWidth-button.offsetWidth)/2
}
const RosterDisplay=(()=>{
 let cards=true,filters=false,champions=true
 const picture=z=>photo(z,'rf-photo').replace('loading="eager"','loading="lazy"')
 const titleholder=z=>z.current?.ranks?.some(r=>r.rank===0)||z.current?.rank===0
 const rank=z=>rankChip(z,rosterCfg.div)
 function championship(alive){
  const divisions=alive.flatMap(z=>{
   const top=(z.current?.ranks||[]).filter(r=>r.rank===0)
   if(top.length)return top.map(r=>[z,r.div])
   return titleholder(z)?[[z,z.current.rankDiv||divname(z)]]:[]
  })
  if(!divisions.length)return ''
  const order=['Flyweight','Bantamweight','Featherweight','Lightweight','Welterweight','Middleweight','Light Heavyweight','Heavyweight',"Women's Strawweight","Women's Flyweight","Women's Bantamweight","Women's Featherweight"]
  divisions.sort((a,b)=>order.indexOf(a[1])-order.indexOf(b[1]))
  return `<section class="rf-champs" aria-label="Divisional champions">
   <div class="rf-line"><button type="button" aria-expanded="${champions}" aria-controls="rfChampions" onclick="RosterDisplay.expand(this)">${icon('crown',18)} Divisional champions ${icon('down',16)}</button>
    <span class="rf-controls">${[-1,1].map(n=>`<button type="button" aria-label="${n<0?'Previous':'Next'} champions" onclick="RosterDisplay.step(${n})">${icon('down',17)}</button>`).join('')}</span>
   </div>
   <div class="rf-rail" id="rfChampions" ${champions?'':'hidden'}>
    ${divisions.map(([z,div])=>`<button class="rf-champion" type="button" aria-label="${esc(z.name)}, ${esc(div)} champion, open profile" onclick="profile(${z.i})">
     ${picture(z)}<span class="rf-champ-copy"><small>${esc(div)}</small><span>${esc(nameParts(z.name)[0])}</span><b>${esc(last(z))}</b></span>
    </button>`).join('')}
   </div></section>`
 }
 function header(alive,susp,unknown){
  const moves=movement.filter(x=>Date.now()-Date.parse(x.date)<30*86400000).length
  const tabs=[['Current roster',alive.length,'Listed or signed'],['Roster moves',moves+' in 30d','Observed moves in the past 30 days'],['Suspended',susp.length],['Check status',unknown.length,'Conflicting listings'],['Archive']]
  return `<div class="tabs dir rf-tabs" aria-label="Roster views">${tabs.map(([t,n,label])=>`<button type="button" title="${label||t}" onclick="directoryTab('${t}')" aria-pressed="${t===currentTab}" class="${currentTab===t?'active':''}">${t}${n!=null?'<b>'+n+'</b>':''}</button>`).join('')}</div>`+(currentTab==='Current roster'?championship(alive):'')
 }
 function controls(divs){
  const s=rosterCfg,n=['div','style','scope'].filter(k=>s[k]).length
  const values=[['div','Division',[['','All divisions'],...divs]],['style','Fighting style',[['','All styles'],...styles]],['scope','Fighter group',[['','All fighters'],['up','On a card'],['champ','Champions'],['rank','UFC ranked'],['signed','New signings'],['debut','No UFC bouts'],['thin','Under 3 bouts'],['sample','5+ tracked fights']]],['sort','Sort fighters by',[['champion','UFC ranking'],['booking','Upcoming first'],['elo','Highest Elo'],['rank','Best FM rank'],['count','Most bouts'],['sl','Strikes / min'],['td','TD / 15 min'],['az','Name A–Z']]]]
  return `<div class="rf-filters">
    <div class="rf-search">${icon('search',18)}<input type="search" id="rs" aria-label="Find fighter" placeholder="Fighter, team or country" value="${esc(s.search)}" oninput="rosterCfg.search=this.value;shown=rosterPageSize;drawRoster()"></div>
    <button type="button" id="rfFilter" onclick="RosterDisplay.toggleFilters(this)" aria-controls="rfChoices" aria-expanded="${filters}">${icon('filter',17)}Filters<span>${n||''}</span></button>
    <div id="rfChoices" class="rf-choices">${values.map(([k,label,d])=>`<select aria-label="${label}" onchange="RosterDisplay.update('${k}',this.value)">${opts(d,s[k])}</select>`).join('')}</div>
   </div>`
 }
 function card(z){
  const activePin=pinned.includes(z.i),name=nameParts(z.name),longest=Math.max(...name[1].split(/[\s-]/).map(t=>t.length),10)
  const record=recordOf(z),status=z.current?.status||'Archive',statusLabel=status==='Listed'?'':status
  return `<article class="rf-card ${titleholder(z)?'rf-titleholder':''} ${activePin?'rf-pinned':''}">
   <button type="button" class="rf-open" onclick="profile(${z.i})" aria-label="Open ${esc(z.name)} profile${rankAria(z,rosterCfg.div)}">
    <span class="rf-scene">${picture(z)}${rank(z)}
     ${z.upcoming?'<span class="rf-booked" title="Upcoming fight" aria-label="Upcoming fight">'+icon('clock',15)+'</span>':''}
     <span class="rf-name"><span>${esc(name[0])}</span><strong style="--rf-l:${longest}">${esc(name[1])}</strong></span>
    </span>
    <span class="rf-stats">
     <span class="rf-div">${esc(divname(z))}</span>
     <span class="rf-record"><b>${esc(record)}</b> ${esc(z.style)}</span>
     ${statusLabel?'<span class="rf-status">'+esc(statusLabel)+'</span>':''}
    </span>
   </button>
   <div class="rf-foot"><span class="form" aria-label="Last five UFC results">${form(z.bouts)||'<small>No UFC bouts</small>'}</span>
   ${pinControl(z,true)}</div>
  </article>`
 }
 // Keep the original sort order for the whole visit, even if the odds feed
 // refreshes. Only a new view, filter or sort should replace existing rows.
 let page=null
 function results(items,headers,cells,asCards=false){
  const first=items.slice(0,shown)
  const body=asCards?'<div class="rf-grid">'+first.map(card).join('')+'</div>':grid(headers,first.map(cells))
  page=shown<items.length?{items,asCards,cells}:null
  return body+(page?'<button type="button" class="btn subtle full rf-more" onclick="RosterDisplay.more(this,event)">Show more</button>':'')
 }
 function more(button,event){
  const root=el('roster')
  if(!page||!root?.contains(button))return
  const {items,asCards,cells}=page
  const group=root.querySelector(asCards?'.rf-grid':'tbody')
  if(!group)return
  const start=group.children.length,part=items.slice(start,start+rosterPageSize)
  const top=window.scrollY
  group.insertAdjacentHTML('beforeend',asCards?part.map(card).join(''):gridRows(part.map(cells)))
  shown=start+part.length
  // A focused pagination button would otherwise follow the growing list.
  if(event?.detail===0){
   const first=group.children[start]
   const target=first?.querySelector('button,a')||first
   if(target){if(target.tabIndex<0)target.tabIndex=-1;target.focus({preventScroll:true})}
  }else if(document.activeElement===button)button.blur()
  if(shown>=items.length){button.remove();page=null}
  if(window.scrollY!==top)window.scrollTo({top,behavior:'instant'})
 }
 function view(list,headers,cells){
  const count=num(list.length)
  page=null
  const toggle=`<div class="rf-toggle" role="group" aria-label="Roster display">${[['Cards',true],['Table',false]].map(([label,mode])=>`<button type="button" aria-pressed="${cards===mode}" onclick="RosterDisplay.mode(${mode})">${label}</button>`).join('')}</div>`
  const selection=`<div class="rf-line rf-view"><div><b role="status">${count} ${list.length===1?'fighter':'fighters'}</b><small>Tap for history or pin two to simulate.</small></div>${toggle}</div>`
  if(!list.length)return selection+'<div class="rf-empty">No matching fighters. '+btn('Reset filters','directoryTab(currentTab)','text')+'</div>'
  return selection+results(list,headers,cells,cards)
 }
 return {view,results,more,controls,header,
  mode(v){cards=v;drawRoster()},
  expand(b){champions=!champions;el('rfChampions').hidden=!champions;b.setAttribute('aria-expanded',String(champions))},
  step(n){const rail=el('rfChampions');if(rail?.firstElementChild)rail.scrollBy({left:n*Math.max(rail.clientWidth*.8,rail.firstElementChild.offsetWidth),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})},
  toggleFilters(b){filters=!filters;b.setAttribute('aria-expanded',String(filters))},
  update(k,v){rosterCfg[k]=v;shown=rosterPageSize;const count=el('rfFilter')?.querySelector?.('span');if(count)count.textContent=['div','style','scope'].filter(t=>rosterCfg[t]).length||'';drawRoster()}
 }
})()

function rosterView(){
 const alive=roster.filter(isListed),susp=roster.filter(z=>z.current?.status==='Suspended'),unknown=roster.filter(z=>z.current?.conflict)
 const header=RosterDisplay.header(alive,susp,unknown)
 let title=pageTitle('UFC roster',`Checked ${when(directory.updated,'stamp')} ET · ${directory.fighters.filter(z=>z.rank===0).length} divisional champions · ${num(roster.filter(z=>z.bouts.length).length)} fighters with UFC results`,btn('Update roster','refreshRoster()','subtle','sync'))
 const labels={calendar:'UFCalendar',media:'UFC rankings',reference:'Wikipedia',watch:'Roster Watch'}
 const sources=Object.entries(directory.sources||{})
 const held=sources.filter(([,v])=>!v.live).map(([k])=>labels[k]).join(', ')
 const info=(held?note('Using the last saved data for '+esc(held)+'. Other feeds update independently.'):'')+`<details class="rosterHelp"><summary>Rankings and roster sources</summary><p>Gold marks a UFC champion. A number is a divisional ranking. NR means unranked. P4P is the separate pound-for-pound list. Division codes identify where a fighter holds a rank. Open a profile to see all listings.</p>${sources.map(([k,v])=>kv(labels[k],(v.live?'Checked ':'Saved ')+when(v.checked,'stamp')+' ET')).join('')}<p>We compare ${link(directory.source,'UFCalendar’s UFC listings')}, ${link(directory.supplementalSource,'Wikipedia’s current fighter list')}, ${link(directory.rankingSource,'official UFC rankings')}, announced ESPN cards and ${link('https://www.roster.watch/','Roster Watch')}. Announced signings can be waiting for a debut. “Check status” separates conflicting or stale public listings. The archive includes former fighters.</p><p>Roster Watch logs public additions and removals. An athlete can leave a listing for several reasons. Wikipedia contributors provide normalized roster facts under the ${link('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0 license')}. We only label a termination or retirement where a separate report supports it. Dates refer to observations unless specified. UFC ranks and FightMatrix world ranks cover different pools. This is a reconstruction from public sources, not a private contract registry.</p></details>`
 if(currentTab==='Roster moves')return title+header+`<div class="panel"><div class="filters"><input type="search" id="rs" aria-label="Find a fighter" value="${esc(rosterCfg.search)}" placeholder="Find a fighter" oninput="rosterCfg.search=this.value;shown=rosterPageSize;drawRoster()"><select aria-label="Type of move" onchange="rosterCfg.scope=this.value;shown=rosterPageSize;drawRoster()">${opts([['','All moves'],'Added','Removed','Reported departures'],rosterCfg.scope)}</select><select aria-label="Year" onchange="rosterCfg.div=this.value;shown=rosterPageSize;drawRoster()">${opts([['','All years'],...new Set(movement.map(x=>x.date.slice(0,4)))],rosterCfg.div)}</select></div><div id="roster"></div>${info}</div>`
 const divs=[...new Set(roster.filter(z=>z.current).map(divname))].sort()
 return title+header+`<section class="rf-directory">${RosterDisplay.controls(divs)}<div id="roster"></div>${info}</section>`
}
function drawRoster(){
 const c=rosterCfg,events=all().map(f=>f.id)
 if(currentTab==='Roster moves'){
  let m=movement.filter(t=>norm(t.name).includes(norm(c.search))&&(!c.scope||c.scope===t.kind||c.scope==='Reported departures'&&t.kind==='Removed'&&t.reason)&&(!c.div||t.date.startsWith(c.div)))
  el('roster').innerHTML=note(num(m.length)+' changes · Observed removals are not proof of releases. See report links for the underlying reason.')+RosterDisplay.results(m,['Observed','Fighter','Listing','Reported reason','Report date','Source'],t=>[when(t.date),resolve(t.name)?person(resolve(t.name)):esc(t.name),`<span class="${t.kind==='Added'?'green':'red'}">${esc(t.kind)}</span>`,t.ambiguous?'Same-day reversal':link(t.report, t.reason||'Unconfirmed'),when(t.reportDate),link(t.url,t.source)]);return
 }
 const matches=filterRoster(c.search)
 const list=matches.filter(z=>({['Current roster']:isListed(z),Suspended:z.current?.status==='Suspended',['Check status']:z.current?.conflict,Archive:true}[currentTab])&&(!c.div||divname(z)===c.div||z.current?.ranks?.some(r=>r.div===c.div))&&(!c.style||z.style===c.style)&&(!c.scope||({up:!!z.upcoming,champ:z.current?.rank===0,rank:z.current?.rank!=null,signed:z.current?.status==='Signed',debut:!z.bouts.length,thin:z.s.n<3,sample:z.s.n>=5}[c.scope])))
 const value=z=>({champion:ufcRank(z,c.div)?.rank??100,booking:z.upcoming?events.indexOf(z.upcoming)-events.length-1:(z.fm?.rank||1000),elo:z.s.n?-z.elo:0,rank:z.fm?.rank||9999,count:-z.bouts.length,sl:-(z.s.sl||0),td:-(z.s.td||0)})[c.sort]
 list.sort((a,b)=>c.sort==='az'?a.name.localeCompare(b.name):value(a)-value(b)||b.bouts.length-a.bouts.length)
 // A former athlete can be found from the default roster without appearing
 // in the active count, current filters or a live booking.
 const archived=currentTab==='Current roster'&&norm(c.search).length>=3&&!c.scope&&!c.style&&!c.div
   ?matches.filter(z=>!isListed(z)&&z.bouts.length).sort((a,b)=>b.bouts.length-a.bouts.length):[]
 const suggested=archived.length?'<section class="rf-related" aria-label="Matching archive entries"><h3>From the archive</h3><div>'+
   archived.slice(0,5).map(z=>person(z)).join('')+'</div>'+
   (archived.length>5?btn('Search all archive entries','searchArchive()','text'):'')+'</section>':''
 ViewPosition.paint(el('roster'),suggested+(!list.length&&suggested?'':RosterDisplay.view(list,['Fighter','Matchup','Status','Division','UFC','FM','Pro record','UFC record','Style','Elo','Last 5'],z=>[person(z,c.div),pinControl(z),esc(z.current?.status||'Archive'),esc(divname(z)),rankName(z,c.div),z.fm?.rank?'#'+z.fm.rank:'—',esc(recordOf(z)),z.bouts.length?rec(z.s):'—',z.style,z.bouts.length?Math.round(z.elo):'—',`<div class="form">${form(z.bouts)}</div>`]))+
 `<div id="rfPins" class="pinbar rf-pinbar" role="group" aria-label="Pinned fighters" hidden>
  <b role="status"></b><button class="btn primary" type="button" onclick="pinnedMatch()">${icon('sim')}<span></span></button>${btn('Clear','updatePins([])','text')}
 </div>`)
 if(pinned.length)syncPinBar()
}
function searchArchive(){
 const query=rosterCfg.search
 currentTab='Archive';shown=rosterPageSize
 rosterCfg={search:query,div:'',style:'',scope:'',sort:'count'}
 render()
}
let pinned=[]
function pinContents(selected,card){
 return icon(selected?'save':card?'pin':'plus',card?17:18)+'<span>'+(selected?'Pinned':'Pin')+'</span>'
}
function pinControl(z,card=false){
 const selected=pinned.includes(z.i)
 return `<button type="button" class="${card?'rf-pin':'btn tiny rf-table-pin'}" data-rf-pin="${z.i}" aria-controls="rfPins" aria-pressed="${selected}" aria-label="${selected?'Unpin':'Pin'} ${esc(z.name)}" onclick="pinFighter(${z.i})">${pinContents(selected,card)}</button>`
}
function syncPinBar(){
 const bar=el('rfPins')
 bar.hidden=!pinned.length
 bar.querySelector('b').textContent=pinned.map(i=>roster[i].name).join(' vs ')
 bar.querySelector('.primary span').textContent=pinned.length===2?'Simulate both formats':'Choose opponent'
}
function updatePins(next){
 // Keep the existing rows, paging cursor and horizontal table position intact.
 const root=el('roster'),previous=pinned,fromBar=el('rfPins').contains(document.activeElement)
 let lastButton
 pinned=next
 for(const i of new Set([...previous,...pinned])){
  const button=root.querySelector(`[data-rf-pin="${i}"]`),selected=pinned.includes(i)
  if(!button||previous.includes(i)===selected)continue
  const card=button.closest('.rf-card')
  card?.classList.toggle('rf-pinned',selected)
  button.setAttribute('aria-pressed',String(selected))
  button.setAttribute('aria-label',(selected?'Unpin ':'Pin ')+roster[i].name)
  button.innerHTML=pinContents(selected,!!card)
  lastButton=button
 }
 if(fromBar&&!pinned.length)(lastButton||root.querySelector('.rf-toggle [aria-pressed=true]'))?.focus({preventScroll:true})
 syncPinBar()
}
function pinFighter(i){
 updatePins(pinned.includes(i)?pinned.filter(v=>v!==i):[...pinned.slice(-1),i])
}
function pinnedMatch(){
 if(pinned.length===1)return setOpponent(pinned[0])
 if(pinned.length!==2)return
 simPair=pinned.slice();simF=null;go('sim')
}
async function refreshRoster(){
 const b=active==='roster'?$('.pageTitle button'):null;if(b){b.disabled=true;b.textContent='Checking…'}
 const got=[]
 for(let key of ['moves','roster']){
 try{await api('refresh/'+key,{});let next=await api(key);if(key==='roster')directory=next;else movement=next;got.push(key)}catch{}
 }
 if(got.includes('moves')&&!got.includes('roster'))try{directory=await api('roster')}catch{}
 mapData()
 if(active==='roster')render()
 notify(got.length===2?'Roster and movement log checked.':got.length?'One source unavailable. Kept its last snapshot.':'Update unavailable. Kept the saved roster.')
}

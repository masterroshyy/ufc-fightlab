const Sports=(()=>{
 const M=LeagueModel
 const leagues=new Map(sportLeagues.map(c=>[c.id,c]))
 const sections=[
  ['card','UFC / MMA','M8 2h8l6 6v8l-6 6H8l-6-6V8zM8 12h8m-4-4v8'],
  ['nfl','NFL','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 13l8 8M13 3l8 8M9 15l6-6m-5 2 3 3'],
  ['nba','NBA','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2v20M5 5q9 7 0 14M19 5q-9 7 0 14'],
  ['mlb','MLB','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM5 5q9 7 0 14M19 5q-9 7 0 14M6 10l4-1m4 6 4-1M6 14l4 1m4-6 4 1'],
  ['nhl','NHL','M3 9a9 4.5 0 1 0 18 0A9 4.5 0 1 0 3 9M3 9v6a9 4.5 0 1 0 18 0V9m-5 4v5m-4-4v5'],
  ['epl','Soccer','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 7l5 4-2 6H9l-2-6zM12 2v5m5 4 4-2M7 11 3 9m6 8-3 3m9-3 3 3'],
  ['atp','Tennis','M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM3 15C12 15 15 10 15 3M9 21c0-7 5-12 12-12'],
  ['cfb','College','M2 9l10-5 10 5-10 5zM6 11v6q6 4 12 0v-6M22 9v8'],
  ['wnba','WNBA','M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM3 8l18 8M16 3 8 21M8 3q7 10-6 12M16 21q-7-10 6-12'],
  ['pga','Golf','M9 18V2l10 4-10 4M5 15c-7 3 1 7 8 6s11-5 3-6'],
  ['f1','Racing','M5 22V3m0 1c6-5 9 5 16 0v10C14 18 11 8 5 13m5-10v9m6-7v10M5 8c6-5 9 5 16 0'],
  ['boxing','Boxing','M6 17C0 10 4 3 8 3h7c4 0 6 5 4 11l-2 3H6zm0 0v4h11v-4M4 8c5-2 8 1 7 5'],
  ['ipl','Cricket','M2 16 15 3l6 6L8 22zM18 6l4-4M18 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
  ['rugby','Rugby','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 20 20 3M4 12l8 8M12 4l8 8'],
  ['cfl','CFL','M3 21C0 9 10 1 21 3c2 12-8 20-18 18ZM3 13l8 8M13 3l8 8M9 15l6-6m-5 2 3 3']
 ]
 const groups={cfb:['cfb','cbb','wcbb','collegebase','lacrosse'],epl:sportLeagues.filter(c=>c.kind==='soccer').map(c=>c.id),atp:['atp','wta'],f1:['f1','nascar','indycar'],pga:['pga','lpga','eur','liv'],ipl:['ipl','bbl']}
 const tabs={board:['card','Scoreboard','Games'],sim:['sim','Simulator','Simulator'],players:['users','Athletes','Players'],teams:['stats','Standings','Ranks'],odds:['odds','Odds tracker','Odds'],bets:['bets','My bets','My bets'],news:['news','News','News'],report:['audit','Model report','Report']}
 const e=esc
 const sid=s=>String(s??'').replace(/[^a-zA-Z0-9_.:-]/g,'')
 const get=(key,d)=>{try{return JSON.parse(localStorage.getItem('fl2-'+key))??d}catch{return d}}
 const save=(key,v)=>{try{localStorage.setItem('fl2-'+key,JSON.stringify(v));return true}catch{return false}}
 const badge=(t,cl='')=>`<span class="sp-tag ${cl}">${e(t)}</span>`
 const bar=(label,value,cls='')=>`<div class="sp-stat ${cls}"><small>${e(label)}</small><strong>${value}</strong></div>`
 const kpi=items=>`<div class="sp-kpis">${items.join('')}</div>`
 const action=(label,js,cl='',ic='')=>btn(label,'Sports.'+js,cl,ic)
 const switcher=(rows,key,fn)=>`<div class="sp-switch">${rows.map(([v,label])=>`<button class="${v===key?'on':''}" onclick="Sports.${fn}('${v}')">${e(label)}</button>`).join('')}</div>`
 const smalldate=g=>g.dateOnly?when(g.start,'date'):when(g.start,'stamp')+' ET'
 const textDate=x=>Date.parse(x)?when(x,'stamp')+' ET':'Date pending'
 const label=s=>e(s.abbr||s.name)
 const teamColor=(x,alt)=>/^[0-9a-f]{6}$/i.test(x?.color?.replace('#',''))?'#'+x.color.replace('#',''):alt
 const portrait=(x,cl='')=>{
  const url=x?.photo||x?.logo||''
  const name=x?.name||x?.abbr||'–'
  return `<span aria-hidden="true" class="sp-avatar ${cl} ${x?.photo?'sp-face':''}" style="--acc:${teamColor(x,'#587aa0')}"><b>${e(x?.abbr||name.split(' ').slice(0,2).map(x=>x[0]).join(''))}</b>${/^https:\/\//.test(url)?`<img loading="lazy" src="${e(url)}" alt="" onload="this.classList.add('ds-ready');this.previousElementSibling.hidden=true" onerror="this.remove()" referrerpolicy="no-referrer">`:''}</span>`
 }
 const empty=(h,p,cta='')=>`<div class="sp-empty">${icon('info',22)}<h3>${e(h)}</h3>${sub(e(p))}${cta}</div>`
 const loading=(name='games')=>`<div class="loading sp-loading"><span></span>Loading ${e(name)}…</div>`
 const group=id=>Object.keys(groups).find(k=>groups[k].includes(id))||id
 const solo=()=>M.individual(c.kind)
 const field=()=>['golf','racing'].includes(c.kind)
 const home=()=>!solo()
 const current=()=>active==='sport'
 const sides=g=>[g.a,g.b]
 const future=g=>g?.state==='pre'&&Date.parse(g.start)>Date.now()
 const inUse=q=>q?.book==='DraftKings'
 const priced=g=>inUse(g.odds)&&['a','b','over','under','spreadA','spreadB','draw'].some(k=>dec(g.odds[k]))
 const priceAge=q=>Math.floor((Date.now()-Date.parse(q?.asof))/60000)
 const currentQuote=g=>future(g)&&priced(g)&&priceAge(g.odds)>=0&&priceAge(g.odds)<3&&data.origin!=='saved'&&!firstError&&!g.saved
 const activeScore=x=>e(x.scoreText||(x.score??'–'))
 const isResult=g=>g.state==='post'||g.state==='in'
 const scoreOrPrice=(g,j)=>isResult(g)?activeScore(sides(g)[j]):future(g)&&priced(g)?am(g.odds[j?'b':'a']):'—'
 const winner=(g,j)=>g.state==='post'&&(sides(g)[j].winner??(sides(g)[j].score>sides(g)[1-j].score))
 const etDate=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(x)
 const dateShift=(date,n)=>etDate(new Date(Date.parse((date||etDate(Date.now()))+'T16:00Z')+86400000*n))
 const me=()=>state?.games?.find(g=>String(g.id)===selected)
 const getId=x=>String(x?.id||'')
 let c=null,tab='board',day='',data=null,state=null,selected='',category='all',detail='overview',directory=null,articles=null,props=null,teamData=new Map(),extra=new Map()
 let uid=0,requestId=0,fetching=false,firstError=false,loadedDir=false,loadedNews=false,loadingProps=false,timer,searchTimer,matchSearch='',articleSearch='',boardSearch='',sortBy='rank',standingsGroup='all',compare=[],focusTeam='',pickedEvent='',marketMode='lines',sideModal=0,reportData=null
 let sim={one:'',two:'',neutral:false,window:12,bestOf:3,adjust:0,runs:10000,seed:1},newsMode='latest'
 let favorites=get('favorites',[])
 const path=(section,code='')=>'sports/'+c.id+'/'+section+(code?'/'+encodeURIComponent(code):'')
 function leagueBar(){
  const target=el('sportBar')
  if(!target)return
  const pick=current()?group(c.id):'card'
  target.innerHTML=`<div class="wrap sp-track"><div id="sp-scroll" aria-label="Sports">${sections.map(([id,name,draw])=>`<button data-pick="${id}" ${pick===id?'aria-current="true"':''} onclick="Sports.open('${id}')"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${draw}"/></svg>${name}</button>`).join('')}</div><button class="sp-all" onclick="Sports.allSports()" aria-label="All sports and leagues">${icon('dots',18)}<span>All sports</span></button></div>`
  const chosen=target.querySelector?.('[aria-current]')
  if(chosen){const sc=chosen.parentNode;sc.scrollLeft=chosen.offsetLeft+chosen.offsetWidth<=sc.clientWidth-15?0:Math.max(0,chosen.offsetLeft-sc.clientWidth*.5+chosen.offsetWidth/2)}
 }
 function allSports(){
  popup('All sports',`<div class="sp-allgrid">${sections.map(([id,title,draw])=>`<div><h3><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="${draw}"/></svg>${title}</h3>${(groups[id]||[id]).map(k=>action(k==='card'?'UFC FightLab':leagues.get(k).label,`open('${k}')`,current()&&c.id===k?'primary':'')).join('')}</div>`).join('')}</div>`,true)
 }
 function open(id,t='board',game='',push=true){
  if(id==='card'){
   leave()
   if(roster)go('card')
   else{location.hash='card';location.reload()}
   return
  }
  if(!leagues.has(id))return
  modal.close()
  const change=!current()||c?.id!==id
  active='sport'
  if(change){
   uid++;c=leagues.get(id);data=state=directory=articles=props=reportData=null;teamData=new Map();extra=new Map()
   loadedDir=loadedNews=loadingProps=fetching=firstError=false;day=selected=pickedEvent=matchSearch=articleSearch=boardSearch=focusTeam='';category=standingsGroup='all';detail='overview';marketMode='lines';newsMode='latest';sortBy='rank';oddsQuery=propType=propNeedle='';compare=[];sim={...sim,one:'',two:'',seed:1,adjust:0,neutral:false,window:12}
   if(typeof ProfitDesk!=='undefined')ProfitDesk.mount(false)
   if(typeof DKCards!=='undefined')DKCards.mount(false)
  }
  tab=Object.hasOwn(tabs,t)?t:'board'
  if(game)selected=String(game)
  if(push)storeRoute()
  main.setAttribute('data-page','sports');main.setAttribute('data-league',c.id);document.body.classList.add('sp-mode')
  document.title=c.label+' • FightLab'
  leagueBar();navigation()
  if(change)update(false,true)
  else renderPage()
  ensureTab()
  clearInterval(timer)
  timer=setInterval(poll,90000)
  window.scrollTo(0,0)
 }
 function poll(){
  if(!current()||document.hidden||modal.open||fetching)return
  const optimizer=tab==='bets'&&betsMode==='optimizer'
  if(!optimizer&&['INPUT','SELECT'].includes(document.activeElement?.tagName))return
  if(tab==='odds'&&marketMode==='props')loadProps(true)
  if(tab==='sim'&&wxFrame&&weatherCache.get(wxFrame.key)?.until<=Date.now())renderPage()
  if(optimizer||['board','odds'].includes(tab)&&(!day||day>=etDate(Date.now())))update()
 }
 if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current()){renderPage();poll()}})
 function leave(){
  uid++;clearInterval(timer);clearTimeout(searchTimer);sideModal++
  document.body?.classList?.remove('sp-mode')
  if(typeof document!=='undefined')document.title='FightLab • Sports dashboard'
 }
 function storeRoute(){
  const hash='#sport/'+c.id+'/'+tab+(selected&&tab==='board'&&!day?'/'+sid(selected):'')
  if(location.hash!==hash)window.history.pushState(null,'',hash)
 }
 function route(key){
  const match=/^sport\/([-a-z0-9]+)(?:\/([a-z]+))?(?:\/([\w.:-]+))?$/.exec(key)
  if(match&&leagues.has(match[1])){open(match[1],match[2],match[3],false);return true}
  if(current())leave()
  return false
 }
 function navigation(){
  const order=['board','sim','players','teams','odds','bets','news','report']
  el('nav').innerHTML=order.map(k=>{
   const [ic,name,small]=tabs[k]
   const title=k==='teams'&&solo()?'Rankings':k==='board'&&field()?'Events':name
   return `<button class="sp-nav-${k} ${k===tab?'active':''}" ${k===tab?'aria-current="page"':''} onclick="Sports.open('${c.id}','${k}')">${icon(ic)}<span>${title}</span><span class="abbrev">${k==='board'&&field()?'Events':small}</span></button>`
  }).join('')+`<button class="sp-nav-more ${['teams','report','news'].includes(tab)?'active':''}" onclick="Sports.more()">${icon('dots')}More</button>`
  el('tools').innerHTML=`<button class="sbtn" aria-label="Search athletes" onclick="Sports.search() ">${icon('search',21)}</button><button class="sbtn" aria-label="Sources and coverage" onclick="Sports.sources()">${icon('data',20)}</button><button class="sbtn" aria-label="Lock dashboard" onclick="lockDashboard()">${icon('lock',19)}</button>`
 }
 function more(){
  popup(c.label,`<div class="extraNav">${['teams','news','report'].map(k=>`<button onclick="Sports.open('${c.id}','${k}')">${icon(tabs[k][0])}${k==='teams'&&solo()?'Rankings':tabs[k][1]}${icon('down')}</button>`).join('')}</div>`)
 }
 function ensureTab(){
  if(['players','teams','sim'].includes(tab)&&!solo())loadDirectory()
  if(tab==='news')loadNews()
  if(tab==='odds'&&marketMode==='props'){loadDirectory();loadProps()}
 }
 function setData(d){
  data=d
  const games=[...new Map([...(d.games||[])].filter(g=>g.a&&g.b).map(g=>[String(g.id),g])).values()]
  const history=[...(d.history||[]),...games.filter(g=>g.state==='post')]
  const model=M.build(c,history)
  const allGames=day?games:[...new Map([...games,...model.history.slice(-150)].map(x=>[getId(x),x])).values()]
  const priority=g=>g.state==='in'?0:future(g)?1:g.state==='post'?3:2
  allGames.sort((a,b)=>priority(a)-priority(b)||(priority(a)===3?-1:1)*(Date.parse(a.start)-Date.parse(b.start)))
  const events=[...(d.events||[])].sort((a,b)=>priority(a)-priority(b)||(priority(a)===3?-1:1)*(Date.parse(a.start)-Date.parse(b.start)))
  state={games:allGames,events,model,fieldPlayers:field()?M.fieldForm(events,d.players||[]):[]}
  reportData=null
  if(!me())selected=getId(allGames.find(g=>favoriteGame(g)&&future(g))||allGames.find(g=>future(g)&&priced(g))||allGames.find(g=>g.state==='in'||future(g))||allGames.find(g=>g.state==='post')||allGames[0])
  if(!events.some(x=>getId(x)===pickedEvent))pickedEvent=getId(events.find(x=>x.state==='in')||events.find(x=>x.state==='pre'&&x.field?.length)||events.find(x=>x.field?.length)||events[0])
 }
 async function update(force=false,first=false){
  const seq=++requestId,job=uid
  fetching=true;firstError=false
  const apply=d=>{
   if(job!==uid||seq!==requestId||!current())return
   const old=me()
   if(old&&(old.state!=='post'||extra.get('game'+old.id)===false))extra.delete('game'+old.id)
   setData(d);renderPage()
  }
  const url=path('board')+'?day='+day.replaceAll('-','')
  if(first||!data)renderPage()
  if(first&&!day)api(url+'&cached=1').then(d=>{if(!data&&fetching)apply(d)}).catch(()=>{})
  try{
   const d=await api(url+(force?'&sync=1':''))
   if(seq!==requestId||job!==uid)return
   fetching=false;apply(d)
   if(force)notify(d.origin==='saved'?'Feed unavailable · showing saved data':'Scoreboard checked')
  }catch{
   if(seq!==requestId||job!==uid)return
   fetching=false;firstError=true
   if(current())renderPage()
  }
 }
 function refreshAll(){
  if(tab==='news'){loadedNews=false;loadNews(true)}
  if(['teams','players'].includes(tab)&&!solo()){loadedDir=false;teamData.clear();loadDirectory(true)}
  if(tab==='odds'&&marketMode==='props')loadProps(true)
  extra.clear();if(me()&&future(me()))wxForecast(me(),true);update(true);renderPage()
 }
 function changeDate(v){
  if(v&&!/^20\d\d-\d\d-\d\d$/.test(v))return
  day=v;data=state=null;category='all';detail='overview';selected=boardSearch='';sim.one=sim.two=''
  update(true)
 }
 function title(){
  const options=groups[group(c.id)]
  const headerLabel=tab==='teams'&&solo()?'Rankings':tab==='board'&&field()?'Events':tabs[tab][1]
  const chooser=options?`<select class="sp-league" aria-label="League" onchange="Sports.open(this.value,'${tab}')">${opts(options.map(id=>[id,leagues.get(id).label]),c.id)}</select>`:`<span class="sp-leagueword">${e(c.label)}</span>`
  const stamp=tab==='news'?articles:tab==='odds'&&marketMode==='props'?props:tab==='teams'&&!solo()?directory:data
  return `<div class="sp-title"><div>${chooser}<h1>${headerLabel}</h1></div><div class="sp-sync"><small>${fetching?'Checking sources…':firstError||stamp?.origin==='saved'||stamp?.stale?'Saved snapshot':stamp?.checked?'Checked':'League feed'}<b>${stamp?.checked?textDate(stamp.checked):''}</b></small>${action('Refresh','refreshAll()','subtle','sync')}</div></div>`
 }
 function renderPage(){
  if(!current())return
  const scroll=el('sp-list')?.scrollTop||0,across=el('sp-list')?.scrollLeft||0,old=el('sp-teams')?.scrollTop||0
  const focused=document.activeElement
  const input=main.contains(focused)&&focused.tagName==='INPUT'&&focused.id?{id:focused.id,at:focused.selectionStart}:null
  const body=data||['news','bets'].includes(tab)||(['players','teams'].includes(tab)&&!solo())?({board:boardPage,sim:simPage,players:playersPage,teams:standings,odds:oddsPage,bets:betsPage,news:newsPage,report:reportPage})[tab]():firstError?empty('Feed unavailable','Try the latest slate or reconnect.',action('Latest slate',"changeDate('')",'primary')):loading(c.label)
  main.innerHTML=title()+`<div class="sp">${body}</div>`
  Studio.restore(main,tab==='board'?c.id+':'+selected:'')
  if(el('sp-list')){
   const list=el('sp-list')
   list.scrollTop=scroll;list.scrollLeft=across
   const target=list.querySelector?.('.sp-selected')
   if(target&&!scroll&&!across){
    const rect=target.getBoundingClientRect(),area=list.getBoundingClientRect()
    if(rect.bottom>area.bottom)list.scrollTop=rect.top-area.top
    if(rect.right>area.right)list.scrollLeft=rect.left-area.left
   }
  }
  if(el('sp-teams'))el('sp-teams').scrollTop=old
  if(input&&el(input.id)){el(input.id).focus({preventScroll:true});if(input.at!=null)el(input.id).setSelectionRange(input.at,input.at)}
 }
 function sources(){
  popup('Coverage · '+e(c.label),`<div class="sp">${kv('Latest board',textDate(data?.checked))}${kv('Completed results',state?.model.history.length||0)}${kv('Athletes in this index',athletes().length)}${kv('DraftKings games',state?.games.filter(g=>future(g)&&priced(g)).length||0)}
   <p>Schedules, results, roster details and news come from ESPN where available. CFL.ca, school athletics departments and individual competition sources supply additional coverage. The roster index is a dated snapshot. Open a team or search for an athlete to check for updates. Some schools and leagues publish only partial rosters. Dates use Eastern time.</p>
   <p>Game-hour forecasts come from Open-Meteo or the National Weather Service. Selected outdoor forecasts scale both teams’ scoring using illustrative, uncalibrated assumptions. Fixed roofs and unconfirmed exposure receive no automatic adjustment. Rest and reported absences are context only.</p><p>Lines come from DraftKings via ESPN. Selected player props come from DraftKings via BettingPros. The board checks again every 90 seconds while visible. The tracker keeps price changes observed here and published openers. A saved price can differ from the sportsbook.</p>
   ${action('Model report',`open('${c.id}','report')`,'primary')} ${link('https://sportsbook.draftkings.com/help/general-betting-rules/market-rules','Market rules')}</div>`)
 }
 function favoriteGame(g){return sides(g).some(x=>favorites.includes(c.id+':'+getId(x)))}
 function datePick(){
  return `<div class="sp-date">${action('Latest',"changeDate('')",day?'':'sp-on')}<button aria-label="Previous day" onclick="Sports.changeDate('${dateShift(day,-1)}')">‹</button><input type="date" aria-label="Select game date" value="${day||etDate(Date.now())}" onchange="Sports.changeDate(this.value)"><button aria-label="Next day" onclick="Sports.changeDate('${dateShift(day,1)}')">›</button></div>`
 }
 function filtered(){
  return state.games.filter(g=>(category==='all'||category==='dk'&&priced(g)&&future(g)||category==='stars'&&favoriteGame(g)||(category==='pre'?future(g):g.state===category))&&norm([g.a.name,g.b.name,g.name,g.a.abbr,g.b.abbr].join(' ')).includes(norm(boardSearch)))
 }
 function gameRows(){
  const rows=filtered()
  return rows.map(g=>`<div class="fh-game"><button class="sp-game ${getId(g)===selected?'sp-selected':''}" onclick="Sports.pick('${sid(g.id)}')"><span class="sp-info"><small class="${g.state==='in'?'green':''}">${e(g.state==='pre'?smalldate(g):(g.status||'Final')+' · '+when(g.start))}</small>${favoriteGame(g)?'★ ':''}${future(g)&&priced(g)?'<small>DK</small>':''}</span>${sides(g).map((x,j)=>`<span class="sp-game-team">${portrait(x)}<span>${e(x.name)}</span><b class="${winner(g,j)?'green':''}">${scoreOrPrice(g,j)}</b></span>`).join('')}</button></div>`).join('')||empty('No matches','Try a different date or filter.',action('Reset',"changeDate('')"))
 }
 function boardPage(){
  if(field())return fieldPage()
  const rows=filtered()
  if(!rows.some(g=>getId(g)===selected))selected=getId(rows[0])
  const g=me()
  return (c.kind==='tennis'?calendarList():'')+`<div class="sp-layout"><aside class="sp-box sp-aside"><div class="sp-asidehead">
   ${datePick().replace('</div>',`<button class="sp-searchicon" aria-label="Search matchups" onclick="Sports.findToggle()">${icon('search',17)}</button></div>`)}
   <div class="sp-input ${boardSearch?'sp-expanded':''}">${icon('search',17)}<input id="sp-findgame" type="search" value="${e(boardSearch)}" placeholder="Find a matchup" oninput="Sports.findGame(this.value)"></div>
   ${switcher([['all','All'],['in','Live'],['pre','Next'],['post','Final'],['dk','DK'],['stars','★']],category,'filter')}</div>
   <div id="sp-list">${gameRows()}</div></aside>
   <div class="sp-stage" id="sp-stage">${g?matchPage(g):empty(day?'No games on this date':'No listed games','Check the season results, roster or upcoming events.',action('Latest slate',"changeDate('')",'primary')+' '+action('Athletes',`open('${c.id}','players')`))}</div></div>`
 }
 function filter(v){category=v;detail='overview';renderPage();if(el('sp-list'))el('sp-list').scrollLeft=el('sp-list').scrollTop=0}
 function findToggle(){
  const node=el('sp-findgame')
  if(node.parentElement.classList.toggle('sp-expanded'))node.focus()
  else if(boardSearch)findGame('')
 }
 function findGame(s){boardSearch=s;filter(category)}
 function pick(id){
  tab='board';category='all';selected=id;detail='overview';boardSearch='';modal.close();navigation();renderPage();storeRoute()
  if(window.innerWidth<930)el('sp-stage')?.scrollIntoView({behavior:'smooth',block:'start'})
 }
 function formChips(f){
  return `<span class="sp-form">${f.slice(0,5).reverse().map(r=>`<i class="${r.win===1?'w':r.win===0?'l':'d'}" title="${e(when(r.date)+' · '+r.opp.name+' '+(r.scoreText||r.for+'–'+r.against))}">${r.win===1?'W':r.win===0?'L':'D'}</i>`).join('')}</span>`
 }
 function teamAction(x){return solo()?`player('${sid(x.id)}')`:`team('${sid(x.id)}')`}
 function stage(g,model,simulated=false){
  const play=isResult(g)&&!simulated
  return `<div class="sp-hero" style="--left:${teamColor(g.a,'#1e70a5')};--right:${teamColor(g.b,'#7e4eba')}">
    ${venueArt(c.kind)}<div class="sp-hero-date">${badge(simulated?'Simulation':play?g.status||'Final':g.dateOnly?'Time pending':when(g.start,'full'),g.state==='in'?'sp-lime':'')} ${e(simulated?(solo()?'Head to head':g.neutral?'Neutral site':'First team at home'):solo()?[g.dateOnly&&when(g.start),g.name,g.venue].filter(Boolean).join(' · '):g.venue||g.name||c.label)}</div>
    <div class="sp-match">${[g.a,null,g.b].map((x,j)=>x?`<button class="sp-club" onclick="Sports.${teamAction(x)}">${portrait(x,'sp-crest')}<strong>${e(x.name)}</strong><small>${e([x.rank?'#'+x.rank:'',typeof x.record==='string'?x.record:'',home()&&!g.neutral?(j?'Away':'Home'):''].filter(Boolean).join(' · '))}</small>${formChips((model?.[j?'b':'a']||M.stat(state.model,x)).form)}</button>`:`<div class="sp-mid">${play?`<strong>${activeScore(g.a)} <i>–</i> ${activeScore(g.b)}</strong><small>${e(when(g.start))}</small>`:`<em>VS</em>${simulated||g.dateOnly?'':`<small>${e(when(g.start,'time'))} ET</small>`}`}</div>`).join('')}</div>
   ${model?(Studio.teamProb(g,model,simulated)||modelStrip(g,model)):play?'':sub(!simulated&&!future(g)?'Waiting for updated event status.':'Insufficient history for an independent forecast.')}</div>`
 }
 function modelStrip(g,m){
  const p=m.probs
  return `<div class="sp-probs"><div class="sp-info"><strong>${pct(p[0])}</strong><span>${m.draws?'Draw '+pct(p[2])+' · ':''}${num(m.runs)} simulations</span><strong>${pct(p[1])}</strong></div><div class="sp-split"><i style="width:${p[0]*100}%"></i>${m.draws?`<i style="width:${p[2]*100}%"></i>`:''}<i style="width:${p[1]*100}%"></i></div></div>`
 }
 function matchPage(g){
  const {m:forecast,widget}=future(g)?wxProjection(g):{m:null,widget:''}
  return stage(g,forecast)+widget+`${c.kind==='tennis'&&g.a.sets?.length&&g.b.sets?.length?panel('Set scores',table(['Player',...g.a.sets.map((_,i)=>'Set '+(i+1))],sides(g).map(x=>[e(x.name),...x.sets.map(e)]))):''}<div class="sp-sub">${switcher([['overview','Overview'],['form','Head to head'],...home()?[['box','Game data']]:[],['prices','Lines']],detail,'focusView')}${action('Simulate',`simulateGame('${sid(g.id)}')`,'primary','sim')}</div>`+
   (detail==='form'?matchHistory(g):detail==='box'?boxView(g):detail==='prices'?linePanel(g):
   (future(g)&&priced(g)?quickMarkets(g):'')+(forecast?modelDetails(g,forecast)+teamTrend(g):matchHistory(g))+(isResult(g)&&home()?boxView(g):''))+
   `<div class="sp-credit">${g.link?link(g.link,'Event source'):''} ${data.origin==='saved'||g.saved?'Saved schedule · ':''}${textDate(data.checked)}</div>`
 }
 function focusView(v){detail=v;renderPage()}
 /* WEATHER */
 /* DETAILS */
 /* WAGER */
 return {open,leave,route,current,leagueBar,renderPage,allSports,more,search,sources,refreshAll,filter,pick,changeDate,findGame,findToggle,focusView,
  ...detailActions,...wagerActions,...weatherActions}
})()

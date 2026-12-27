// One profile workspace. URL routes preserve direct links to the sports boards.
const Arena=(()=>{
 const pages={home:['Home','dots'],live:['Multiview','card'],ringside:['Ringside','oct'],models:['Models','audit'],evidence:['Evidence','odds'],risk:['Risk','bets'],analyst:['Analyst','search'],club:['League','crown'],alerts:['Alerts','clock'],briefing:['Daily briefing','news'],changes:['Since your last visit','clock'],challenge:['Beat the Model','crown'],report:['Prediction report card','audit']}
 const labels={live:'Happening now',news:'Daily briefing',schedule:'Up next',changes:'Since your last visit',model:'Model watch',portfolio:'My exposure',favorites:'Favorites',record:'Performance'}
 const topics={odds:'DraftKings line moves',model:'Forecast changes',opponent:'Opponent changes',weight:'Weight misses',injury:'Reported injuries',cancel:'Cancellations',favorite:'Favorite competing',upcoming:'Starting soon',final:'Final results',ticket:'Ticket updates',health:'Feed interruptions',target:'Price targets',schedule:'Start time changes',score:'Score updates'}
 const read=(k,def)=>{try{return JSON.parse(accountStorage.getItem('arena-'+k)||'null')??def}catch{return def}}
 const store=(k,v)=>{try{accountStorage.setItem('arena-'+k,JSON.stringify(v))}catch{}}
 const leagues=()=>[['ufc','UFC'],...sportLeagues.map(c=>[c.id,c.label])]
 const sportTitle=id=>leagues().find(r=>r[0]===id)?.[1]||id
 const btnA=(s,js,c='subtle',ic='')=>btn(s,'Arena.'+js,c,ic)
 const dateET=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
 const hourET=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'})
 const date=t=>dateET.format(t)
 const defaultSport=homeSport==='card'?'ufc':homeSport
 const defaults={layout:Object.keys(labels),large:['live','model'],hidden:[],fighters:[],pins:[],mute:[],sports:[...new Set([defaultSport,'ufc','nfl','nba','nhl','mlb'])],haptic:false,start:false}
 let config={...defaults,...read('prefs',{})},page='home',editor=false,drag='',jobs=0,scheduled=false,hydrated=false,revision=0,chain=Promise.resolve(),lastPoll=0
 let alerts=read('feed',[]),seenAt=read('visited',0),items=[],cache=new Map(),opening=read('snapshot',{}),previous={...opening},busyFeed=false,queryActions=[],lastLog=0
 const blind=()=>typeof Viewing!=='undefined'&&Viewing.blind()
 const hidden=()=>blind()||typeof Ringside!=='undefined'&&Ringside.masked()
 const guarded=k=>typeof Viewing!=='undefined'&&!Viewing.allowed(k)
 const protectedScores=()=>typeof Ringside!=='undefined'&&Ringside.concealed()
 const tab=()=>page
 let pipView=null,pipVersion=0
 const hasPiP=()=>!!pipView&&!pipView.closed
 const fresh=t=>Date.parse(t)<=Date.now()&&Date.now()-Date.parse(t)<180000
 const isWatching=()=>active==='arena'&&['home','live','alerts','briefing','changes'].includes(page)
 function save(patch){
  Object.assign(config,patch);revision++;store('prefs',config)
  chain=chain.catch(()=>{}).then(()=>api('arena/prefs',patch)).catch(()=>notify('Saved on this device. Cloud preferences could not sync.'))
 }
 function books(){
  return [journal,Sports.bankBook()].flatMap((j,k)=>(j?.tickets||[]).map(t=>BankDesk.packed(k,t)))
 }
 function open(k='home'){
  if(!Object.hasOwn(pages,k))return
  if(guarded(k))return Viewing.blocked()
  const hash='arena/'+k
  modal.close()
  if(location.hash!=='#'+hash)window.history.pushState(null,'','#'+hash)
  if(Sports.current())Sports.leave()
  if(!roster){active='card';main.innerHTML=sub('Opening BetLab…');init();return}
  route(hash)
 }
 function route(s){
  const k=/^arena\/([a-z]+)$/.exec(s)?.[1]
  if(!Object.hasOwn(pages,k)||!roster)return false
  if(guarded(k)){subLocation('arena/'+Viewing.target());return route('arena/'+Viewing.target())}
  if(k==='club'||k==='challenge')unfloat()
  if(k==='challenge'&&el('notice'))el('notice').textContent=''
  if(Sports.current())Sports.leave()
  if(page!==k)editor=false
  if(k==='briefing'||k==='changes')Pulse.refresh?.().then(()=>paint()).catch(()=>{})
  page=k;active='arena';modal.close();main.removeAttribute?.('data-league')
  document.body.classList.remove('sp-mode');document.body.classList.add('ar-mode')
  ProfitDesk.mount(false);DKCards.mount(false)
  Sports.leagueBar('card');render(true);window.scrollTo(0,0);return true
 }
 function leave(){
  document.body.classList.remove('ar-mode','ar-tv')
  if(hidden()&&(hasPiP()||el('ar-pop')))unfloat()
  if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{})
  document.title='BetLab • Sports dashboard'
 }
 function more(){if(blind())return Viewing.blocked();popup('Command center','<div class="extraNav">'+Object.entries(pages).map(([k,[s,i]])=>btnA(s,"open('"+k+"')",page===k?'primary':'subtle',i)).join('')+'</div>')}
 function nav(){
  // Fork (BetLab): the group's Best Bets tab leads this bar too, so the
  // slip is one tap from anywhere in Command Center.
  el('nav').innerHTML=`<button onclick="flBestBets()" class="ar-tab-bestbets">${icon('bolt',18)}<span>Best Bets</span></button>`+['home','live','ringside','analyst','club'].map(k=>{
   const [s,i]=pages[k]
   return `<button onclick="Arena.open('${k}')" class="${k===page?'active':''} ar-tab-${k}" ${k===page?'aria-current="page"':''}>${icon(i,18)}<span>${s}</span></button>`
  }).join('')+`<button onclick="Arena.more()" class="${['models','risk','evidence','alerts','briefing','changes','challenge','report'].includes(page)?'active':''}">${icon('dots',18)}<span>More</span></button>`
  el('tools').innerHTML=`<button class="sbtn" aria-label="Search everything" onclick="Arena.search()">${icon('search',20)}</button><button class="sbtn" aria-label="Alerts" onclick="Arena.open('alerts')">${icon('clock',20)}</button>${accountControl()}`
 }
 function render(navigating=false){
  if(active!=='arena'||!roster)return
  if(hidden()&&(hasPiP()||el('ar-pop')))unfloat()
  if(guarded(page))return open(Viewing.target())
  // Passive journal and feed updates must not discard an in-progress call.
  if(!navigating&&page==='challenge'&&el('ar-challenge'))return
  nav()
  main.setAttribute('data-page','arena')
  document.title=pages[page][0]+' • BetLab'
  const extra=page==='home'?btnA(editor?'Finish editing':'Customize','edit()',editor?'primary':'subtle','tune'):page==='live'?Ringside.controls()+btnA('TV mode','tv()','subtle','dots'):page==='alerts'?btnA('Settings','settings()','subtle','tune'):''
  const head=`<div class="ar-heading"><div><div class="eyebrow">${esc(accountName)} &nbsp; / &nbsp; ${esc(when(new Date().toISOString(),'full'))}</div><h1>${({home:'Command center',club:'Prediction league',live:'Multiview',analyst:'Ask FightLab',alerts:'Notifications'})[page]||pages[page][0]}</h1></div><div class="ar-controls">${extra}${btnA('Exit TV mode','tv()','ar-exit')}</div></div>`
  const ribbon='<div class="ar-links">'+Object.entries(pages).filter(([k])=>['models','evidence','risk','alerts'].includes(k)).map(([k,[s,ic]])=>k==='alerts'?'<button class="btn '+(page===k?'primary':'text')+'" onclick="Arena.open(\'alerts\')">'+icon(ic)+esc(s)+'<span id="ar-unread" hidden></span></button>':btnA(s,"open('"+k+"')",page===k?'primary':'text',ic)).join('')+'</div>'
  const renderers={home,briefing:Briefing.view,changes:Briefing.view,challenge:()=>Challenge.view(),report:()=>ReportCard.view(),live:multi,ringside:()=>Ringside.view(),models:()=>Observatory.view()+Intelligence.view(),evidence:()=>Evidence.view(),risk:()=>Evidence.risk(),analyst:()=>Analyst.view(),alerts:inbox,club:()=>Club.view()}
  let content
  try{content=renderers[page]()}catch(e){console.error(e);content=note('This section could not load. Check coverage or retry.')+btnA('Retry','render()')}
  main.innerHTML='<div class="ar-page">'+head+(typeof Viewing!=='undefined'?Viewing.banner():'')+(hidden()?'':Briefing.section(page)?Briefing.links(page):(page==='home'||page==='club'?Briefing.links(page):'')+ribbon)+'<div id="ar-body">'+content+'</div></div>'
  if(isWatching()){if(!scheduled||Date.now()-lastPoll>30000)poll(true);paint()}
  Briefing.badge(alerts)
 }
 function sourceList(){
  const ids=[...new Set([...config.pins.map(x=>x.split(':')[0]),...Pulse.tracked().map(x=>x.league),...Sports.favorites().map(x=>x.split(':')[0]),...config.sports])]
  return ids.filter(id=>leagues().some(x=>x[0]===id)).slice(0,12)
 }
 // Keep field leaderboards and tennis schedules separate from bookable matches.
 function clock(c,f){
  const at=BoutTiming.inspect(board||{},c,f,Date.now()).boutStart
  return {start:at||c.date,boutStart:at,cardTime:c.date,card:c.id}
 }
 const liveFavorite=names=>names.some(name=>name&&config.fighters.includes(resolve(name)?.id))
 function normalize(l,data){
  if(!data)return []
  const stale=data.stale||data.origin==='saved',stamp=data.checked||data.asof
  if(l==='ufc')return (data.cards||[]).flatMap(c=>(c.fights||[]).filter(g=>g.names?.length===2).map(g=>({
   id:l+':'+g.id,league:l,event:String(g.id),...clock(c,g),a:g.names[0],b:g.names[1],favorite:liveFavorite(g.names),
   state:g.state,status:g.state==='post'?g.method||'Final':g.r?'R'+g.r+' · '+(g.clock||''):'Awaiting report',
   score:g.state==='post'&&g.winner!=null?g.names[g.winner]:'',stamp,stale})))
  const tennis=l==='atp'||l==='wta'
  const matches=Array.isArray(data.games)?data.games:[]
  const events=Array.isArray(data.events)?data.events:[]
  const seen=new Set(),favorites=new Set(Sports.favorites())
  const rows=[]
  for(const g of [...matches,...events]){
   if(!g?.id||!Number.isFinite(Date.parse(g.start))||g.cancelled||g.canceled||!g.a?.name&&!g.name)continue
   const tournament=tennis&&!g.a?.name,field=Array.isArray(g.field)?g.field:[]
   const id=l+':'+(tournament?'tour/':'')+g.id
   if(seen.has(id))continue
   seen.add(id)
   const leaders=field.filter(x=>Number(x.rank)===1&&x.name)
   const score=g.a?.score!=null&&g.b?.score!=null?g.a.score+' – '+g.b.score:
    !tournament&&g.state!=='pre'?leaders.map(x=>x.name).join(' / '):''
   rows.push({id,event:String(g.id),league:l,start:g.start,a:g.a?.name||g.name,b:g.b?.name||'',state:g.state,
    status:tournament?'Tournament schedule':g.status||g.detail,score,stamp:g.checked||stamp,stale:!!(stale||g.saved),
    quote:!stale&&Briefing.quote(g),favorite:[g.a,g.b,...field].some(x=>x?.id&&favorites.has(l+':'+x.id)),dateOnly:!!g.dateOnly,tournament})
  }
  return rows
 }
 function list(){
  const matches=sourceList().flatMap(id=>normalize(id,Ringside.buffer('multi-'+id)))
  const merged=new Map(),tracked=Pulse.tracked()
  for(const c of [...board?.cards||[],...board?.remaining||[]])for(const g of c.fights||[]){
   const time=clock(c,g)
   if(!g.a||!g.b||!(Date.parse(time.start)>Date.now())||g.cancelled||g.canceled||c.cancelled||g.state&&g.state!=='pre'||/cancel|scrap|withdraw|in progress|final/i.test(g.status||''))continue
   if(board.remaining?.includes(c)&&!BoutTiming.inspect(board,c,g,Date.now()).active)continue
   const id='ufc:'+g.id
   merged.set(id,{id,event:String(g.id),league:'ufc',a:g.a,b:g.b,...time,state:'pre',status:g.seg||g.division,
    quote:BoutTiming.inspect(board,c,g,Date.now()).eligible(g.asof)?Briefing.quote({...g,start:time.start,odds:{book:g.book,a:g.odds?.[0],b:g.odds?.[1],asof:g.asof}}):null,
    stamp:board.updated,stale:!!(board.stale||board.origin==='saved'),favorite:liveFavorite([g.a,g.b])})
  }
  for(const row of matches){
   const old=merged.get(row.id),same=old&&old.a===row.a&&old.b===row.b&&String(old.card)===String(row.card)
   const preserve=same&&old.boutStart&&!row.boutStart&&row.state==='pre'
   merged.set(row.id,{...row,quote:same&&row.state==='pre'?old.quote:row.quote,favorite:!!(row.favorite||same&&old.favorite),...(preserve?{start:old.start,boutStart:old.boutStart}:{})})
  }
  for(const g of merged.values())if(Briefing.followed(g,tracked)||config.pins.includes(g.id))g.favorite=true
  return [...merged.values()].sort((a,b)=>+(b.state==='in')-+(a.state==='in')||+!!b.favorite-+!!a.favorite||Date.parse(a.start)-Date.parse(b.start))
 }
 const upcomingAt=(g,now=Date.now())=>g.state==='pre'&&(g.dateOnly?date(Date.parse(g.start))>=date(now):Date.parse(g.start)>now)
 const timeLabel=g=>g.dateOnly?when(g.start)+' · Time TBA':when(g.start,'stamp')+' ET'+(g.league==='ufc'?(g.boutStart?' · Scheduled bout':' · Card start'):'')
 function focus(i){if(items[i]&&!blind())MatchFocus.open(items[i])}
 function jumpId(id){
  const i=items.findIndex(g=>g.id===id)
  if(i<0)return notify('This event is no longer on the loaded schedule.')
  jump(i)
 }
 function related(g){
  if(hidden()||g.tournament)return []
  return books().filter(t=>t.status==='Open'&&t.legs.some(l=>(l.league||'ufc')===g.league&&String(l.league?String(l.event).split('/').pop():l.id)===g.event))
 }
 function card(g,full=false){
  const i=items.indexOf(g),n=related(g).length,p=config.pins.includes(g.id),old=g.stale||!fresh(g.stamp)
  if(protectedScores()&&g.state!=='pre')g={...g,score:'',status:'Results hidden'}
  const current=protectedScores()&&g.state!=='pre'?'Hidden':g.state==='in'?(hidden()?'Delayed':old?'Last report':'Live'):g.state==='post'?'Final':upcomingAt(g)?timeLabel(g):'Awaiting report'
  // Fork (BetLab): the same identities on Home and Multiview.
  const marks=!g.tournament&&g.a&&g.b&&typeof Sports.competitor==='function'?[g.a,g.b].map(n=>Sports.competitor(g.league,n,!full)):[]
  const pair=marks.length&&marks.every(Boolean)?'<span class="bl-fixture">'+marks.join('')+'</span>':''
  return `<div class="ar-fixture ${full?'ar-wide':''}"><button class="ar-info" onclick="Arena.jump(${i})"><small>${esc(sportTitle(g.league))} &nbsp; · &nbsp; ${esc(current)}${g.favorite?' &nbsp; ★':''}</small>${pair}<strong>${esc(g.a)}${g.b?' <em>vs</em> '+esc(g.b):''}</strong>${g.score?'<b>'+esc(g.score)+'</b>':''}<small>${esc(g.status||'')}${g.stamp?' · '+esc(when(g.stamp,'time'))+' ET':''}${old?' · saved':''}</small></button><div class="ar-stack">${!g.tournament&&!hidden()?btnA('Focus','focus('+i+')','text'):''}${btnA(p?'Unpin':'Pin','pin('+i+')','text','pin')}${n?btnA(n+' linked','links('+i+')','text'):''}</div></div>`
 }
 function links(i){
  const g=items[i]
  popup('Linked tickets',related(g).map(t=>kv(t.legs.map(l=>esc(l.name||l.label)).join(' + '),dollars(t.stake))).join('')+btnA('Risk simulator',"open('risk')",'primary'))
 }
 function jump(i){
  const g=items[i];if(!g)return
  if(hidden()&&(g.league!=='ufc'||g.state==='pre'||blind()))return Viewing.blocked()
  if(g.tournament)return Sports.open(g.league,'board')
  if(g.league==='ufc'){if(g.state==='pre'&&Date.parse(g.cardTime)<=Date.now())Ringside.open(g.card,g.event);else if(g.state==='pre')fight(g.event,g.a,g.b);else Ringside.open(g.card,g.event)}
  else Sports.open(g.league,'board',g.event)
 }
 function pin(i){
  const id=items[i]?.id;if(!id)return
  if(!config.pins.includes(id)&&config.pins.length>=4)return notify('Unpin a matchup before adding another.')
  toggle('pins',id);paint()
 }
 function fight(id,a,b,side,targetPrice){
  if(hidden())return Viewing.blocked()
  if(!roster){try{accountStorage.setItem('arena-pending',JSON.stringify([id,a,b,side,targetPrice]))}catch{};open('home');return}
  modal.close()
  const f=all().find(f=>String(f.id)===String(id)&&(!a||f.a===a&&f.b===b))
  if(!f){Evidence.follow(id,a,b,side,targetPrice);open('evidence');return notify('This booking is no longer on the upcoming card. Check the bout clock.')}
  if(Sports.current())Sports.leave()
  pickCard(f.event,f.id)
  if(targetPrice!=null){
   const idx=side==='b'?1:0
   const live=f.odds&&fresh(f.asof)&&f.book==='DraftKings'&&board.origin!=='saved'
   notify((idx?f.b:f.a)+' · target '+am(targetPrice)+(live?' · latest '+am(f.odds[idx])+' · '+when(f.asof,'time')+' ET':' · no current price verified'))
  }
 }
 async function poll(force=false){
  if(blind()||!roster||busyFeed||(document.hidden&&!hasPiP())||!force&&Date.now()-lastPoll<24000)return
  lastPoll=Date.now();busyFeed=true;scheduled=true
  let progressTimer=null
  try{
   const ids=sourceList(),work=ids.filter(id=>{const item=cache.get(id);return force||!item||Date.now()-item.t>(item.live?24000:110000)})
   // Fork (BetLab): coalesce quick responses, with progressive updates for
   // slow sources. Bound the delay without waiting for the slowest league.
   const part=async()=>{while(work.length){
    const id=work.shift()
    try{
     const data=await api(id==='ufc'?'octagon':'sports/'+id+'/board?live=1')
     if(!data||!Array.isArray(data.games||data.events||data.cards))throw Error('No data')
     const rows=normalize(id,data)
     cache.set(id,{t:Date.now(),live:rows.some(g=>g.state==='in')})
     Ringside.buffer('multi-'+id,data);if(typeof Ringside.observe==='function'&&id==='ufc')Ringside.observe(data)
     if(!data.stale&&data.origin!=='saved')diff('feed-'+id,'ok','health',sportTitle(id)+' feed recovered',{league:id})
    }catch{cache.set(id,{t:Date.now(),error:true});diff('feed-'+id,'gap','health',sportTitle(id)+' feed interrupted',{league:id},true)}
    if(progressTimer===null&&(isWatching()||hasPiP()||el('ar-pop'))){
     progressTimer=setTimeout(()=>{
      progressTimer=null
      if(!document.hidden||hasPiP())paint()
     },350)
    }
   }}
   await Promise.all(Array.from({length:3},part))
   // Only share results inside this synchronous pass. No saved predictions
   // or prices are carried into a later update.
   const probabilities=new Map()
   scan(probabilities)
   paint(probabilities)
  }finally{clearTimeout(progressTimer);busyFeed=false;if(page==='briefing'||page==='changes')paint()}
 }
 function add(type,message,where={},key=''){
  if(config.mute.includes(type)||hidden()||page==='club'&&active==='arena'&&['odds','target','model','final'].includes(type))return
  const at=Date.now(),uid=key||type+message+Math.floor(at/60000)
  if(alerts.some(a=>a.uid===uid))return
  if(['upcoming','favorite','final','score','schedule'].includes(type)&&Pulse.allowEvent?.(where)===false)return
  alerts.unshift({type,message,where,uid,at});alerts=alerts.slice(0,120);store('feed',alerts)
  Briefing.badge(alerts)
  if(active==='arena'&&page==='challenge')return
  if(!document.hidden&&type!=='score'&&Date.now()-lastLog>15000){notify(message);lastLog=at}
 }
 function diff(id,value,type,message,where,first=false){
  const old=previous[id]
  if(old!==value&&(first||old!==undefined))add(type,message,where)
  previous[id]=value
 }
 function target(w){
  add('target',Pulse.reason?.(w)||w.home+' vs '+w.away+' · DraftKings '+am(w.price)+' observed at '+when(w.at,'time')+' ET. Recheck the price.',{league:w.league,id:w.id,a:w.home,b:w.away,start:w.start,side:w.key,target:w.target},'target'+w.uid+w.at)
 }
 function scan(probabilities){
  if(hidden()||!board)return
  const now=Date.now()
  for(const f of all()){
   const loc={league:'ufc',id:f.id,a:f.a,b:f.b,start:f.date},label=f.a+' vs '+f.b
   const key='ufc-'+f.id,old=previous[key]
   const p=roundDB?forecast(f)?.p:null
   probabilities?.set(f,p)
   const value={a:f.a,b:f.b,p}
   if(old&&old.a===f.a&&old.b===f.b){
    if(Number.isFinite(old.p)&&Number.isFinite(p)&&Math.abs(old.p-p)>=.03)add('model',label+' · '+pct(old.p)+' to '+pct(p)+' for '+f.a,loc)
   }else if(old)add('opponent',old.a+' vs '+old.b+' changed to '+label,loc)
   previous[key]=value
  }
  const ordered=list()
  Briefing.observe(ordered,add)
  for(const g of ordered){
   const loc={league:g.league,id:g.event,a:g.a,b:g.b,start:g.cardTime||g.start},t=Date.parse(g.start),name=[g.a,g.b].filter(Boolean).join(' vs ')
   if(g.tournament||g.stale)continue
   if(g.state==='post'&&!g.stale&&fresh(g.stamp))diff('final'+g.id,'post','final',name+' · '+(g.score||'Final'),loc)
   else if(g.state==='in'||g.state==='pre')previous['final'+g.id]=g.state
   if(!g.dateOnly&&!g.tournament&&g.state==='pre'&&t>now&&t-now<=1800000){
    const card=g.league==='ufc'&&!g.boutStart
    add('upcoming',card?'UFC card starts at '+when(g.start,'time')+' ET · Individual bout times unconfirmed':name+' · '+timeLabel(g),
     card?{league:'ufc',card:g.card,start:g.cardTime}:loc,'up'+(card?'card'+g.card:g.id)+g.start)
   }
   if(g.favorite&&g.state==='pre'&&t>now&&t-now<=86400000)add('favorite',name+' · '+timeLabel(g),loc,'fav'+g.id+g.start)
  }
  for(const t of books())diff('ticket-'+t.k+t.id,t.status,'ticket',t.legs.map(l=>l.name||l.label).join(' + ')+' · '+t.status,{tab:'risk',book:t.k,ticket:t.id})
  for(const a of (newsDB?.articles||[]).slice(0,80)){
   if(!(Date.parse(a.date)>Math.max(seenAt||now,now-86400000)&&Date.parse(a.date)<=now))continue
   const type=/miss(ed|es) weight|weight miss/i.test(a.title)?'weight':/injur|torn|fractur/i.test(a.title)?'injury':/cancel|scrap(ped|s)|withdraw/i.test(a.title)?'cancel':/replaces|replacement opponent/i.test(a.title)?'opponent':''
   if(type)add(type,a.source+' reports · '+a.title,{url:a.url},'news'+a.id)
  }
  store('snapshot',Object.fromEntries(Object.entries(previous).slice(-1800)))
 }
 async function alertLink(i){
  if(hidden())return Viewing.blocked()
  const a=alerts[i],w=a?.where
  if(!w)return
  if(w.ticket!=null&&[0,1].includes(w.book)){
   open('risk')
   return Evidence.ticket(w.book,w.ticket)
  }
  if(w.card)return Ringside.open(w.card)
  if(w.league&&w.id&&w.start){
   const game=items.find(g=>g.league===w.league&&g.event===String(w.id))
   if(game&&!Briefing.matches(game,w))return notify('The matchup changed. Check the updated schedule.')
  }
  if(w.tab)return open(w.tab)
  if(w.url&&/^https:\/\//.test(w.url))return window.open(w.url,'_blank','noopener,noreferrer')
  if(w.league==='ufc'&&w.id){
   if(a.type==='final')return Ringside.open('',w.id)
   const here=location.hash
   await refresh()
   if(hidden()||here!==location.hash||active!=='arena')return
   if(w.target!=null){Evidence.follow(w.id,w.a,w.b,w.side,w.target);return open('evidence')}
   return fight(w.id,w.a,w.b,w.side,w.target)
  }
  if(w.league)Sports.open(w.league==='ufc'?'card':w.league,'board',w.id||'')
 }
 function alertList(list){
  if(hidden())return sub('Updates are hidden by your viewing settings.')
  return list.map(a=>`<button class="ar-notice" data-uid="${esc(a.uid)}" onclick="Arena.alertById(this.dataset.uid)"><small>${esc(topics[a.type])} · ${when(new Date(a.at).toISOString(),'stamp')} ET</small><strong>${esc(a.message)}</strong></button>`).join('')||sub('No new changes recorded on this device.')
 }
 function inbox(){return '<div id="ar-alerts">'+panel('Recent updates',alertList(alerts)+sub('In-app alerts use your selected feeds while BetLab is open. Background checks cover saved price targets on the server schedule. Headlines link to the reporting source.'))+'</div>'}

 function settings(){
  popup('Alert settings',sub('Choose which updates appear on this device. Settings sync to your profile.')+Object.entries(topics).map(([k,v])=>`<label class="ar-check"><span>${v}</span><input type="checkbox" ${config.mute.includes(k)?'':'checked'} onchange="Arena.toggle('mute','${k}')"></label>`).join('')+sub('Line alerts use changes of 2.5 percentage points in margin-removed probabilities. Model changes require 3 points. News reports can be unconfirmed.')+btnA('Done','close()','primary'))
 }
 function toggle(k,x){
  if(!Array.isArray(config[k]))return
  const values=config[k].includes(x)?config[k].filter(v=>v!==x):[...config[k],x]
  if(k==='sports'&&(!values.length||values.length>8)){notify('Choose between one and eight competitions.');return}
  if(k==='hidden'&&values.length>=Object.keys(labels).length)return notify('Keep at least one home widget visible.')
  save({[k]:values})
  if(k==='sports'){scheduled=false;poll(true)}
 }
 function move(k,to){
  const a=config.layout.filter(x=>x!==k)
  a.splice(Math.max(0,Math.min(a.length,to)),0,k);save({layout:a});paint()
 }
 function drop(e,k){e.preventDefault();const which=drag;drag='';if(which)move(which,config.layout.indexOf(k))}
 function edit(){editor=!editor;render()}
 function preferences(){
  return `<section class="panel ar-prefs"><h3>Your dashboard</h3><p>Drag a widget or use its controls. Choose up to eight competitions.</p><div class="ar-controls">${config.sports.map(id=>btnA(sportTitle(id)+' ×',`toggle('sports','${id}');render()`)).join('')}<select aria-label="Add competition" onchange="if(this.value){Arena.toggle('sports',this.value);Arena.render()}">${opts([['','Add sport'],...leagues().filter(([id])=>!config.sports.includes(id))],'')}</select></div>
  <span class="mini">Sign-in opens Best Bets</span><label class="ar-check">Haptics on supported devices<input type="checkbox" ${config.haptic?'checked':''} onchange="Arena.pref('haptic',this.checked)"></label>${btnA('Alert settings','settings()','text')}${btnA('Reset layout','reset()','text')}</section>`
 }
 function widget(k,body){
  const n=config.layout.indexOf(k),large=config.large.includes(k),off=config.hidden.includes(k)
  if(off&&!editor)return ''
  return `<section data-widget="${k}" class="panel ar-widget ${large?'ar-span':''} ${off?'ar-off':''}" ${editor?`draggable="true" ondragend="Arena.drag('')" ondragstart="Arena.drag('${k}')" ondragover="event.preventDefault()" ondrop="Arena.drop(event,'${k}')"`:''}><div class="ar-wh"><h3>${labels[k]}</h3>${editor?'':btnA('View',`detail('${k}')`,'text')}</div>
  ${editor?'<div class="ar-controls">'+btnA('Earlier',`move('${k}',${n-1})`)+btnA('Later',`move('${k}',${n+1})`)+btnA(large?'Narrow':'Widen',`toggle('large','${k}');Arena.paint()`)+btnA(off?'Show':'Hide',`toggle('hidden','${k}');Arena.paint()`)+'</div>':''}
  ${off?'':body}</section>`
 }
 function detail(k){
  if(hidden()&&k!=='live'&&k!=='schedule')return Viewing.blocked()
  if(k==='news')return open('briefing')
  if(k==='favorites')return Pulse.show()
  open(({live:'live',schedule:'live',model:'models',changes:'changes',portfolio:'risk',record:'evidence'})[k])
 }
 function follow(i){
  const z=roster[i];if(!z?.id)return
  toggle('fighters',z.id);notify(config.fighters.includes(z.id)?'Following '+z.name:'Removed from favorites')
  const x=el('ar-fighter-'+i);if(x)x.textContent=config.fighters.includes(z.id)?'Following':'Follow fighter'
  if(isWatching())paint()
 }
 function followControl(z){
  return z?.id?`<button id="ar-fighter-${z.i}" class="btn subtle" onclick="Arena.follow(${z.i})">${config.fighters.includes(z.id)?'Following':'Follow fighter'}</button>`:''
 }
 function feature(){
  const next=all().find(f=>sides(f).some(z=>config.fighters.includes(z?.id)))||all()[0]
  if(!next)return ''
  const z=sides(next),p=roundDB?forecast(next)?.p:null
  const label=next.division||'Upcoming fight'
  const art=`<svg class="ar-cage" viewBox="0 0 420 300" aria-hidden="true"><g fill="none" stroke="currentColor" transform="translate(210 150)">${[...Array(10)].map((_,i)=>`<polygon transform="rotate(${i*3}) scale(${.65+i*.1})" points="-65,-154 65,-154 154,-65 154,65 65,154 -65,154 -154,65 -154,-65"/>`).join('')}</g></svg>`
  return `<section class="ar-feature">${art}<div class="ar-title"><small>UFC &nbsp; / &nbsp; ${esc(label)} &nbsp; / &nbsp; ${rounds(next)} rounds</small>
  <h2>${esc(last(z[0]))} <em>vs</em> ${esc(last(z[1]))}</h2><p>${when(next.date,'stamp')} ET · Card start</p>
  <div class="ar-controls">${btn('View fight',`pickCard('${next.event}','${next.id}')`,'primary','oct')}${btn('Simulate',`openSim(all()[${all().indexOf(next)}])`,'subtle','sim')}</div></div>
  <div class="ar-faces">${z.map((x,j)=>`<button class="ar-side" onclick="profile(${x.i})" aria-label="${esc(x.name)} profile">${photo(x,'ar-cut')}<span>${esc(x.name)}${p!=null?'<b>'+pct(j?1-p:p)+'</b>':''}</span></button>`).join('')}<small>Round model</small></div></section>`
 }
 function home(){
  return (hidden()?Ringside.controls():editor?preferences():feature())+'<div id="ar-grid" class="ar-grid"></div>'
 }
 function sports(){
  const remote=sourceList()
  return '<div class="ar-controls ar-sports">'+remote.map(id=>btn(sportTitle(id),"Sports.open('"+(id==='ufc'?'card':id)+"')",'subtle')).join('')+btnA('Choose sports',"open('home');if(!document.querySelector('.ar-prefs'))Arena.edit()",'text','tune')+'</div>'
 }
 // Build a personal briefing from observed events and attributed stories.
 function briefing({activeGames,upcoming,news,featured,movement}){
  if(hidden())return sub('The briefing is hidden by your viewing settings.')
  const today=date(Date.now()),todayRows=items.filter(g=>Number.isFinite(Date.parse(g.start))&&date(Date.parse(g.start))===today)
  const next=upcoming.filter(g=>g.favorite)
  const changes=featured.filter(x=>Math.abs(movement(x))>=.03).map(x=>({
   label:x.f.a+' vs '+x.f.b+' · '+pp(movement(x))+' for '+x.f.a,delta:Math.abs(movement(x))
  }))
  if(typeof Observatory!=='undefined')changes.push(...Observatory.changes().filter(x=>x.league!=='ufc'&&Math.abs(x.delta)>=.03))
  const picked=changes.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,2)
  const heading=(label,text)=>'<div class="ar-brief"><small>'+esc(label)+'</small><strong>'+esc(text)+'</strong></div>'
  const pairing=g=>[g.a,g.b].filter(Boolean).join(' vs ')
  const results=todayRows.filter(g=>g.favorite&&g.state==='post'&&!g.stale).sort((a,b)=>Date.parse(b.start)-Date.parse(a.start))
  const row=g=>btnA(pairing(g)+' · '+(g.state==='pre'?timeLabel(g):g.score||g.status||'Report pending'),'jump('+items.indexOf(g)+')','text')
  const lead=activeGames.find(g=>g.favorite)||activeGames[0]
  const stories=news.filter(a=>Date.parse(a.date)<=Date.now()&&Date.now()-Date.parse(a.date)<7*86400000)
  const headlines=stories.slice(0,2).map(x=>'<div class="ar-article"><small>'+esc(x.source)+' · '+when(x.date,'stamp')+' ET</small>'+link(x.url,esc(x.title))+'</div>').join('')
  const issues=sourceList().filter(id=>cache.get(id)?.error)
  return heading('Today · Eastern time',activeGames.length+' live · '+todayRows.filter(g=>upcomingAt(g)).length+' still to start')+
   (lead?row(lead):'')+(next.length?heading('Following','Next for you')+next.slice(0,2).map(row).join(''):'')+
   (results.length?heading('Your results','Finished today')+results.slice(0,2).map(row).join(''):'')+
   picked.map(x=>heading('Forecast change',x.label)).join('')+
   alertListOrEmpty(alerts.filter(x=>x.at>Date.now()-86400000&&['injury','cancel','weight','opponent','odds','target'].includes(x.type)).slice(0,2))+
   (issues.length?sub('Updates pending for '+esc(issues.map(sportTitle).join(', '))+'.'):'')+headlines
 }
 const alertListOrEmpty=xs=>xs.length?alertList(xs):''
 function schedule(upcoming){
  const today=date(Date.now()),same=upcoming.filter(g=>date(Date.parse(g.start))===today)
  const tonight=same.filter(g=>!g.dateOnly&&Number(hourET.format(Date.parse(g.start)))>=17)
  const block=(name,xs)=>xs.length?'<h4>'+name+'</h4>'+xs.slice(0,4).map(g=>card(g)).join('')+
    (xs.length>4?'<details><summary>Show '+(xs.length-4)+' more</summary>'+xs.slice(4).map(g=>card(g)).join('')+'</details>':''):''
  return block('Tonight · 5 PM onwards ET',tonight)+block('Also today',same.filter(g=>!tonight.includes(g)))+
    (same.length?'':sub('No more events scheduled today.'))+block('Coming up',upcoming.filter(g=>!same.includes(g)).slice(0,3))
 }
 async function readSchedule(id){
  if(blind()||!leagues().some(x=>x[0]===id))return
  const old=cache.get(id)
  if(old&&!old.error&&Date.now()-old.t<24000)return
  try{
   const data=await api(id==='ufc'?'octagon':'sports/'+id+'/board?live=1')
   if(blind()||!data)return
   const rows=normalize(id,data)
   cache.set(id,{t:Date.now(),live:rows.some(g=>g.state==='in')})
   Ringside.buffer('multi-'+id,data)
   items=list()
   if(!sourceList().includes(id))items.push(...normalize(id,Ringside.buffer('multi-'+id)))
  }catch{}
 }
 function boardWidgets(probabilities){
  const activeGames=items.filter(g=>g.state==='in'&&!g.stale&&fresh(g.stamp)),up=items.filter(g=>upcomingAt(g)),stars=items.filter(g=>g.favorite)
  const stats=BankDesk.summarize(books()),ok=AccountJournal.ready(0)&&AccountJournal.ready(1)
  const upcoming=up.slice().sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
  const watched=roster.filter(z=>config.fighters.includes(z.id))
  const featured=all().map(f=>({f,p:probabilities?.has(f)?probabilities.get(f):roundDB?forecast(f)?.p:null})).filter(x=>x.p!=null).map(x=>({...x,old:opening['ufc-'+x.f.id]}))
  const movement=x=>x.old&&x.old.a===x.f.a&&x.old.b===x.f.b&&Number.isFinite(x.old.p)?x.p-x.old.p:null
  featured.sort((a,b)=>Math.abs(movement(b))-Math.abs(movement(a)))
  const news=(newsDB?.articles||[]).slice().sort((a,b)=>+watched.some(z=>norm(b.title).includes(norm(z.name)))-+watched.some(z=>norm(a.title).includes(norm(z.name))))
  const cards=a=>a.map(g=>card(g)).join('')
  const totals=`<div class="ar-numbers"><strong>${dollars(stats.exposure/100)}</strong><span>at risk across ${stats.open.length} open tickets</span></div>`
  const shield=sub('Hidden by your viewing settings.')
  const content={
   live:(hidden()?sub((protectedScores()?'Results hidden':'Watch delay · '+Ringside.delay()+' seconds')+'. Open Multiview to adjust.'):'' )+(cards(activeGames.slice(0,4))||sub(!cache.size?'Checking selected competitions…':'No live matchups reported in your selected feeds.'))+sports(),
   schedule:schedule(upcoming),
   news:briefing({activeGames,upcoming,news,featured,movement}),
   changes:alertList(alerts.filter(a=>a.at>seenAt).slice(0,5)),
   portfolio:hidden()?shield:ok?totals+stats.open.slice(0,3).map(t=>kv(esc(t.legs.map(l=>l.name||l.label).join(' + ')),dollars(t.stake))).join(''):sub('Waiting for both private journals.'),
   favorites:hidden()?cards(stars.slice(0,4))||shield:watched.slice(0,5).map(z=>person(z)).join('')+cards(stars.slice(0,3))+(!stars.length&&!watched.length?sub('Follow a fighter, team or event to see it here.'):'')+btn('Find fighters',"choose('profile')",'text','search'),
   record:hidden()?shield:ok?`<div class="ar-numbers"><strong>${stats.settled.length?dollars(stats.profit/100):'—'}</strong><span>Settled net · ${stats.settled.length} tickets</span></div>${kv('Win rate',pct(stats.rate))}${kv('Return on stakes',pct(stats.roi))}${kv('Largest drawdown',dollars(stats.draw/100))}${btnA('Prediction ratings',"open('club')",'text')}`:sub('Waiting for journal sync.'),
   model:hidden()?shield:(typeof Observatory!=='undefined'?Observatory.watch():'')+sub('Round model · first named fighter. Change since your last visit when available.')+featured.slice(0,4).map(({f,p,old})=>`<button class="ar-metric" onclick="pickCard('${f.event}','${f.id}')"><span>${esc(f.a)} <em>vs</em> ${esc(f.b)}</span><b>${pct(p)} ${movement({f,p,old})!=null?' · '+pp(movement({f,p,old})):''}</b><i><u style="width:${p*100}%"></u></i></button>`).join('')
  }
  return config.layout.filter(k=>Object.hasOwn(labels,k)).map(k=>widget(k,content[k])).join('')
 }
 function multi(){
  return sports()+`<div class="ar-controls">${btnA('Refresh','poll(true)','subtle','sync')}${btnA('Clear pins','clearPins()','text')}${btnA('Float scores','float()','text','pin')}${typeof window!=='undefined'&&window.documentPictureInPicture?.requestWindow?btnA('Picture in picture','picture()','text','card'):''}</div><div id="ar-multi"></div>`
 }
 function wall(){
  const chosen=config.pins.map(id=>items.find(g=>g.id===id)).filter(Boolean)
  const other=items.filter(g=>!chosen.includes(g))
  const focus=[...chosen,...other.filter(g=>g.state==='in'),...other.filter(g=>upcomingAt(g)),...other.filter(g=>g.state==='post').reverse()].slice(0,4)
  const missing=config.pins.filter(k=>!items.some(g=>g.id===k))
  return `${hidden()?sub((protectedScores()?'Results hidden':'Scores delayed by '+Ringside.delay()+'s')+'. Full sports boards use current feeds.'):''}<div class="ar-wall">${focus.map(g=>card(g,true)).join('')||sub(hidden()?'Buffering delayed snapshots…':'Checking your competitions…')}</div>${missing.length?sub(missing.length+' pinned events are outside the available schedule.'):''}<div class="ar-queue"><h3>All matchups</h3>${items.slice(0,130).map(x=>card(x)).join('')}</div>`
 }
 // Fork (BetLab): background refreshes should leave an unchanged panel
 // intact. Keep expanded schedules and keyboard focus when the scores change.
 const lastHTML=new WeakMap()
 function updateBox(node,html){
  if(lastHTML.get(node)===html)return
  const restore=typeof ViewPosition!=='undefined'?ViewPosition.capture(node):null
  node.innerHTML=html
  lastHTML.set(node,html)
  restore?.()
 }
 function paint(probabilities){
  if(!roster||blind())return
  items=list()
  if(typeof MatchFocus!=='undefined')MatchFocus.refresh()
  const box=el('ar-grid'),wallEl=el('ar-multi'),inb=el('ar-alerts')
  if(box&&!drag)updateBox(box,boardWidgets(probabilities))
  const digest=el('bl-digest')
  if(digest&&!hidden()&&active==='arena'&&(page==='briefing'||page==='changes')){
   const model={items,alerts,config,topics,labels:leagues(),busy:busyFeed,
    failures:sourceList().filter(id=>cache.get(id)?.error),stories:newsDB?.articles||[]}
   updateBox(digest,page==='briefing'?Briefing.daily(model):Briefing.changes(model))
  }
  Briefing.badge(alerts)
  if(wallEl)updateBox(wallEl,wall())
  if(inb&&!modal.open)updateBox(inb,panel('Recent updates',alertList(alerts)+sub('Observed on this device. Periodic checks can miss changes. Each alert links to the affected item.')))
  if(hasPiP()||el('ar-pop'))paintFloat()
 }
 function floatRows(){
  const chosen=items.filter(g=>config.pins.includes(g.id)).slice(0,4)
  return (chosen.length?chosen:items.filter(g=>g.state==='in').slice(0,2)).map(g=>{
   const info=g.stamp?when(g.stamp,'time')+' ET':'Time unavailable'
   const stale=g.stale||!fresh(g.stamp)
   return {name:g.a+(g.b?' vs '+g.b:''),value:protectedScores()?'Results hidden':g.score||g.status||'Waiting',source:(stale?'Saved · ':'')+info}
  })
 }
 function paintFloat(){
  const rows=floatRows(),spot=el('ar-pop')
  if(spot)spot.innerHTML=btnA('Close','unfloat()','text','x')+(rows.map(g=>'<button class="ar-score" onclick="Arena.open(&quot;live&quot;)">'+esc(g.name)+'<b>'+esc(g.value)+'</b><small>'+esc(g.source)+'</small></button>').join('')||sub('Waiting for scores'))
  if(hasPiP()){
   const doc=pipView.document
   doc.body.replaceChildren()
   const header=doc.createElement('header')
   header.textContent='FIGHTLAB   /   '+(rows.length?'MULTIVIEW':'WAITING FOR SCORES')
   doc.body.append(header)
   for(const row of rows){
    const item=doc.createElement('section')
    for(const [tag,v] of [['div',row.name],['strong',row.value],['small',row.source]]){
     const field=doc.createElement(tag);field.textContent=v;item.append(field)
    }
    doc.body.append(item)
   }
  }
 }
 function unfloat(){
  pipVersion++
  if(hasPiP())pipView.close()
  pipView=null;el('ar-pop')?.remove?.()
 }
 function float(){
  if(!floatRows().length)return notify('Pin a matchup first.')
  unfloat()
  const e=document.createElement('aside');e.id='ar-pop';document.body.append(e)
  paintFloat()
 }
 async function picture(){
  if(!floatRows().length)return notify('Pin a matchup first.')
  if(hasPiP()){pipView.focus();return}
  if(!window.documentPictureInPicture?.requestWindow)return float()
  unfloat()
  const version=pipVersion
  try{
   const view=await window.documentPictureInPicture.requestWindow({width:390,height:90+floatRows().length*110})
   if(version!==pipVersion||page==='club'){view.close();return}
   pipView=view
   view.addEventListener('pagehide',()=>{if(pipView===view)pipView=null},{once:true})
   const doc=view.document,style=doc.createElement('style')
   doc.title='BetLab scores'
   style.textContent='body{color:#f3f6ff;background:#10131c;font:600 16px/1.45 system-ui;margin:16px}section{padding:10px 0;border-top:1px solid #334158}strong{display:block;font-size:1.25rem;color:#70eed1}header,small{color:#a6b6cd;font-size:13px}header{margin-bottom:10px;letter-spacing:.08em}'
   doc.head.append(style);paintFloat()
  }catch{if(version===pipVersion){float();notify('Using floating scores inside BetLab.')}}
 }
 function tv(){
  const on=document.body.classList.toggle('ar-tv')
  if(on)document.documentElement.requestFullscreen?.().catch(()=>{})
  else if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{})
 }
 function search(){
  if(blind())return Viewing.blocked()
  popup('Search BetLab','<input id="ar-query" class="ar-full" type="search" placeholder="Fighter, team, event, ticket or statistic" oninput="Arena.find(this.value)"><div id="ar-found"></div>',true)
  el('ar-query').focus();find('')
 }
 function find(query){
  const q=norm(query);queryActions=[]
  const add=(kind,name,action)=>{if(!q||norm(name+' '+kind).includes(q))queryActions.push({kind,name,action})}
  // A global shortcut searches the live directory by name. It cannot
  // restore an outdated profile under a recycled ID.
  if(!hidden()&&typeof Sports!=='undefined'&&Sports.pinnedPlayers){
   for(const p of Sports.pinnedPlayers())add('Pinned · '+sportTitle(p.league),p.name,()=>{
    Sports.open(p.league,'players')
    Sports.selectTeam('')
    Sports.filterPlayers(p.name)
    if(el('sp-query'))el('sp-query').value=p.name
   })
  }
  Object.entries(pages).forEach(([k,[n]])=>add('Page',n,()=>open(k)))
  if(hidden()){
   queryActions=queryActions.filter(x=>['Home','Multiview','Ringside','Analyst'].includes(x.name))
  }else if(q){
   for(const z of roster||[])if(queryActions.length<12)add('Fighter',z.name+(z.id==='6506c1d34da9c013'?' · GSP':''),()=>profile(z.i))
   if(!hidden()){
    for(const g of items)if(queryActions.length<20)add(sportTitle(g.league),g.a+' vs '+g.b,()=>jump(items.indexOf(g)))
    for(const t of books())if(queryActions.length<25)add('Ticket',t.legs.map(l=>l.name||l.label).join(' + '),()=>open('risk'))
    for(const a of newsDB?.articles||[])if(queryActions.length<30)add('News',a.title,()=>{if(/^https:\/\//.test(a.url))window.open(a.url,'_blank','noopener,noreferrer')})
   }
   for(const id of sourceList().filter(x=>x!=='ufc'&&query.length>=3))queryActions.push({kind:sportTitle(id),name:'Search athletes for “'+query+'”',action:()=>{Sports.open(id,'players');Sports.filterPlayers(query);if(el('sp-query'))el('sp-query').value=query}})
   for(const [id,label] of leagues())add('Competition',label,()=>Sports.open(id==='ufc'?'card':id))
   for(const k of ['Takedown defense','Pace decline','Control','Model disagreement','My prediction errors'])add('Statistic',k,()=>{open('analyst');Analyst.ask(k)})
  }
  el('ar-found').innerHTML=queryActions.map((a,i)=>btnA(a.kind+' · '+a.name,'result('+i+')','ar-search-row')).join('')||sub('No matches. Try a different name or select the sport directory.')
 }
 function initProfile(){
  if(hydrated||!ownerKey)return
  hydrated=true
  const before=location.hash,at=revision
  api('arena/prefs').then(p=>{
   if(revision!==at)return
   config={...config,...p};store('prefs',config)
   if(!Array.isArray(config.layout)||config.layout.length===0)config.layout=defaults.layout
   const start=homeSport==='card'?'':'#sport/'+homeSport+'/board'
   // Fork (BetLab): the "Start on Home when signing in" pref does not
   // auto-open Command Center on this copy — sign-in lands on Best Bets
   // (engine.js). Home stays available via its normal entries.
   if(!hidden()&&config.start&&before===start&&location.hash===before&&typeof Engine==='undefined')open('home')
   else if(isWatching())render()
  }).catch(()=>{})
  document.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&roster){e.preventDefault();search()}
   if(e.key==='Escape'&&document.body.classList.contains('ar-tv'))tv()
  })
  document.addEventListener('click',e=>{if(config.haptic&&e.target.closest?.('button')&&typeof navigator!=='undefined')navigator.vibrate?.(12)})
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('ar-tv')})
  setInterval(()=>{if((document.hidden&&!hasPiP())||!roster)return
   if(hasPiP()||isWatching()||el('ar-pop')||Date.now()-lastPoll>100000){poll();if(hidden())paint()}
  },10000)
 }
 function resume(){
  if(!roster||hidden())return
  if(Briefing.visit(seenAt,true)){seenAt=Briefing.previous();opening={...previous};store('visited',Date.now())}
  if(isWatching()){paint();poll()}
 }
 function loaded(){
  const pending=read('pending',null)
  if(pending&&!hidden()){store('pending',null);fight(...pending)}
  if(!hidden()){Briefing.visit(seenAt);scan();store('visited',Date.now())}
  if(!busyFeed&&!blind())poll(true)
 }
 return {open,render,route,leave,tab,more,leagues,items:()=>items,books,focus,jumpId,timeLabel,readSchedule,alertLink,settings,toggle,close:()=>modal.close(),target,fight,paint,poll,follow,followControl,pin,links,jump,edit,drag:k=>drag=k,move,drop,detail,pref:(k,v)=>save({[k]:v}),reset:()=>{save({layout:defaults.layout,large:defaults.large,hidden:[]});render()},tv,float,picture,unfloat,clearPins:()=>{save({pins:[]});paint()},search,find,result:i=>{modal.close();queryActions[i]?.action()},initProfile,loaded,alertById:uid=>alertLink(alerts.findIndex(a=>a.uid===uid)),configure:()=>{open('home');if(!hidden()&&!editor)edit()},resume}
})()

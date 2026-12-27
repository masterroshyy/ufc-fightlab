let sessionTimer
async function lockDashboard(){
 try{
  await api('lock',{})
  document.body.hidden=true
  try{new BroadcastChannel('fightlab-lock').postMessage('lock')}catch{}
  location.reload()
 }catch{notify('Could not lock this browser. Reconnect and try again.')}
}
async function checkSession(){
 try{
  const s=await api('session')
  if(s.owner!==ownerKey||s.account!==accountId){document.body.hidden=true;location.reload();return false}
  clearTimeout(sessionTimer)
  sessionTimer=setTimeout(()=>{document.body.hidden=true;location.reload()},Math.max(1,s.seconds)*1000)
  return true
 }catch{return false}
}
if(typeof window!=='undefined'&&window.location){
 checkSession()
 try{
  const lockChannel=new BroadcastChannel('fightlab-lock')
  lockChannel.onmessage=event=>{
   document.body.hidden=true
   if(event.data==='login')window.history.replaceState(null,'',location.pathname+location.search)
   location.reload()
  }
 }catch{}
 window.addEventListener('pageshow',e=>{if(e.persisted){document.body.hidden=true;location.reload()}})
 // Hide private views while a background tab may lose its original identity.
 let viewEpoch=0,returnY=null
 document.addEventListener('visibilitychange',async()=>{
  const epoch=++viewEpoch
  if(document.hidden){
   if(!document.body.hidden)returnY=window.scrollY
   if(typeof Briefing!=='undefined')Briefing.away()
   document.body.hidden=true;return
  }
  const ok=await checkSession()
  if(epoch!==viewEpoch||document.hidden)return
  if(!ok){document.body.hidden=true;location.reload();return}
  document.body.hidden=false
  if(returnY!=null&&returnY!==window.scrollY)window.scrollTo({top:returnY,behavior:'instant'})
  returnY=null
  // Fork (BetLab): recheck the paper feed after confirming this session.
  if(active==='engine'&&typeof Engine!=='undefined')Engine.load()
  if(typeof Arena!=='undefined')Arena.resume?.()
  AccountJournal.load(0);AccountJournal.load(1)
  if(Sports.current())Sports.resume()
  else checkUfcFeeds(true)
 })
 setInterval(()=>checkUfcFeeds(true),30000)
 AccountJournal.listen()
 AccountJournal.load(1)
}

function trimBoard(data){
 const now=Date.now()
 if(typeof Octagon!=='undefined')Octagon.remember(data)
 data.cards=data.cards.filter(c=>Date.parse(c.date)>now&&c.fights.length)
 // The immutable opening line, daily chart and logged tickets keep their
 // original prices. Only the current board loses unverified or expired offers.
 for(const c of data.cards)for(const f of c.fights){
  f.date=c.date;f.event=c.id
  const age=now-Date.parse(f.asof)
  if(data.origin==='saved'||f.book!=='DraftKings'||!(age>=0&&age<180000)||f.odds&&
   !(Array.isArray(f.odds)&&f.odds.length===2&&f.odds.every(MoneyMath.valid))){
   if(f.odds)data.expiredQuotes=(data.expiredQuotes||0)+1
   f.asof=f.odds=f.props=f.dkLinks=f.total=null
  }
  if(f.props&&feedDue(f.propsAsOf||f.asof,180000))f.props=null
  if(f.total&&feedDue(f.total.asof,180000))f.total=null
 }
 return data
}
function reconcileUfcCard(){
 if(!['priced','all'].includes(marketFilter)&&!board.cards.some(c=>c.id===marketFilter))marketFilter='priced'
 if(!board.cards.some(c=>c.id===eventId)){eventId=board.cards[0]?.id;fightId=null}
 if(fightId&&!board.cards.find(c=>c.id===eventId)?.fights.some(f=>f.id===fightId))fightId=null
}
// Repricing the same athletes does not require rebuilding a decade of results.
const cardRoster=data=>JSON.stringify(data?.cards.map(c=>[c.id,c.date,c.fights.map(f=>[f.id,f.aid,f.bid,f.a,f.b,f.division,f.rounds,
 f.ar,f.br,f.ac,f.bc,f.astats,f.bstats])]))
const canPaintUfc=()=>!document.hidden&&!modal.open&&!document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')
function repaintUfcMarkets(){
 if(canPaintUfc()){
  if(active==='journal'&&betPage==='Top plays'||active==='markets'||active==='card'){render();return}
  if(active==='journal'){
   if(betPage==='Ideas')TicketLab.update()
   if(betPage==='Profit Optimizer')ProfitDesk.updated()
   if(betPage==='Card picks')DKCards.update()
  }
 }
 document.querySelectorAll('.sync').forEach(x=>x.outerHTML=syncBox())
}
async function refresh(force=false){
 if(busy)return
 lastCheck=Date.now();busy=true
 document.querySelectorAll('.sync > button').forEach(x=>{x.disabled=true;x.innerHTML=icon('sync')+'Checking…'})
 try{
  await api('refresh/markets',{})
  const next=trimBoard(await api('markets'))
  if(next.origin==='saved'||!Number.isFinite(Date.parse(next.updated))||Date.parse(next.updated)<Date.parse(board?.updated))throw Error('Stale snapshot')
  const remap=cardRoster(board)!==cardRoster(next)
  board=next
  if(remap)mapData()
  if(force)notify('Schedule and prices checked · '+all().filter(f=>f.odds).length+' current DraftKings pairs')
 }catch{
  if(board){board.origin='saved';trimBoard(board)}
  if(force)notify('Refresh unavailable. Showing the saved schedule without current prices.')
 }finally{
  busy=false
  if(board){reconcileUfcCard();repaintUfcMarkets()}
 }
}

let checkingRecords=false,checkingNews=false,lastRecordCheck=0,lastNewsCheck=0
const feedDue=(stamp,ms)=>{const age=Date.now()-Date.parse(stamp);return !(age>=0&&age<ms)}
async function updateRecords(auto=false){
 if(checkingRecords)return
 checkingRecords=true
 const status=auto?null:el('recordstatus')
 if(status)status.innerHTML=note('Checking results and rankings…')
 const updated=[]
 try{
  const stamps=auto?await api('status').catch(()=>({})):{}
  // Keep independently cached feeds independent. A job may also have refreshed
  // the cloud snapshot while this tab was open, so compare with local data.
  async function pull(key,changed){
   if(feedDue(stamps[key]?.checked,3600000))await api('refresh/'+key,{})
   else if(!changed)return null
   return api(key)
  }
  await Promise.allSettled([
   (async()=>{
    const db=await pull('history',!roundDB||stamps.history?.fights>historyDB.fights.length)
    if(!db||db.fights.length<historyDB.fights.length)return
    if(!auto||!roundDB||db.fights.length!==historyDB.fights.length){
     const rounds=await api('rounds')
     roundDB=rounds;historyDB=db
    }
    updated.push('UFCStats')
   })(),
   (async()=>{
    const rows=await pull('matrix',!matrix.length||stamps.matrix?.date>matrix[0].date)
    if(!rows?.length||rows[0].date<matrix[0]?.date)return
    matrix=rows;updated.push('FightMatrix')
   })(),
   auto&&(async()=>{
    // The combined roster uses the departures log and upcoming card list.
    const moves=await pull('moves',!movement.length||stamps.moves?.changes!==movement.length||stamps.moves?.through>movement[0]?.date).catch(()=>null)
    if(moves?.length){movement=moves;updated.push('Moves')}
    const dir=await pull('roster',!!moves||!directory.fighters.length||Date.parse(stamps.roster?.checked)>Date.parse(directory.updated))
    if(!dir?.fighters?.length||Date.parse(dir.updated)<Date.parse(directory.updated))return
    directory=dir;updated.push('Roster')
   })()
  ])
  if(updated.length){
   mapData()
   if(canPaintUfc()){
    if(active==='roster'||active==='audit'||active==='news')render()
    else repaintUfcMarkets()
   }
  }
  if(status)status.innerHTML=note('Checked '+(updated.join(' and ')||'neither feed')+'. '+(updated.length<2?'Unavailable feeds retain the last saved snapshot.':''))
 }finally{checkingRecords=false}
}
async function checkUfcNews(){
 checkingNews=true;lastNewsCheck=Date.now()
 try{
  await api('refresh/news',{})
  const next=await api('news')
  if(!next?.articles?.length||Date.parse(next.updated)<Date.parse(newsDB?.updated))return
  newsDB=next
  if(active==='news'&&canPaintUfc())render()
 }catch{}finally{checkingNews=false}
}
function checkUfcFeeds(prune=false){
 if(!board||document.hidden||document.body?.hidden||Sports.current()||modal.open)return
 const now=Date.now()
 if(typeof Octagon!=='undefined'&&active==='card')Octagon.poll()
 if(prune&&!busy&&board.cards.some(c=>Date.parse(c.date)<=now||c.fights.some(f=>f.odds&&feedDue(f.asof,180000)||f.total&&feedDue(f.total.asof,180000)||f.props&&feedDue(f.propsAsOf||f.asof,180000)))){
  trimBoard(board);reconcileUfcCard();repaintUfcMarkets()
 }
 if(!busy&&(board.origin==='saved'||feedDue(board.updated,120000))&&now-lastCheck>=60000)refresh()
 if(!checkingNews&&feedDue(newsDB?.updated,900000)&&now-lastNewsCheck>=120000)checkUfcNews()
 if(!checkingRecords&&now-lastRecordCheck>=900000){
  lastRecordCheck=now
  updateRecords(true).catch(()=>{})
 }
}
function readRoute(key){
 const ids=/^sim\/([a-z0-9]{16})\/([a-z0-9]{16})$/i.exec(key)
 if(ids&&roster){
  const pair=ids.slice(1).map(id=>roster.find(z=>z.id===id)?.i)
  if(pair.every(Number.isInteger)&&pair[0]!==pair[1]){simPair=pair;simF=null;simRounds=3;return 'sim'}
  notify('One of the linked fighters could not be resolved.')
  return 'sim'
 }
 if(key==='movement'){marketPage='Line movement';return 'markets'}
 if(key==='hedge'||key==='calculator'||key==='ideas'){betPage=key==='hedge'?'Hedge saver':key==='ideas'?'Ideas':'Slip';return 'journal'}
 if(key==='recap'||key==='other'){FightNews.switchTo(key);return 'news'}
 if(key==='news')FightNews.switchTo('latest')
 if(key==='picks'||/^picks\/\d{1,12}$/.test(key)){betPage='Card picks';DKCards.route(key.split('/')[1]);return 'journal'}
 if(key==='plays'){betPage='Top plays';return 'journal'}
 if(key==='optimizer'){betPage='Profit Optimizer';return 'journal'}
 if(key==='journal')betPage='Journal'
 if(key==='markets')marketPage='Prices'
 return Object.hasOwn(titles,key)?key:null
}
async function init(){
 try{
  // The selected league is already loading. Don't build the full MMA
  // database behind a football or baseball entrance.
  const arrival=document.getElementById('fl-arrival')?.finished
  if(Sports.current()&&!roster){
   AccountJournal.load(0)
   return
  }
  if(arrival&&Sports.current())await arrival
  const [data,db,mx,,dir,changes,rd,nw]=await Promise.all([api('markets'),api('history'),api('matrix').catch(()=>[]),AccountJournal.load(0,false),api('roster').catch(()=>({fighters:[]})),api('moves').catch(()=>[]),api('rounds').catch(()=>null),api('news').catch(()=>null)])
  // Fetch the fight card while the entrance plays. Model.build is CPU-heavy
  // and should never interrupt the flight of the account portrait.
  if(arrival)await arrival
  newsDB=nw;roundDB=rd;directory=dir;movement=changes;sdIndex=extras.sdIndex
  try{lineups=JSON.parse(accountStorage.getItem('fight-pairs')||'[]');importedRows=JSON.parse(accountStorage.getItem('fight-imports')||'{}')}catch{}
  board=trimBoard(data);historyDB=db;matrix=mx
  mapData();eventId=board.cards[0]?.id;const hash=window.location?.hash?.slice(1);if(active==='irl'&&hash?.startsWith('irl/ufc/stats-'))IRL.hydrate();else if(!Sports.current()&&!Sports.route(hash||'')){active=readRoute(hash)||'card';render()}
  checkUfcFeeds()
  if(typeof Arena!=='undefined'&&document.createElement)Arena.loaded()
 }catch(e){console.error(e);if(Sports.current())return;main.innerHTML=panel('Unable to load the snapshot',sub('Check the connection, then try again.')+btn('Retry','init()','primary'))}
}
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('hashchange',()=>{const hash=window.location.hash.slice(1);if(Sports.route(hash))return;if(!roster){active='card';init();return}const key=readRoute(hash)||'card';if(roster&&key){active=key;modal.close();render();window.scrollTo(0,0)}})
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}})
if(typeof window!=='undefined'&&window.location&&window.addEventListener){
 if(typeof Viewing!=='undefined'&&document.createElement)Viewing.start()
 Feedback.init()
 // Route before loading the UFC data so the selected scoreboard can render immediately.
 // Fork (BetLab): no account lands on its home-sport board on this copy —
 // a bare login falls through to the Best Bets landing (engine.js). His
 // boards stay one tap away in the league bar.
 if(!window.location.hash&&homeSport!=='card'&&typeof Engine==='undefined')subLocation('sport/'+homeSport+'/board')
 if(!Sports.route(window.location.hash?.slice(1)||''))Sports.leagueBar()
 if(typeof Pulse!=='undefined')Pulse.init()
 if(typeof Arena!=='undefined'&&document.createElement)Arena.initProfile()
}
init()

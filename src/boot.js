let sessionTimer
async function lockDashboard(){
 try{
  const r=await fetch('/api/lock',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  if(!r.ok)throw Error()
  document.body.hidden=true
  try{new BroadcastChannel('fightlab-lock').postMessage('lock')}catch{}
  location.reload()
 }catch{notify('Could not lock this browser. Reconnect and try again.')}
}
async function checkSession(){
 try{
  const s=await api('session')
  clearTimeout(sessionTimer)
  sessionTimer=setTimeout(()=>{document.body.hidden=true;location.reload()},Math.max(1,s.seconds)*1000)
 }catch{}
}
if(typeof window!=='undefined'&&window.location){
 checkSession()
 try{const lockChannel=new BroadcastChannel('fightlab-lock');lockChannel.onmessage=()=>{document.body.hidden=true;location.reload()}}catch{}
 window.addEventListener('pageshow',e=>{if(e.persisted){document.body.hidden=true;location.reload()}})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkSession()})
}

function trimBoard(data){
 data.cards=data.cards.filter(c=>Date.parse(c.date)>Date.now()&&c.fights.length)
 return data
}
async function refresh(force=false){
 if(busy)return
 busy=true
 document.querySelectorAll('.sync > button').forEach(x=>{x.disabled=true;x.innerHTML=icon('sync')+'Checking…'})
 try{
  await api('refresh/markets',{})
  const data=trimBoard(await api('markets'))
  board=data;mapData()
  if(marketFilter!=='priced'&&marketFilter!=='all'&&!board.cards.some(c=>c.id===marketFilter))marketFilter='priced'
  if(!board.cards.some(c=>c.id===eventId)){eventId=board.cards[0]?.id;fightId=null}
  if(force)notify('Schedule and prices checked · '+all().filter(f=>f.odds).length+' quoted bouts')
 }catch(e){if(force)notify('Refresh unavailable. Showing the last saved snapshot.')}
 finally{busy=false;if(active==='journal'&&betPage==='Ideas'&&!modal.open)TicketLab.update();if(active==='journal'&&betPage==='Profit Optimizer')ProfitDesk.updated();if(active==='journal'&&betPage==='Card picks')DKCards.update();if(['markets','card'].includes(active)&&!modal.open)render();else document.querySelectorAll('.sync').forEach(x=>x.outerHTML=syncBox())}
}
async function updateRecords(auto=false){
 const status=el('recordstatus');if(status)status.innerHTML=note('Checking results and rankings…')
 let updated=[]
 for(const source of ['history','matrix']){
  try{
   await api('refresh/'+source,{})
   const data=await api(source)
   if(source==='history'){const r=await api('rounds');historyDB=data;roundDB=r}else matrix=data
   updated.push(source==='history'?'UFCStats':'FightMatrix')
  }catch{}
 }
 mapData();if(status)status.innerHTML=note('Checked '+(updated.join(' and ')||'neither feed')+'. '+(updated.length<2?'Unavailable feeds retain the last saved snapshot.':''))
 if(!auto&&active==='card')render()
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
 if(key==='optimizer'){betPage='Profit Optimizer';return 'journal'}
 if(key==='journal')betPage='Journal'
 if(key==='markets')marketPage='Prices'
 return Object.hasOwn(titles,key)?key:null
}
async function init(){
 try{
  const [data,db,mx,j,dir,changes,rd,nw]=await Promise.all([api('markets'),api('history'),api('matrix'),api('journal').catch(()=>null),api('roster'),api('moves'),api('rounds').catch(()=>null),api('news').catch(()=>null)])
  newsDB=nw;roundDB=rd;directory=dir;movement=changes;sdIndex=extras.sdIndex
  try{lineups=JSON.parse(localStorage.getItem('fight-pairs')||'[]');importedRows=JSON.parse(localStorage.getItem('fight-imports')||'{}')}catch{}
  board=trimBoard(data);historyDB=db;matrix=mx;cloud=!!j
  try{journal=j||JSON.parse(localStorage.getItem('fl-journal'))||journal}catch{}
  mapData();eventId=board.cards[0]?.id;const hash=window.location?.hash?.slice(1);if(!Sports.current()&&!Sports.route(hash||'')){active=readRoute(hash)||'card';render()}
  const check=()=>{
   if(document.hidden)return
   if(Date.now()-Date.parse(board.updated)>899000)refresh()
   if(!newsDB||Date.now()-Date.parse(newsDB.updated)>3599000){
    api('refresh/news',{}).then(()=>api('news')).then(x=>{newsDB=x;if(active==='news'&&!document.querySelector('#nwSearch:focus'))render()}).catch(()=>{})
   }
  }
  setInterval(check,900000);document.addEventListener('visibilitychange',check);check()
  api('status').then(s=>{if(Date.now()-Date.parse(s.roster?.checked||directory.updated)>86400000)refreshRoster();if(Date.now()-Date.parse(s.history?.checked||'2026-12-24T01:00Z')>86400000)updateRecords(true)}).catch(()=>{})
 }catch(e){console.error(e);if(Sports.current())return;main.innerHTML=panel('Unable to load the snapshot',sub('Check the connection, then try again.')+btn('Retry','init()','primary'))}
}
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('hashchange',()=>{const hash=window.location.hash.slice(1);if(Sports.route(hash))return;const key=readRoute(hash)||'card';if(roster&&key){active=key;modal.close();render();window.scrollTo(0,0)}})
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}})
if(typeof window!=='undefined'&&window.location&&window.addEventListener){
 Sports.leagueBar()
 Sports.route(window.location.hash?.slice(1)||'')
}
init()

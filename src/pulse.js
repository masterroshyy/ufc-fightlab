// Private watches are synced independently of the ticket journals.
const Pulse=(()=>{
 const leagues=[{id:'ufc',label:'UFC'},...sportLeagues]
 const league=id=>leagues.find(l=>l.id===id)
 const safe=x=>String(x??'').replace(/[^A-Za-z0-9_.-]/g,'')
 const heading=(name,copy)=>'<div class="px-title"><h3>'+esc(name)+'</h3><small>'+esc(copy)+'</small></div>'
 const button=(label,js,style='subtle')=>btn(label,'Pulse.'+js,style)
 function code(x){
  if(x.key==='draw')return 'Draw'
  if(x.key==='over'||x.key==='under')return (x.key==='over'?'Over ':'Under ')+x.line
  const team=['a','spreadA'].includes(x.key)?x.home:x.away
  return team+(x.key?.startsWith('spread')?' '+(x.line>0?'+':'')+x.line:' moneyline')
 }
 const matchup=x=>x.away?x.home+' vs '+x.away:x.home
 const side=(x,k)=>x.selection|| (k==='draw'?'Draw':k==='a'?x.home:x.away)
 const on=x=>x&&Date.now()>=Date.parse(x)&&Date.now()-Date.parse(x)<180000
 const stamp=t=>Date.parse(t)?when(t,'stamp')+' ET':'Not checked'
 const idOf=(l,g)=>({league:l,id:String(g.id),start:g.start,home:g.a.name,away:g.b.name})
 let prefs={},watches=[],pending=null,pinned='',draft,seq=0,ready=false,last=0,cycle=0
 const shielded=()=>typeof Viewing!=='undefined'&&(Viewing.blind()||Viewing.safe())||typeof Ringside!=='undefined'&&Ringside.masked()
 // Fork (BetLab): keep notification limits local to this profile and this
 // browser. Server-side monitoring and exact-line target rules are unchanged.
 const frequencies=[['each','Every update'],['daily','First each day'],['off','Muted']]
 const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 function readMap(key,fallback){
  try{
   const data=JSON.parse(accountStorage.getItem(key)||'{}')
   if(data&&typeof data==='object'&&!Array.isArray(data))return data
  }catch{}
  return fallback
 }
 const ruleKey='watch-frequency-v1'
 let rules=readMap(ruleKey,{}),volatile=false
 const mode=w=>frequencies.find(([value])=>value===rules[w.uid]?.mode)?.[0]||'each'
 const reloadRules=()=>{if(!volatile)rules=readMap(ruleKey,rules)}
 function persistRules(){
  try{accountStorage.setItem(ruleKey,JSON.stringify(rules));volatile=false}catch{volatile=true}
 }
 function frequency(uid,value){
  if(shielded()||!watches.some(w=>w.uid===uid)||!frequencies.some(([v])=>v===value))return
  reloadRules()
  rules[uid]={...rules[uid],mode:value}
  persistRules()
  populate()
  const status=el('px-save')
  if(status)status.textContent=volatile?'Storage unavailable. This change lasts until you reload.':'Alert frequency saved on this device.'
 }
 function permit(w){
  const choice=mode(w),day=calendar.format(Date.now())
  if(choice==='off'||choice==='daily'&&rules[w.uid]?.day===day)return false
  if(rules[w.uid]?.day!==day){
   rules[w.uid]={mode:choice,day}
   persistRules()
  }
  return true
 }
 // Apply event preferences only to the same fixture. A price watch has
 // its own independent crossing rule, even on the same game.
 function allowEvent(where){
  if(shielded())return false
  if(!where?.league||!where.id&&!where.card)return true
  const starts=[where.start,where.previousStart].map(Date.parse).filter(Number.isFinite)
  const rows=watches.filter(w=>{
   if(w.target!=null||w.league!==where.league)return false
   if(where.start&&!starts.includes(Date.parse(w.start))&&!starts.includes(Date.parse(w.boutStart)))return false
   if(!where.id)return String(where.card)===String(w.card)
   if(String(where.id)!==String(w.id))return false
   return !where.a||where.a===w.home&&where.b===w.away||w.league==='ufc'&&where.a===w.away&&where.b===w.home
  })
  if(!rows.length)return true
  reloadRules()
  // A single card reminder counts toward each participating fight watch.
  return rows.map(permit).some(Boolean)
 }
 const watchLabel=w=>matchup(w)+' · '+code(w)
 function reason(w){
  return watchLabel(w)+' · DraftKings '+am(w.price)+' met your '+am(w.target)+' target on '+stamp(w.at)+'. Verify the current line.'
 }
 function watchList(){
  if(shielded())return []
  return watches.map(({account,owner,...w})=>({...w,frequency:mode(w)}))
 }
 // The hourly worker preserves threshold crossings between background checks.
 // More frequent dashboard reads need their own per-profile latch between jobs.
 let latches=readMap('price-crossings',{}),memoryOnly=false
 const odds=n=>Number.isInteger(n)&&Math.abs(n)>=100&&Math.abs(n)<=100000
 const validQuote=w=>odds(w.price)&&odds(w.target)&&w.hit===(w.price>=w.target)&&
  (['over','under','spreadA','spreadB'].includes(w.key)?Number.isFinite(w.line):['a','b','draw'].includes(w.key)&&w.line==null)
 // Every in-app surface must see the same accepted observation.
 function checkedWatch(w){
  if(w.target==null)return w
  const prior=latches[w.uid],at=Date.parse(w.at),lastAt=Date.parse(prior?.at)
  const conflict=at===lastAt&&(w.hit!==prior.hit||odds(prior.price)&&prior.price!==w.price)
  if(w.state!=='pre'||!(Date.parse(w.boutStart||w.start)>Date.now())||!on(w.at)||
     at<lastAt||!validQuote(w)||conflict){
   return {...w,at:null,price:null,hit:false,trigger:w.storedTrigger}
  }
  return w
 }
 function crossings(rows){
  const next={},hits=[]
  for(const w of rows){
   if(w.target==null)continue
   const prior=latches[w.uid]
   if(!w.at){
    if(prior)next[w.uid]=prior
    continue
   }
   // A later background check can observe a drop and recovery while the
   // browser is closed. An uninterrupted qualifying price stays latched.
   const below=Date.parse(w.belowAt),trigger=Date.parse(w.trigger)
   const recovered=below>Date.parse(prior?.at)&&below<trigger&&trigger<=Date.parse(w.at)&&on(w.trigger)
   const crossed=w.hit&&(!prior?.hit||recovered)
   if(crossed&&permit(w))hits.push(w)
   next[w.uid]={hit:w.hit,at:w.at,price:w.price,receipt:crossed?{at:w.at,price:w.price}:prior?.receipt}
  }
  latches=next
  try{accountStorage.setItem('price-crossings',JSON.stringify(next));memoryOnly=false}catch{memoryOnly=true}
  return hits
 }
 try{pinned=accountStorage.getItem('pinned-score')||''}catch{}
 const readApi=async(part,body)=>api('pulse/'+part,body)
 const nav=tab=>'<div class="px-tabs px-menu">'+[['me','Following'],['league','Pick league'],['settings','Preferences'],...(accountId==='triage'?[['health','Feed health']]:[])].map(([k,v])=>button(v,"show('"+k+"')",tab===k?'primary':'subtle')).join('')+'</div>'
 const line=x=>x.state==='post'?'Final · '+x.score:x.state==='in'?(on(x.checked)?'Live · ':'Last score · ')+x.score+' · '+(x.status||''):Date.parse(x.boutStart||x.start)<=Date.now()?'Awaiting result':x.target!=null?(on(x.at)?am(x.price)+' · ':'')+'Target '+am(x.target):stamp(x.boutStart||x.start)
 function populate(){
  const node=el('px-launch')
  if(!node)return
  const hits=shielded()?0:watches.filter(x=>mode(x)!=='off'&&x.state==='pre'&&validQuote(x)&&x.hit&&on(x.at)&&Date.parse(x.boutStart||x.start)>Date.now()).length
  node.innerHTML=icon('stats',16)+'<b>My hub</b>'+(hits?'<em>'+hits+'</em>':'')
  const chip=el('px-pin'),x=watches.find(w=>w.uid===pinned)
  if(chip){
   if(shielded()){chip.hidden=true;return}
   chip.hidden=!x
   if(x)chip.innerHTML='<button onclick="Pulse.jump('+watches.indexOf(x)+')"><b>'+esc(league(x.league)?.label)+' · '+esc(x.away?x.away+' @ '+x.home:x.home)+'</b><span>'+esc(line(x))+'</span></button><button aria-label="Unpin" onclick="Pulse.pin(-1)">'+icon('x',18)+'</button>'
  }
 }
 function pin(i){
  pinned=watches[i]?.uid||''
  try{accountStorage.setItem('pinned-score',pinned)}catch{}
  populate()
  if(i>=0)modal.close()
 }
 async function sync(){
  if(pending)return pending
  const active=watches.filter(w=>w.state!=='post'&&(w.target!=null||Date.parse(w.boutStart||w.start)<Date.now()+300000))
  const focus=active.find(w=>w.uid===pinned)?.league||active[cycle++%active.length]?.league
  pending=readApi('me'+(focus?'?refresh='+safe(focus):'')).then(x=>{
   if(!memoryOnly)latches=readMap('price-crossings',latches)
   prefs=x.prefs;watches=x.watches.map(checkedWatch);ready=true;last=Date.now()
   reloadRules()
   const expired=Object.keys(rules).filter(id=>!watches.some(w=>w.uid===id))
   for(const id of expired)delete rules[id]
   if(expired.length)persistRules()
   if(Array.isArray(prefs.favorites))Sports.syncFavorites(prefs.favorites)
   if(!shielded())for(const w of crossings(watches)){
    if(typeof Arena!=='undefined')Arena.target(w)
    else notify(reason(w))
   }
   populate()
   if(!shielded()&&typeof modal!=='undefined'&&modal.open){
    for(const row of modal.querySelectorAll?.('.px-hub [data-watch]')||[]){
     const w=watches.find(x=>x.uid===row.dataset.watch)
     if(!w){row.hidden=true;continue}
     const text=row.querySelector('.px-observation')
     const status=watchStatus(w)
     if(text.innerHTML!==status)text.innerHTML=status
    }
   }
  }).finally(()=>{pending=null})
  return pending
 }
 async function saveFavorites(favorites){
  try{prefs=await readApi('preferences',{favorites})}catch{notify('Saved locally. Cloud sync unavailable.')}
 }
 function showBody(tab,body){popup('My hub',nav(tab)+'<div class="px-hub">'+body+'</div>',true)}
 function jump(i){
  const x=watches[i]
  if(!x||shielded())return
  if(modal.open)modal.close()
  if(x.league==='ufc'){if(typeof Arena!=='undefined')Arena.fight(x.id,x.home,x.away,x.key,x.target);else Sports.open('card');return}
  Sports.open(x.league,'board',x.id)
 }
 async function remove(i){
  const x=watches[i]
  if(!x||shielded())return
  const job=seq
  try{
   await readApi('remove',{uid:x.uid})
   if(pinned===x.uid)pin(-1)
   await pending?.catch(()=>{})
   if(job===seq&&modal.open&&modal.querySelector('.px-tabs'))await show('me')
   else await sync()
  }catch(err){notify(err.message)}
 }
 // A poll can reorder watches while the hub is open. Resolve a row by
 // its stable identity at tap time so Remove never hits a different watch.
 function act(node,action){
  if(shielded())return
  const i=watches.findIndex(w=>w.uid===node.closest('[data-watch]').dataset.watch)
  if(i<0)return show('me')
  if(action==='remove')return remove(i)
  if(action==='open')return jump(i)
  if(action==='pin'){pin(watches[i].uid===pinned?-1:i);if(modal.open)show('me')}
 }
 function watchStatus(w){
  if(w.target==null)return w.state==='pre'&&Date.parse(w.boutStart||w.start)>Date.now()?'':'<div>'+esc(line(w))+'</div>'
  const receipt=latches[w.uid]?.receipt
  const saved=Date.parse(w.storedTrigger)>Date.parse(receipt?.at)||!receipt
  const at=saved?w.storedTrigger:receipt.at
  const met=saved?'Target met':am(receipt.price)+' met '+am(w.target)
  const history=Date.parse(at)<=Date.now()?'<small>Last crossing · '+esc(met+' · '+stamp(at))+'</small>':''
  const open=w.state==='pre'&&Date.parse(w.boutStart||w.start)>Date.now()
  const seen=on(w.at)&&open&&validQuote(w)
  const status=!open?line(w):seen?'DraftKings '+am(w.price)+' · '+stamp(w.at):'No fresh price for this exact line'
  return '<b>'+esc(code(w)+' · Target '+am(w.target)+' or better')+'</b><div class="'+(seen&&w.hit?'px-hit':'')+'">'+esc(status)+'</div>'+history
 }
 function watchCard(x){
  const target=x.target!=null
  const label=target?'Price crossings':'Event updates'
  const aria=label+' for '+matchup(x)+(target?' · '+code(x):'')
  return '<article class="px-item" data-watch="'+esc(x.uid)+'"><div class="px-details"><small>'+esc(league(x.league)?.label)+' · '+
   (x.league==='ufc'?(x.boutStart?'Bout time · ':'Card fallback · '):'')+esc(stamp(x.boutStart||x.start))+'</small><h4>'+esc(matchup(x))+'</h4>'+
   '<div class="px-observation">'+watchStatus(x)+'</div></div>'+
   '<div class="px-actions"><label>'+label+'<select aria-label="'+esc(aria)+'" onchange="Pulse.frequency(this.closest(\'[data-watch]\').dataset.watch,this.value)">'+
   opts(frequencies,mode(x))+'</select></label><div class="px-tabs">'+button('Open',"act(this,'open')",'text')+
   button(pinned===x.uid?'Unpin':'Pin score',"act(this,'pin')")+button('Remove',"act(this,'remove')",'text')+'</div></div></article>'
 }
 function following(){
  const targets=watches.filter(w=>w.target!=null).length,events=watches.length-targets
  return heading('Smart watchlist','Private to '+accountName+' · '+events+(events===1?' event':' events')+' · '+targets+(targets===1?' price target':' price targets'))+
   (watches.length?'<details class="px-guide"><summary>How watch alerts work</summary>'+
    sub('Event updates include start times, scores and finals. A price alert fires when the exact saved market meets your target. A new crossing requires an observed price below it first.')+
    sub('First each day limits that watch to one in-app alert per Eastern calendar day. Muting keeps it on your list. Frequency applies on this device. General alert settings and scheduled checks stay separate.')+
    sub('Observation times show when a price was recorded. Check the current line in DraftKings.')+'</details>'+
    '<div id="px-save" role="status" aria-live="polite"></div>'+watches.map(watchCard).join('')+button('Refresh','show()'):
    sub('Choose Follow event on a matchup to track its start and result. Use Price alert under My bets to follow a specific line.'))
 }
 function weekStart(){
  const p=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now())
  const d=new Date(p+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  return d.toISOString().slice(0,10)
 }
 function party(rows){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
  const week=weekStart(),end=new Date(Date.parse(week)+7*86400000).toISOString().slice(0,10),recent=rows.filter(x=>day.format(Date.parse(x.boutStart||x.start))>=week&&day.format(Date.parse(x.boutStart||x.start))<end)
  const graded=recent.filter(x=>x.grade),people=[...new Set(recent.map(r=>r.name))]
  const top=people.map(name=>{
   const gradedPicks=graded.filter(x=>x.name===name),wins=gradedPicks.filter(x=>x.key===x.grade).length
   const rivals=gradedPicks.flatMap(x=>graded.filter(y=>y.name!==name&&x.id===y.id&&x.start===y.start&&y.league===x.league&&y.key!==x.key).map(y=>+(x.key===x.grade)-Number(y.key===y.grade)))
   return {name,wins,n:gradedPicks.length,opposed:rivals.filter(x=>x>0).length+'–'+rivals.filter(x=>x<0).length}
  }).sort((a,b)=>b.wins-a.wins||a.n-b.n)
  return heading('Weekly leaderboard','Week of '+week+' · ET · ranked by correct picks')+
   (top.length?grid(['Profile','Correct','Accuracy','Head-to-head'],top.map(x=>[esc(x.name),x.wins+' / '+x.n,x.n?pct(x.wins/x.n):'—',x.opposed])):'')+
   sub('Use Pick league on an upcoming matchup to enter. Only a deliberately shared pick and profile name appear here. Head-to-head counts opposing picks on the same event. Scores update when a matching winner is reported.')+
   heading('Shared predictions','Last 28 days')+(rows.length?grid(['Event','Profile','Pick','Result'],rows.map(x=>[esc(matchup(x))+'<br><small>'+esc(stamp(x.start))+'</small>',esc(x.name),esc(side(x,x.key)),x.grade?(x.key===x.grade?'Correct':'Miss'):'Pending'])):sub('No shared predictions yet.'))
 }
 async function show(tab='me'){
  if(shielded()&&tab!=='settings')return popup('My hub',sub('Scores and targets are hidden in protected viewing.'))
  const job=++seq
  showBody(tab,sub('Checking…'))
  try{
   if(tab==='me'||tab==='settings')await sync()
   const data=tab==='league'||tab==='health'?await readApi(tab):null
   if(job!==seq||shielded()&&tab!=='settings'||!modal.open||!modal.querySelector('.px-tabs'))return
   let body=''
   if(tab==='league')body=party(data.rows)
   else if(tab==='health')body=heading('Feed health','Last saved responses · '+data.rows.length+' competitions')+
    sub('Live and DK count only observations under three minutes old. Confirmed counts paired scoreboard checks. Open a league to request an update.')+
    grid(['Sport','Last response','Feed','Live','Confirmed','DK'],data.rows.map(x=>[button(x.label,"goLeague('"+safe(x.id)+"')",'text'),esc(stamp(x.stamp)),x.failed?'Failed':!x.stamp?'Unavailable':x.partial?'Partial':on(x.stamp)?'Recent':'Last saved',x.live,x.verified,x.prices]))
   else if(tab==='settings')body=heading('Start screen','Applies on next sign-in on every device.')+'<select aria-label="Home competition" onchange="Pulse.home(this.value)">'+opts([['default','Profile default'],...leagues.map(l=>[l.id,l.label])],prefs.home||'default')+'</select>'+
    sub('Your followed teams, event watches and price alerts sync to this profile. The floating score position stays on this device.')+button('Appearance','appearance()')
   else body=following()
   showBody(tab,body)
  }catch(err){if(job===seq&&modal.open)showBody(tab,sub(esc(err.message))+button('Retry',"show('"+tab+"')"))}
 }
 function appearance(){modal.close();Studio.settings()}
 function goLeague(id){modal.close();Sports.open(id==='ufc'?'card':id)}
 async function home(id){try{prefs=await readApi('preferences',{home:id});notify('Home preference saved.')}catch(err){notify(err.message)}}
 function alert(x,leagueId){
  draft={league:leagueId,id:String(x.event).split('/').pop(),home:x.home,away:x.away,start:x.start,key:x.key,line:x.line??null}
  popup('DraftKings price alert',heading(x.label,x.market+' · '+x.match)+
   '<label>American odds or better <input id="px-target" type="number" min="-100000" max="100000" step="1" value="'+x.price+'"></label>'+
   sub('The exact market must still be available. Price checks are periodic and may miss short-lived moves.')+button('Save alert',"send('watch',true)",'primary'))
 }
 function setup(x,mode){
  draft=x
  if(mode==='watch'){draft.key='a';return send('watch')}
  const options=[['a',x.home],['b',x.away],...(['soccer','rugby'].includes(league(x.league)?.kind)?[['draw','Draw']]:[])]
  popup('Pick league',heading('Choose a winner',stamp(x.start))+'<select id="px-pick" aria-label="Your prediction">'+opts(options,'a')+'</select>'+
    sub('Share this pick under your profile name with other FightLab profiles. Your entry locks on submission. Your bets and balances remain private.')+
    button('Share my pick',"send('pick')",'primary'))
 }
 async function send(mode,priced=false){
  const x={...draft}
  if(priced)x.target=Number(el('px-target')?.value)
  if(mode==='pick')x.key=el('px-pick')?.value
  try{await readApi(mode,x);await pending?.catch(()=>{});await show(mode==='pick'?'league':'me')}catch(err){notify(err.message)}
 }
 function tools(l,g){
  if(!g?.a||!g?.b||g.state==='post'||g.dateOnly||g.saved)return ''
  return '<div class="px-fixture">'+button('Follow event',"game('watch')",'text')+(g.state==='pre'&&Date.parse(g.start)>Date.now()?button('Pick league',"game('pick')",'text'):'')+'</div>'
 }
 function fieldTools(g){
  if(!g||g.state==='post'||g.saved||!['in','pre'].includes(g.state))return ''
  const cutoff=g.dateOnly?Date.parse(g.start.slice(0,10)+'T00:00Z')-14*3600000:Date.parse(g.start)
  return '<div class="px-fixture">'+button('Follow event',"field('watch')",'text')+(g.state==='pre'&&cutoff>Date.now()&&g.field?.length>1?button('Pick league',"field('pick')",'text'):'')+'</div>'
 }
 function field(mode){
  const event=Sports.pulseField()
  if(!event?.g)return
  const {c,g}=event
  draft={id:String(g.id),league:c.id,start:g.start,home:g.name,away:'',key:'a'}
  if(mode==='watch')return send('watch')
  const options=g.field.filter(p=>p.id&&p.name).map(p=>['entrant:'+safe(p.id),p.name])
  popup('Pick league',heading(g.name,'Pick the winner')+'<select id="px-pick" aria-label="Your prediction">'+opts(options,options[0]?.[0])+'</select>'+
   sub('Your profile name and pick will be shared with other profiles. Entries lock on submission.')+button('Share my pick',"send('pick')",'primary'))
 }
 function game(mode){
  const x=Sports.pulseEvent()
  if(x)setup(idOf(x.c.id,x.g),mode)
 }
 function ufc(mode){
  const f=current()
  if(f)setup({league:'ufc',id:String(f.id),home:f.a,away:f.b,start:f.date},mode)
 }
 function init(){
  if(!el('px-launch'))return
  populate()
  const start=location.hash
  sync().then(()=>{
   const initial=homeSport==='card'?'':'#sport/'+homeSport+'/board'
   if(start===initial&&location.hash===start&&prefs.home&&prefs.home!=='default'&&league(prefs.home))goLeague(prefs.home)
  }).catch(()=>{})
  setInterval(()=>{if(!document.hidden&&Date.now()-last>25000&&(!ready||watches.length||Date.now()-last>180000))sync().catch(()=>{})},30000)
  window.addEventListener('online',()=>{sync().catch(()=>{});if(Sports.current())Sports.resume();else checkUfcFeeds(true)})
  let down
  main.addEventListener('touchstart',ev=>{
   const o=ev.target.closest('#sp-stage')
   if(!o||ev.touches.length!==1||ev.target.closest('button,input,a,select,details,table,.sp-plot,.sp-scroll,[role=slider]')){down=null;return}
   down=ev.touches[0]
  },{passive:true})
  main.addEventListener('touchend',ev=>{
   if(!down)return
   const x=ev.changedTouches[0],dx=x.clientX-down.clientX,dy=x.clientY-down.clientY;down=null
   if(Math.abs(dx)>85&&Math.abs(dx)>3*Math.abs(dy))Sports.adjacent(dx>0?-1:1)
  },{passive:true})
 }
 return {tracked:()=>watches.slice(),watches:watchList,refresh:async()=>{if(!shielded()&&Date.now()-last>25000)await sync();return watchList()},
  allowEvent,reason,validQuote,watchLabel,frequency,act,init,show,pin,jump,remove,goLeague,appearance,home,alert,game,ufc,tools,field,fieldTools,send,saveFavorites}
})()

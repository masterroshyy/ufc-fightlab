// Personal reporting uses integer cents throughout. Real and simulated tickets
// live in separate lists, each scoped to a signed account and platform owner.
const BankDesk=(()=>{
 const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const today=t=>et.format(t),day=t=>Date.parse(today(t)+'T12:00Z')/86400000
 const monday=d=>d-new Date(d*86400000).getUTCDay()+1-(new Date(d*86400000).getUTCDay()===0?7:0)
 const cents=v=>Math.round(Number(v)*100),money=v=>dollars(v/100),sum=(rows,f)=>rows.reduce((s,t)=>s+f(t),0)
 const valid=p=>Number.isSafeInteger(p)&&Math.abs(p)>=100&&Math.abs(p)<=100000
 const outcome=t=>['Won','Lost','Cashed out'].includes(t.status)
 const timestamp=t=>t.settledAt||t.placedAt||t.id
 const cashStake=(k,t)=>k?t.stake:cents(t.stake)
 const payout=(k,t)=>t.paidCents??(t.status==='Won'?(k?(t.ticketOdds?returned(t.stake,[t.ticketOdds]):t.gross):cents(t.stake*t.d)):t.status==='Void'?cashStake(k,t):0)
 const ticketName=l=>l.label||l.name||'Selection'
 const legMarket=l=>l.market||(l.prop?'Player prop':l.manual?'Manual':l.key?.startsWith('spread')?'Spread':['over','under'].includes(l.key)?'Total':l.method>=10?'Finish round':l.method>=4?'Distance':l.method>=0?'Method':'Moneyline')
 const league=id=>id==='ufc'?'UFC':(typeof sportLeagues!=='undefined'&&sportLeagues.find(x=>x.id===id)?.label)||id
 const statsBy=(rows,f)=>{
  const groups=new Map()
  for(const x of rows){
   const key=f(x),g=groups.get(key)||[]
   g.push(x);groups.set(key,g)
  }
  return [...groups.entries()].sort((a,b)=>b[1].length-a[1].length)
 }
 const legId=l=>l.league?l.event:'ufc/'+l.id
 const eventName=l=>l.match||(l.a&&l.b?l.a+' vs '+l.b:l.other?l.name+' vs '+l.other:l.name)
 const modelName=l=>l.model||(l.manual?'Manual':l.p==null?'Unrated':'UFC baseline')
 const book=k=>k?Sports.bankBook():journal
 const ready=k=>AccountJournal.ready(k)
 const defaults=()=>({linked:false,initial:cents(journal.budget),single:0,daily:0,weekly:0,exposure:0,loss:0,until:0,auto:false,unit:100})
 const prefs=()=>({...defaults(),...journal.desk})
 const key=()=>paper?'paper':'tickets'
 const base=(k,p=paper)=>book(k)?.[p?'paper':'tickets']||[]
 const packed=(k,t,sim=false)=>{
  const risk=cashStake(k,t),paid=payout(k,t)
  return {...t,k,sim,risk,paid,profit:outcome(t)?paid-risk:0,stake:risk/100,d:k?t.ticketOdds?dec(t.ticketOdds):t.gross/t.stake:t.d,
   leagues:[...new Set(t.legs.map(l=>l.league||'ufc'))],
   model:[...new Set(t.legs.map(modelName))].join(' + '),
   market:t.legs.length>1?'Parlay':legMarket(t.legs[0]),source:[...new Set(t.legs.map(l=>l.pick||l.sourceLabel||(l.manual?'Manual':'Slip')))].join(' + ')}
 }
 const records=(k=null,sim=false)=>[0,1].filter(i=>k==null||i===k).flatMap(i=>base(i,sim).map(t=>packed(i,t,sim)))
 const summarize=rows=>{
  const settled=rows.filter(outcome),risk=sum(settled,t=>t.risk),profit=sum(settled,t=>t.profit)
  const wins=settled.filter(t=>t.status==='Won').length,losses=settled.filter(t=>t.status==='Lost').length
  const open=rows.filter(t=>t.status==='Open'),exposure=sum(open,t=>t.risk)
  let peak=0,net=0,draw=0
  for(const t of settled.slice().sort((a,b)=>timestamp(a)-timestamp(b))){
   net+=t.profit;peak=Math.max(peak,net);draw=Math.max(draw,peak-net)
  }
  return {settled,risk,profit,roi:risk?profit/risk:null,wins,losses,rate:wins+losses?wins/(wins+losses):null,open,exposure,draw}
 }
 function limits(rows,d,now=Date.now()){
  const date=day(now),week=monday(date)
  let daily=0,weekly=0,loss=0
  for(const t of rows){
   const logged=day(t.placedAt||t.id)
   if(!['Draft','Void'].includes(t.status)){
    if(logged===date)daily+=t.risk
    if(logged>=week&&logged<=date)weekly+=t.risk
   }
   if(outcome(t)&&day(timestamp(t))===date)loss-=t.profit
  }
  const held=sum(rows.filter(t=>t.status==='Open'),t=>t.risk)
  const caps=[['Daily stake',d.daily,daily],['Weekly stake',d.weekly,weekly],['Open risk',d.exposure,held],['Daily net loss',d.loss,Math.max(0,loss)]].filter(x=>x[1]>0)
  const left=Math.min(Infinity,...caps.map(([,limit,used])=>Math.max(0,limit-used)))
  const reason=d.until>now?'Cooldown through '+when(new Date(d.until).toISOString(),'stamp')+' ET':caps.find(([,limit,used])=>limit<=used)?.[0]
  return {caps,left:reason?0:left,reason:reason?reason+(d.until>now?'':' limit reached'):'',single:d.single||Infinity}
 }
 const riskState=()=>limits(records(),prefs())
 const paused=()=>!!available(0).reason
 const cached=[]
 const available=k=>{
  const inputs=[book(0),book(1),book(0)?.desk,book(0)?.tickets,book(1)?.tickets,ready(0),ready(1),Math.floor(Date.now()/1000)]
  if(cached[k]&&inputs.every((v,i)=>v===cached[k].inputs[i]))return cached[k].value
  const d=prefs(),all=records(),rows=d.linked?all:all.filter(t=>t.k===k)
  const start=d.linked?d.initial:cents(book(k)?.budget||0),s=summarize(rows)
  const {reason,left,single}=limits(all,d)
  const balance=start+s.profit,free=balance-s.exposure
  const sync=ready(0)&&ready(1)
  const value={...s,rows,start,balance,free,reason,linked:d.linked,sync,room:sync?Math.max(0,Math.min(free,left)):0,single}
  cached[k]={inputs,value}
  return value
 }
 let paper=false,scope='mine',period='all',status='all',group='market',page=0,tab='tickets',host=0,sourcePick
 const pausedText=()=>riskState().reason
 const pauseBanner=()=>'<div class="bd-warning">'+esc(pausedText())+'. Suggestions are paused. Your recorded bets remain available. '+btn('Review limits','BankDesk.settings()','text','tune')+'</div>'
 const sameEvent=(a,b)=>legId(a)===legId(b)||!!(a.propId&&a.league===b.league&&a.propId===b.propId)
 function warnings(k,legs,amount){
  if(!legs.length||!(amount>0))return ''
  const w=[],d=available(k),rows=records().filter(t=>t.status==='Open')
  const overlap=rows.filter(t=>t.legs.some(x=>legs.some(y=>sameEvent(x,y))))
  if(overlap.length)w.push(overlap.length+' open ticket'+(overlap.length>1?'s':'')+' already depend on these matchups. Combined stakes would be '+money(sum(overlap,t=>t.risk)+cents(amount))+'.')
  const athletes=rows.filter(t=>!overlap.includes(t)&&t.legs.some(x=>legs.some(y=>
   x.league===y.league&&((x.aid&&x.bid&&[x.aid,x.bid].some(a=>[y.aid,y.bid].includes(a)))||
    (x.prop&&y.prop&&norm(x.label?.split(' · ')[0])===norm(y.label?.split(' · ')[0]))))))
  if(athletes.length)w.push('An athlete also appears on another open ticket. These results may be correlated.')
  if(legs.length>1&&legs.some(l=>l.manual))w.push('Manual legs need a check for shared matchups and correlated outcomes.')
  if(!d.sync)w.push('Reconnect both journals to verify available funds.')
  else if(d.reason)w.push(d.reason+'.')
  else if(cents(amount)>Math.min(d.single,d.room))w.push('This stake exceeds your available balance or limits. Remaining for one new ticket is '+money(Math.min(d.single,d.room))+'.')
  const detail=typeof Evidence!=='undefined'&&typeof Arena!=='undefined'?Evidence.before(k,rows,legs,amount):''
  return (w.length?'<div class="bd-warning" role="status">'+w.map(esc).join(' ')+'</div>':'')+detail
 }
 function quick(k){
  if(!ready(k))return ''
  const d=available(k)
  return '<div class="bd-strip">'+(d.sync?'<span><b>'+money(d.free)+'</b> available · '+money(d.exposure)+' open · '+(d.linked?'Linked balance':k?'Sports':'UFC')+'</span>':'<span>Checking balances</span>')+
    btn('My results',k?"Sports.setBets('log')":"switchBets('Journal')",'text','stats')+btn(prefs().auto?'Paper tracking on':'Limits & paper','BankDesk.settings()','text','tune')+'</div>'
 }
 const withPick=(label,row,fn)=>{
  sourcePick={pick:label,model:row.model||'Calibrated singles',p:row.p,push:row.push,priceAtPick:row.price,market:row.market,asof:row.asof}
  try{return fn()}finally{sourcePick=undefined}
 }
 const picked=()=>sourcePick?{...sourcePick}:{}
 const change=x=>x.change?'<div class="bd-change">'+esc(x.change)+'</div>':''
 const previous=new Map()
 function observe(id,rows){
  if(!rows.length)return
  const key='bd-prices-'+id
  let old={}
  try{old=JSON.parse(accountStorage.getItem(key)||'{}')}catch{}
  const current={}
  for(const x of rows){
   const name=JSON.stringify([x.event,x.home,x.away,x.start,x.key,x.line??null])
   const last=old?.[name],stamp=Date.parse(x.asof)
   const changed=last&&last.at<stamp&&(last.price!==x.price||Math.abs(last.p-x.p)>.0005)
   const item={price:x.price,p:x.p,at:stamp}
   if(changed){
    const parts=[]
    if(last.price!==x.price)parts.push(am(last.price)+' to '+am(x.price))
    if(Math.abs(last.p-x.p)>.0005)parts.push('Model '+pp(x.p-last.p))
    item.delta='Since '+when(new Date(last.at).toISOString(),'stamp')+' ET · '+parts.join(' · ')
   }else if(last?.at<=stamp&&typeof last.delta==='string')item.delta=last.delta
   current[name]=item
   if(item.delta)x.change=item.delta
  }
  try{const text=JSON.stringify(current);if(previous.get(id)!==text){accountStorage.setItem(key,text);previous.set(id,text)}}catch{}
 }
 function repaint(){
  if(typeof modal!=='undefined'&&modal.open)return
  if(active==='sport')Sports.refreshLedger()
  else if(active==='journal'||active==='arena')render()
 }
 function settings(){
  if(!ready(0)||!ready(1))return notify('Refresh both journals before changing limits.')
  const d=prefs(),cash=(title,name,required=false)=>'<label>'+title+' ($)<input name="'+name+'" type="number" step=".01" min="'+(name==='unit'?'.01':'0')+'" max="1000000" inputmode="decimal" value="'+(d[name]||required?d[name]/100:'')+'" '+(required?'required':'placeholder="No limit"')+'></label>'
  const check=(name,label)=>'<label class="bd-check"><input name="'+name+'" type="checkbox" '+(d[name]?'checked':'')+'>'+label+'</label>'
  const cooldown=[['0',d.until>Date.now()?'Keep current cooldown':'Off'],['1','1 hour'],['24','24 hours'],['72','3 days'],['168','7 days'],['720','30 days']]
  popup('Bankroll & limits','<form class="bd-form" onsubmit="BankDesk.saveSettings(event,'+journal.version+')">'+check('linked','Use one DraftKings balance across all sports')+
   sub('A linked balance uses one starting amount for this profile. Both journals keep their history and separate starting amounts.')+
   cash('Linked starting amount','initial',true)+'<h4>Personal limits</h4>'+sub('Planning limits apply across sports. Days and Monday–Sunday weeks follow Eastern time. Logging actual wagers remains available. These controls do not change DraftKings settings.')+
   '<div class="bd-inputs">'+cash('Per ticket','single')+cash('Open risk','exposure')+cash('Daily stakes','daily')+cash('Weekly stakes','weekly')+cash('Daily net loss','loss')+
   '<label>Pause suggestions<select name="pause">'+opts(cooldown,'0')+'</select></label></div>'+
   sub('An active cooldown cannot be shortened. '+(d.until>Date.now()?'Ends '+when(new Date(d.until).toISOString(),'stamp')+' ET.':''))+
   check('auto','Automatically record Best value picks in Paper')+cash('Simulated stake per pick','unit',true)+
   sub('Captures the first qualifying price per event when you view Best value. Paper tickets are simulated and separate from your balance. Matched final scores are checked when the journal is open.')+
   '<button class="btn primary full" type="submit">Save preferences</button><p class="red" id="bd-message" role="alert"></p></form>')
 }
 async function saveSettings(ev,version){
  ev.preventDefault()
  const f=new FormData(ev.target),d=prefs()
  if(version!==journal.version){el('bd-message').textContent='Journal changed. Reopen preferences to review.';return}
  for(const k of ['initial','daily','weekly','single','exposure','loss','unit'])d[k]=cents(f.get(k)||0)
  d.auto=f.has('auto');d.linked=f.has('linked')
  d.until=Math.max(d.until>Date.now()?d.until:0,+f.get('pause')?Date.now()+Number(f.get('pause'))*3600000:0)
  if(await AccountJournal.write(0,{...journal,desk:d})){modal.close();repaint();notify('Profile preferences saved.')}
  else if(el('bd-message'))el('bd-message').textContent='Preferences not saved. Refresh your journals and try again.'
 }
 // Snapshot each eligible paper signal once. A later reprice never replaces it.
 const capturing=[false,false]
 function pickTicket(id,x,stamp,unit){
  const k=Number(id!=='ufc')
  const common={book:'DraftKings',odds:x.price,p:x.p,push:x.push,market:x.market,model:k?'League model':'Calibrated singles',pick:'Best value',asof:x.asof}
  const t={id:stamp,placedAt:stamp,status:'Open',book:'DraftKings',p:x.p}
  if(!k){
   const f=board?.cards?.flatMap(c=>c.fights).find(f=>String(f.id)===x.event&&x.home===f.a&&x.away===f.b&&f.date===x.start)
   if(!f)return
   const j=x.key==='a'?0:1
   return {...t,stake:unit/100,d:dec(x.price),legs:[{...common,id:f.id,event:f.event,date:f.date,a:f.a,b:f.b,aid:f.aid,bid:f.bid,method:-1,j,rounds:f.rounds,name:x.label,other:j?f.a:f.b}]}
  }
  if(!x.event.startsWith(id+'/'))return
  const leg={...common,league:id,event:x.event,key:x.key,line:x.line,label:x.label,match:x.match,start:x.start,a:x.home,b:x.away,aid:x.aid,bid:x.bid,threeWay:x.market==='3-way moneyline'}
  return {...t,date:new Date(stamp).toISOString(),stake:unit,gross:returned(unit,[x.price]),legs:[leg]}
 }
 async function capture(id,rows){
  const k=Number(id!=='ufc'),d=prefs()
  if(!ready(0)||!ready(1)||!d.auto||capturing[k]||paused()||typeof window==='undefined')return
  const doc=book(k),papers=doc.paper||[],seen=new Set(papers.flatMap(t=>t.legs.map(legId)))
  const now=Date.now(),next=[]
  if(papers.length>=500)return
  for(const r of rows){
   if(seen.has(k?r.event:'ufc/'+r.event)||r.edge<=1e-8||Date.parse(r.start)<=now||now-Date.parse(r.asof)>=180000)continue
   const ticket=pickTicket(id,r,now+next.length,d.unit)
   if(ticket&&!papers.some(t=>t.id===ticket.id)&&papers.length+next.length<500)next.push(ticket)
  }
  if(!next.length)return
  capturing[k]=true
  try{await AccountJournal.write(k,{...doc,paper:next.concat(papers)})}finally{capturing[k]=false}
 }
 function returned(risk,prices){
  let a=BigInt(risk),b=1n
  for(const p of prices){
   if(!valid(+p))return null
   a*=BigInt(Math.abs(p)+100);b*=BigInt(p>0?100:-p)
  }
  const value=Number(a/b)
  return Number.isSafeInteger(value)?value:null
 }
 function projected(t,grades){
  if(grades.includes('lost'))return {status:'Lost',value:0}
  if(grades.includes('pending'))return {status:'Open',value:null}
  const active=t.legs.filter((l,i)=>grades[i]==='won')
  if(!active.length)return {status:'Void',value:t.risk}
  const value=grades.includes('void')?returned(t.risk,active.map(l=>l.odds)):t.ticketOdds?returned(t.risk,[t.ticketOdds]):Math.round(t.risk*t.d)
  return {status:'Won',value}
 }
 const games=new Map()
 let results=null,quotes=null,octagon=null,checking=false,updated=0,lastError='',cursor=0
 const ran=(l,k)=>Date.parse(k?l.start:l.date)
 function matchGame(l,g){
  if(!g||l.event!==l.league+'/'+g.id||!g.a||!g.b||Math.abs(ran(l,1)-Date.parse(g.start))>900000||!Number.isFinite(Date.parse(g.start))||!Number.isFinite(ran(l,1)))return false
  if(l.aid&&l.bid)return String(g.a.id)===String(l.aid)&&String(g.b.id)===String(l.bid)
  return l.a&&l.b?norm(l.a)===norm(g.a.name)&&norm(l.b)===norm(g.b.name):!!l.match&&norm(l.match)===norm(g.name)
 }
 function sportResult(l,g,now){
  const out={grade:'pending',text:'Awaiting a matched final'}
  if(l.manual)return {...out,text:'Manual selection · verify in DraftKings'}
  if(!matchGame(l,g))return out
  if(g.cancelled||g.suspended||/postpon|cancel|abandon|void|suspend|forfeit/i.test(g.status||''))return {...out,text:'Schedule changed · verify grading'}
  const a=g.a.score,b=g.b.score,scores=Number.isFinite(a)&&Number.isFinite(b)
  const score=scores?(g.a.abbr||g.a.name)+' '+a+' · '+(g.b.abbr||g.b.name)+' '+b:''
  const info=[g.status||g.state,score].filter(Boolean).join(' · ')
  const age=now-Date.parse(g.checked)
  if(g.state==='pre')return {...out,text:'Scheduled · '+when(l.start,'stamp')+' ET'}
  if(g.saved||g.stale||!(age>=-5000&&age<180000))return {...out,text:'Last observed · '+info}
  if(g.state!=='post'||l.prop||!scores||/retir|walkover|shootout|penalt/i.test(g.status||''))return {...out,text:info+(l.prop?' · Confirm player prop':'')}
  let margin
  if(['a','b','draw'].includes(l.key)){
   if(!l.threeWay&&a===b)return {...out,text:info+' · Check tie rules'}
   if(l.threeWay&&/extra time|after extra|AET|pens/i.test(g.status||''))return {...out,text:info+' · Check regulation result'}
   margin=l.key==='draw'?(a===b?1:-1):l.key==='a'?a-b:b-a
   if(l.key!=='draw'&&l.threeWay&&a===b)margin=-1
   if(a!==b&&(typeof g.a.winner==='boolean'&&g.a.winner!==(a>b)||typeof g.b.winner==='boolean'&&g.b.winner!==(b>a)))return {...out,text:info+' · Inconsistent result'}
  }else if(Number.isFinite(l.line)&&Number.isInteger(l.line*2)){
   if(l.key==='over'||l.key==='under')margin=(a+b-l.line)*(l.key==='over'?1:-1)
   if(l.key==='spreadA'||l.key==='spreadB')margin=(a-b)*(l.key==='spreadA'?1:-1)+l.line
  }
  if(!Number.isFinite(margin))return {...out,text:info+' · Verify line'}
  return {grade:margin===0?'void':margin>0?'won':'lost',text:info+(margin===0?' · Push':'')}
 }
 function liveFight(l,feed,now){
  if(l.manual||!l.aid||!l.bid||!l.event||!l.id||String(l.aid)===String(l.bid))return
  const card=feed?.cards?.find(c=>String(c.id)===String(l.event)&&Math.abs(Date.parse(c.date)-Date.parse(l.date))<=36e5)
  const f=card?.fights?.find(x=>String(x.id)===String(l.id))
  if(!f)return
  const ids=[String(l.aid),String(l.bid)],wait=text=>({grade:'pending',text})
  if(f.ids?.length!==2||!ids.every(id=>f.ids.includes(id)))return wait('Opponent changed · verify ticket')
  if(l.rounds&&f.n&&l.rounds!==f.n)return wait('Length changed · verify ticket')
  if(f.state==='off')return wait('Schedule changed · verify ticket')
  if(feed.stale||!(now-Date.parse(feed.asof)>=-5000&&now-Date.parse(feed.asof)<120000))return wait('Delayed UFC scoreboard')
  if(f.state==='in')return wait(['Live',f.r?'Round '+f.r:'',f.clock].filter(Boolean).join(' · '))
  if(f.state!=='post')return wait('Card underway · bout pending')
  const text=[f.names?.[f.winner]||'Final',f.method,f.r?'R'+f.r:''].filter(Boolean).join(' · ')
  if(![0,1].includes(f.winner)||/overturn|draw|no contest|^NC$|technical decision/i.test(f.method))return wait(text+' · Verify grading')
  const win=ids[l.j]===f.ids[f.winner]
  const grade=yes=>({grade:yes?'won':'lost',text})
  if(l.method===-1)return grade(win)
  const method=/KO|knockout/i.test(f.method)?0:/sub/i.test(f.method)?1:/dec|^(U|S|M)D$/i.test(f.method)?2:null
  if(method==null)return wait(text+' · Verify method')
  if(l.method===4||l.method===5){
   if(method===2&&(!f.n||f.r!==f.n))return wait(text+' · Confirm distance')
   return grade((l.method===4)===(method===2))
  }
  if(l.method>=10&&l.method<=14&&f.r)return grade(win&&method!==2&&f.r===l.method-9)
  if(l.method===3)return grade(win&&method!==2)
  if([0,1,2].includes(l.method))return grade(win&&l.method===method)
  return wait(text+' · Verify grading')
 }
 function fightResult(l){
  const live=liveFight(l,octagon,Date.now())
  if(live)return live
  const pending={grade:'pending',text:l.manual?'Manual selection':'Awaiting a matched final'}
  if(l.manual||!l.aid||!l.bid||!l.event||!l.id||l.aid===l.bid||l.method!==-1)return l.method>=0?{...pending,text:'Confirm method or round with DraftKings'}:pending
  const row=results?.rows?.find(x=>String(x.event)===String(l.event)&&String(x.id)===String(l.id)&&Math.abs(Date.parse(x.date)-Date.parse(l.date))<=36e5)
  const sides=[String(l.aid),String(l.bid)]
  if(row&&sides[l.j]&&sides.includes(row.winner)&&sides.includes(row.loser)&&row.winner!==row.loser){
   return {grade:sides[l.j]===row.winner?'won':'lost',text:'ESPN final · '+(sides[0]===row.winner?l.a:l.b)+' won'}
  }
  const card=results?.cards?.find(c=>String(c.id)===String(l.event))
  const f=card?.fights?.find(x=>String(x.id)===String(l.id))
  if(card?.cancelled||f?.cancelled)return {...pending,text:'Cancelled · verify refund'}
  if(f?.ids?.length===2&&!sides.every(i=>f.ids.includes(i)))return {...pending,text:'Opponents changed · verify ticket'}
  if(f)return {...pending,text:f.final?'Final · verify result':Date.parse(l.date)>Date.now()?'Scheduled · '+when(l.date,'stamp')+' ET':'Card started · result pending'}
  return pending
 }
 // Closing comparison uses the identical market, side and line. A recorded
 // quote is a proxy for the close and only accepted inside the last 15 minutes.
 function boutClock(l){
  const row=(quotes||board)?.boutClocks?.[[l.id,l.aid,l.bid].join('-')]
  return row&&row.card===l.date&&String(row.event)===String(l.event)?row:null
 }
 function lastQuote(l,now=Date.now()){
  const sport=!!l.league,clock=!sport&&boutClock(l),start=clock?.boutStart?Date.parse(clock.boutStart):ran(l,sport)
  if(!Number.isFinite(start)||l.prop||l.manual)return
  let points=[],index
  if(!sport){
   if(l.method!==-1||!l.aid||!l.bid||![0,1].includes(l.j))return
   const k=[l.id,l.aid,l.bid].join('-'),b=quotes||board
   points=[...b?.daily?.[k]||[],...b?.history?.[k]||[]];index=1+l.j
   if(clock?.last?.odds?.length===2)points.push([clock.last.at,...clock.last.odds])
  }else{
   const g=games.get(l.event)
   if(!matchGame(l,g))return
   index={a:1,b:2,draw:3,spreadA:6,spreadB:7,over:8,under:9}[l.key]
   if(!index)return
   points=g.lines||[]
  }
  let latest
  for(const p of points){
   const at=Date.parse(p[0])
   if(!(at<start&&at<=now&&at>(latest?.at||0)&&at>=Math.min(now-180000,start-900000))||!valid(p[index]))continue
   if(index<4&&(!valid(p[1])||!valid(p[2])||sport&&!!l.threeWay!==valid(p[3])))continue
   if(index>=6&&index<=7&&(!Number.isFinite(p[4])||(index===6?p[4]:-p[4])!==l.line))continue
   if(index>=8&&p[5]!==l.line)continue
   latest={at,price:p[index],source:'observed',basis:sport?'game':clock?.boutStart?'bout':'card'}
  }
  if(!latest||now<start&&now-latest.at>180000||now>=start&&start-latest.at>900000)return
  return latest
 }
 function assess(t,l,i,now=Date.now()){
  const result=t.k?sportResult(l,games.get(l.event),now):fightResult(l)
  const clock=!t.k&&boutClock(l)
  const q=lastQuote(l,now),after=(clock?.boutStart?Date.parse(clock.boutStart):ran(l,t.k))<=now
  const close=t.closes?.[i]||(after&&q&&q.at>=(t.placedAt||t.id)?q:null)
  const entry=t.legs.length===1?(t.ticketOdds??(t.k?+l.odds:american(t.d))):+l.odds
  const clv=close&&valid(entry)?dec(entry)/dec(close.price)-1:null
  return {...result,close,clv,change:!after&&q&&q.price!==entry?am(entry)+' to '+am(q.price):''}
 }
 async function refresh(force=false){
  if(checking||!ready(0)||!ready(1)||!force&&Date.now()-updated<28000)return
  const open=[...records(),...records(null,true)].filter(t=>t.status==='Open')
  if(!open.length){if(force)notify('No open tickets to check.');return}
  checking=true
  let failures=0
  try{
   const routes=new Map(),now=Date.now()
   for(const t of open)for(const l of t.legs){
    if(l.manual)continue
    if(!t.k){
     if(Date.parse(l.date)<=now){
      routes.set('octagon',d=>{octagon=d})
      routes.set('results',d=>{results=d})
     }
     routes.set('markets',d=>{quotes=d});continue
    }
    if(!Number.isFinite(Date.parse(l.start))||!sportLeagues.some(s=>s.id===l.league))continue
    const q='sports/'+l.league+'/board?live=1&day='+today(Date.parse(l.start)).replaceAll('-','')
    routes.set(q,d=>{
     const latest=new Map()
     for(const g of [...d.history||[],...d.games||[]])if(g.a&&g.b)latest.set(l.league+'/'+g.id,g)
     for(const [event,g] of latest){
      const prior=games.get(event)
      games.set(event,{...g,checked:g.checked||d.checked,stale:d.stale||d.origin==='saved',lines:g.lines?.length?g.lines:prior?.lines||[]})
     }
    })
   }
   const work=[...routes]
   const batch=work.length>8?work.concat(work).slice(cursor%work.length,cursor%work.length+8):work
   cursor+=batch.length
   await Promise.all(batch.map(async([path,set])=>{try{set(await api(path))}catch{failures++}}))
   if(games.size>8000)for(const k of [...games.keys()].slice(0,games.size-8000))games.delete(k)
   for(const k of [0,1]){
    const doc=book(k)
    if(!doc?.paper?.length||capturing[k])continue
    let edited=false
    const auto=doc.paper.map(t=>{
     if(t.status!=='Open')return t
     const x=packed(k,t,true),reports=t.legs.map((l,i)=>assess(x,l,i))
     const grades=reports.map(r=>r.grade),decision=projected(x,grades)
     if(decision.status==='Open'||decision.value===null)return t
     edited=true
     return {...t,grades,closes:reports.map(r=>r.close||null),settledAt:now,status:decision.status,paidCents:decision.value}
    })
    if(edited)await AccountJournal.write(k,{...doc,paper:auto})
   }
   lastError=failures?'Some scores are unavailable. Verify with DraftKings.':work.length>batch.length?'Cycling through more game dates.':''
  }finally{
   checking=false;updated=Date.now()
   if(el('bd-main')&& !modal.open&&!document.activeElement?.matches?.('input,select,textarea'))repaint()
  }
 }
 const tabButton=(title,name,selected,js)=>'<button aria-pressed="'+(name===selected)+'" onclick="'+esc(js)+'">'+esc(title)+'</button>'
 function metric(title,value,cls=''){
  return '<div><small>'+title+'</small><strong class="'+cls+'">'+value+'</strong></div>'
 }
 const option=(id,label,data,value)=>'<label>'+label+'<select aria-label="'+label+'" onchange="BankDesk.filter(\''+id+'\',this.value)">'+opts(data,value)+'</select></label>'
 function filter(k,v){
  if(k==='scope')scope=v
  if(k==='period')period=v
  if(k==='status')status=v
  if(k==='group')group=v
  if(k==='paper'){paper=v;status='all';scope='mine';if(tab==='risk')tab='tickets'}
  if(k==='tab')tab=v
  page=k==='page'?v:0
  repaint()
 }
 function goJournal(k,sim){
  paper=sim;scope='mine';status=period='all';page=0;tab='tickets'
  if(k)Sports.setBets('log');else switchBets('Journal')
 }
 function inWindow(t,now=Date.now()){
  if(period==='all')return true
  const d=day(timestamp(t)),n=day(now),start=monday(n)
  if(period==='week')return d>=start&&d<=n
  if(period==='previous')return d>=start-7&&d<start
  return d>=n-Number(period)+1&&d<=n
 }
 function priceData(rows){
  const tracked=rows.flatMap(t=>t.legs.map((l,i)=>assess(t,l,i).clv)).filter(Number.isFinite)
  return {n:tracked.length,mean:tracked.length?sum(tracked,x=>x)/tracked.length:null,beat:tracked.filter(x=>x>0).length}
 }
 function analytics(rows){
  const s=summarize(rows),prices=priceData(s.settled)
  const columns=[['market','Market'],['model','Model'],['source','Pick source'],['league','League'],['week','Week beginning'],['type','Ticket type'],['price','Entry odds']]
  function by(t){
   if(group==='week')return new Date(monday(day(timestamp(t)))*86400000).toISOString().slice(0,10)
   if(group==='league')return t.leagues.length>1?'Cross-league':league(t.leagues[0])
   if(group==='type')return t.legs.length===1?'Singles':t.legs.length+' legs'
   if(group==='price')return t.d<1.5?'Shorter than −200':t.d<2?'−200 to −101':t.d<3?'+100 to +199':'+200 or longer'
   return t[group]
  }
  const grouped=statsBy(s.settled,by)
  if(group==='week')grouped.sort((a,b)=>b[0].localeCompare(a[0]))
  const cells=grouped.map(([name,values])=>{
   const r=summarize(values),p=priceData(values)
   return [esc(name),r.settled.length,r.wins+' / '+r.losses,money(r.risk),'<b class="'+color(r.profit)+'">'+money(r.profit)+'</b>',pct(r.roi),pct(p.mean)+' ('+p.n+')']
  })
  const breakdown=option('group','Break down by',columns,group)
  return '<div class="bd-stat">'+metric('Win rate',pct(s.rate))+metric('Risked',money(s.risk))+metric('Largest drop',money(s.draw))+metric('Beat close',prices.n?prices.beat+' / '+prices.n:'—')+'</div>'+
   panel('Performance',breakdown+(cells.length?grid([columns.find(c=>c[0]===group)[1],'Settled','Won / lost','Risked','Net','ROI','Avg. CLV (legs)'],cells):sub('Settled tickets will appear here.'))+
   note('Each ticket counts once. Cash-outs affect net and ROI. Wins and losses determine win rate. Drawdown measures the largest decline in cumulative profit. Settlement time falls back to the logged date on older tickets.'))+
   panel('Closing line comparison',kv('Average closing line value',pct(prices.mean,2))+kv('Legs with a matching close',prices.n)+
   sub('CLV is the decimal entry price divided by the decimal close, minus one. Positive means a better payout at entry. The last observed DraftKings quote within 15 minutes of a scheduled start is a proxy. UFC uses the individual bout time when verified. Otherwise the comparison is to card start, potentially hours earlier. You can enter the actual closing price in Review. Missing matches are excluded.'))
 }
 function riskPanel(){
  const d=riskState(),all=records().filter(t=>t.status==='Open'),groups=new Map()
  for(const t of all)for(const l of t.legs){
   const id=legId(l)
   if(!groups.has(id))groups.set(id,{label:eventName(l),tickets:new Set(),legs:new Set()})
   groups.get(id).tickets.add(t);groups.get(id).legs.add(ticketName(l))
  }
  const rows=[...groups.values()].map(g=>[esc(g.label||'Selection'),g.tickets.size,sum([...g.tickets],t=>t.risk),esc([...g.legs].join(' · '))]).sort((a,b)=>b[2]-a[2])
  return panel('Personal limits',(d.reason?pauseBanner():'')+kv('Single ticket',Number.isFinite(d.single)?money(d.single):'No limit')+
   d.caps.map(([title,limit,used])=>kv(title,money(used)+' of '+money(limit))+'<div class="bd-bar"><i style="width:'+Math.min(100,used/limit*100)+'%"></i></div>').join('')+
   sub('All sports and all open tickets on this profile count toward these limits. Paper tracking is separate.'),btn('Edit limits','BankDesk.settings()','subtle','tune'))+
   panel('Exposure by matchup',rows.length?grid(['Matchup','Tickets','Stakes linked','Selections'],rows.map(([label,n,v,legs])=>[label,n>1?'<b class="red">'+n+' linked</b>':n,money(v),legs]))+
   note('A parlay contributes its full stake to every matchup it depends on. Rows overlap. Multiple tickets on the same event can win or lose together. Opposite sides may offset one another, depending on grading.') : sub('No open cash tickets across sports.'))
 }
 function ticketCard(t){
  const legRows=t.legs.map((l,i)=>{
   const r=assess(t,l,i),grade=t.grades?.[i]&&t.grades[i]!=='pending'?t.grades[i]:t.status==='Open'?r.grade:'pending'
   const info=t.status==='Open'?[eventName(l),r.text].filter(Boolean).join(' · '):eventName(l)
   const price=r.close?'Close '+am(r.close.price)+' · '+(r.close.source==='manual'?'manual':r.close.basis==='bout'?'bout proxy':t.k?'game proxy':'card proxy')+' · CLV '+pct(r.clv):r.change?'Price '+r.change:''
   return {grade,html:'<div class="bd-leg"><i class="bd-dot bd-'+grade+'"></i><div><b>'+esc(ticketName(l))+' '+am(l.odds)+'</b><small>'+esc(info)+'</small>'+(price?'<small>'+esc(price)+'</small>':'')+'</div><span>'+esc(grade==='pending'?(t.status==='Open'?'Pending':'—'):grade)+'</span></div>'}
  })
  const done=legRows.filter(x=>x.grade!=='pending').length,open=t.status==='Open',grade=projected(t,legRows.map(x=>x.grade))
  const reason=open&&grade.status!=='Open'?' · Check '+grade.status.toLowerCase()+' result':''
  const tools=btn(outcome(t)||t.status==='Void'?'View settlement':'Review ticket','BankDesk.review('+t.k+','+t.id+','+t.sim+')','subtle')
   +(!host&&!t.k&&!t.sim&&!t.legs.some(l=>l.pick==='Import')&&['Open','Draft'].includes(t.status)?DKProjection.actions(t):'')
  return '<article class="bd-ticket"><div class="bd-row"><span class="bd-label">'+(t.sim?'Paper · ':'')+esc(t.leagues.map(league).join(' / '))+' · '+esc(t.status)+reason+'</span><strong class="'+color(t.profit)+'">'+(outcome(t)?money(t.profit)+' net':money(t.risk)+' staked')+'</strong></div>'+
   '<small>'+when(new Date(timestamp(t)).toISOString(),'stamp')+' ET · '+esc(t.market)+' '+am(american(t.d))+' · '+esc(t.source)+'</small>'+
   (open&&t.legs.length>1?'<small>'+done+' of '+t.legs.length+' legs with results</small><div class="bd-bar"><i style="width:'+(done*100/t.legs.length)+'%"></i></div>':'')+
   legRows.map(x=>x.html).join('')+'<div class="bd-row bd-actions">'+tools+'</div></article>'
 }
 function ticketPanel(rows){
  const list=rows.filter(t=>status==='all'||t.status===status).sort((a,b)=>Number(b.status==='Open')-Number(a.status==='Open')||timestamp(b)-timestamp(a))
  const last=Math.max(0,Math.ceil(list.length/12)-1)
  page=Math.min(page,last)
  const paged=list.slice(page*12,(page+1)*12)
  const refreshButton=btn(checking?'Checking…':'Check scores','BankDesk.refresh(true)','text','sync')
  return '<div class="bd-row bd-ticket-head">'+option('status','Ticket status',[['all','All results'],'Open','Draft','Won','Lost','Void','Cashed out'],status)+refreshButton+'</div>'+
   (list.some(t=>t.status==='Open')?sub((updated?'Checked '+when(new Date(updated).toISOString(),'time')+' ET. ':'')+esc(lastError)+' Matched scores update while this page is open. Confirm all cash results and payouts with DraftKings.'):'')+
   (list.length?'<div class="bd-list">'+paged.map(ticketCard).join('')+'</div>':panel(paper?'No paper tickets here':'No matching tickets',sub(paper?'Save a simulated slip or enable automatic Best value tracking in preferences.':'Review the filters or add a ticket from your slip.')))+
   (last?'<div class="bd-row">'+(page?btn('Previous',"BankDesk.filter('page',"+(page-1)+")",'text'):'')+'<small>Page '+(page+1)+' of '+(last+1)+'</small>'+(page<last?btn('Next',"BankDesk.filter('page',"+(page+1)+")",'text'):'')+'</div>':'')
 }
 function view(k){
  if(host!==k){host=k;scope='mine';page=0}
  const a=available(k),books=records(null,paper)
  const scopes=[['mine',k?'Sports except UFC':'UFC'],['all','All sports'],...[...new Set(books.flatMap(t=>t.leagues))].filter(id=>id!=='ufc'||k).map(id=>[id,league(id)])]
  if(!scopes.some(x=>x[0]===scope))scope='mine'
  const rows=books.filter(t=>(scope==='all'||(scope==='mine'?t.k===k:t.leagues.includes(scope)))&&inWindow(t))
  const total=summarize(rows)
  const tools=btn('Import slip','BankDesk.importer('+k+')','subtle','plus')+btn('Limits & settings','BankDesk.settings()','subtle','tune')+btn('Export '+(paper?'paper':k?'sports':'UFC'),'BankDesk.download('+k+')','text','down')
  const switcher='<div class="bd-tabs">'+tabButton('Cash',false,paper,"BankDesk.filter('paper',false)")+tabButton('Paper',true,paper,"BankDesk.filter('paper',true)")+'</div>'
  const nav='<div class="bd-tabs">'+[['tickets','Tickets'],['analytics','Performance'],...paper?[]:[['risk','Exposure']]].map(([v,label])=>tabButton(label,v,tab,"BankDesk.filter('tab','"+v+"')")).join('')+'</div>'
  const ranges=[['all','All time'],['week','This week'],['previous','Last week'],['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days']]
  if(paper&&tab==='risk')tab='tickets'
  const budget=a.linked?'Linked starting amount':k?'Sports starting amount':'UFC starting amount'
  const cashView=(!a.linked||a.sync)?BankrollView.render(a.settled,a.exposure/100,a.profit/100,a.risk/100,a.start/100)+
   '<div class="bd-row"><small>'+(a.linked?'One linked balance across both journals.':k?'Sports balance excludes UFC.':'UFC balance excludes other sports.')+' All dates. Paper tickets are excluded.</small>'+btn(budget+' · '+money(a.start),'BankDesk.budget('+k+')','text')+'</div>':''
  const error=AccountJournal.banner(1-k)
  if(typeof document!=='undefined'&&document.addEventListener&&typeof window!=='undefined'&&window.location&&a.sync&&!checking&&Date.now()-updated>28000&&records().concat(records(null,true)).some(t=>t.status==='Open')){
   setTimeout(()=>{if(el('bd-main')&&!modal.open)refresh()},20)
  }
  return '<section class="bd" id="bd-main">'+AccountJournal.status(k)+error+
   '<div class="bd-row bd-top">'+switcher+'<div class="bd-tools">'+tools+'</div></div>'+
   (paper?sub('Simulated results only. '+(prefs().auto?'Automatic Best value tracking is on.':'Automatic tracking is off.')+(base(k,true).length>=500?' The 500-ticket automatic tracking limit is reached. Export and remove older paper entries to resume.':'')):cashView)+
   '<div class="bd-row">'+nav+(tab==='risk'?'':'<div class="bd-fields">'+option('scope','Scope',scopes,scope)+option('period','Period',ranges,period)+'</div>')+'</div>'+
   (tab==='risk'?riskPanel():'<div class="bd-stat">'+metric('Realized net',money(total.profit),color(total.profit))+metric('ROI',pct(total.roi),color(total.profit))+metric('Settled',total.settled.length)+metric('Open stakes',money(total.exposure))+'</div>'+
   (tab==='analytics'?analytics(rows):ticketPanel(rows)))+'</section>'
 }
 function budget(k){
  const a=available(k)
  if(a.linked)return settings()
  popup('Starting amount','<form onsubmit="BankDesk.changeBudget(event,'+k+','+book(k).version+')"><label>'+(k?'Sports':'UFC')+' starting amount ($)<input name="amount" type="number" min="0" max="1000000" step=".01" value="'+a.start/100+'" required></label><button class="btn primary">Save amount</button></form>')
 }
 async function changeBudget(ev,k,version){
  ev.preventDefault()
  if(book(k).version!==version)return notify('Refresh this journal before saving.')
  const amount=Number(new FormData(ev.target).get('amount'))
  if(await AccountJournal.write(k,{...book(k),budget:amount})){modal.close();repaint()}
 }
 function download(k){
  const lines=[['Logged','Settled','Leagues','Mode','Selections','Source','Model','Market','American odds','Stake','Status','Return','Net','Closing odds','CLV by leg']]
  for(const t of records(k,paper)){
   const reports=t.legs.map((l,i)=>assess(t,l,i))
   lines.push([new Date(t.placedAt||t.id).toISOString(),t.settledAt?new Date(t.settledAt).toISOString():'',t.leagues.join(' / '),t.sim?'Paper':'Cash',t.legs.map(l=>ticketName(l)+' '+am(l.odds)).join(' + '),t.source,t.model,t.market,american(t.d),t.stake,t.status,outcome(t)||t.status==='Void'?t.paid/100:'',t.profit/100,reports.map(r=>r.close?.price??'—').join(' / '),reports.map(r=>pct(r.clv,2)).join(' / ')])
  }
  return AccountJournal.download(k,book(k).version,lines,(k?'Sports':'UFC')+(paper?'-paper':''))
 }
 let editing
 function review(k,id,sim=false){
  const doc=book(k),raw=base(k,sim).find(t=>t.id===id)
  if(!raw||!ready(k))return notify('Refresh the journal first.')
  const t=packed(k,raw,sim),live=t.status==='Open',reports=t.legs.map((l,i)=>assess(t,l,i))
  const grades=reports.map((r,i)=>t.grades?.[i]&&t.grades[i]!=='pending'?t.grades[i]:live?r.grade:'pending')
  const statusOpts=[...k?[]:['Draft'],'Open','Won','Lost','Void','Cashed out']
  const gradeOpts=[['pending','Pending'],['won','Won'],['lost','Lost'],['void','Void / push']]
  const estimate=projected(t,grades)
  const status=live?estimate.status:t.status,value=live?estimate.value:outcome(t)||t.status==='Void'?t.paid:null
  editing={k,id,sim,t,version:doc.version,reports}
  popup('Review '+(sim?'paper':'DraftKings')+' ticket','<form class="bd-form" onsubmit="BankDesk.confirm(event)">'+
   kv('Stake',money(t.risk))+kv('Original return if won',money(Math.round(t.risk*t.d)))+
   sub('Check every result and the actual total returned, including stake. A refunded leg can change the payout. Only your confirmation updates this ticket.')+
   t.legs.map((l,i)=>{
    const r=reports[i]
    return '<div class="bd-review"><b>'+esc(ticketName(l))+' '+am(l.odds)+'</b><small>'+esc(eventName(l))+'</small><small>'+esc(r.text)+'</small>'+
    '<div class="bd-inputs"><label>Leg result<select id="bd-grade-'+i+'" onchange="BankDesk.recalculate(true)">'+opts(gradeOpts,grades[i])+'</select></label>'+
    '<label>Closing odds<input id="bd-close-'+i+'" type="text" placeholder="Optional" value="'+(r.close?.price??'')+'"></label></div>'+
    (r.close?'<small>'+esc(r.close.source==='manual'?'User entered':r.close.basis==='bout'?'Pre-bout proxy':t.k?'Pre-game proxy':'Card-start proxy')+' · '+when(new Date(r.close.at).toISOString(),'stamp')+' ET · CLV '+pct(r.clv,2)+'</small>':'')+'</div>'
   }).join('')+'<div class="bd-inputs"><label>Ticket result<select id="bd-status" onchange="BankDesk.recalculate(false)">'+opts(statusOpts,status)+'</select></label>'+
   '<label>Total returned ($)<input id="bd-return" type="number" min="0" step=".01" placeholder="Actual payout" value="'+(value===null?'':value/100)+'"></label></div>'+
   '<p id="bd-message" role="alert" class="red"></p><div class="bd-row"><button type="submit" class="btn primary">Confirm update</button><button type="button" class="btn text" onclick="BankDesk.remove(this)">Delete ticket</button></div></form>')
 }
 const gradesNow=t=>t.legs.map((_,i)=>el('bd-grade-'+i).value)
 function recalculate(legs){
  const t=editing.t,guess=projected(t,gradesNow(t)),s=el('bd-status')
  if(legs)s.value=guess.status
  const value=s.value==='Won'?(guess.status==='Won'?guess.value:Math.round(t.risk*t.d)):s.value==='Lost'?0:s.value==='Void'?t.risk:null
  el('bd-return').value=value==null?'':value/100
 }
 async function commit(t){
  const {k,id,sim,version}=editing,doc=book(k),field=sim?'paper':'tickets'
  if(doc.version!==version){el('bd-message').textContent='This journal changed. Close and reopen the ticket.';return}
  const rows=doc[field]
  if(await AccountJournal.write(k,{...doc,[field]:t?rows.map(x=>x.id===id?t:x):rows.filter(x=>x.id!==id)})){
   modal.close();editing=null;repaint();notify(t?'Ticket updated.':'Ticket deleted.')
  }else if(el('bd-message'))el('bd-message').textContent='Could not verify the update. Refresh the journal.'
 }
 function remove(button){
  if(button.dataset.pending!=='true'){button.dataset.pending='true';button.textContent='Confirm deletion';return}
  return commit(null)
 }
 async function confirm(ev){
  ev.preventDefault()
  const {k,id,sim,reports,t}=editing,raw=base(k,sim).find(x=>x.id===id)
  if(!raw)return
  const fail=msg=>el('bd-message').textContent=msg
  const status=el('bd-status').value,amount=el('bd-return').value,now=Date.now()
  const next={...raw,status,grades:gradesNow(t),closes:[]}
  for(const [i,r] of reports.entries()){
   const v=el('bd-close-'+i).value.trim().replace(/−/g,'-')
   if(v&&!valid(+v))return fail('Check the American closing odds on leg '+(i+1)+'.')
   next.closes.push(!v?null:r.close?.price===+v?r.close:{price:+v,at:now,source:'manual'})
  }
  if(outcome(next)||status==='Void'){
   if(!amount||!Number.isSafeInteger(cents(amount))||+amount<0)return fail('Enter the actual amount returned, including stake.')
   if(status==='Lost'&&cents(amount)!==0||status==='Void'&&cents(amount)!==t.risk||status==='Won'&&cents(amount)<t.risk)return fail('Check the payout. Use Cashed out for a partial return.')
   next.settledAt=raw.settledAt||now;next.paidCents=cents(amount)
  }else{
   delete next.settledAt;delete next.paidCents
   if(status==='Open'&&raw.status==='Draft')next.placedAt=now
  }
  return commit(next)
 }
 // Image pixels remain on the device. Parsed text must be reviewed before it
 // can become a logged ticket. Never treat OCR as a verified market source.
 function parse(text){
  const clean=String(text).slice(0,18000).replace(/[−–—]/g,'-').replace(/\u00a0/g,' ')
  const stake=/(?:stake|wager(?:ed)?|risk(?:ed)?|bet amount)\s*[:$ ]*([0-9,]+(?:\.\d\d?)?)/i.exec(clean)
  const selections=[]
  let last='',combined=''
  for(const s of clean.split(/[\r\n]+/)){
   const line=s.trim()
   if(!line||/\b(?:ticket id|bet id|balance|stake|wagered|risked|payout|to win|cash out|potential return)\b/i.test(line))continue
   const m=/(?:^|\s|\()([+-]\s*\d{3,6})\)?\s*$/.exec(line)
   if(!m){last=line;continue}
   const price=Number(m[1].replace(/\s/g,'')),label=line.slice(0,m.index).trim()||last
   if(!valid(price))continue
   if(/parlay|total odds|combined/i.test(label))combined=String(price)
   else if(label&&selections.length<12)selections.push({label:label.slice(0,150),price})
   last=''
  }
  return {stake:stake?stake[1].replaceAll(',',''):'',combined,selections}
 }
 let preview,importing
 function importer(k){
  if(!ready(k))return notify('Reconnect the journal first.')
  if(preview)URL.revokeObjectURL(preview)
  importing={k,league:k?Sports.bankLeague():'ufc'}
  popup('Import a DraftKings slip','<div class="bd-form"><p>Choose a screenshot or paste ticket text. Review every leg and confirm the price and stake before saving.</p>'+
   '<label>Screenshot<input type="file" accept="image/png,image/jpeg,image/webp" onchange="BankDesk.image(this)"></label>'+
   '<img id="bd-preview" alt="Ticket preview" hidden><small id="bd-ocr">Images are processed on this device. If text detection is unavailable, copy text from Photos using Live Text and paste it below.</small>'+
   '<label>Ticket text<textarea rows="5" maxlength="18000" id="bd-text" placeholder="Selection +125&#10;Second selection −110&#10;Stake $10"></textarea></label>'+
   btn('Read ticket','BankDesk.readText()','subtle')+'<div id="bd-import"></div></div>')
  modal.addEventListener?.('close',()=>{if(preview){URL.revokeObjectURL(preview);preview=null}importing=null},{once:true})
 }
 // Only the recognizer and English dictionary are requested. The pixels
 // never leave this device. Verify both downloads before starting the worker.
 async function readPixels({data}){
  const {model,gray,width,height}=data
  try{
   const t=await TesseractCore({printErr:()=>{},print:()=>{}})
   t.FS.writeFile('/eng.traineddata',new Uint8Array(model))
   const api=new t.TessBaseAPI()
   if(api.Init('/','eng',1)!==0)throw Error()
   api.SetPageSegMode(6)
   const p=t._malloc(gray.length)
   t.HEAPU8.set(gray,p)
   api.SetImage(p,width,height,1,width)
   api.SetSourceResolution?.(200)
   const text=api.GetUTF8Text().slice(0,18000),confidence=api.MeanTextConf()
   api.End();t._free(p)
   self.postMessage({text,confidence})
  }catch{self.postMessage({text:''})}
 }
 async function recognize(target,msg,ref){
  if(!globalThis.Worker||!globalThis.DecompressionStream||!globalThis.crypto?.subtle)throw Error()
  msg.textContent='Loading the English text reader (6.6 MB). The image stays on this device.'
  async function asset(path,hash){
   const file=await fetch('https://cdn.jsdelivr.net/npm/'+path,{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache',redirect:'error',signal:AbortSignal.timeout(35000)})
   if(!file.ok)throw Error()
   const raw=await file.arrayBuffer()
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('')
   if(digest!==hash)throw Error()
   return raw
  }
  const [core,z]=await Promise.all([
   asset('tesseract.js-core@6.0.0/tesseract-core-lstm.wasm.js','775a35df6f2ae100e02609443e6bd5cafcd07983dd6175454ca4a432a7730687'),
   asset('@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz','45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91')
  ])
  const model=await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(ref!==preview||!target.isConnected)return
  msg.textContent='Reading the screenshot on your device…'
  const canvas=document.createElement('canvas'),scale=Math.min(1.6,1400/target.naturalWidth,3900/target.naturalHeight)
  const width=canvas.width=Math.round(target.naturalWidth*scale),height=canvas.height=Math.round(target.naturalHeight*scale)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(target,0,0,width,height)
  const rgba=ctx.getImageData(0,0,width,height).data,gray=new Uint8Array(width*height)
  let black=0
  for(let i=0,k=0;i<gray.length;i++,k+=4){gray[i]=(rgba[k]+2*rgba[k+1]+rgba[k+2])>>2;if(gray[i]<126)black++}
  if(black>gray.length*.57)for(let i=0;i<gray.length;i++)gray[i]=255-gray[i]
  canvas.width=canvas.height=0
  const url=URL.createObjectURL(new Blob([core,'\n;self.onmessage='+readPixels.toString()+';'],{type:'text/javascript'}))
  let runner,timer
  try{
   runner=new Worker(url)
   const result=await new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error()),40000)
    runner.onerror=()=>reject(Error())
    runner.onmessage=e=>resolve(e.data)
    runner.postMessage({model,width,height,gray},[model,gray.buffer])
   })
   if(!result.text?.trim())throw Error()
   if(ref!==preview||!target.isConnected)return
   el('bd-text').value=result.text
   msg.textContent='Review the text carefully. Confirm names, odds, signs and amounts before saving.'
   readText()
  }finally{clearTimeout(timer);runner?.terminate();URL.revokeObjectURL(url)}
 }
 async function image(input){
  const file=input.files?.[0],target=el('bd-preview'),msg=el('bd-ocr')
  if(!file)return
  if(file.size>12000000||!/^image\/(png|jpeg|webp)$/.test(file.type)){msg.textContent='Use a PNG, JPG or WebP image under 12 MB.';return}
  if(preview)URL.revokeObjectURL(preview)
  preview=URL.createObjectURL(file);target.src=preview;target.hidden=false
  const ref=preview
  msg.textContent='Reading the screenshot on this device…'
  try{
   await target.decode()
   const hits=await new TextDetector().detect(target)
   if(ref!==preview||!target.isConnected)return
   if(!hits.length)throw Error()
   const lines=[]
   for(const h of hits.slice().sort((a,b)=>a.boundingBox.top-b.boundingBox.top)){
    const r=h.boundingBox,last=lines.at(-1)
    if(!last||Math.abs(last[0].boundingBox.top-r.top)>r.height*.65)lines.push([h]);else last.push(h)
   }
   el('bd-text').value=lines.map(line=>line.sort((a,b)=>a.boundingBox.left-b.boundingBox.left).map(v=>v.rawValue).join(' ')).join('\n')
   msg.textContent='Check the detected text and correct the selections below.'
   readText()
  }catch{
   if(ref!==preview||!target.isConnected)return
   try{await target.decode();await recognize(target,msg,ref)}
   catch{if(ref===preview)msg.textContent='Could not read this image. Use Live Text in Photos or Lens, then paste the ticket below.'}
  }
 }
 function readText(){
  const parsed=parse(el('bd-text').value)
  importing.rows=parsed.selections.length?parsed.selections:[{label:'',price:''}]
  importing.stake=parsed.stake;importing.combined=parsed.combined
  drawImport()
 }
 function drawImport(){
  const d=importing
  el('bd-import').innerHTML='<form onsubmit="BankDesk.saveImport(event)">'+
   sub('Only lines ending in signed odds are detected. Add missing legs manually. Use one selection per event. Imported entries use manual grading.')+
   d.rows.map((r,i)=>'<div class="bd-review">'+(d.k?'<label>League<select name="league'+i+'">'+opts(sportLeagues.map(v=>[v.id,v.label]),r.league||d.league)+'</select></label>':'')+
   '<label>Event '+(i+1)+'<input name="match'+i+'" value="'+esc(r.match||'')+'" placeholder="Matchup" required maxlength="140"></label>'+
   '<div class="bd-inputs"><label>Selection<input name="label'+i+'" value="'+esc(r.label)+'" required maxlength="150"></label><label>American odds<input name="price'+i+'" value="'+esc(r.price)+'" required></label></div>'+
   (d.rows.length>1?'<button type="button" class="btn text" onclick="BankDesk.adjustImport('+i+')">Remove leg</button>':'')+'</div>').join('')+
   (d.rows.length<12?'<button type="button" class="btn text" onclick="BankDesk.adjustImport(-1)">Add another leg</button>':'')+
   '<div class="bd-inputs"><label>Stake ($)<input name="stake" type="number" value="'+esc(d.stake)+'" min=".01" max="1000000" step=".01" required></label><label>Ticket odds<input name="combined" value="'+esc(d.combined)+'" placeholder="Optional"></label></div>'+
   '<label class="bd-check"><input type="checkbox" required>I verified every leg, stake and price on my DraftKings slip.</label><div id="bd-message" role="alert" class="red"></div><button type="submit" class="btn primary full">Log open ticket</button></form>'
 }
 function readImport(){
  const f=new FormData(el('bd-import').querySelector('form'))
  const signed=v=>String(v).trim().replace(/−/g,'-')
  const d=importing
  d.rows=d.rows.map((_,i)=>({league:f.get('league'+i),label:f.get('label'+i).trim(),price:signed(f.get('price'+i)),match:f.get('match'+i).trim()}))
  d.stake=f.get('stake');d.combined=signed(f.get('combined'))
  return d
 }
 function adjustImport(i){
  const d=readImport()
  if(i===-1)d.rows.push({label:'',price:''});else d.rows.splice(i,1)
  drawImport()
 }
 async function saveImport(ev){
  ev.preventDefault()
  const {k,rows,stake,combined}=readImport(),doc=book(k),now=Date.now(),stamp=new Date(now).toISOString()
  const fail=t=>el('bd-message').textContent=t
  if(rows.some(x=>!valid(+x.price)||!x.label||!norm(x.match))||combined&&!valid(+combined))return fail('Check each event, selection and signed price.')
  const legs=rows.map(r=>{
   const common={manual:true,book:'DraftKings',model:'Imported',pick:'Import',odds:+r.price,match:r.match,asof:stamp}
   return k?{...common,label:r.label,league:r.league,event:r.league+'/manual/'+norm(r.match),key:'manual'}:{...common,id:'manual-'+norm(r.match),name:r.label,other:r.match,method:-1,j:0}
  })
  if(new Set(legs.map(legId)).size!==legs.length)return fail('Use one leg per matchup.')
  const gross=returned(cents(stake),legs.map(l=>l.odds))
  if(gross==null)return fail('The return exceeds the supported amount.')
  const common={id:now,status:'Open',legs,book:'DraftKings'}
  const t=k?{...common,date:stamp,stake:cents(stake),gross,...combined?{ticketOdds:+combined}:{}}:
   {...common,stake:+stake,d:combined?dec(+combined):legs.reduce((d,l)=>d*dec(l.odds),1)}
  const duplicate=doc.tickets.some(x=>x.status==='Open'&&cashStake(k,x)===cents(stake)&&x.legs.length===legs.length&&x.legs.every((l,i)=>norm(ticketName(l))===norm(ticketName(legs[i]))&&+l.odds===legs[i].odds))
  if(duplicate)return fail('The same selections and stake are already open. Check your journal.')
  if(await AccountJournal.write(k,{...doc,tickets:[t,...doc.tickets]})){modal.close();goJournal(k,false);notify('Imported as a manual ticket.')}
  else fail('Refresh your journal and check whether the ticket was logged.')
 }
 if(typeof window!=='undefined'&&window.location&&document.addEventListener)setInterval(()=>{
  if(!document.hidden&&el('bd-main')&&!modal.open&&!document.activeElement?.matches?.('input,select,textarea'))refresh()
 },30000)
 return {available,paused,pauseBanner,quick,picked,withPick,observe,change,capture,view,settings,saveSettings,warnings,filter,budget,changeBudget,download,refresh,review,confirm,remove,recalculate,importer,image,readText,adjustImport,saveImport,goJournal,
  records,riskState,summarize,limits,packed,returned,projected,parse,sportResult,liveFight,lastQuote,assess}
})()

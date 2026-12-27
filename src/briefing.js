// BetLab v42. Keep the previous visit, read position and observations separate.
// Only the signed profile's storage is used. None of these notes grade a ticket.
const Briefing=(()=>{
 const sections=[['briefing','Briefing','Daily briefing','news'],['changes','Changes','Since your last visit','clock'],['challenge','Beat the Model','Beat the Model','crown'],['report','Report card','Prediction report card','audit']]
 const section=id=>sections.some(x=>x[0]===id)
 const shield=()=>typeof Viewing!=='undefined'&&Viewing.on()
 const read=(key,fallback)=>{try{return JSON.parse(accountStorage.getItem('brief-'+key))??fallback}catch{return fallback}}
 const write=(key,value)=>{try{accountStorage.setItem('brief-'+key,JSON.stringify(value));return true}catch{return false}}
 const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
 const day=stamp=>eastern.format(stamp)
 const stamp=t=>when(t,'stamp')+' ET'
 const fresh=t=>BoutTiming.fresh(t,Date.now())
 const valid=q=>Number.isInteger(q)&&Math.abs(q)>=100&&Math.abs(q)<=100000
 const matchup=g=>[g.a,g.b].filter(Boolean).join(' vs ')
 const label=(data,id)=>data.labels.find(x=>x[0]===id)?.[1]||id
 const snippet=s=>'<p class="bl-note">'+esc(s)+'</p>'
 const memory=read('seen',[])
 let prior=new Map(Array.isArray(memory)?memory.filter(x=>Array.isArray(x)&&x[1]?.start):[])
 let start=0,left=0,visited=false,reviewed=Number(read('reviewed',0))||0
 let onlyStars=read('stars',false)===true,period='visit',category='all',through=0,unseen=0
 function away(){if(!shield())left=Date.now()}
 function visit(previous,resume=false){
  if(shield())return false
  if(resume){
   const gap=left
   left=0
   if(!gap||Date.now()-gap<180000)return false
   previous=gap
  }else if(visited)return false
  start=Number.isFinite(previous)&&previous>0&&previous<=Date.now()?previous:0
  if(reviewed>Date.now())reviewed=0
  visited=true
  return true
 }
 function links(page=''){
  if(shield())return ''
  return '<div class="bl-links" role="group" aria-label="Your dashboard">'+sections.map(([k,short,name,ic])=>
   '<button type="button" aria-label="'+name+'" '+(page===k?'aria-current="page" ':'')+'onclick="Arena.open(\''+k+'\')">'+icon(ic,18)+'<span>'+short+'</span>'+(k==='changes'?'<b id="bl-count" '+(unseen?'':'hidden')+'>'+(unseen||'')+'</b>':'')+'</button>').join('')+'</div>'
 }
 function badge(alerts){
  if(shield())return
  unseen=alerts.filter(a=>a.at>reviewed&&a.at<=Date.now()).length
  const node=el('bl-count')
  if(node){node.hidden=!unseen;node.textContent=unseen?String(unseen):''}
 }
 function quote(g){
  const q=g.odds
  if(g.dateOnly||!BoutTiming.available(g)||!BoutTiming.available(q)||q.book!=='DraftKings'||!fresh(q.asof)||
     Date.parse(g.start)<=Date.now()||!Number.isFinite(Date.parse(g.start))||!valid(q.a)||!valid(q.b)||q.draw!=null&&!valid(q.draw))return null
  const v=[1/dec(q.a),1/dec(q.b),q.draw?1/dec(q.draw):0]
  return {a:q.a,b:q.b,draw:q.draw??null,at:q.asof,p:v[0]/(v[0]+v[1]+v[2])}
 }
 const matches=(g,w)=>g.a===w.a&&g.b===w.b&&Date.parse(g.cardTime||g.start)===Date.parse(w.start)
 const followed=(g,rows)=>rows.some(w=>g.league===w.league&&g.event===String(w.id)&&
  (matches(g,{a:w.home,b:w.away,start:w.start})||g.league==='ufc'&&matches(g,{a:w.away,b:w.home,start:w.start})))
 function observe(items,add){
  if(shield())return
  let changed=false
  for(const g of items){
   const t=Date.parse(g.stamp)
   if(!g.id||g.stale||!g.a||g.tournament||g.dateOnly||!Number.isFinite(Date.parse(g.start)))continue
   const q=fresh(g.quote?.at)&&g.state==='pre'&&Date.parse(g.start)>Date.now()?g.quote:null
   if(!fresh(g.stamp)&&!q)continue
   const old=prior.get(g.id),where={league:g.league,id:g.event,a:g.a,b:g.b,start:g.cardTime||g.start}
   const same=old&&old.a===g.a&&old.b===g.b
   const sameTime=same&&Date.parse(g.start)===Date.parse(old.start)
   const updated=fresh(g.stamp)&&(!old||t>old.t)
   let price=sameTime?old.price:null
   if(q&&(!price||Date.parse(q.at)>Date.parse(price.at))){
    if(price&&(price.draw==null)===(q.draw==null)&&Math.abs(q.p-price.p)>=.025){
     const side=price.a!==q.a?'a':price.b!==q.b?'b':'draw'
     add('odds',matchup(g)+' · '+(side==='draw'?'Draw':g[side])+' '+am(price[side])+' → '+am(q[side])+' on DraftKings · '+stamp(q.at),where,'move/'+g.id+'/'+q.at)
    }
    price=q
   }
   if(updated&&same&&(g.favorite||old.favorite)){
    if(!sameTime&&g.state==='pre'&&old.state==='pre'&&Boolean(g.boutStart)===old.bout)
     add('schedule',matchup(g)+' · '+stamp(old.start)+' → '+stamp(g.start),{...where,previousStart:old.start})
    if(sameTime&&g.state==='in'&&g.score&&old.state==='in'&&old.score&&g.score!==old.score)
     add('score',matchup(g)+' · '+old.score+' → '+g.score,where,'score/'+g.id+'/'+g.stamp)
   }
   if(!updated&&(!sameTime||price===old?.price))continue
   prior.delete(g.id)
   prior.set(g.id,updated?{a:g.a,b:g.b,start:g.start,bout:!!g.boutStart,favorite:g.favorite,t,state:g.state,score:g.score,price}:{...old,price})
   changed=true
  }
  if(changed){
   if(prior.size>600)prior=new Map([...prior].slice(-600))
   write('seen',[...prior])
  }
 }
 const groups={prices:['odds','target','model'],games:['score','favorite','schedule','upcoming','final'],news:['opponent','cancel','weight','injury'],account:['ticket','health']}
 const choose=(key,value,title,selected)=>'<button type="button" aria-pressed="'+(value===selected)+'" onclick="Briefing.pick(\''+key+'\',\''+value+'\')">'+esc(title)+'</button>'
 function pick(key,value){
  if(shield())return
  if(key==='period')period=value
  if(key==='category')category=value
  if(key==='stars'){onlyStars=value==='yes';write('stars',onlyStars)}
  Arena.paint()
 }
 function mark(){
  if(shield()||!through)return
  reviewed=Math.max(reviewed,through)
  if(!write('reviewed',reviewed))notify('Reviewed for this session only. Storage unavailable.')
  Arena.paint()
 }
 function entries(rows,data){
  return rows.map(a=>'<button class="bl-row bl-log" data-uid="'+esc(a.uid)+'" onclick="Arena.alertById(this.dataset.uid)"><span><small>'+
   (a.at>reviewed?'<em>New</em> ':'')+esc(data.topics[a.type]||'Update')+' · '+esc(stamp(a.at))+'</small><strong>'+esc(a.message)+'</strong></span>'+icon(a.where?.url?'odds':'search',16)+'</button>').join('')
 }
 function changes(data){
  if(shield())return ''
  const valid=data.alerts.filter(a=>a.at<=Date.now()&&a.at>0)
  const recent=valid.filter(a=>a.at>start),unread=valid.filter(a=>a.at>reviewed)
  through=valid.reduce((a,v)=>Math.max(a,v.at),0)
  const byPeriod=period==='visit'?recent:period==='new'?unread:valid
  const rows=byPeriod.filter(a=>category==='all'||groups[category]?.includes(a.type))
  let body='',prev
  for(const a of rows){
   if(day(a.at)!==prev){prev=day(a.at);body+='<h4 class="bl-date">'+(prev===day(Date.now())?'Today':esc(when(a.at,'full')))+'</h4>'}
   body+=entries([a],data)
  }
  return '<section class="panel bl-feed"><div class="bl-top"><div><h3>'+recent.length+' '+(recent.length===1?'update':'updates')+'</h3>'+
   snippet(start?'Since '+stamp(start)+' on this device.':'First visit on this device. This is the start of your history.')+'</div>'+
   (unread.length?btn('Mark all reviewed','Briefing.mark()','subtle'):'')+'</div>'+
   '<div class="bl-filter" role="group" aria-label="Update history">'+choose('period','visit','This visit',period)+choose('period','new','Unread · '+unread.length,period)+choose('period','all','History',period)+'</div>'+
   '<div class="bl-filter" role="group" aria-label="Update type">'+[['all','All'],['games','Events'],['prices','Prices & model'],['news','News'],['account','Other']].map(([key,title])=>choose('category',key,title,category)).join('')+'</div>'+
   (body||snippet(byPeriod.length?'No updates of this type.':unread.length?'No new changes here. Open Unread to catch up on earlier updates.':'You’re caught up.'))+
   '<div class="bl-top">'+snippet('Up to 120 updates on this device. Times show when an update was recorded. Some feed changes can be missed.')+btn('Alert settings','Arena.settings()','text','tune')+'</div></section>'
 }
 function daily(data){
  if(shield())return ''
  const now=Date.now(),today=day(now),watches=Pulse.watches()
  const valid=data.items.filter(g=>Number.isFinite(Date.parse(g.start))&&!/cancel|postpon|scrapped|withdraw/i.test(g.status||''))
  const sorted=valid.filter(g=>!onlyStars||g.favorite).sort((a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||Date.parse(a.start)-Date.parse(b.start))
  const live=sorted.filter(g=>g.state==='in'&&!g.stale&&fresh(g.stamp))
  const next=sorted.filter(g=>g.state==='pre'&&(g.dateOnly?day(Date.parse(g.start))>=today:Date.parse(g.start)>now))
  const upcoming=next.filter(g=>day(Date.parse(g.start))===today)
  const later=next.filter(g=>day(Date.parse(g.start))!==today)
  const results=sorted.filter(g=>g.state==='post'&&day(Date.parse(g.start))===today&&!g.stale)
  const featured=live.find(g=>g.favorite)||upcoming.find(g=>g.favorite)||live[0]||upcoming[0]||later[0]||results[0]
  const context=g=>[label(data,g.league),g.favorite?'Following':'',g.state==='in'?'Live':g.state==='post'?'Final':''].filter(Boolean).join(' · ')
  const desc=g=>g.state==='pre'?Arena.timeLabel(g)+(g.stale?' · Saved schedule':''):
   (g.score||g.status||'Score pending')+(Date.parse(g.stamp)?' · '+stamp(g.stamp):'')
  const open=g=>'data-event="'+esc(g.id)+'" onclick="Arena.jumpId(this.dataset.event)"'
  const row=g=>'<button class="bl-row" '+open(g)+'><span><small>'+esc(context(g))+'</small><strong>'+esc(matchup(g))+'</strong></span><span>'+esc(desc(g))+'</span></button>'
  const group=(name,all)=>{
   const rest=all.filter(g=>g!==featured)
   if(!rest.length)return ''
   const limit=name==='Coming up'?1:3
   return '<h4 class="bl-date">'+name+'</h4>'+rest.slice(0,limit).map(row).join('')+(rest.length>limit?'<details><summary>Show '+(rest.length-limit)+' more</summary>'+rest.slice(limit).map(row).join('')+'</details>':'')
  }
  const hero=featured?'<button class="bl-lead" '+open(featured)+'><small>'+esc(context(featured))+'</small><strong>'+esc(matchup(featured))+'</strong><span>'+esc(desc(featured))+'</span></button>':
   snippet(data.busy?'Checking your competitions…':onlyStars?'No upcoming events for your favorites. Follow an athlete, team or event, or switch to My sports.':'No scheduled events in these feeds. You can add competitions below.')
  const count=(k,v)=>'<span><strong>'+v+'</strong> '+k+'</span>'
  const events='<section class="panel bl-slate"><div class="bl-top"><h3>Today in your sports</h3><div class="bl-filter" role="group" aria-label="Schedule scope">'+
   choose('stars','no','My sports',onlyStars?'yes':'no')+choose('stars','yes','Following',onlyStars?'yes':'no')+'</div></div>'+
   '<div class="bl-tally">'+count('live',live.length)+count('left today',upcoming.length)+count('final',results.length)+'</div>'+hero+
   group('Live now',live)+group('Later today · ET',upcoming)+group('Today’s results',results)+group('Coming up',later.slice(0,9))+
   (data.failures.length?snippet('Feed check pending for '+data.failures.map(k=>label(data,k)).join(', ')+'.'):'')+
   '<div class="bl-top">'+btn('Edit sports','Arena.configure()','text','tune')+btn('Find a favorite','Arena.search()','text','search')+'</div></section>'
  const freshTargets=watches.filter(w=>w.target!=null&&w.state==='pre'&&w.hit&&fresh(w.at)&&Date.parse(w.boutStart||w.start)>now&&validPrice(w))
  const prices=watches.filter(w=>w.target!=null&&Date.parse(w.boutStart||w.start)>now&&w.state==='pre')
  const pending=prices.length-freshTargets.length
  const watch=panel('My watchlist',freshTargets.slice(0,3).map(w=>snippet(Pulse.reason(w))).join('')+
   (pending?snippet(pending+' '+(pending===1?'target has':'targets have')+' no confirmed hit right now.'):'')+
   (!prices.length?snippet(watches.length?'Followed matchups are marked in your schedule.':'Follow an event or save an exact line on a sports board to track it here.'):'')+
   btn('Manage following'+(watches.length?' · '+watches.length:''),"Pulse.show('me')",'subtle','tune'))
  const changes=data.alerts.filter(a=>a.at>start&&a.at<=now)
  const updates=panel('Since your last visit',changes.length?entries(changes.slice(0,3),data):snippet('No new changes observed on this device.'),btn('View all',"Arena.open('changes')",'text'))
  const moves=recorded(data,valid,now)
  const fighters=(roster||[]).filter(f=>data.config.fighters.includes(f.id))
  const stories=data.stories.filter(a=>/^https:\/\//.test(a.url)&&a.source&&a.title&&Date.parse(a.date)<=now&&now-Date.parse(a.date)<7*86400000)
   .map(a=>({...a,who:fighters.find(z=>norm(z.name)&&norm(a.title).includes(norm(z.name)))}))
   .filter(a=>a.who||!onlyStars&&data.config.sports.includes('ufc')).sort((a,b)=>Number(!!b.who)-Number(!!a.who)||Date.parse(b.date)-Date.parse(a.date))
  const headlines=stories.length?panel('MMA headlines',stories.slice(0,3).map(a=>'<div class="bl-story"><small>'+esc([a.who?.name,a.source,stamp(a.date)].filter(Boolean).join(' · '))+'</small>'+link(a.url,a.title)+'</div>').join(''),btn('All news',"go('news')",'text')):''
  return '<div class="bl-layout"><div>'+events+'</div><div>'+watch+updates+'</div><div>'+headlines+'</div><div>'+moves+'</div></div>'
 }
 const validPrice=w=>valid(w.price)&&valid(w.target)&&w.price>=w.target
 // Movement in the engine export is historical. Never represent it as live.
 function recorded(data,games,now){
  if(typeof Engine==='undefined')return ''
  const feed=Engine.feed||globalThis.ENGINE_FEED_SNAPSHOT
  const interests=new Set([...data.config.sports,...games.filter(g=>g.favorite).map(g=>g.league)])
  const league=p=>p.sport_key==='mma_mixed_martial_arts'?'ufc':String(p.sport||'').toLowerCase()
  const candidates=(feed?.picks||[]).filter(p=>{
   const m=p.movement
   if(!m||p.book!=='DraftKings'||p.market!=='Moneyline'||!interests.has(league(p))||!(Date.parse(p.starts_at)>now)||
     !valid(m.open_american)||!valid(m.last_american)||m.open_american===m.last_american||
     !(Date.parse(m.first_seen)<Date.parse(m.last_seen)&&Date.parse(m.last_seen)<=now&&now-Date.parse(m.last_seen)<86400000))return false
   return !onlyStars||games.some(g=>g.favorite&&g.league===league(p)&&Date.parse(g.start)===Date.parse(p.starts_at)&&
    (g.a===p.selection&&g.b===p.opponent||g.b===p.selection&&g.a===p.opponent))
  }).sort((a,b)=>Date.parse(b.movement.last_seen)-Date.parse(a.movement.last_seen))
  if(!candidates.length)return ''
  return panel('Recorded price moves',snippet('DraftKings moneylines from the saved paper feed. Check the current line separately.')+
   candidates.slice(0,3).map(p=>'<div class="bl-story"><small>'+esc(p.sport)+' · '+stamp(p.movement.last_seen)+'</small><strong>'+esc(p.selection)+' vs '+esc(p.opponent)+'</strong><span>'+am(p.movement.open_american)+' → '+am(p.movement.last_american)+' · '+esc(p.selection)+'</span></div>').join(''))
 }
 return {links,section,view:()=>'<div id="bl-digest"></div>',changes,daily,observe,quote,matches,followed,visit,away,badge,pick,mark,previous:()=>start}
})()

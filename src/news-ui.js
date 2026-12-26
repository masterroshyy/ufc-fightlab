const FightNews=(()=>{
 const promotions={UFC:'UFC',ONE:'ONE Championship',PFL:'PFL',MVP:'Most Valuable Promotions',RIZIN:'RIZIN',KSW:'KSW',BKFC:'BKFC',OKTAGON:'OKTAGON',ACA:'ACA','Zuffa Boxing':'Zuffa Boxing','Jungle Fight':'Jungle Fight','Cage Warriors':'Cage Warriors',WOW:'WOW',FNC:'FNC',AFL:'AFL',Other:'Other'}
 const pages=[['latest','Latest'],['other','Other orgs'],['recap','7-day recap']]
 let extraStories=[]
 let tab='latest',org='',query='',limit=16,refreshing=false,moreEvents=false
 const clean=x=>String(x??'').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim()
 const field=x=>esc(clean(x))
 const list=x=>Array.isArray(x)?x.filter(v=>v&&typeof v==='object'):[]
 const stamp=d=>Number.isFinite(Date.parse(d))?when(d,'stamp')+' ET':'Date unavailable'
 const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'})
 const dayKey=t=>dayFormat.format(t)
 const anchor=(u,t,cls='')=>{
   let url
   try{url=new URL(String(u))}catch{return field(t)}
   return url.protocol==='https:'&&!url.username&&!url.password?`<a class="${cls}" rel="noopener noreferrer" target="_blank" href="${esc(url.href)}">${field(t)}<span aria-hidden="true"> ↗</span></a>`:field(t)
 }
 const codes=a=>Array.isArray(a.orgs)?a.orgs.filter(k=>typeof k==='string'&&Object.hasOwn(promotions,k)):[]
 const includes=(s,v)=>!v||norm(s).includes(v)
 const fold=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ł/g,'l').replace(/ø/g,'o').replace(/đ/g,'d').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
 let indexed,index
 function people(text){
  if(indexed!==roster||!index){
   indexed=roster;index=new Map()
   for(const z of roster||[]){
    if(!Number.isInteger(z.i))continue
    for(const key of new Set([z.name,z.current?.name,z.alias].map(fold))){
     if(!key.includes(' ')||key.length<7)continue
     index.set(key,index.has(key)?null:z)
    }
   }
  }
  const tokens=fold(text).split(' ').slice(0,55),found=[]
  for(let i=0;i<tokens.length&&found.length<2;i++){
   for(let n=Math.min(tokens.length-i,5);n>=2;n--){
    const z=index.get(tokens.slice(i,i+n).join(' '))
    if(!z||found.includes(z))continue
    found.push(z);i+=n-1;break
   }
  }
  return found
 }
 function category(a){
  const t=a.title
  if(a.category==='Rumor')return 'Unconfirmed'
  if(/\b(rumou?rs?|speculation|rumou?red|reportedly|alleged(?:ly)?|could face|in talks)\b/i.test(t))return 'Unconfirmed'
  if(/\b(opinion|predictions?|picks?|preview|odds|best bets?)\b/i.test(t))return 'Preview'
  if(/\b(of the year|of 20\d\d|awards|look back|best of|flashback|throwback)\b/i.test(t))return 'Retrospective'
  if(/\b(recalls?|reflects?|wonders?|fires back|retirement talk|after retirement|retirement bet|podcast|explains?|reacts?|discusses|press conference quotes|thinks?|breaks down|calls out|beefs with)\b/i.test(t))return 'Interview'
  return clean(a.category)||'News'
 }
 function unique(items){
  const seen=new Set(),out=[]
  for(const a of items){
   const key=fold(a.title),u=clean(a.url).split(/[?#]/)[0]
   if(!key||seen.has(key)||u&&seen.has(u))continue
   seen.add(key);if(u)seen.add(u);out.push(a)
  }
  return out
 }
 function linked(athletes){
  return athletes.map(z=>btn(z.name,'profile('+z.i+')','nwAthlete tiny','users')).join('')
 }
 function art(athletes,a,small=false){
  const subject=athletes.find(z=>z.espn||z.current?.image||extras.archivePhotos?.[z.id])
  if(!subject){
   const org=codes(a).find(c=>c!=='Other')
   return `<span class="nw-type" aria-hidden="true">${field(org&&org.length<=7?org:a.sport==='Boxing'?'BOX':'MMA')}</span>`
  }
  const image=photo(subject,'nw-photo')
  return `<button type="button" class="nw-image" aria-label="Open ${field(subject.name)} profile" onclick="profile(${subject.i})">${small?image.replace('loading="eager"','loading="lazy"'):image}</button>`
 }
 function kicker(a){
  const tags=codes(a),summary=clean(a.summary),cat=category(a)
  return `<div class="nwKicker">${tags.length?'<b>'+field(tags.join(' · '))+'</b>':''}${a.sport&&!tags.some(k=>k.endsWith(' '+a.sport))?'<span>'+field(a.sport)+'</span>':''}${summary&&summary.length<35?'<span>'+field(summary)+'</span>':''}<span class="${cat==='Unconfirmed'?'nwAmber':''}">${field(cat)}</span></div>`
 }
 function byline(a,athletes){
  return `<div class="nwBy">${anchor(a.url,a.source)}<time>${a.dayOnly?when(a.date):stamp(a.date)}</time>${linked(athletes)}</div>`
 }
 function excerpt(a){
  const s=clean(a.summary)
  return s.length>=35&&fold(s)!==fold(a.title)?'<p>'+field(s.length>220?s.slice(0,218).replace(/\s+\S*$/,'')+'…':s)+'</p>':''
 }
 function story(a,compact=false){
  const athletes=people(a.title)
  return `<article class="nwStory">${art(athletes,a,true)}<div>${kicker(a)}
   <h4>${anchor(a.url,a.title,'nwTitle')}</h4>${compact?excerpt(a):''}
   ${byline(a,athletes)}</div></article>`
 }
 function headline(a){
  const athletes=people(a.title)
  return `<article class="nw-lead">${art(athletes,a)}
   <div class="nw-lead-text">${kicker(a)}<h2>${anchor(a.url,a.title,'nwTitle')}</h2>${excerpt(a)}
   ${byline(a,athletes)}</div></article>`
 }
 // Only an explicit scheduled time supports a countdown. A date alone never means local midnight.
 let timer
 function timeLeft(ms){
  const min=Math.max(0,Math.ceil(ms/60000))
  const parts=[[Math.floor(min/1440),'Days'],[Math.floor(min/60)%24,'Hrs'],[min%60,'Min']]
  return parts.map(([v,u])=>`<span><b>${String(v).padStart(2,'0')}</b>${u}</span>`).join('')
 }
 function countdown(event,now){
  const start=Date.parse(event.start)
  if(typeof window!=='undefined'&&typeof window.setTimeout==='function'){
   clearTimeout(timer)
   const tick=()=>{
    const counter=el('nwTimer')
    if(!counter||active!=='news'||+counter.dataset.start!==start)return
    const left=start-Date.now()
    if(left<=0){paint();return}
    counter.innerHTML=timeLeft(left)
    timer=setTimeout(tick,left%60000+50)
   }
   timer=setTimeout(tick,Math.max(200,(start-now)%60000+50))
  }
  return `<section class="nw-countdown" aria-label="Next event with a scheduled start">
   <div class="nw-count-note">${icon('clock',16)} Next scheduled start <b>${field(event.org)}</b></div>
   <div class="nw-count-main">
    <div class="nwKicker"><b>${field(event.org)}</b>${field(event.sport)}</div>
    <h3>${anchor(event.url,event.title,'nwTitle')}</h3>
    <small>${stamp(event.start)}</small>
   </div>
   <div id="nwTimer" role="timer" aria-live="off" data-start="${start}">${timeLeft(start-now)}</div>
  </section>`
 }

 function calendar(events,recent){
  const empty='<div class="nwEmpty">No upcoming cards in matching feeds. Check the promotion’s listings for schedule changes.</div>'
  const cards=events.slice(0,moreEvents?events.length:5).map(e=>{
   const date=new Date(e.date+'T12:00:00Z')
   const month=date.toLocaleDateString('en-US',{timeZone:'UTC',month:'short'})
   return `<article class="nwCard"><time datetime="${field(e.date)}"><span>${month}</span><strong>${date.getUTCDate()}</strong>${date.getUTCFullYear()}</time>
    <div><div class="nwKicker"><b>${field(e.org)}</b>${field(e.sport)}</div>
    <h4>${anchor(e.url,e.title,'nwTitle')}</h4>
    ${e.start&&Number.isFinite(Date.parse(e.start))?'<small>'+stamp(e.start)+'</small>':''}<small>${[e.location,e.source].filter(Boolean).map(field).join(' · ')}</small></div></article>`
  }).join('')
  return (cards||empty)+(events.length>5?btn(moreEvents?'Show fewer cards':'Show all '+events.length+' cards','FightNews.events()','subtle full'):'')+note('Dates follow the venue calendar. Known start times are in ET.')+(recent.length?'<details><summary>Recent results ('+recent.length+')</summary>'+resultList(recent)+'</details>':'')
 }
 function resultList(events){
  return events.map(e=>`<article class="nwResult"><small>${field(e.org)} · ${when(e.date)} · ${field(e.source)}</small><b>${field(e.result)}</b>${anchor(e.url,e.title)}</article>`).join('')
 }
 function week(rows,now,recent,today){
  const start=new Date(Date.parse(today+'T12:00:00Z')-6*86400000).toISOString().slice(0,10)
  const items=rows.filter(a=>dayKey(Date.parse(a.date))>=start)
  const finished=recent.filter(e=>e.date>=start)
  const stops=finished.filter(e=>/\b(KO|TKO|SUB|Submission|Knockout)\b/i.test(e.result))
  const finishes=stops.length&&finished.length>1?'<p>'+stops.length+' of '+finished.length+' listed results ended by knockout, TKO or submission.</p>':''
  const resultsBlock=finished.length?'<h3>Reported results</h3>'+finishes+resultList(finished.slice(0,5))+(finished.length>5?'<details><summary>All remaining results ('+(finished.length-5)+')</summary>'+resultList(finished.slice(5))+'</details>':''):''
  const changes=!query&&(!org||org==='UFC')&&typeof movement!=='undefined'?list(movement).filter(m=>!m.ambiguous&&m.date>=start&&m.date<=today):[]
  const added=changes.filter(m=>m.kind==='Added'),removed=changes.filter(m=>m.kind==='Removed')
  const line=(x,v)=>x.length?'<p><b>'+x.length+' '+v+'</b> · '+x.slice(0,4).map(m=>anchor(m.url,m.name)).join(', ')+(x.length>4?' and '+(x.length-4)+' more':'')+'</p>':''
  const moves=changes.length?'<h3>UFC roster activity</h3><div class="nwMoves">'+line(added,'added')+line(removed,'removed')+note('Observed listing changes from Roster Watch. A removal alone cannot confirm a release.')+btn('Review roster moves','FightNews.moves()','text','users')+'</div>':''

  const major=items.filter(a=>!['Unconfirmed','Interview','Preview','Retrospective'].includes(category(a)))
  const importance=a=>{
   const subject=category(a)
   let value=({Results:5,'Weigh-ins':2,Matchups:5,Rankings:2,News:0,Business:5})[subject]||0
   if(/\b(main event|title bout|title fight|main card|championship|defends|champion|signed|announced|retirement|merger|signs with|results|confirmed|headlines?|re-signs|cancell?ed|postponed)\b/i.test(a.title))value+=4
   if(/\b(merger|signs with|title defense|main event|re-signs)\b/i.test(a.title))value+=3
   if(/\b(photo|video|highlights|look back|best of|predicts|weighs in on)\b/i.test(a.title))value-=4
   if(['UFC','PFL','ONE Championship','MVP','RIZIN','BKFC','KSW','OKTAGON'].includes(a.source))value+=2
   if(/\b(merger|acqui(?:res|sition))\b/i.test(a.title))value+=4
   return value
  }
  major.sort((a,b)=>importance(b)-importance(a)||Date.parse(b.date)-Date.parse(a.date))
  const groups=[['Results and weigh-ins',['Results','Weigh-ins']],['Fights and rankings',['Matchups','Rankings']],['Promotion news',['Business','News']]]
  const selected=[],remaining=new Set(major),used=new Set()
  const subjects=a=>fold(a.title).split(' ').filter(x=>x.length>3&&!['with','from','fight','after','will','says','that','over','title','this','first','next','video','watch','before','their','against','round'].includes(x))
  for(const [title,cats] of groups){
   const top=[],orgs=new Set()
   for(const diverse of [true,false])for(const a of major){
    if(top.length>=2||!remaining.has(a)||!cats.includes(category(a)))continue
    if(category(a)==='Results'&&finished.some(e=>{
     const names=fold(e.result.split('·')[0]).split(' def ')
     const text=' '+fold(a.title+' '+(a.summary||''))+' '
     return names.length===2&&(names.every(k=>k&&text.includes(' '+k+' '))||codes(a).includes(e.org)&&text.includes(' '+names[0]+' '))
    }))continue
    const code=codes(a)[0]||'Other'
    if(diverse&&orgs.has(code))continue
    const words=new Set(subjects(a))
    if([...used].some(other=>[...other].filter(w=>words.has(w)).length>=Math.max(3,Math.ceil(.62*Math.min(words.size,other.size)))))continue
    orgs.add(code);used.add(words);top.push(a);remaining.delete(a)
   }
   if(top.length) selected.push('<h3>'+title+'</h3>'+top.map(a=>story(a,true)).join(''))
  }
  const other=items.filter(a=>remaining.has(a)||!major.includes(a))
  const count=c=>items.filter(a=>category(a)===c).length
  const leaders=Object.keys(promotions).filter(k=>k!=='Other').map(k=>[k,items.filter(a=>codes(a).includes(k)).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,3)
  const leadersLine=leaders.length?'<div class="nwLeaders">'+leaders.map(([k,v])=>btn(k+' · '+v,"FightNews.filter('"+k+"')",'tiny')).join('')+'</div>':''
  const deck=`<div class="nwDeck"><div class="eyebrow">Seven-day recap · Through today ET</div><h3>${when(start)} – ${when(today)}</h3>
   <p>${items.length?num(items.length)+' '+(items.length===1?'story':'stories')+' · '+count('Results')+' on results · '+count('Matchups')+' on matchups':'No matching news articles published in this window.'}</p>${leadersLine}</div>`
  extraStories=other
  const rest=other.length?'<details ontoggle="FightNews.readMore(this)"><summary>More coverage, interviews and speculation ('+other.length+')</summary><div></div></details>':''
  return deck+resultsBlock+selected.join('')+moves+rest+note('Coverage spans today and the previous six calendar days in ET. Date-only reports use the publisher’s day. Stories may cover multiple promotions and outlets may report the same event.')
 }
 function results(){
  const now=Date.now(),today=dayKey(now),term=norm(query),other=tab==='other'
  const rows=unique(list(newsDB?.articles).filter(a=>{
   const keys=codes(a)
   return (a.dayOnly?Number.isFinite(Date.parse(a.date))&&dayKey(Date.parse(a.date))<=today:Date.parse(a.date)<=now)&&(!other||keys.some(k=>k!=='UFC'))&&(!org||keys.includes(org))&&includes([a.title,a.summary,a.source,a.category,a.sport,...keys,...keys.map(k=>promotions[k])].join(' '),term)
  }).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)))
  const matches=list(newsDB?.events).filter(e=>/^\d{4}-\d\d-\d\d$/.test(e.date)&&Number.isFinite(Date.parse(e.date))&&(!other||e.org!=='UFC')&&(!org||org===e.org)&&includes([e.org,e.title,e.location,e.sport,e.result,Object.hasOwn(promotions,e.org)?promotions[e.org]:''].join(' '),term)).sort((a,b)=>a.date.localeCompare(b.date))
  const events=matches.filter(e=>e.date>=today&&!e.result&&(!Number.isFinite(Date.parse(e.start))||Date.parse(e.start)>=now))
  const recent=matches.filter(e=>e.result&&e.date<=today).reverse()
  const more=rows.length>limit?btn('Show more stories','FightNews.more()','subtle full'):''
  const next=events.filter(e=>Number.isFinite(Date.parse(e.start))&&Date.parse(e.start)>now).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))[0]
  const feature=tab!=='recap'&&rows.length?headline(rows[0]):''
  const clock=tab!=='recap'&&next?countdown(next,now):''
  const banner=feature||clock?'<div class="nw-banner'+(feature&&clock?'':' nw-solo')+'">'+feature+clock+'</div>':''
  const feed=tab==='recap'?week(rows,now,recent,today):'<div class="sectiontitle"><h3>Latest stories</h3><span class="mini">'+num(rows.length)+' '+(rows.length===1?'report':'reports')+'</span></div>'+(rows.length>1?rows.slice(1,limit).map(a=>story(a)).join('')+more:'<p class="nwEmpty">'+(rows.length?'The only matching story is featured above.':'No matching stories in these feeds. Try another promotion or clear your search.')+'</p>')
  const sidebar=panel('Upcoming events',calendar(events,tab==='recap'?[]:recent),'<span class="mini">'+events.length+' listed</span>','nwEvents')
  const jump='<div class="nwJump">'+btn('Upcoming events ('+events.length+')',"document.querySelector('.nwEvents').scrollIntoView({block:'start'})",'text','down')+'</div>'
  return (query||org?'<div class="nwClear">'+btn('Clear filters','FightNews.clear()','text','x')+'</div>':'')+banner+jump+'<div class="nwLayout"><section class="panel nwFeed">'+feed+'</section>'+sidebar+'</div>'
 }
 function sourcesView(){
  const sources=list(newsDB?.sources)
  const held=sources.filter(s=>!s.live)
  const status=held.length?'<span class="nwAmber">'+held.length+' feeds using saved data or unavailable</span>':'Feed status and sources'
  return '<details class="nwSources"><summary>'+status+'</summary>'+sources.map(s=>'<div class="nwSource">'+anchor(s.url,s.source)+'<span class="'+(s.live?'':'nwAmber')+'">'+(s.live?'Checked':'Unavailable')+' · '+stamp(s.checked)+'</span><small>'+(s.updated?'Last update '+stamp(s.updated):'No update recorded')+'</small></div>').join('')+note('Coverage depends on available feeds. Dates and headlines come from the linked outlets. Categories are estimated. Full name matches open FightLab profiles.')+'</details>'
 }
 function view(){
  const fresh=Number.isFinite(Date.parse(newsDB?.updated))
  const status=fresh?'Updated '+stamp(newsDB.updated):'Feed unavailable'
  const stale=!fresh||Date.now()-Date.parse(newsDB.updated)>36*3600000
  const title=pageTitle('Fight news','<span class="'+(stale?'nwAmber':'')+'">'+status+'</span>',btn(refreshing?'Checking…':'Refresh news','FightNews.refresh()','subtle','sync'))
  const tabs=pages.map(([key,title])=>`<button class="${key==='recap'?'nwRecap':''}" aria-pressed="${tab===key}" onclick="FightNews.switchTo('${key}')">${key==='recap'?icon('clock',16):''}${title}</button>`).join('')
  const keys=Object.keys(promotions).filter(k=>(k!=='UFC'||tab!=='other')&&(!['FNC','AFL','ACA','WOW','Cage Warriors','Zuffa Boxing','Jungle Fight'].includes(k)||list(newsDB?.events).some(e=>e.org===k)||list(newsDB?.articles).some(a=>codes(a).includes(k))))
  const choices=[['','All promotions'],...keys.map(k=>[k,k==='MVP'?'MVP · '+promotions[k]:promotions[k]])]
  const links=keys.filter(k=>k!=='UFC'&&(!org||org===k)&&newsDB?.promotions?.[k]).map(k=>anchor(newsDB.promotions[k],promotions[k])).join('')
  return `<section class="nwRoot">${title}<div class="nwTabs">${tabs}</div>
   <div class="nwSearch"><input type="search" id="nwSearch" maxlength="100" placeholder="Search fighters, events or topics" aria-label="Search news" value="${field(query)}" oninput="FightNews.search(this.value)">
    <select aria-label="Promotion" onchange="FightNews.filter(this.value)">${opts(choices,org)}</select></div>
   ${tab==='other'&&links?'<div class="nwOfficial"><span>Official sites</span>'+links+'</div>':''}
   ${sourcesView()}<div id="nwBody">${results()}</div></section>`
 }
 function paint(){const b=el('nwBody');if(b)b.innerHTML=results()}
 function redraw(){if(active==='news')main.innerHTML=view()}
 async function refresh(){
  if(refreshing)return
  refreshing=true;redraw()
  try{
   await api('refresh/news',{})
   const data=await api('news')
   if(!Array.isArray(data?.articles))throw Error()
   newsDB=data;notify('News feeds checked')
  }catch{notify('News refresh unavailable. Keeping saved coverage.')}
  finally{refreshing=false;redraw()}
 }
 return {view,refresh,readMore(d){if(d.open&&!d.lastElementChild.hasChildNodes())d.lastElementChild.innerHTML=extraStories.map(a=>story(a)).join('')},moves(){currentTab="Roster moves";rosterCfg={search:"",div:"",style:"",scope:"",sort:"champion"};shown=45;go("roster")},switchTo(k){subLocation(k==='latest'?'news':k);tab=k;org=tab==='other'&&org==='UFC'?'':org;query='';limit=16;moreEvents=false;redraw()},search(v){query=v;limit=16;paint()},filter(v){org=Object.hasOwn(promotions,v)?v:'';limit=16;moreEvents=false;redraw()},clear(){org='';query='';limit=16;redraw()},more(){limit+=20;paint()},events(){moreEvents=!moreEvents;paint()}}
})()
function newsView(){return FightNews.view()}

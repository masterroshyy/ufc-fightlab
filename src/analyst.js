// Small supervised text classifier followed by deterministic, inspectable queries.
// Nothing users ask or enter is sent to an outside inference service.
const Analyst=(()=>{
 const examples=['Which lightweight grapplers beat opponents with over 80% takedown defense?','Who slows down most after round two?','Show DraftKings disagreements over 15 points','Why does the model favor Strickland vs Makhachev?','Which prediction mistakes do I repeat?','Which teams are playing tonight?','Top welterweights by control time']
 const intents={
  gap:['market price disagreements odds lines bookmaker opening gap draftkings dk','model disagreed biggest differences deviation implied market favorite disagrees','wrong price percentage points highest disagreement overpriced'],
  pace:['how much does pace decline after round two','fatigue cardio fade slow slows later rounds late drop off biggest tank gas slowing down','declining performance endurance output decrease worst decline'],
  style:['grapplers against fighters takedown defense threshold wrestling striker','how often did grapplers beat opponents with high takedown defence','wins versus style matchups strikers grapplers balanced wrestler'],
  errors:['which of my predictions are wrong errors mistakes missed my personal history trends','my performance record accuracy losses confidence bias habits journal','forecasting league misses repeated mistakes my picks'],
  slate:['teams schedule games tonight weekend live who plays moves recent results scores upcoming today','what time is the next event fixtures playing now'],
  stat:['who has best striking accuracy takedown control time power reach','highest knockdowns grappling wrestling top best fighters stats division submissions attempts strikes defense defense record rate','rank leaders by career landed absorbed'],
  match:['why does model favor predict against fighter versus vs compare matchup between','who would win beats prediction expected outcome simulate fight paths favor wins matchup'],
  source:['data source when updated coverage fresh time checked feeds missing','how old are data']
 }
 const tokens=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w=>w.length>1&&!/^(is|did|the|are|how|who|of|for|and|has|which|does|what|would|win|have|over|with|show|fighters|from|most|me|they)$/.test(w))
 const vocabulary=new Set(),counts=Object.entries(intents).map(([k,corpus])=>{
  const words=corpus.flatMap(tokens),f=new Map()
  for(const w of words){vocabulary.add(w);f.set(w,(f.get(w)||0)+1)}
  return {k,f,n:words.length}
 })
 function classify(s){
  const words=tokens(s).filter(w=>vocabulary.has(w))
  if(!words.length)return ''
  const sorted=counts.map(({k,n,f})=>[k,words.reduce((a,w)=>a+Math.log(((f.get(w)||0)+.25)/(n+vocabulary.size*.25)),0)]).sort((a,b)=>b[1]-a[1])
  return sorted[0][0]
 }
 const divs=['light heavyweight','strawweight','flyweight','bantamweight','featherweight','lightweight','welterweight','middleweight','heavyweight']
 const normDiv=v=>norm(v).replace(/^womens/,'').replace(/^w(?=fly|straw|feather|bantam)/,'')
 const group=(xs,fn)=>{const m=new Map();for(const x of xs){const k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m]}
 const avg=(xs,fn)=>xs.length?xs.reduce((s,x)=>s+fn(x),0)/xs.length:null
 const jump=(s,action)=>btn(s,action,'text')
 const bout=(f,s)=>jump(s,"boutDetail('"+f.id+"')")
 const pre=(z,date)=>Model.stats(z.bouts.filter(b=>b.date<date))
 const small=(s)=>'<p class="ar-source">'+esc(s)+'</p>'
 const meanBar=(x,max=1)=>'<span class="ar-bar"><b style="width:'+Math.min(100,100*Math.abs(x)/(max||1))+'%"></b></span>'
 let turns=[],activeQuery='',lastIntent='',subject=null,year='',division='',job=0,lastParams={},size=20
 const protectedView=()=>typeof Viewing!=='undefined'&&Viewing.on()
 function clear(){
  turns=[];lastParams={};activeQuery='';subject=null;job++
  const box=el('ar-answers');if(box)box.innerHTML=''
 }
 const etDay=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(ms)
 const etHour=ms=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(ms))
 function filters(q,prev,follow){
  const text=' '+q.toLowerCase().replace(/[^a-z0-9]+/g,' ')+' '
  const contains=x=>text.includes(' '+String(x).toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ')
  const ids=Arena.leagues().filter(([id,name])=>contains(id)||contains(name)).map(x=>x[0])
  const group=sportLeagues.filter(c=>contains(c.kind)||contains(c.sport)).map(c=>c.id)
  const base=follow&&prev?.intent==='slate'?prev:{}
  const leagues=ids.length?ids:group.length?group:/all sports/.test(text)?[]:base.leagues||[]
  const time=/tonight|this evening/.test(text)?'tonight':/today/.test(text)?'today':/tomorrow/.test(text)?'tomorrow':/this weekend/.test(text)?'weekend':base.time
  const state=/live|right now|in progress/.test(text)?'in':/finals?|finished|results?/.test(text)?'post':/upcoming|next|future/.test(text)?'pre':base.state
  return {leagues,state,time,stars:/favou?rites?|following|followed/.test(text)||!!base.stars}
 }
 function selectSlate(p,xs,now=Date.now()){
  const day=etDay(now),origin=Date.parse(day+'T12:00:00Z')
  return xs.filter(g=>{
   if((p.leagues?.length&&!p.leagues.includes(g.league))||p.stars&&!g.favorite||p.state&&g.state!==p.state)return false
   const t=Date.parse(g.start)
   if(!Number.isFinite(t))return false
   const index=(Date.parse(etDay(t)+'T12:00:00Z')-origin)/86400000
   if(p.state==='pre'&&(g.dateOnly?index<0:t<=now))return false
   if(p.time==='tonight')return !index&&!g.dateOnly&&etHour(t)>=17
   if(p.time==='today')return !index
   if(p.time==='tomorrow')return index===1
   if(p.time==='weekend'){
    const weekday=(new Date(origin).getUTCDay()+6)%7
    return index>=0&&index+weekday>=5&&index+weekday<=6
   }
   return true
  }).sort((a,b)=>+!!b.favorite-+!!a.favorite||Date.parse(a.start)-Date.parse(b.start))
 }
 async function slate(p){
  if(typeof Viewing!=='undefined'&&Viewing.blind())return sub('Leave blind mode to see the schedule.')
  // Fetch a specifically requested competition when the user has not pinned it.
  const missing=(p.leagues||[]).filter(id=>!Arena.items().some(g=>g.league===id))
  if(!protectedView()&&missing.length===1)await Arena.readSchedule(missing[0])
  const rows=selectSlate(p,Arena.items()),hide=protectedView()
  const caption=(p.leagues||[]).map(l=>l.toUpperCase()).join(' / ')||'Loaded competitions'
  const filters=[caption,p.stars?'Following':'',p.time==='tonight'?'Tonight from 5 PM ET':p.time||'',({in:'In progress',pre:'Upcoming',post:'Final'})[p.state]].filter(Boolean).join(' · ')
  const source=small('FightLab schedule · '+esc(filters)+' · '+rows.length+' events. Date-only listings have no confirmed start time.')
  if(!rows.length)return sub('No matching games in the loaded feeds. Refresh your selected competitions or change the time filter.')+source
  return grid(['Sport','Event','Start ET','Report'],rows.slice(0,size).map(g=>{
   const names=[g.a,g.b].filter(Boolean).join(' vs ')
   const code='Arena.jumpId('+JSON.stringify(String(g.id))+')'
   const report=hide?'Results hidden':(g.stale?'Saved · ':'')+(g.score||g.status||'Waiting')
   return [esc(g.league.toUpperCase()),hide?esc(names):jump(names,code),esc(Arena.timeLabel(g)),esc(report)]
  }))+more(rows)+source
 }
 function compareStat(a,b){
  const first=roster.find(x=>x.i===+a),second=roster.find(x=>x.i===+b)
  if(!first||!second||first===second||protectedView())return
  const out=el('ar-compare-out')
  if(!out)return
  const measures=[['Fights','n',String],['Strikes / min','sl',N],['Absorbed / min','sa',N],['Takedowns / 15','td',N],['Control','ctrl',pct],['Takedown defense','tdd',pct],['Strike accuracy','acc',pct]]
  const sets=[first,second].map(z=>Model.stats(z.bouts.filter(b=>(!lastParams.div||normDiv(b.f.div)===norm(lastParams.div))&&(!lastParams.year||b.date.startsWith(lastParams.year)))))
  out.innerHTML=grid(['Metric',esc(first.name),esc(second.name)],measures.map(([label,k,fn])=>{
   const vs=sets.map(s=>s[k]),max=Math.max(...vs.filter(Number.isFinite),.001)
   return [label,...vs.map(v=>Number.isFinite(v)?esc(fn(v))+meanBar(v,max):'—')]
  }))+small('UFCStats · measured fights matching the current filters.')
 }
 function comparison(rs){
  if(rs.length<2)return ''
  const list=rs.slice(0,100).map(({z})=>[z.i,z.name])
  const control=(id,i)=>'<select class="ar-full" aria-label="Comparison fighter '+(i+1)+'" id="'+id+'">'+opts(list,list[i][0])+'</select>'
  return '<div class="ar-slate-short">'+control('ar-ca',0)+control('ar-cb',1)+btn('Compare statistics',"Analyst.compareStat(el('ar-ca').value,el('ar-cb').value)",'subtle')+'</div><div id="ar-compare-out"></div>'
 }
 function parse(q,prev={}){
  const lower=q.toLowerCase(),div=divs.find(d=>norm(q).includes(norm(d)))
  const yr=lower.match(/\b(20[0-2]\d|199\d)\b/)?.[1]||''
  let intent=classify(q)
  const follow=/^(and |only |now |what about |how about |instead |just |show only |same |limit )/.test(lower)||div&&lower.length<div.length+7||!intent
  if(/grapplers?|wrestlers?|strikers?/.test(lower)&&/beat|defen|against|versus|won|win|vs/.test(lower))intent='style'
  if(/disagree|gap|draftkings|no vig|\bdk\b/.test(lower))intent='gap'
  if(/my |mistake|errors?/.test(lower))intent='errors'
  if(/^(takedown defense|control)$/i.test(q))intent='stat'
  if(/\bvs\b|versus|prediction for|who wins|compare |favor/.test(lower)&&intent!=='style'&&!/favorite/.test(lower))intent='match'
  const value=Number(lower.match(/(\d+(?:\.\d+)?)\s*(?:%|percent|pp|points)/)?.[1]??lower.match(/(?:above|over|than|least|under|below)\s*(\d{1,2})\b/)?.[1])
  if(follow&&prev.intent&&(div||yr||Number.isFinite(value)||/same|just|only/.test(lower)))intent=prev.intent
  const query=filters(q,prev,follow)
  if(/\b(tonight|today|tomorrow|fixtures?|playing|schedule|live|upcoming|teams?|following|favorites|favourites|games|scores)\b/.test(lower)&&!/\b(errors|mistakes|prediction mistakes|performance|disagreement|odds|my picks)\b/.test(lower)||prev.intent==='slate'&&follow&&query.leagues.length)intent='slate'
  return {intent,...query,div:div||((follow&&prev.div)||''),year:yr||((follow&&prev.year)||''),q,threshold:Number.isFinite(value)?value/100:follow?prev.threshold:undefined}
 }
 function names(s){
  s=s.replace(/\bgsp\b/gi,'Georges St-Pierre')
  const q=' '+s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ')+' '
  const active=roster.filter(z=>z.s.n),found=[]
  for(const z of active){
   const full=norm(z.name),lastName=norm(last(z)),a=norm(q).indexOf(full)
   const pos=a>=0?a:lastName.length>=4&&q.includes(' '+lastName+' ')?norm(q).indexOf(lastName):-1
   if(pos>=0)found.push({z,pos,full:a>=0})
  }
  return found.sort((a,b)=>a.pos-b.pos||Number(b.full)-Number(a.full)||b.z.s.n-a.z.s.n).filter((x,i,a)=>i===a.findIndex(y=>y.pos===x.pos)).map(x=>x.z)
 }
 function match(q){
  const found=names(q)
  if(found.length<2)return sub('Give two fighter names separated by “vs”. Use full names for a precise match.')+btn('Choose fighters',"go('sim')",'subtle')
  const [a,b]=found
  const booking=all().find(f=>sides(f).includes(a)&&sides(f).includes(b))
  const f=booking||{pair:[a.i,b.i],rounds:/five|5[- ]round/i.test(q)?5:3,date:new Date().toISOString()}
  const pair=sides(f),m=Intelligence.report(f),main=forecast(f)
  if(!m||!main)return note('No comparable round history is available for this matchup.')
  const rows=m.rows.slice().sort((a,b)=>b.weight-a.weight)
  const [x,y]=pair
  const metrics=[['Strike differential per minute',z=>z.s.sl-z.s.sa,N],['Takedown defense',z=>z.s.tdd,pct],['Control share',z=>z.s.ctrl,pct],['Measured UFC bouts',z=>z.s.n,v=>v]]
  return `<h3>${esc(x.name)} vs ${esc(y.name)}</h3><p>${rounds(f)} rounds · ${booking?'Scheduled':'Hypothetical'} · ${esc(main.weight?.description||'')}.</p>
  ${kv('Round model · '+esc(x.name),pct(main.p))}${kv('Challenger blend',pct(m.p))}${kv('Evidence',esc(m.grade))}
  ${grid(['Measure',person(x),person(y)],metrics.map(([label,fn,fmt])=>[label,fmt(fn(x)),fmt(fn(y))]))}
  <p>${esc(m.swing||'')}</p><p>${esc(m.flip)}</p>${grid(['Model',esc(x.name),'Weight'],rows.map(r=>[esc(r.name),pct(r.p)+meanBar(r.p),pct(r.weight)]))}
  ${small(m.reasons.join(' ')+' Fighter matching uses the most experienced match for ambiguous surnames. Verify both names above.')}${btn('Explore scenarios',`simPair=[${x.i},${y.i}];simF=null;simRounds=${rounds(f)};go('sim')`,'primary')}`
 }
 function gap(params,ok){
  const limit=params.threshold??.15,dk=/draftkings|\bdk\b/i.test(params.q)
  const quotes=new Map(weights.cases.map(([id,,a,b,d])=>[id,{a,b,d}]))
  const pool=FightReplay.rows().filter(r=>ok(r.f,r.date)&&quotes.has(r.id)&&(!dk||quotes.get(r.id).d))
  const rows=pool.map(r=>{
   const {a,b,d}=quotes.get(r.id),market=noVig([a,b],0)
   return {...r,market,dk:d,diff:r.p-market}
  }).filter(r=>r.market!=null&&Math.abs(r.diff)>limit).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))
  const result=avg(rows,r=>+(+(r.p>=.5)===r.y))
  return '<h3>'+rows.length+' of '+pool.length+' priced fights</h3>'+sub('The model differed from '+(dk?'DraftKings':'the recorded opening market')+' by more than '+pct(limit)+' of win probability. '+(rows.length?'It picked '+pct(result)+' of these winners correctly.':''))+
  grid(['First side / opponent','Model','No vig','Gap','Book'],rows.slice(0,size).map(r=>[bout(r.f,r.a+' vs '+r.b),pct(r.p),pct(r.market),pp(r.diff)+meanBar(r.diff,.5),r.dk?'DK':'BFO']))+more(rows)+small('Frozen round replay · recorded two-sided opening quotes. BFO = BestFightOdds. No market forecasts are imputed.')
 }
 function style(params,ok){
  const limit=params.threshold??.80,style=/strikers/i.test(params.q)?'Striker':/balanced/i.test(params.q)?'Balanced':'Grappler',below=/below|under|less than/i.test(params.q)
  const rows=[]
  for(const f of historyDB.fights){
   const date=historyDB.events[f.e].date
   if(!ok(f,date)||!f.w||![3,5].includes(f.n))continue
   const pair=[roster[f.a],roster[f.b]]
   for(let i=0;i<2;i++){
    const z=pair[i],opp=pair[1-i],a=pre(z,date),b=pre(opp,date)
    if(a.style!==style||b.tdd==null||b.n<3||a.n<3||!(below?b.tdd<limit:b.tdd>limit))continue
    rows.push({id:f.id,date,z,opp,rate:b.tdd,y:+(f.w===(i?-1:1))})
   }
  }
  const pctWin=avg(rows,r=>r.y)
  const by=group(rows,r=>r.date.slice(0,4)).slice(-10)
  return (/ranked/i.test(params.q)?note('Historical rankings are incomplete. The result below includes all qualifying fighters. Current rankings are never substituted.'):'')+
   '<h3>'+rows.filter(r=>r.y).length+' wins in '+rows.length+' qualifying appearances</h3>'+sub(style+'s against opponents '+(below?'below ':'above ')+pct(limit)+' pre-fight takedown defense · '+pct(pctWin)+' win rate.')+
   (by.length?grid(['Year','Sample','Win rate'],by.map(([y,r])=>[y,r.length,pct(avg(r,t=>t.y))+meanBar(avg(r,t=>t.y))])):'')+
   grid(['Date','Fighter / opponent','Defense','Result'],rows.reverse().slice(0,size).map(r=>[r.date,bout(r,r.z.name+' vs '+r.opp.name),pct(r.rate),r.y?'W':'L']))+more(rows)+small('UFCStats archive · minimum three previous tracked bouts each. Only prior dates inform style and defense. Both sides can qualify in a fight.')
 }
 function pace(params,ok){
  const gate=/one|first|round 1/i.test(params.q)?1:2
  const data=roster.map(z=>{
   let a=0,b=0,n=0
   for(const r of z.bouts){
    const f=r.f,rs=roundDB?.[f.id],j=+(z.i!==f.a)
    if(!ok(f,r.date)||!rs||rs.length<=gate||rs.length!==f.r||f.t<120)continue
    const before=rs.slice(0,gate).reduce((s,t)=>s+t[j][2],0)/(5*gate)
    const after=rs.slice(gate).reduce((s,t)=>s+t[j][2],0)/((f.r-gate-1)*5+f.t/60)
    if(!Number.isFinite(before+after))continue
    a+=before;b+=after;n++
   }
   return {z,n,before:a/n,after:b/n,change:a>0?b/a-1:0}
  }).filter(z=>z.n>=4&&z.before>=3).sort((a,b)=>a.change-b.change)
  return '<h3>Largest pace drops after R'+gate+'</h3>'+sub(data.length+' fighters with at least four comparable bouts. Significant strike attempts per minute before and after the cutoff in the same fights.')+grid(['Fighter','Fights','Early','Late','Change'],data.slice(0,size).map(r=>[person(r.z),r.n,N(r.before),N(r.after),pct(r.change)+meanBar(r.change)]))+more(data)+small('UFCStats round data. Excludes final rounds under two minutes and early rates below three attempts per minute. Opponent, tactics and injury can affect pace.')
 }
 function stat(params,ok){
  const q=params.q.toLowerCase()
  const [name,metric,fmt]=/defen[cs]e/.test(q)&&/take|td/.test(q)?['Takedown defense','tdd',pct]:/control/.test(q)?['Control share','ctrl',pct]:/power|knockdown/.test(q)?['Knockdowns per 15','kd',N]:/submiss/.test(q)?['Submission attempts per 15','sub',N]:/takedown|wrestl/.test(q)?['Takedowns per 15','td',N]:/absorbed/.test(q)?['Strikes absorbed per minute','sa',N]:/accuracy/.test(q)?['Significant strike accuracy','acc',pct]:/defen/.test(q)?['Striking defense','def',pct]:['Significant strikes per minute','sl',N]
  const rs=roster.map(z=>({z,s:Model.stats(z.bouts.filter(b=>ok(b.f,b.date)))})).filter(r=>r.s.n>=5&&Number.isFinite(r.s[metric])&&(metric!=='tdd'||r.s.y[6]>=10)).sort((a,b)=>(metric==='sa'?1:-1)*(a.s[metric]-b.s[metric]))
  return '<h3>'+name+'</h3>'+sub(rs.length+' eligible fighters. At least five measured fights in the selected sample.'+(metric==='tdd'?' At least ten attempts faced.':''))+comparison(rs)+grid(['Fighter','Fights',name],rs.slice(0,size).map(r=>[person(r.z),r.s.n,fmt(r.s[metric])+meanBar(r.s[metric],Math.max(...rs.map(x=>x.s[metric])))]))+more(rs)+small('UFCStats · title fights included. Tap a name to inspect their record.')
 }
 async function errors(){
  const data=await api('arena/club')
  const record=Club.scores(data.rows.filter(r=>!r.duel)).find(z=>z.id===accountId)
  if(!record)return sub('No graded blind league forecasts yet. Record a probability before a matchup to start a personal error history.')+btn('Prediction league',"Arena.open('club')",'primary')
  const rows=group(record.last,r=>Math.max(r.p,1-r.p)>=.8?'80–99%':Math.max(r.p,1-r.p)>=.65?'65–79%':'51–64%')
  return '<h3>'+record.w+' of '+record.n+' predictions correct</h3>'+grid(['Confidence','Sample','Predicted','Correct'],rows.map(([label,r])=>[label,r.length,pct(avg(r,x=>Math.max(x.p,1-x.p))),pct(avg(r,x=>+(+(x.p>.5)===x.y)))]))+small('Your graded league forecasts only. A low actual rate relative to predicted confidence can indicate overconfidence. Small samples are unstable.')
 }
 function more(rs){return rs.length>size?btn('Show more results','Analyst.more()','subtle'):''}
 async function answer(p){
  if(p.intent==='slate')return slate(p)
  if(protectedView())return sub('Results hidden. Only schedule questions are available in protected viewing.')
  const ok=(f,date)=>(!p.div||normDiv(f.div)===norm(p.div))&&(!p.year||date.startsWith(p.year))
  if(p.intent==='gap')return gap(p,ok)
  if(p.intent==='style')return style(p,ok)
  if(p.intent==='stat')return stat(p,ok)
  if(p.intent==='pace')return pace(p,ok)
  if(p.intent==='match')return match(p.q)
  if(p.intent==='errors')return errors()
  if(p.intent==='source')return kv('UFC history through',esc(historyDB.events.at(-1).date))+kv('Replay through',esc(replayData.through))+kv('UFC schedule snapshot',when(board.updated,'stamp')+' ET')+btn('Data sources','sources()','subtle')
  return sub('I couldn’t identify a supported statistic or matchup. Try a question below or name a division and a metric.')
 }
 function view(){
  if(protectedView())clear()
  return `<section class="panel ar-ask"><p>Ask about a matchup, review forecasting errors or filter a schedule. Try “Live NBA games” or “My favorites tonight”.</p>
   <form onsubmit="event.preventDefault();Analyst.ask(document.getElementById('ar-ask').value)"><input type="search" id="ar-ask" maxlength="280" aria-label="Question" placeholder="Compare two fighters or ask about a stat…" required><button class="btn primary">Ask</button></form>
   <div class="ar-controls">${examples.map((q,i)=>btn(q,'Analyst.example('+i+')','subtle')).join('')}</div>
   ${sub('Local language classifier · structured questions only. Results come from your FightLab data. Try a follow-up such as “Only in 2025”.')}</section>
   <div id="ar-answers" aria-live="polite">${turns.join('')}</div>`
 }
 async function ask(q,again=false){
  if(!q?.trim())return
  const n=++job,box=el('ar-answers')
  if(!box)return
  if(!again){size=20;lastParams=parse(q,lastParams);activeQuery=q}
  const p=lastParams
  if(!again&&/^(and |only |now |what about |how about |instead |just |same )/i.test(q)&&subject?.intent===p.intent)p.q=subject.q
  if(!again)subject={...p}
  box.innerHTML=sub('Checking the data…')+turns.join('')
  try{
   let html=await answer(p)
   if(n!==job||box!==el('ar-answers'))return
   if(again)turns.shift()
   turns=turns.map(t=>t.replace(/<div class="ar-slate-short">.*?<div id="ar-compare-out"><\/div>/g,''))
   turns=turns.map(t=>t.replace(/<button class="btn subtle" onclick="Analyst.more\(\)">Show more results<\/button>/g,''))
   turns.unshift('<section class="ar-ans panel"><small>'+esc(q)+' · '+esc([p.intent,p.div,p.year].filter(Boolean).join(' / '))+'</small>'+html+'</section>')
   turns=turns.slice(0,5);box.innerHTML=turns.join('');el('ar-ask').value=''
   box.scrollIntoView?.({block:'nearest'})
  }catch(e){console.error(e);box.innerHTML=note('This query needs data that could not be loaded.')+turns.join('')}
 }
 return {view,clear,selectSlate,compareStat,ask,parse,classify,answer,examples,example:i=>ask(examples[i]),more:()=>{size+=40;ask(activeQuery,true)}}
})()

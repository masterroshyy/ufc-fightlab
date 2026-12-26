 // Only the selected live fixture can expand. Keep its last verified report
 // visible while the board and then the game summary refresh independently.
 let openRecap='',lastRecap=null,earlier=null
 const recapId=g=>[c.id,g.id,getId(g.a),getId(g.b),g.start].join('/')
 const readingRecap=g=>g&&openRecap===recapId(g)&&!!ViewPosition.reading()
 function toggleRecap(){
  const g=field()?state?.events.find(x=>getId(x)===pickedEvent):me()
  if(tab!=='board'||!g||!liveNow(g)&&!openRecap)return
  openRecap=openRecap===recapId(g)?'':recapId(g)
  lastRecap=earlier=null
  selectedByUser=true
  if(!updateRecap(g))renderPage()
 }
 function updateRecap(g){
  const button=el('lc-toggle'),body=el('lc-body')
  if(!body||!button||!main.contains(body)||!liveNow(g))return false
  button.setAttribute('aria-expanded',String(!!openRecap))
  body.hidden=!openRecap
  body.innerHTML=openRecap?recapBody(g):''
  return true
 }
 function scoreStory(g,report,high){
  const [a,b]=sides(g),names=sides(g).map(t=>t.abbr||t.name)
  if(c.kind==='cricket')return sides(g).map((t,j)=>names[j]+' '+(t.scoreText||(t.score??'batting score pending'))).join(' · ')
  if(!sides(g).every(t=>Number.isFinite(t.score)))return 'Play is underway. Waiting for the scoring update.'
  const margin=a.score-b.score
  if(!margin)return a.score===0?names.join(' and ')+' are still scoreless.':names.join(' and ')+' are tied at '+a.score+'.'
  const j=margin>0?0:1,win=sides(g)[j],lose=sides(g)[1-j]
  const unit=({baseball:'run',soccer:'goal',hockey:'goal',lacrosse:'goal'})[c.kind]||'point'
  const amount=n=>n+' '+unit+(n===1?'':'s')
  let trailed=high?.[1-j]||0,led=high?.[j]||0
  // Only use complete period lines that reconcile to the displayed totals.
  const lines=sides(g).map(t=>report?.periods?.find(r=>String(r.teamId)===getId(t))?.scores)
  if(lines[0]?.length&&lines[0].length===lines[1]?.length&&lines.every((line,i)=>
    line.every(n=>/^\d+$/.test(n))&&line.reduce((sum,n)=>sum+Number(n),0)===sides(g)[i].score)){
   let delta=0
   for(let i=0;i<lines[0].length;i++){
    delta+=lines[j][i]-lines[1-j][i]
    trailed=Math.max(trailed,-delta);led=Math.max(led,delta)
   }
  }
  const lead=names[j]+' leads '+names[1-j]+' '+win.score+'–'+lose.score
  if(trailed>0)return lead+' after trailing by '+amount(trailed)+'.'
  if(led>Math.abs(margin))return lead+'. '+names[1-j]+' has cut the gap from '+amount(led)+' to '+Math.abs(margin)+'.'
  return lead+'.'
 }
 // Add context from the current game only. Use paired, legible counting
 // stats so values such as possession times or season rates cannot be mixed in.
 function teamStory(g,report){
  const comparisons={
   football:[[/^(total yards|yards of offense)$/i,'total yards'],[/^first downs$/i,'first downs']],
   basketball:[[/^(points in (the )?paint|paint points)$/i,'points in the paint'],[/^fast break points$/i,'fast break points'],[/^(total )?rebounds$/i,'rebounds']],
   hockey:[[/^shots( on goal)?$/i,'shots on goal']],
   soccer:[[/^shots on (target|goal)$/i,'shots on target'],[/^(total )?shots$/i,'shots']],
   baseball:[[/^hits$/i,'hits']],lacrosse:[[/^shots on goal$/i,'shots on goal']]
  }
  for(const [pattern,what] of comparisons[c.kind]||[]){
   const row=report?.stats?.find(x=>pattern.test(x.label))
   if(!row||![row.a,row.b].every(v=>/^\d+$/.test(v))||+row.a===+row.b)continue
   const [more,less]=+row.a>+row.b?['a','b']:['b','a']
   const name=g[more].abbr||g[more].name
   return ' '+name+' has the edge in '+what+', '+row[more]+'–'+row[less]+'.'
  }
  return ''
 }
 function soloStory(g){
  if(c.kind==='tennis'){
   const [a,b]=sides(g),sets=(a.sets||[]).map((n,i)=>{
    const m=b.sets?.[i]
    if(n==null||m==null)return ''
    const done=i<a.score+b.score
    const result=Math.max(n,m)+'–'+Math.min(n,m)
    if(n===m)return 'Set '+(i+1)+' is level at '+n+'–'+m+'.'
    return (n>m?a.name:b.name)+(done?' took set ':' leads set ')+(i+1)+' '+result+'.'
   }).filter(Boolean)
   return sets.join(' ')||'The match is underway. Waiting for the first set scores.'
  }
  const ranked=(g.field||[]).filter(p=>p.rank>0).sort((x,y)=>x.rank-y.rank)
  const golf=c.kind==='golf'
  const line=p=>p.name+(golf&&Number.isFinite(p.score)?' ('+(p.score>0?'+':'')+(p.score||'E')+')':'')
  if(!ranked.length)return 'The event is underway. Waiting for the first standings.'
  const leaders=ranked.filter(p=>p.rank===1)
  if(leaders.length>1)return leaders.slice(0,3).map(line).join(', ')+(leaders.length>3?' and '+(leaders.length-3)+' more':'')+' share the lead.'
  return ranked.slice(0,3).map(p=>'P'+p.rank+' · '+line(p)).join('   /   ')
 }
 function recapMoment(p){
  return `<li><div>${p.time?`<small>${e(p.time)}</small>`:''}${p.score?`<b>${e(p.score.join('–'))}</b>`:''}</div><p>${p.team?`<strong>${e(p.team)}</strong> `:''}${e(p.text)}</p></li>`
 }
 function recapBody(g){
  const stamp=g.checked||data.checked
  const footer=(time,tail='')=>`<small class="lc-stamp">${c.id==='cfl'?'CFL.ca':'ESPN'} · Checked ${e(when(time,'seconds'))} ET${tail}</small>`
  if(solo())return '<p class="lc-story">'+e(soloStory(g))+'</p>'+footer(stamp)
  loadGameInfo(g)
  const d=extra.get('game'+g.id)
  const same=d?.game?.state==='in'&&sameGame(g,d)&&sides(g).every((t,i)=>{
   const other=sides(d.game)[i]
   return getId(t)===getId(other)&&t.score===other.score&&(c.kind!=='cricket'||t.scoreText===other.scoreText)
  })
  const ready=same&&d.origin!=='saved'&&freshStamp(d.checked)
  if(ready)lastRecap=d
  const pending=d===null||d?.updating
  const previous=pending&&lastRecap&&freshStamp(lastRecap.checked)&&sides(g).every((t,i)=>t.score===sides(lastRecap.game)[i].score)
  const report=ready?d:previous?lastRecap:null
  const h=report?.highlights
  const moments=h?.moments?.length?h.moments:g.highlights?.moments||[]
  const highs=h?.high||g.highlights?.high
  const players=livePlayers(c,g,report)
  const injuryPlays=h?.injuries?.length?h.injuries:g.highlights?.injuries||[]
  // Retain routine gains alongside the scoring timeline. A score, turnover or
  // injury already in the recap should appear only once.
  const boardSnap=g.highlights?.latest
  const snap=boardSnap&&boardSnap.text===h?.latest?.text?{...boardSnap,time:h.latest.time}:
   boardSnap||(!pending&&!g.highlights?.moments?.length&&!g.highlights?.injuries?.length&&h?.latest)
  const latest=snap&&![...moments,...injuryPlays].some(p=>p.text===snap.text)?snap:null
  // A roster update can cover a pre-existing condition. Date and label it as a
  // team report, and never claim a player was hurt based on a substitution.
  const updates=(report?.injuries||[]).filter(x=>x.name&&x.status&&
   sides(g).some(t=>getId(t)===String(x.teamId))&&Date.parse(x.date)>Date.parse(g.start)&&
   Date.parse(x.date)<=Date.parse(report.checked)).sort((x,y)=>Date.parse(y.date)-Date.parse(x.date)).slice(0,4)
  const alerts=injuryPlays.map(recapMoment).join('')+updates.map(x=>recapMoment({
   time:when(x.date,'time')+' ET',team:x.team,text:'Team report · '+x.name+' — '+[x.status,x.detail].filter(Boolean).join(' · ')
  })).join('')
  const section=(title,content,cl='')=>`<section class="${cl}"><h3>${title}</h3>${content}</section>`
  const people=players.map(p=>`<li>${p.id?portrait(p,'',true):''}<div><strong>${e(p.name)}</strong> <small>${e(p.team)}</small></div><span>${e(p.line)}</span></li>`).join('')
  const plays=moments.map(recapMoment).join('')
  let note=''
  if(pending&&!report)note='Checking game details…'
  else if(d&&!ready)note='The game report is out of sync. Showing scoreboard updates only.'
  else if(c.id==='cfl')note='This feed provides the score and game status only.'
  else if(!people&&!plays&&!alerts&&!latest)note='Waiting for player stats and play-by-play updates.'
  else if(!report)note='Game details are unavailable. Showing scoreboard updates only.'
  const sourceStamp=report?.checked||stamp
  const sections=(typeof liveInsight==='function'?liveInsight(g,report):'')+(alerts?section('Injury updates','<ul class="lc-plays">'+alerts+'</ul>','lc-health'):'')+
   (latest?section('Last play','<ul class="lc-plays">'+recapMoment(latest)+'</ul>','lc-latest'):'')+
   (people?section('Key players','<ul class="lc-players">'+people+'</ul>'):'')+
   (plays?section(moments[0].kind==='last'?'Last play':'Key plays','<ol class="lc-plays">'+plays+'</ol>'):'')
  // A score often arrives before the corresponding play log. Keep a
  // visibly dated reading copy separate from the latest score and stats.
  if(report&&sections&&!pending)earlier={key:recapId(g),sections,stamp:report.checked}
  const keep=!report&&earlier?.key===recapId(g)&&readingRecap(g)
  if(keep)note=pending?'Updating game details…':'Waiting for a matching game report.'
  return `<p class="lc-story">${e(scoreStory(g,report,highs)+teamStory(g,report))}</p>`+
   (g.situation?`<p class="lc-now">${e(g.situation)}</p>`:'')+
   (note?`<p class="lc-status" role="status">${e(note)}</p>`:'')+
   (keep?earlierSections():sections)+
   footer(sourceStamp,keep?' · Scoreboard only':pending&&report?' · Updating…':report&&!alerts?' · Injuries shown when reported':'')
 }
 function earlierSections(){
  return `<div class="lc-earlier"><strong>Earlier report · ${e(when(earlier.stamp,'seconds'))} ET</strong>${earlier.sections}</div>`
 }
 function liveRecap(g){
  const live=liveNow(g)
  const saved=!live&&earlier?.key===recapId(g)&&readingRecap(g)
  if(!live&&!saved||openRecap!==recapId(g)){openRecap='';lastRecap=earlier=null}
  if(!live&&!saved)return ''
  return `<div class="live-catchup">
   <button id="lc-toggle" type="button" aria-expanded="${!!openRecap}" aria-controls="lc-body" onclick="Sports.toggleRecap()">
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>
    <span>${saved?'Earlier game recap':'What’s happened so far?'}</span><i aria-hidden="true"></i>
   </button>
   <div id="lc-body" role="region" aria-labelledby="lc-toggle"${openRecap?'':' hidden'}>${saved?earlierSections():openRecap?recapBody(g):''}</div>
  </div>`
 }

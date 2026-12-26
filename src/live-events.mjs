// Compact one event's play feeds before storing the summary. No schedule, season
// leaders, generic news headlines or inactive lists are evidence of a game event.
const rows=x=>Array.isArray(x)?x:[]
const clean=x=>['string','number'].includes(typeof x)?String(x).replace(/\s+/g,' ').trim().slice(0,350):''
const integer=x=>/^\d{1,4}$/.test(clean(x))?Number(x):null
function playClock(c,p){
 const clock=clean(p.clock?.displayValue||p.displayClock||p.time?.displayValue||p.clock)
 const period=integer(p.period?.number??p.period??p.start?.period?.number)
 const label=clean(p.period?.displayValue)
 const timed=['football','basketball','hockey','lacrosse'].includes(c.kind)
 const halves=c.id==='cbb'
 const normal=halves?2:c.kind==='hockey'?3:4
 const prefix=period>normal?'OT'+(period>normal+1?period-normal:''):
  (halves?'H':c.kind==='hockey'?'P':'Q')+period
 const part=timed&&period?prefix:label||(period&&c.kind==='baseball'?'Inn '+period:'')
 const time=[part,clock].filter(Boolean).join(' · ')
 const match=/^(\d+):(\d\d)/.exec(clock)
 const tick=match?Number(match[1])*60+Number(match[2]):(parseInt(clock)||0)*60+(parseInt(clock.split('+')[1])||0)
 return {time,period:period||0,tick:timed?-tick:tick}
}
export function gameHighlights(c,game,data,players=[]){
 const candidates=[],seen=new Set(),teams=[game.a,game.b]
 const people=new Map(players.map(x=>[String(x.id),x.name]))
 const comp=data.header?.competitions?.[0]
 function read(p,source){
  if(!p||typeof p!=='object')return
  if(p.play&&typeof p.play==='object')p={...p.play,...p}
  const type=clean(p.type?.text||p.type?.displayName||p.type?.name||p.scoringType?.displayName||p.type)
  const peopleInPlay=[...rows(p.athletesInvolved),...rows(p.participants)].map(x=>{
   const a=x?.athlete||x
   return clean(a?.displayName||a?.fullName||people.get(String(a?.id)))
  }).filter(Boolean)
  const description=clean(p.text||p.play?.text||p.description||p.shortText||p.headline||p.commentary)
  let text=description||[type,peopleInPlay.join(', ')].filter(Boolean).join(' · ')
  if(!text)return
  if(description&&description===type&&peopleInPlay.length)text+=' · '+peopleInPlay.join(', ')
  const detail=type+' '+text
  const health=/\b(injur(?:y(?! time\b)|ed|ies)|hurt|limps? off|limping|carted|stretcher|concussion|medical (?:attention|staff|timeout)|helped off|ruled out (?:for the|of the|with)|questionable to return|will not return)\b/i.test(detail)
  const nullified=/\b(no play|no goal|disallowed|ruled out for offside|overturned|rescinded|waved off|does not count|goal overturned)\b/i.test(detail)
  const scored=!nullified&&(source==='score'||p.scoringPlay===true||p.isScoringPlay===true||
   /^(?:goal|own goal|penalty - scored|touchdown|home run|try)$/i.test(type)||/^goal!/i.test(text))
  const major=nullified||/\b(red card|second yellow|eject\w*|sent off|sends? off|disqualif\w*|fouls out|intercept(?:ion|ed)|fumble(?:d)?|turnover on downs|missed field goal|blocked (?:field goal|punt)|penalty shot|penalty saved|penalty missed|double play|wicket|rain delay|delay of game due to|game delayed|goal overturned|disallowed|VAR decision)\b/i.test(detail)
  const notable=major||/\b(yellow card|power play|penalty kick|substitution|returns? to (?:the )?(?:game|field|court|play)|back in the game|strike[s]? out swinging|steals (?:second|third|home)|sacked|blocked by)\b/i.test(detail)
  if(!health&&!scored&&!notable&&source!=='last')return
  if(!health&&/\bno play\b/i.test(detail))return
  if(nullified&&!/\b(no goal|disallowed|overturned|ruled out|rescinded|waved off|does not count)\b/i.test(text))return
  const team=teams.find(t=>String(t.id)===String(p.team?.id??p.teamId))
  const a=integer(p.homeScore),b=integer(p.awayScore)
  // A corrected score can invalidate a play that hasn't yet left the play feed.
  const validScore=scored&&a!==null&&b!==null&&a+b>0&&c.kind!=='cricket'&&
   Number.isFinite(game.a.score)&&Number.isFinite(game.b.score)
  if(validScore&&(a>game.a.score||b>game.b.score))return
  const score=validScore?[a,b]:null
  const {time,period,tick}=playClock(c,p)
  const tags=['text/'+time+'/'+text.toLowerCase()]
  if(scored&&c.kind==='soccer'&&time)tags.push('goal/'+time+'/'+team?.id)
  if(p.id)tags.push((health?'injury/':'id/')+p.id)
  if(score&&!health)tags.push('score/'+score.join('/'))
  if(tags.some(k=>seen.has(k)))return
  for(const tag of tags)seen.add(tag)
  // A drive's team can identify possession even when the injured player
  // is on defense. Keep the reported wording without guessing their side.
  candidates.push({time,team:health?'':team?.abbr||'',text,score,kind:health?'injury':scored?'score':major?'major':notable?'play':'last',
   period,tick,seq:Number(p.sequenceNumber)||0})
 }
 // Scoring summaries take precedence over a second, longer description of the
 // same score in the drive chart. The current drive may not be in previous yet.
 for(const p of rows(data.scoringPlays))read(p,'score')
 for(const p of rows(data.keyEvents))read(p,'event')
 for(const p of rows(data.plays))read(p,'event')
 for(const drive of [...rows(data.drives?.previous),data.drives?.current]){
  for(const p of rows(drive?.plays))read(p,'event')
 }
 for(const p of rows(data.commentary))read(p,'event')
 for(const p of rows(comp?.details))read(p,'event')
 // The football summary usually puts the newest snap on the active drive,
 // while the scoreboard has a separate, sometimes faster, situation feed.
 const snap=c.kind==='football'?rows(data.drives?.current?.plays).at(-1):null
 const current=snap&&(!comp?.status?.period||playClock(c,snap).period===Number(comp.status.period))
 read(data.situation?.lastPlay||comp?.situation?.lastPlay||(current?snap:null),'last')
 const sorted=candidates.sort((a,b)=>b.period-a.period||b.tick-a.tick||b.seq-a.seq||
  (b.score&&a.score?b.score[0]+b.score[1]-a.score[0]-a.score[1]:0))
 const scores=sorted.filter(p=>p.score)
 // Prefer the most recent scores and pivotal plays, then fill remaining space.
 const chosen=new Set(sorted.filter(p=>p.kind==='score').slice(0,3))
 for(const p of sorted.filter(p=>p.kind==='major').slice(0,2))chosen.add(p)
 for(const p of sorted)if(chosen.size<5&&p.kind!=='injury'&&p.kind!=='last')chosen.add(p)
 const compact=({period,tick,seq,...p})=>p
 const moments=sorted.filter(p=>chosen.has(p)).map(compact)
 const last=sorted.find(p=>p.kind==='last')
 const latest=c.kind==='football'&&last&&last===sorted[0]?compact(last):undefined
 if(last&&!moments.length&&c.kind!=='football')moments.push(compact(last))
 const injuries=sorted.filter(p=>p.kind==='injury').slice(0,6).map(compact)
 const margin=scores.map(p=>p.score[0]-p.score[1])
 return {moments,injuries,latest,high:[Math.max(0,...margin),-Math.min(0,...margin)]}
}

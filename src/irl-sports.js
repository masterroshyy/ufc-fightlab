// Shared by the scoreboard and the archive. Only the event forecast is recorded.
// Simulator settings and historical replays are deliberately outside this path.
const IRLSports=(()=>{
 const finite=Number.isFinite
 const id=x=>String(x?.id??'')
 const fold=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const fieldSport=c=>c.kind==='golf'||c.kind==='racing'
 const signed=n=>n>0?'+'+n:String(n)
 const cancelled=g=>/cancel|abandon|retir|walk.?over|no contest|void|no result/i.test([g.status,g.state].join(' '))
 const key=(c,g)=>c.kind==='boxing'&&g.a&&g.b?
  [g.start.slice(0,10),...[id(g.a),id(g.b)].sort()].join('-'):id(g)
 const title=(c,g)=>fieldSport(c)?g.name:g.a&&g.b?
  [g.a.name+' vs '+g.b.name,...(c.kind==='tennis'?[g.name]:[])].join(' · '):g.name||'Event'
 const identity=(c,g)=>({id:key(c,g),title:title(c,g),start:g.start,...(g.dateOnly?{dateOnly:true}:{}),
  ...(g.a&&g.b?{sides:[id(g.a),id(g.b)]}:{})})
 const validPrice=p=>Number.isInteger(p)&&Math.abs(p)>=100&&Math.abs(p)<=100000
 const price=p=>validPrice(p)?{price:p}:{}
 const code=(c,side)=>{
  const names=[side.abbr,side.name].map(fold).filter(Boolean)
  // BettingPros and ESPN use different short codes for some teams.
  const alternatives={
   nba:{ny:'nyk',sa:'sas',gs:'gsw',no:'nop',utah:'uta',wsh:'was',phx:'pho',bkn:'brk'},
   nfl:{wsh:'was',jax:'jac',lv:'lvr',ne:'nep',no:'nos',sf:'sfo',tb:'tbb',gb:'gbp',kc:'kcc'},
   mlb:{wsh:'was',chw:'cws',kc:'kcr',sd:'sdp',sf:'sfg',tb:'tbr',ath:'oak',az:'ari'},
   nhl:{la:'lak',nj:'njd',sj:'sjs',tb:'tbl',wsh:'was',utah:'uta'}
  }[c.id]||{}
  const out=new Set(names)
  for(const [a,b] of Object.entries(alternatives))if(names.includes(a)||names.includes(b)){out.add(a);out.add(b)}
  return out
 }
 function calibrate(m,learning){
  if(!m||m.rawProbs)return m
  m.rawProbs=m.probs.slice()
  const probs=IRLLearn.vector(learning,'Moneyline',m.probs.slice(0,m.draws?3:2))
  m.probs=m.draws?probs:[...probs,0]
  if(m.dist&&['soccer','hockey','baseball','tennis'].includes(m.kind)){
   // Recalibrate all distinct scores. An aggregate “other” bucket would be
   // larger than any exact score and would receive the adjustment instead.
   const scores=Object.keys(m.dist)
   const values=scores.map(k=>m.dist[k]/m.runs)
   const adjusted=IRLLearn.vector(learning,'Exact score',values)
   m.rawScoreProbs=Object.fromEntries(scores.map((k,i)=>[k,values[i]]))
   m.scoreProbs=Object.fromEntries(scores.map((k,i)=>[k,adjusted[i]]))
  }
  return m
 }
 // Apply calibration only to non-push mass. EV calculations keep the
 // unconditional win and refund probabilities.
 function line(m,market,value,learning={}){
  const spread=market==='Spread'
  const samples=spread?m.margins:m.totals
  let wins=0,ties=0
  for(const score of samples){
   const delta=spread?score+value:score-value
   if(delta>0)wins++
   else if(delta===0)ties++
  }
  const count=samples.length-ties
  const raw=count?wins/count:.5
  const probs=IRLLearn.vector(learning,market,[raw,1-raw])
  const push=ties/samples.length
  return probs.map((q,i)=>({p:q*(1-push),push,raw:(i?1-raw:raw)*(1-push)}))
 }
 function choices(rows,market,items){
  const best=Math.max(...items.map(x=>x.p))
  let leading=true
  for(const x of items){
   if(x.p!==best||!leading)x.secondary=true
   else leading=false
   if(Math.abs(x.p-x.raw)<1e-9)delete x.raw
   rows.push({market,...x})
  }
 }
 function forecastRows(c,g,m,learning){
  const rows=[],q=g.odds?.book==='DraftKings'?g.odds:{}
  const labels=[g.a.name,g.b.name,'Draw']
  const sides=m.draws?['a','b','draw']:['a','b']
  choices(rows,'Moneyline',sides.map((s,i)=>({
   key:'ml-'+s,side:i,pick:labels[i],p:m.probs[i],raw:m.rawProbs[i],
   ...(m.draws===validPrice(q.draw)?price(q[s]):{})
  })))
  if(m.single&&c.kind!=='tennis')return rows
  const tennis=c.kind==='tennis'
  const unit=({soccer:'goals',hockey:'goals',baseball:'runs',tennis:'sets'})[c.kind]||'pts'
  const [a,b]=m.scores
  const projection=(key,label,v)=>{
   const estimate=Number(v.toFixed(1))
   rows.push({key,market:'Score projection',pick:label+' · '+estimate+' '+unit,p:null,label,unit,estimate})
  }
  projection('score-a',labels[0],a)
  projection('score-b',labels[1],b)
  projection('margin','Margin · '+labels[0],a-b)
  projection('combined','Combined',a+b)
  if(!tennis){
   // The board shows a total at the simulated median if the book has no line.
   const counts=new Map()
   for(const n of m.totals)counts.set(n,(counts.get(n)||0)+1)
   let median=0,sofar=0
   for(const n of [...counts.keys()].sort((a,b)=>a-b)){
    sofar+=counts.get(n)
    if(sofar>m.totals.length/2){median=n;break}
   }
   projection('median','Median total',median)
   for(const [market,value,keys] of [['Spread',q.spread,['spreadA','spreadB']],['Total',q.total??median,['over','under']]]){
    if(!finite(value)||!Number.isInteger(2*value))continue
    const spread=market==='Spread',modelLine=!spread&&!finite(q.total)
    const pair=line(m,market,value,learning)
    if(pair[0].push===1)continue
    choices(rows,market,pair.map(({p,raw,push},i)=>({
     key:keys[i],side:i,line:value,p:p/(1-push),raw:raw/(1-push),push,
     pick:spread?labels[i]+' '+signed(i?-value:value):(i?'Under ':'Over ')+value+(modelLine?' · model median':''),
     ...(!modelLine?price(q[keys[i]]):{})
    })))
   }
  }
  if(['soccer','hockey','baseball','tennis'].includes(c.kind)){
   const top=Object.entries(m.scoreProbs).sort((a,b)=>b[1]-a[1]).slice(0,5)
   choices(rows,'Exact score',top.map(([score,p])=>({
    key:'exact-'+score.replace('–','-'),score,pick:score+' '+unit,p,raw:m.rawScoreProbs[score]
   })))
  }
  return rows
 }
 // These are prices, not independent model projections. Preserve the two-sided
 // no-vig probabilities for comparison without using them to train the model.
 function propRows(c,games,props,now){
  const result=new Map()
  const fixtures=games.map(g=>({g,home:code(c,g.a),away:code(c,g.b)}))
  for(const row of props?.rows||[]){
   if(row.book!=='DraftKings'||!row.name||!row.label||!(Date.parse(row.start)>now))continue
   const [away,home]=String(row.match).split(' @ ').map(fold)
   const candidates=fixtures.filter(x=>Math.abs(Date.parse(x.g.start)-Date.parse(row.start))<=3600000&&x.home.has(home)&&x.away.has(away))
   if(candidates.length!==1)continue
   const match=candidates[0],team=fold(row.team?.abbreviation||row.team?.name||row.team)
   const side=team&&match.home.has(team)?match.g.a:team&&match.away.has(team)?match.g.b:null
   if(team&&!side)continue
   const entries=['over','under'].map(s=>row.entries?.find(q=>q.side===s))
   if(row.entries?.length!==2||entries.some(q=>!q||!validPrice(q.price)||!finite(q.line)||!(Date.parse(q.asof)<=now+30000&&Date.parse(q.asof)<Date.parse(match.g.start)))||entries[0].line!==entries[1].line)continue
   const implied=entries.map(q=>q.price>0?100/(q.price+100):-q.price/(100-q.price))
   const sum=implied[0]+implied[1]
   const target=id(match.g)
   if(!result.has(target))result.set(target,new Map())
   for(const [i,q] of entries.entries()){
    const k=['prop',id(side),fold(row.name),fold(row.label),q.side].join('-')
    result.get(target).set(k,{key:k,market:'Player prop',benchmark:true,secondary:implied[i]<=implied[1-i],
     player:row.name,teamId:id(side),stat:row.label,side:i,line:q.line,price:q.price,p:implied[i]/sum,
     pick:row.name+' · '+row.label+' · '+(i?'Under ':'Over ')+q.line})
    const z=row.projection
    if(z&&z.n>=5&&z.teamId===id(side)&&Date.parse(z.at)<Date.parse(match.g.start)&&z.push<1&&z.p>=0&&z.p<=1-z.push){
     const p=z.p/(1-z.push)
     result.get(target).set('model-'+k,{key:'model-'+k,market:'Player projection',player:row.name,teamId:id(side),stat:row.label,
      line:q.line,side:i,price:q.price,p:i?1-p:p,push:z.push,secondary:i!==Number(p<.5),n:z.n,
      pick:row.name+' · '+row.label+' · '+(i?'Under ':'Over ')+q.line})
    }
   }
  }
  return result
 }
 function fieldRows(c,g,pool,learning){
  const field=(g.field||[]).map(x=>pool.get(id(x))).filter(Boolean)
  if(field.length<5||field.length!==g.field.length||new Set(field.map(id)).size!==field.length||field.filter(x=>x.finishes.length).length<5)return []
  const sims=LeagueModel.fieldRace(field,5000,{c,g})
  const rows=[],probs=IRLLearn.vector(learning,'Outright',sims.map(p=>p.win))
  choices(rows,'Outright',sims.map((x,i)=>({key:'winner-'+id(x),entrant:id(x),pick:x.name,p:probs[i],raw:x.win})))
  if(field.length>5){
   // The archive learns observed minus expected across five entrants,
   // including sub-50% contenders. Preserve the total probability mass.
   const ranked=sims.slice().sort((a,b)=>b.top-a.top)
   const mass=ranked.slice(0,5).reduce((s,x)=>s+x.top,0)
   const delta=IRLLearn.change(learning,'Top 5')
   const uniform=5/ranked.length
   const bound=delta>0?5-mass:mass-5*uniform
   const maxMove=Math.max(...ranked.map((x,i)=>Math.abs(x.top-(delta>0?Number(i<5):uniform))))
   const weight=bound>1e-9?Math.min(1,5*Math.abs(delta)/bound,.05/maxMove):0
   const top=ranked.map((x,i)=>{
    const target=delta>0?Number(i<5):uniform
    return {key:'top5-'+id(x),entrant:id(x),pick:x.name+' · Top 5',p:x.top*(1-weight)+weight*target,raw:x.top}
   })
   top.sort((a,b)=>b.p-a.p)
   top.forEach((x,i)=>rows.push({market:'Top 5',...x,secondary:i>=5}))
  }
  return rows
 }
 function forecasts(c,board,props,details={},learning={}){
  const now=Date.now()
  // Feeds sometimes send placeholders such as noon for a date-only listing.
  // Lock it before that calendar day can start, even in UTC+14.
  const eligible=g=>id(g)&&g.state==='pre'&&Date.parse(g.start)>now&&!cancelled(g)&&
   (!g.dateOnly||Date.parse(g.start.slice(0,10)+'T00:00Z')-14*3600000>now)
  if(fieldSport(c)){
   const events=board.events||[]
   const entrants=events.flatMap(x=>x.state==='pre'?x.field||[]:[])
   const pool=new Map(LeagueModel.fieldForm(events.filter(x=>Date.parse(x.start)<now),[...board.players||[],...entrants]).map(x=>[id(x),x]))
   return events.filter(eligible).map(g=>({...identity(c,g),rows:fieldRows(c,g,pool,learning)})).filter(x=>x.rows.length)
  }
  const seen=new Set()
  const games=(board.games||[]).filter(g=>{
   if(!eligible(g)||!id(g.a)||!id(g.b)||id(g.a)===id(g.b)||seen.has(id(g)))return false
   seen.add(id(g))
   return true
  })
  if(!games.length)return []
  const model=LeagueModel.build(c,[...board.history||[],...board.games.filter(x=>x.state==='post')],now)
  const markets=propRows(c,games,props,now)
  return games.flatMap(g=>{
   const d=details?.[id(g)]||{},w=d.weather
   const factors=d.effect||(w?WeatherModel.effect(c.kind,w.roof,WeatherModel.summary(w.rows||[])):undefined)
   const opts={runs:board.runs||10000,factors}
   const newer=calibrate(LeagueModel.forecast(model,g,{...opts,challenger:true}),learning)
   const older=newer?.engine?calibrate(LeagueModel.forecast(model,g,{...opts,legacy:true}),learning):null
   const m=learning.rollback&&older?older:newer
   const rows=m?forecastRows(c,g,m,learning):[]
   if(older)for(const r of rows)if(r.market==='Moneyline'){
    r.control=older.probs[r.side];r.challenger=newer.probs[r.side]
   }
   rows.push(...(markets.get(id(g))?.values()||[]))
   if(!rows.length)return []
   return [{...identity(c,g),rows,...(m?{runs:m.runs}:{}),...(factors?.scale&&factors.scale!==1?{weatherScale:factors.scale}:{})}]
  })
 }
 function results(c,board){
  const list=fieldSport(c)?[...board.events||[]]:[...board.history||[],...board.games||[]]
  const byId=new Map()
  const compact=x=>({id:id(x),name:x.name,score:x.score??null,winner:x.winner??null})
  for(const g of [...list,...board.cancelled||[]]){
   if(!id(g)||!(g.state==='post'||cancelled(g)))continue
   let r={...identity(c,g),state:g.state,status:g.status||'Final'}
   if(cancelled(g)){
    r.void=true
    r.summary=g.status||'Canceled'
   }else if(fieldSport(c)){
    r.field=(g.field||[]).map(x=>({id:id(x),rank:x.rank,status:x.status}))
    const winner=g.field?.find(x=>Number(x.rank)===1)
    r.summary=winner?'Winner · '+winner.name:g.status||'Final'
   }else{
    if(!id(g.a)||!id(g.b))continue
    r.a=compact(g.a);r.b=compact(g.b)
    const label=x=>(x.abbr||x.name)+' '+(x.scoreText||x.score||0)
    const winner=[g.a,g.b].find(x=>x.winner)
    r.summary=finite(g.a.score)&&finite(g.b.score)?label(g.a)+' · '+label(g.b):winner?winner.name+' won':r.status
    if(c.kind==='cricket'&&winner)r.summary=winner.name+' won · '+r.summary
   }
   byId.set(r.id,r)
  }
  return [...byId.values()]
 }
 // Interpret only named box-score columns, respecting football and baseball roles.
 // Missing statistics never count as zero, even for an athlete in the lineup.
 function statValue(c,player,market){
  const stats=(player.stats||[]).map(s=>[fold(s.label),String(s.value??'').trim().replace('−','-')])
  const get=(re,made=false)=>{
   const values=new Set()
   for(const [k,v] of stats){
    if(!re.test(k))continue
    const n=made?/^(\d+)(?:[-/][0-9]+)?$/.exec(v)?.[1]:/^-?\d+$/.test(v)?v:null
    if(n!=null)values.add(+n)
   }
   if(values.size===1)return [...values][0]
   return null
  }
  const sum=(...v)=>v.every(finite)?v.reduce((a,b)=>a+b,0):null
  if(c.kind==='football'){
   const field={
    'passing yards':/^passing(?:yds|yards|passingyards|passyds)$/,
    'receiving yards':/^receiving(?:yds|yards|receivingyards|recyds)$/,
    'rushing yards':/^rushing(?:yds|yards|rushingyards|rushyds)$/,
    'passing touchdowns':/^passing(?:td|tds|touchdowns|passingtds|passingtouchdowns)$/,
    'receptions':/^(?:receiving)?(?:rec|receptions)$/
   }[market]
   return field?get(field):null
  }
  if(c.kind==='basketball'){
   const pts=get(/^(?:players?|starters?|bench|game|statistics)?(?:pts|points)$/)
   const reb=get(/^(?:players?|starters?|bench|game|statistics)?(?:reb|treb|rebounds|totalrebounds)$/)
   const ast=get(/^(?:players?|starters?|bench|game|statistics)?(?:ast|assists)$/)
   return ({points:pts,rebounds:reb,assists:ast,'points rebounds assists':sum(pts,reb,ast),
    'three pointers made':get(/^(?:players?|starters?|bench|game|statistics)?(?:3pt|3pm|3fg|3ptm|3pm3pa|threepointersmade)$/,true)})[market]??null
  }
  if(c.kind==='hockey'){
   const goals=get(/^(?:skaters?|forwards?|defense(?:men)?|players?)?(?:g|goals)$/)
   const assists=get(/^(?:skaters?|forwards?|defense(?:men)?|players?)?(?:a|assists)$/)
   return ({goals,assists,points:get(/^(?:skaters?|forwards?|defense(?:men)?|players?)?(?:pts|points)$/)??sum(goals,assists),
    'shots on goal':get(/^(?:skaters?|forwards?|defense(?:men)?|players?)?(?:s|sog|shots|shotsongoal)$/)})[market]??null
  }
  if(c.kind==='baseball'){
   const hits=get(/^(?:batting|batters?|hitting)?(?:h|hits)$/)
   const hr=get(/^(?:batting|batters?|hitting)?(?:hr|homeruns)$/)
   if(market==='total bases'){
    const tb=get(/^(?:batting|batters?|hitting)?(?:tb|totalbases)$/)
    if(finite(tb))return tb
    if(hits===0||finite(hits)&&hr===hits)return hits*4
    const doubles=get(/^(?:batting|batters?|hitting)?(?:2b|doubles)$/)
    const triples=get(/^(?:batting|batters?|hitting)?(?:3b|triples)$/)
    if([hits,hr,doubles,triples].every(finite)&&hr+doubles+triples<=hits)return hits+doubles+2*triples+3*hr
   }
   return ({hits,'home runs':hr,strikeouts:get(/^(?:pitching|pitchers?)(?:k|so|strikeouts)$/)})[market]??null
  }
  return null
 }
 const pending=(actual='Result pending')=>({status:'pending',actual})
 const decision=(delta,actual)=>({status:delta>0?'hit':delta<0?'miss':'push',actual})
 const voided=actual=>({status:'void',actual})
 function playerResult(c,r,detail,result){
  if(!detail?.game||id(detail.game)!==result.id||detail.game.state!=='post')return pending('Box score pending')
  const match=x=>fold(x.name)===fold(r.player)&&(!r.teamId||String(x.teamId)===r.teamId)
  const found=(detail.players||[]).filter(match)
  if(!found.length&&(detail.inactive||[]).some(match))return voided('Did not play')
  if(found.length!==1)return pending('Player unconfirmed')
  const p=found[0]
  if(!result.sides?.includes(String(p.teamId)))return pending('Team unconfirmed')
  if(p.didNotPlay)return voided('Did not play')
  const value=statValue(c,p,r.stat)
  if(!finite(value))return pending('Stat unavailable')
  return {...decision((value-r.line)*(r.side?-1:1),value+' '+r.stat),observed:value}
 }
 function grade(c,event,result,detail){
  const rows=event.rows||[],all=state=>rows.map(r=>({...r,...state}))
  if(!result||String(event.id)!==String(result.id))return all(pending())
  if(result.void)return all(voided(result.summary||'Void'))
  if(result.state!=='post')return all(pending())
  if(fieldSport(c)){
   const field=new Map((result.field||[]).map(x=>[id(x),x]))
   return rows.map(r=>{
    const x=field.get(r.entrant),n=Number(String(x?.rank||'').replace(/^T/,''))
    if(x&&/withdraw|did not start|^DNS$/i.test(x.status||''))return {...r,...voided(x.status)}
    if(!Number.isInteger(n)||n<1||n>field.size)return {...r,...pending(x?.status||'Rank unavailable')}
    return {...r,...decision(n<=(r.market==='Top 5'?5:1)?1:-1,'P'+n)}
   })
  }
  const [home,away]=event.sides||[]
  const a=[result.a,result.b].find(x=>id(x)===home)
  const b=[result.a,result.b].find(x=>id(x)===away)
  if(!a||!b||home===away)return all(pending('Participants changed'))
  // Regulation-only lines cannot be inferred from a post-extra-time score.
  if(['soccer','rugby'].includes(c.kind)&&/\b(?:aet|et|ot|pens?|penalties|extra time|shootout)\b/i.test(result.status||''))return all(pending('Regulation score unavailable'))
  const scores=finite(a.score)&&finite(b.score)
  const margin=scores?a.score-b.score:null,total=scores?a.score+b.score:null
  const labels=[a.name,b.name,'Draw']
  const winner=a.winner===true&&b.winner!==true?0:b.winner===true&&a.winner!==true?1:null
  const threeWay=rows.some(r=>r.key==='ml-draw')
  const outcome=c.kind==='cricket'?winner:
   scores?(margin>0?0:margin<0?1:2):winner
  function assess(r){
   if(r.market==='Player prop'||r.market==='Player projection')return playerResult(c,r,detail,result)
   if(r.market==='Moneyline'){
    if(outcome==null||a.winner===true&&b.winner===true)return pending('Winner unconfirmed')
    if(c.kind!=='cricket'&&winner!=null&&outcome!==winner&&!(threeWay&&outcome===2))return pending('Conflicting result')
    if(outcome===2&&!threeWay)return ['football','boxing','baseball'].includes(c.kind)?decision(0,'Tie'):pending('Winner unconfirmed')
    return decision(r.side===outcome?1:-1,labels[outcome])
   }
   if(!scores)return pending('Final score missing')
   if(r.market==='Spread')return decision((margin+r.line)*(r.side?-1:1),labels[r.side]+' '+signed(r.side?-margin:margin))
   if(r.market==='Total')return decision((total-r.line)*(r.side?-1:1),total+' total')
   if(r.market==='Exact score'){
    const score=a.score+'–'+b.score
    return decision(r.score===score?1:-1,score)
   }
   const observed=({'score-a':a.score,'score-b':b.score,margin,combined:total,median:total})[r.key]
   if(!finite(observed)||!finite(r.estimate))return pending()
   return {status:'measured',actual:observed+' '+r.unit,observed,error:Number((observed-r.estimate).toFixed(2))}
  }
  return rows.map(r=>({...r,...assess(r)}))
 }
 return {forecasts,results,grade,key,calibrate,line}
})()

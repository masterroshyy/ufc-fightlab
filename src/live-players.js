// Short game lines, grouped by team. Weights only choose which lines to show.
// Keep role prefixes so, for example, home runs allowed never count as hits.
function livePlayers(c,g,d){
 if(!g?.a||!g.b||g.state!=='in'||d?.game?.state!=='in'||String(d.game.id)!==String(g.id))return []
 const teams=[g.a,g.b]
 if([d.game.a,d.game.b].some((x,i)=>!x?.id||String(x.id)!==String(teams[i].id)))return []
 const goals=[
  [/^(g|goals|totalgoals)$/,'goal',100],
  [/^(a|ast|assists|goalassists)$/,'assist',35],
  [/^(sv|saves|totalsaves)$/,'save',c.kind==='hockey'?1:6],
  [c.kind==='hockey'?/^(s|sog|shotsongoal)$/:/^(sog|shotsongoal|shotsontarget)$/,'SOG',2]
 ]
 const columns={
  football:[
   [/^pass(ing)?(yds|yards|passingyards)$/,'pass yds',.4],
   [/^pass(ing)?(tds?|touchdowns|passingtds|passingtouchdowns)$/,'pass TD',65],
   [/^rush(ing)?(yds|yards|rushingyards)$/,'rush yds',1],
   [/^rush(ing)?(tds?|touchdowns|rushingtds|rushingtouchdowns)$/,'rush TD',80],
   [/^rec(eiving)?(yds|yards|receivingyards)$/,'rec yds',1],
   [/^rec(eiving)?(tds?|touchdowns|receivingtds|receivingtouchdowns)$/,'rec TD',80],
   [/^(kickreturns?|puntreturns?|interceptions?|defensive)(tds?|touchdowns)$/,'return TD',90],
   [/^(kicking)?(fg|fgm|fieldgoalsmade)$/,'FG',30],
   [/^(receiving)?(rec|receptions)$/,'REC',3],
   [/^(interceptions?int|defensiveint)$/,'INT',55],
   [/^defensive(sacks?|sk)$/,'sack',20]
  ],
  basketball:[
   [/^(pts|points)$/,'PTS',1],
   [/^(reb|treb|trb|rebounds|totalrebounds)$/,'REB',.55],
   [/^(ast|assists)$/,'AST',.8],
   [/^(blk|blocks)$/,'BLK',.8],
   [/^(stl|steals)$/,'STL',.8]
  ],
  baseball:[
   [/^(batting|batters?|hitting)?(hr|homeruns)$/,'HR',6],
   [/^(batting|batters?|hitting)?(rbi|rbis|runsbattedin)$/,'RBI',4],
   [/^(batting|batters?|hitting)?(r|runs)$/,'R',3],
   [/^(batting|batters?|hitting)?(h|hits)$/,'H',2],
   [/^(pitching|pitchers?)(ip|inningspitched)$/,'IP',.5],
   [/^(pitching|pitchers?)(k|so|strikeouts)$/,'K',1]
  ],
  soccer:goals,lacrosse:goals,hockey:goals,
  cricket:[[/^(runs|batsmanruns)$/,'run',1],[/^wickets$/,'wicket',25],[/^sixes$/,'six',2]],
  rugby:[[/^tries$/,'try',5],[/^conversions$/,'conversion',2],[/^penaltygoals$/,'penalty goal',3],[/^(pts|points)$/,'PTS',1]]
 }[c.kind]
 if(!columns)return []
 const fold=s=>String(s||'').toLowerCase().replace(/[^a-z0-9%]/g,'')
  .replace(/^(players?|starters?|bench|statistics|game|skaters?|forwards?|defensemen|defense|goalkeepers?|goalies?)/,'')
 const lineFor=stats=>{
  const values=new Map()
  for(const s of stats){
   const key=fold(s?.label)
   const col=columns.find(([pattern])=>pattern.test(key))
   if(!col)continue
   const raw=String(s.value??'').trim()
   const metric=col[1]
   const valid=metric==='FG'?/^(\d+)(?:[-/]\d+)?$/:
    metric==='IP'?/^(\d+(?:\.[012])?)$/:
    metric==='sack'?/^(\d+(?:\.5)?)$/:/^(\d+)$/
   const v=valid.exec(raw)?.[1]
   if(!v)continue
   // Omit conflicting aliases rather than adding the same production twice.
   values.set(metric,values.has(metric)&&values.get(metric)!==v?null:v)
  }
  const parts=[]
  let weight=0
  for(const [,metric,factor] of columns){
   const v=values.get(metric)
   if(!(Number(v)>0)||parts.length>=3)continue
   const unit=Number(v)===1||/[A-Z]|yds/.test(metric)?metric:metric==='try'?'tries':metric==='six'?'sixes':metric+'s'
   parts.push(v+' '+unit)
   weight+=Number(v)*factor
  }
  return {line:parts.join(' · '),weight,points:c.kind==='basketball'?Number(values.get('PTS')||0):0}
 }
 return teams.flatMap(team=>{
  const rows=new Map()
  const matches=p=>p?.name&&!p.didNotPlay&&(p.teamId?String(p.teamId)===String(team.id):p.team&&p.team===team.abbr)
  for(const p of d.players||[]){
   if(!matches(p))continue
   const result=lineFor(p.stats||[])
   if(result.line)rows.set(p.id||p.name,{player:p,...result})
  }
  // Some competitions only send category leaders. Accept named game totals
  // without interpreting season averages or a free-form line as a number.
  if(!rows.size){
   const leaders=new Map()
   for(const p of d.leaders||[]){
    if(!matches(p))continue
    const key=p.id||p.name
    if(!leaders.has(key))leaders.set(key,{player:p,stats:[]})
    leaders.get(key).stats.push(p)
   }
   for(const [key,p] of leaders){
    const result=lineFor(p.stats)
    if(result.line)rows.set(key,{player:p.player,...result})
   }
  }
  return [...rows.values()].sort((x,y)=>y.points-x.points||y.weight-x.weight).slice(0,2)
   .map(({player:p,line})=>({name:p.name,team:team.abbr||team.name,line,
    ...(p.id?{id:p.id,teamId:team.id,photo:p.photo||''}:{})}))
 })
}

// Runs inside Sports. Board and game data must agree before any projection
// is displayed. The estimated totals never enter wagers or historical grades.
const liveEstimates=(()=>{
 const cache=new Map()
 const cap=(label,value)=>'<div class="px-caption"><b>'+e(label)+'</b><span>'+e(value)+'</span></div>'
 const key=(g,p)=>[c.id,g.id,g.start,p.teamId,p.id].join('/')
 const sum=a=>a.reduce((s,x)=>s+x,0)
 function parseClock(g,r){
  const x=r.inplay||{},basket=c.kind==='basketball'
  const duration=x.duration||(basket?(c.id==='nba'?720:c.id==='cbb'?1200:600):900)
  const count=x.periods||(c.id==='cbb'?2:4)
  const q=g.period||r.game.period,clock=String(g.clock||r.game.clock||'')
  const match=/^(\d{1,2}):([0-5]\d(?:\.\d+)?)$/.exec(clock)
  const seconds=match?Number(match[1])*60+Number(match[2]):/^\d{1,2}\.\d+$/.test(clock)?+clock:null
  if(!Number.isInteger(q)||q<1||q>12||![2,4].includes(count)||!(duration>=450&&duration<=1200))return null
  const ot=q>count,unit=ot?x.extra|| (basket?300:0):duration
  if(!unit||seconds===null||seconds>unit||ot&&c.id==='cfb')return null
  const regular=duration*count,remaining=ot?seconds:duration*(count-q)+seconds
  return {ot,q,regular,remaining,elapsed:ot?regular+(q-count)*unit-seconds:regular-remaining}
 }
 // Exact probabilities for a compound Poisson model. Each arrival is an
 // assumed scoring event, not a game possession. Avoid rounding scores.
 function distribution(mean,basket){
  const mix=basket?[[1,.24],[2,.51],[3,.25]]:[[3,.38],[6,.04],[7,.55],[8,.03]]
  const rate=mean/sum(mix.map(([k,p])=>k*p)),out=[Math.exp(-rate)]
  for(let t=1;t<=Math.max(80,Math.ceil(mean*2+60));t++){
   out[t]=rate/t*sum(mix.map(([v,p])=>v*p*(out[t-v]||0)))
  }
  return out
 }
 function pace(g,t){
  if(!state?.model?.ratings||!t)return null
  const basket=c.kind==='basketball',scores=sides(g).map(x=>x.score)
  const form=sides(g).map(team=>(state.model.ratings.get(getId(team))?.form||[])
    .filter(f=>Date.parse(f.date)<Date.parse(g.start)&&[f.for,f.against].every(x=>Number.isFinite(x)&&x>=0)).slice(0,12))
  if(form.some(rows=>rows.length<3))return null
  const rate=(rows,k)=>sum(rows.map(f=>f[k]))/rows.length
  const base=form.map((rows,j)=>(rate(rows,'for')+rate(form[1-j],'against'))/2)
  const f=t.elapsed/t.regular,remain=t.remaining/t.regular
  const expected=base.map((b,i)=>Math.max(0,(b*1.5+scores[i])/(1.5+f)*remain))
  const [a,b]=expected.map(v=>distribution(v,basket))
  const tied=sum(a.map((v,i)=>v*(b[i+scores[0]-scores[1]]||0)))
  return {means:expected.map((x,i)=>x+scores[i]),tied:Math.min(1,tied),base}
 }
 const numeric=(p,re)=>{
  const x=p.stats?.find(s=>re.test(String(s.label).trim()))?.value
  return /^-?\d+(?:\.\d+)?$/.test(String(x))?Number(x):null
 }
 function leaders(g,r){
  const basket=c.kind==='basketball'
  const fields=basket?[['points','PTS',/^(?:players? )?PTS$/i],['rebounds','REB',/^(?:players? )?REB$/i],['assists','AST',/^(?:players? )?AST$/i]]:
   [['passing yards','Pass yd',/^pass(?:ing)? (?:yds|yards)$/i],['rushing yards','Rush yd',/^rush(?:ing)? (?:yds|yards)$/i],['receiving yards','Rec yd',/^rec(?:eiving)? (?:yds|yards)$/i]]
  return sides(g).flatMap(team=>{
   const players=(r.players||[]).filter(p=>p.name&&/^\d+$/.test(p.id)&&String(p.teamId)===getId(team)&&!p.didNotPlay)
   const found=new Map()
   for(const [label,short,re] of fields){
    const sorted=players.map(p=>({p,now:numeric(p,re)})).filter(x=>x.now!==null&&x.now>0)
     .sort((a,b)=>b.now-a.now||String(a.p.id).localeCompare(String(b.p.id)))
    for(const {p,now} of sorted.slice(0,basket?2:1)){
     const row=found.get(p.id)||{p,team,stats:[]}
     row.stats.push({now,label,short});found.set(p.id,row)
    }
   }
   return [...found.values()].slice(0,3)
  })
 }
 function prior(g,p,profile){
  if(!profile||getId(profile)!==getId(p)||profile.teamId&&String(profile.teamId)!==String(p.teamId))return []
  const logs=(profile.logs||[]).filter(x=>String(x.id)!==String(g.id)&&Date.parse(x.date)<Date.parse(g.start))
  return SportEngines.player(c,{logs},Date.parse(g.start))
 }
 function rows(g,t,people){
  const basket=c.kind==='basketball',limit=['wcbb','cbb'].includes(c.id)?5:6
  const items=people.flatMap(({p,team,stats})=>{
   const rec=cache.get(key(g,p))
   const blocked=p.ejected||basket&&numeric(p,/^PF$/i)>=limit
   const mins=numeric(p,/^MIN$/i),usual=rec?.rates?.find(x=>x.label==='minutes')?.mean
   const played=t.elapsed/t.regular,remaining=t.remaining/t.regular
   return stats.map(s=>{
    const rate=rec?.rates?.find(v=>v.label===s.label)
    let projected=null
    if(blocked||!t.remaining)projected=s.now
    else if(rate){
     const base=rate.mean
     // Blend expected workload and scoring rate with production so far.
     // Entered minutes cannot exceed the game clock or the time remaining.
     if(basket&&mins>0&&usual>0){
      const rest=Math.min(t.remaining/60,Math.max(0,usual*remaining*.75+(mins/played)*remaining*.25))
      projected=s.now+rest*(base*1.5+s.now)/(usual*1.5+mins)
     }else projected=s.now+remaining*(base*1.5+s.now)/(1.5+played)
    }else if(played>=.25)projected=s.now+t.remaining/t.elapsed*s.now
    const baseline=rate?N(rate.mean,1)+' · '+rate.n+(rec.saved?'*':''):'—'
    const value=projected==null?'—':N(projected,1)+(blocked?' · exit':'')
    return ['<b>'+e(p.name)+'</b><br><small>'+e(team.abbr||team.name)+' · '+s.short+'</small>',s.now,baseline,value]
   })
  })
  const waiting=people.some(({p})=>cache.get(key(g,p))?.pending)
  const help=waiting?'Checking earlier game logs…':'Prior shows a weighted mean and game count from 5–20 earlier appearances. A star marks stored logs. Without a history, estimates use game pace after the first quarter of regulation.'
  return table(['Player','Now','Prior · n','Est.'],items)+'<small>'+help+' The estimate blends prior production with current pace'+(basket?' and minutes':'')+'. Excludes future overtime.</small>'
 }
 function playerBox(g,r,t){
  if(!t||t.elapsed<=0||typeof SportEngines==='undefined'||typeof profileData!=='function')return ''
  const people=leaders(g,r)
  if(!people.length)return ''
  const token=[c.id,g.id,g.start,g.period,g.clock,g.a.score,g.b.score,r.checked].join('/')
  const place='px-player-pace',tasks=[]
  for(const {p} of people){
   const k=key(g,p)
   let rec=cache.get(k)
   if(!rec||rec.retry&&rec.retry<Date.now()){
    rec={pending:true};cache.set(k,rec)
    if(cache.size>150)cache.delete(cache.keys().next().value)
    const league=c.id
    const {id,name,teamId}=p
    rec.task=Promise.resolve().then(()=>league===c?.id?profileData({id,name,teamId}):null).then(x=>{
     if(league!==c?.id||!x){cache.delete(k);return}
     rec.rates=prior(g,p,x)
     rec.saved=x.origin==='saved'||x.stale
     if(!rec.rates.length)rec.retry=Date.now()+300000
    }).catch(()=>{rec.retry=Date.now()+120000}).finally(()=>{rec.pending=false})
   }
   if(rec.pending)tasks.push(rec.task)
  }
  if(tasks.length)Promise.allSettled(tasks).then(()=>{
   const box=el(place)
   if(box?.dataset?.fixture===token&&freshStamp(r.checked)&&getId(me())===getId(g)&&tab==='board')box.innerHTML=rows(g,t,people)
  })
  return '<details><summary>Player projections · '+people.length+' leaders</summary><div id="'+place+'" data-fixture="'+e(token)+'">'+rows(g,t,people)+'</div></details>'
 }
 function view(g,r){
  if(!['football','basketball'].includes(c.kind)||!r?.inplay||g?.state!=='in'||r.game?.state!=='in'||!sameGame(g,r)||
    !freshStamp(r.checked)||r.origin==='saved'||r.stale||g.saved||g.stale||g.verification?.state==='checking'||
    sides(g).some((s,i)=>!Number.isInteger(s.score)||s.score<0||s.score!==sides(r.game)[i].score))return ''
  const t=parseClock(g,r),x=pace(g,t),data=r.inplay,parts=[]
  const period=q=>q>data.periods&&data.periods?'OT'+(q-data.periods):(data.periods===2?'H':'Q')+q
  const at=p=>e(period(p.q)+' · '+p.clock)
  if(x){
   const score=x.means.map((v,i)=>e(sides(g)[i].abbr||sides(g)[i].name)+' '+N(v,1)).join('  /  ')
   parts.push(cap(t.ot?'Projected at end of OT':'Projected regulation score',score))
   if(!t.ot)parts.push(cap('Chance of overtime',pct(x.tied)))
   parts.push('<small>Exploratory pace estimate from up to 12 earlier games per side and the current score. Scoring events are modeled independently. Possession and late-game strategy can shift the outcome.</small>')
  }
  parts.push(playerBox(g,r,t))
  if(data.swings?.length){
   const values=data.swings.map(p=>{
    const diff=p.to-p.from,team=diff>0?g.a:g.b
    return '<p><small>'+at(p)+' · '+e(team.abbr||team.name)+' +'+N(Math.abs(diff)*100,1)+' pp</small><br>'+e(p.text)+'</p>'
   })
   parts.push('<details><summary>Biggest win probability swings</summary><div class="px-over">'+values.join('')+'</div><small>ESPN probabilities matched to play IDs. Each change is measured in percentage points.</small></details>')
  }
  if(data.events?.length){
   const values=data.events.map(p=>'<p><small>'+at(p)+' · '+e(p.kind)+'</small><br>'+e(p.text)+'</p>')
   parts.push('<details><summary>Fouls, penalties and lineup changes · '+values.length+'</summary><div class="px-over">'+values.join('')+'</div><small>Latest reported events, up to 60. A substitution alone does not establish an injury.</small></details>')
  }
  return parts.join('')
 }
 return {view,parseClock,distribution,pace,leaders,prior}
})()
function inplay(g,report){return liveEstimates.view(g,report)}

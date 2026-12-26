const LeagueModel=(()=>{
 const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0
 const num=x=>Number.isFinite(x)
 const logistic=x=>1/(1+Math.exp(-x))
 const logit=p=>Math.log(p/(1-p))
 const scored=g=>g.state==='post'&&num(g.a?.score)&&num(g.b?.score)
 const same=(a,b)=>String(a.id)===String(b.id)
 const individual=kind=>['tennis','boxing','golf','racing'].includes(kind)
 const shape={
  basketball:[110,12,2.4],football:[23,10,1.8],baseball:[4.45,3,.22],hockey:[3.1,1.8,.24],
  soccer:[1.36,1.18,.31],rugby:[24,12,3],lacrosse:[12,4,1.1]
 }
 function defaults(c){
  if(c.id==='wnba')return [82,10,2.2]
  if(['cbb','wcbb'].includes(c.id))return [72,11,3.4]
  if(c.id==='cfb')return [28,14,2.5]
  return shape[c.kind]||[1,1,0]
 }
 function init(c){
  const [pace,sigma,home]=defaults(c)
  return {c,pace,sigma,home,totals:0,appearances:0,ratings:new Map()}
 }
 function stat(s,team){
  const key=String(team.id)
  if(!s.ratings.has(key))s.ratings.set(key,{team,n:0,w:0,d:0,rating:1500,form:[]})
  return s.ratings.get(key)
 }
 // Shared replay, training and forward grading exclusions.
 const voidResult=g=>!!g.cancelled||!!g.void||/cancel|abandon|retir|walk.?over|no contest|void|no result|\bw\/o\b/i.test([g.status,g.state].join(' '))
 const regulationMissing=(g,c)=>['soccer','rugby'].includes(c.kind)&&/\b(?:aet|e[.]?t|ot|pens?|penalties|extra[ -]time|shoot[ -]?out)\b/i.test(g.status||'')
 // In two-leg soccer ties the winner flag can indicate who advanced.
 // Only the score of this match settles a three-way regulation forecast.
 const declaredWinner=(a,b,c)=>c.kind==='soccer'||a.winner===true&&b.winner===true?null:
  a.winner===true?0:b.winner===true?1:null
 function final(g,c){
  if(g.state!=='post'||!g.a?.id||!g.b?.id||same(g.a,g.b)||!Date.parse(g.start))return null
  if(voidResult(g)||regulationMissing(g,c)||g.a.winner===true&&g.b.winner===true)return null
  const winner=declaredWinner(g.a,g.b,c),declared=winner==null?null:1-winner
  if(c.kind==='cricket')return declared
  if(scored(g)&&declared!=null&&g.a.score!==g.b.score&&declared!==+(g.a.score>g.b.score))return null
  if(!scored(g)&&['tennis','boxing'].includes(c.kind))return declared
  if(!scored(g))return null
  if(g.a.score===g.b.score)return ['soccer','football','rugby'].includes(c.kind)?.5:null
  return +(g.a.score>g.b.score)
 }
 function update(s,g,outcome){
  const a=stat(s,g.a),b=stat(s,g.b)
  const home=g.neutral?0:s.home
  const preRatings=[a.rating,b.rating]
  const expect=logistic((a.rating-b.rating)/174+home/s.sigma)
  const delta=(s.c.kind==='football'?29:21)*(outcome-expect)
  for(const [team,opp,record,win,change] of [[g.a,g.b,a,outcome,delta],[g.b,g.a,b,1-outcome,-delta]]){
   record.rating+=change;record.n++;record.w+=+(win===1);record.d+=+(win===.5)
   record.team=team
   record.form.unshift({date:g.start,opp,oppRating:preRatings[record===a?1:0],status:g.status,surface:g.surface,tournament:g.name,sets:team.sets,opponentSets:opp.sets,for:team.score,against:opp.score,win,scoreText:team.scoreText})
   record.form.length=Math.min(record.form.length,24)
   if(num(team.score)){s.totals+=team.score;s.appearances++}
  }
 }
 function build(c,games,cutoff=Date.now(),audit=false){
  const task=replay(c,games,cutoff,audit)
  let result=task.next()
  while(!result.done)result=task.next()
  return result.value
 }
 // Replay yields between games so rendering and taps can run on long schedules.
 function* replay(c,games,cutoff=Date.now(),audit=true){
  const s=init(c),tests=[]
  const history=[...new Map(games.filter(g=>Date.parse(g.start)<cutoff&&final(g,c)!=null).map(g=>[String(g.id),g])).values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
  for(let i=0;i<history.length;){
   let j=i+1
   while(j<history.length&&history[j].start.slice(0,10)===history[i].start.slice(0,10))j++
   if(audit)for(let k=i;k<j;k++){
    if(audit==='compare')yield k/history.length
    const g=history[k]
    if(stat(s,g.a).n<3||stat(s,g.b).n<3)continue
    const m=forecast(s,g,{audit:true,runs:600})
    if(!m)continue
    const outcome=final(g,c)
    const result=outcome===1?0:outcome===0?1:2
    if(!m.draws&&result===2)continue
    const p=m.probs
    const pick=p.indexOf(Math.max(...p))
    const row={g,result,p,pick,correct:pick===result,brier:p.reduce((v,q,ix)=>v+(q-Number(ix===result))**2,0)/2}
    if(audit==='compare'){
     const old=forecast(s,g,{audit:true,runs:600,legacy:true})
     row.previous=old.probs.indexOf(Math.max(...old.probs))
     row.previousBrier=old.probs.reduce((v,q,ix)=>v+(q-Number(ix===result))**2,0)/2
     if(c.kind==='football'){
      row.margins=m.keyMargins;row.oldMargins=old.keyMargins
      row.actualMargin=Math.abs(g.a.score-g.b.score)
     }
    }
    tests.push(row)
   }
   for(;i<j;i++)update(s,history[i],final(history[i],c))
  }
  s.tests=tests;s.history=history
  return s
 }
 function random(seed){
  let v=2166136261
  for(const ch of seed)v=Math.imul(v^ch.charCodeAt(0),16777619)
  return ()=>{v=(Math.imul(1664525,v)+1013904223)>>>0;return (v+.5)/4294967296}
 }
 function sample(s,team,{window=12,audit=false}={}){
  const t=stat(s,team),f=t.form.slice(0,window)
  const league=(s.totals+s.pace*60)/(60+s.appearances)
  const weight=f.map((_,i)=>Math.pow(.94,i))
  const n=weight.reduce((a,b)=>a+b,0)
  const value=k=>(f.reduce((a,r,i)=>a+weight[i]*(num(r[k])?r[k]:league),0)+league*6)/(6+n)
  const recent=avg(f.map(r=>r.win))
  const record=!audit&&String(team.record||'').match(/^(\d+)[-–](\d+)(?:[-–](\d+))?/)
  const total=record?+record[1]+ +record[2]+Number(record[3]||0):0
  const season=total?(+record[1]+Number(record[s.c.kind==='soccer'?2:3]||0)*.5+5)/(total+10):.5
  return {n:t.n,form:f,league,attack:value('for'),defense:value('against'),rating:t.rating,recent,season,total}
 }
 function forecast(s,g,options={}){
  const {kind}=s.c,solo=individual(kind),a=sample(s,g.a,options),b=sample(s,g.b,options)
  const rank=team=>options.audit?0:parseFloat(String(team.rank||'').replace('#',''))||0
  const ra=rank(g.a),rb=rank(g.b)
  const ranked=ra>0&&rb>0&&(solo||['cfb','cbb','wcbb','collegebase','lacrosse'].includes(s.c.id))
  if(!(a.n&&b.n)&&!ranked&&!(a.total&&b.total))return null
  const draws=kind==='soccer'||kind==='rugby'
  const runs=Number.isInteger(options.runs)?clamp(options.runs,1,50000):10000
  const stream=random([s.c.id,g.id,g.a.id,g.b.id,options.seed||1].join('|'))
  // Start each paired trial at the same random draw even when a tie or a
  // Poisson count changes how many draws the previous trial consumed.
  let draw=0
  const paired=!options.audit&&['football','baseball','soccer','rugby','lacrosse','tennis'].includes(kind)
  const rng=paired?()=>{draw=(Math.imul(1664525,draw)+1013904223)>>>0;return (draw+.5)/4294967296}:stream
  const normal=()=>Math.sqrt(-2*Math.log(rng()))*Math.cos(2*Math.PI*rng())
  const poisson=lambda=>{if(!(lambda>0))return 0;let p=1,k=0;const min=Math.exp(-lambda);while(p>min&&k<60){k++;p*=rng()}return k-1}
  const home=(g.neutral||solo?0:s.home)*(options.away?-1:1)
  const recent=(a.recent-.5)*Math.min(1,a.form.length/8)-(b.recent-.5)*Math.min(1,b.form.length/8)
  const ranks=ranked?clamp(Math.log(rb/ra),-3,3):0
  const strength=(a.rating-b.rating)/195+.5*recent+(solo?.47:.18)*ranks+(a.total&&b.total?.38*(logit(a.season)-logit(b.season)):0)
  const factors=options.audit?null:options.factors
  const scale=factors?.scale??1
  const bias=Number(options.adjust||0)+(factors?.shift||0)
  const single=solo||kind==='cricket'
  const mean=(a.attack+b.defense+b.attack+a.defense)/4
  const delta=clamp((a.attack+b.defense-b.attack-a.defense)*.32+strength*s.sigma*.56+home+bias,-2.65*s.sigma,2.65*s.sigma)
  const mu=[Math.max(.16,mean+delta/2)*scale,Math.max(.16,mean-delta/2)*scale]
  const p=logistic(clamp(strength+bias,-3,3))
  const wins=[0,0,0],margins=[],totals=[],diff={},scores=[0,0],dist={}
  const need=options.bestOf===5?3:2
  const keyMargins=[0,0]
  const rollback=s.learning?.rollback&&!options.audit&&!options.challenger&&!Object.keys(options.scenario||{}).length&&!options.loss?.some(Boolean)
  const engine=!rollback&&!options.legacy&&typeof SportEngines!=='undefined'&&SportEngines.prepare({s,g,options,a,b,mu,strength,bias,rng,normal,poisson,runs})
  for(let i=0;i<runs;i++){
   if(paired){draw=(stream()*4294967296)>>>0;draw=Math.imul(draw^(draw>>>16),0x7feb352d);draw=Math.imul(draw^(draw>>>15),0x846ca68b);draw^=draw>>>16}
   let x=0,y=0
   if(engine){[x,y]=engine.draw()}else if(kind==='tennis'){
    while(x<need&&y<need){if(rng()<logistic(logit(p)*.66))x++;else y++}
   }else if(single){x=+(rng()<p);y=1-x}
   else if(['baseball','hockey','soccer'].includes(kind)){
    const lambda=v=>kind==='baseball'?Math.max(.12,v*(1+.41*normal())):v
    x=poisson(lambda(mu[0]));y=poisson(lambda(mu[1]))
   }else{
    const tempo=normal()*.32
    const score=v=>Math.max(0,Math.round(v+s.sigma*(.95*normal()+tempo)))
    x=score(mu[0]);y=score(mu[1])
   }
   if(x===y&&!draws){if(rng()<p)x++;else y++}
   wins[x===y?2:x>y?0:1]++
   if(options.audit){
    if(kind==='football'){
     const d=Math.abs(x-y)
     keyMargins[0]+=+(d===3)
     keyMargins[1]+=+(d===7)
    }
    continue
   }
   scores[0]+=x;scores[1]+=y
   margins.push(x-y);totals.push(x+y)
   const bin=single?x-y:Math.round((x-y)/Math.max(1,Math.round(s.sigma/3)))
   diff[bin]=(diff[bin]||0)+1
   const score=x+'–'+y
   dist[score]=(dist[score]||0)+1
  }
  const m={a,b,runs,home,mu,draws,kind,single,probs:wins.map(w=>w/runs),diff,dist,bin:single?1:Math.max(1,Math.round(s.sigma/3)),scores:scores.map(x=>x/runs),margins,totals,ranked,adjust:bias}
  if(options.audit&&kind==='football')m.keyMargins=keyMargins.map(v=>v/runs)
  if(engine&&!options.audit)m.engine=engine.finish()
  if(rollback)m.rollback=true
  return !options.audit&&s.learning&&typeof IRLSports!=='undefined'?IRLSports.calibrate(m,s.learning):m
 }
 function fieldForm(events,athletes){
  const list=new Map(athletes.map(x=>[String(x.id),{...x,finishes:[]}]))
  for(const ev of events.filter(e=>e.state==='post'&&!voidResult(e)).sort((a,b)=>Date.parse(b.start)-Date.parse(a.start))){
   const field=ev.field||[]
   // Match competitors on the same lap. Median differences reduce the impact
   // of irregular stops, missing laps, stale timing and neutralized laps.
   const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
   const timing=new Map()
   for(const t of field)for(const [i,v] of t.telemetry?.times||[]){
    if(!timing.has(i))timing.set(i,[])
    timing.get(i).push(v)
   }
   const benchmark=new Map([...timing].filter(([,a])=>a.length>=5).map(([k,a])=>[k,median(a)]))
   const roundMeans=Array.from({length:4},(_,i)=>{
    const full=field.flatMap(x=>x.rounds?.[i]>=48&&x.rounds[i]<=110?[x.rounds[i]]:[])
    return full.length>=5?avg(full):null
   })
   for(const x of field){
    const k=String(x.id)
    if(!list.has(k))list.set(k,{...x,rank:null,finishes:[]})
    const r=parseInt(String(x.rank).replace(/^T/,''))
    if(r>0&&r<=field.length&&field.length>1){
     const relative=(x.rounds||[]).flatMap((v,i)=>roundMeans[i]!=null&&v>=48&&v<=110?[roundMeans[i]-v]:[])
     const laps=(x.telemetry?.times||[]).flatMap(([i,v])=>benchmark.has(i)?[100*(1-v/benchmark.get(i))]:[])
     const lapPace=laps.length>=5?median(laps):null
     list.get(k).finishes.push({event:ev.name,date:ev.start,r,n:field.length,score:x.score,venue:ev.venue,relative,qualifying:x.qualifying,lapPace})
    }
   }
  }
  return [...list.values()].map(x=>{
   const f=x.finishes.slice(0,12)
   const strength=f.reduce((s,v)=>s+(v.n-v.r)/(v.n-1),0)
   return {...x,formScore:(strength+1.5)/(f.length+3)}
  })
 }
 function* fieldTrials(field,runs=5000,settings={}){
  if(!field.length)return []
  const rng=random(field.map(x=>x.id).join(':')+(settings.seed?':'+settings.seed:''))
  if(settings.c&&typeof SportEngines!=='undefined'&&!settings.legacy){
   return yield* SportEngines.fieldModel(settings.c,field,settings).trials(runs,rng)
  }
  const scored=field.map((v,i)=>({i,strength:Math.exp(4.5*(v.formScore-.5)),first:0,top:0}))
  for(let k=0;k<runs;k++){
   for(const x of scored)x.time=-Math.log(rng())/x.strength
   scored.sort((x,y)=>x.time-y.time)
   scored[0].first++
   for(let j=0;j<Math.min(scored.length,5);j++)scored[j].top++
  }
  return scored.map(x=>({...field[x.i],win:x.first/runs,top:x.top/runs})).sort((a,b)=>b.win-a.win)
 }
 function fieldRace(field,runs=5000,settings={}){
  const trials=fieldTrials(field,runs,settings)
  for(;;){
   const step=trials.next()
   if(step.done)return step.value
  }
 }
 // Reconstruct completed fields from participant identities. Sort by ID
 // before seeding so a results feed ordered by finish cannot affect either
 // simulation. Qualifying, telemetry and scores from the test event are never
 // provided to the models. Both receive only prior completed events.
 function* fieldReplay(c,events,runs=1200,cutoff=Date.now()){
  const complete=[...new Map(events.filter(e=>e.id&&e.state==='post'&&!voidResult(e)&&
   Date.parse(e.end||e.start)<cutoff&&e.field?.length>5).map(e=>[String(e.id),e])).values()]
   .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
  const tests=[]
  for(const [i,target] of complete.entries()){
   const previous=complete.slice(0,i).filter(e=>Date.parse(e.end||e.start)<Date.parse(target.start)&&
    String(e.end||e.start).slice(0,10)!==target.start.slice(0,10))
   if(!previous.length||target.field.some(t=>!t.id))continue
   const entries=target.field.map(x=>({id:String(x.id),name:x.name})).sort((a,b)=>a.id.localeCompare(b.id))
   const finish=new Map(target.field.map(x=>[String(x.id),Number(String(x.rank||'').replace(/^T/,''))]))
   const winners=[...finish].filter(([,n])=>n===1)
   if(finish.size!==entries.length||winners.length!==1)continue
   const pool=new Map(fieldForm(previous,entries).map(x=>[String(x.id),x]))
   const field=entries.map(x=>pool.get(x.id))
   const known=field.filter(x=>x.finishes.length).length
   if(known<5)continue
   const g={start:target.start,venue:target.venue,field:entries}
   const settings={c,g,seed:'walk-forward-'+target.id}
   const current=yield* fieldTrials(field,runs,settings)
   const old=yield* fieldTrials(field,runs,{...settings,legacy:true})
   const winner=winners[0][0]
   const top=new Set([...finish].filter(([,r])=>r>=1&&r<=5).map(([id])=>id))
   function score(predictions){
    const best=predictions[0]
    return {
     leader:best.name,p:best.win,hit:Number(best.id===winner),
     brier:predictions.reduce((s,p)=>s+(p.win-Number(p.id===winner))**2,0)/2,
     top:top.size===5?avg(predictions.map(p=>(p.top-Number(top.has(p.id)))**2)):null
    }
   }
   tests.push({id:target.id,title:target.name,start:target.start,n:field.length,known,
    winner:pool.get(winner).name,current:score(current),old:score(old)})
   yield i/complete.length
  }
  return {tests,runs,available:complete.length}
 }
 function headToHead(pair,settings){
  if(settings.c&&typeof SportEngines!=='undefined'){
   const manual={...settings.manual}
   const mod={...manual[pair[0].id]}
   const shift=Number.isFinite(settings.adjust)?settings.adjust:0
   for(const [key,v] of Object.entries(settings.c.kind==='golf'?{form:shift}:{pace:shift*5})){
    mod[key]=clamp((mod[key]||0)+v,key==='form'?-5:-10,key==='form'?5:10)
   }
   manual[pair[0].id]=mod
   const forecast=fieldRace(pair,settings.runs,{...settings,manual})
   const prob=forecast.find(p=>p.id===pair[0].id).win
   return {pair,runs:settings.runs,probs:[prob,1-prob,0]}
  }
  const strengths=pair.map(p=>{
   const finishes=p.finishes.slice(0,settings.window)
   return 4.5*(finishes.reduce((sum,r)=>sum+(r.n-r.r)/(r.n-1),0)+1.5)/(finishes.length+3)
  })
  const rng=random(pair.map(p=>p.id).join(':')+':'+settings.seed)
  const chance=logistic(strengths[0]-strengths[1]+settings.adjust)
  let first=0
  for(let i=0;i<settings.runs;i++)first+=Number(rng()<chance)
  return {pair,runs:settings.runs,probs:[first/settings.runs,1-first/settings.runs,0]}
 }
 return {build,replay,forecast,fieldReplay,fieldForm,fieldRace,fieldTrials,sample,stat,avg,final,individual,headToHead,voidResult,regulationMissing,declaredWinner}
})()

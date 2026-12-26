// A challenger for winner forecasts, isolated from the money and official results pipelines.
// Training, walk-forward evaluation, and the rendered comparisons use these same functions.
const Intelligence=(()=>{
 const names=['Bayesian skills','Gradient boosting','Elo','Style matchup','Round survival','Fatigue','Market']
 const descriptions=['Gaussian prior on 24 matchup coefficients. The probability integrates approximate coefficient uncertainty.','Shallow decision trees trained on the same 24 comparisons and evaluated from both corners.','UFC results, with a starting rating of 1,500 and a 36-point update factor.','A separate regression matches striking, grappling and finish threats against opponent defenses.','The frozen round model integrates each fighter’s finish chances and the decision path.','A separate regression emphasizes opening pace, durability, time in later rounds and changes in output.','Both opening prices, or a fresh two-sided DraftKings quote for an upcoming fight, with the margin removed.']
 const diff=(x,y)=>x.map((v,i)=>v-y[i])
 const add=arr=>arr.reduce((s,x)=>s+x,0)
 const avg=arr=>arr.length?add(arr)/arr.length:null
 const clip=(x,lim=3)=>Math.max(-lim,Math.min(lim,x))
 const round=x=>Math.round(1e9*x)/1e9
 function inputs(a,b,t,n,profiles){
  const x=Model.features(a,b,t)
  function style(z,q){
   const s=z.s,o=q.s,stats=s.x,opp=o.y
   const pressure=(stats[2]+80)/(s.min+15)/8
   const openings=(opp[1]+45)/(o.min+15)/3
   const target=(opp[5]+3)/(opp[6]+9)
   return [pressure*openings, (stats[5]+2)*15/(s.min+20)*target,(stats[6]+5)*5/(s.min+30)*target,
    (stats[7]+2)*10/(s.min+30)*(1+o.loss[1])/(o.l+4),
    (stats[0]+1)*10/(s.min+30)*(opp[0]+1)*10/(o.min+30),
    (stats[9]+180)/(s.ct+900)*(opp[9]+180)/(o.ct+900)*5,
    (stats[16]+25)/(s.min+20)*(opp[16]+25)/(o.min+20)/4,
    (stats[18]+stats[20]+10)/(s.min+20)*(opp[18]+opp[20]+10)/(o.min+20),
    (s.w-s.l)/(s.w+s.l+8)]
  }
  const matched=[...diff(style(a,b),style(b,a)),...([4,5,6,7,8,9,10,11,13,20,23].map(i=>x[i]))].map(v=>clip(v))
  const [left,right]=profiles.map(p=>[p.pace,...p.durability,...p.late,...p.deep,...p.distance])
  const fatigue=[x[0],x[15],x[17],x[18],...diff(left,right),...diff(left,right).map(v=>n===5?v:0)].map(v=>clip(v))
  return {x,matched,fatigue,elo:a.elo-b.elo}
 }
 function tree(nodes,x){
  let i=0
  while(nodes[i].length>1){
   const [j,k,left,right]=nodes[i]
   i=Math.fround(x[j])<=k?left:right
  }
  return nodes[i][0]
 }
 function components(v,survival,fit){
  const {dot,sig}=Model,{x,matched,fatigue}=v
  const variance=dot(x,fit.cov.map(row=>dot(row,x)))
  const bayes=sig(dot(x,fit.bayes)/Math.sqrt(1+Math.PI*Math.max(0,variance)/8))
  const gb=h=>sig(add(fit.trees.map(nodes=>tree(nodes,h))))
  return [bayes,(gb(x)+1-gb(x.map(v=>-v)))/2,1/(1+10**(-v.elo/400)),sig(dot(matched,fit.style)),survival,sig(dot(fatigue,fit.fatigue))]
 }
 function appendMarket(arr,m){return m==null?arr:[...arr,m]}
 const noMargin=(x,y)=>{
  if(![x,y].every(t=>Number.isInteger(t)&&Math.abs(t)>=100&&Math.abs(t)<=1e6))return null
  const implied=t=>t>0?100/(100+t):-t/(100-t)
  return implied(x)/(implied(x)+implied(y))
 }
 // Constrain the blend to non-negative weights with a ridge penalty toward equal shares.
 function optimize(rows){
  const k=rows[0].p.length,initial=1/k,lambda=.01
  let w=Array(k).fill(initial)
  const cov=w.map((_,i)=>w.map((_,j)=>avg(rows.map(r=>r.p[i]*r.p[j]))))
  const rhs=w.map((_,i)=>avg(rows.map(r=>r.y*r.p[i])))
  for(let t=0;t<3200;t++){
   const v=w.map((a,i)=>a-(Model.dot(cov[i],w)-rhs[i]+lambda*(a-initial))/k)
   const sorted=v.slice().sort((a,b)=>b-a)
   let s=0,theta=0
   sorted.forEach((v,i)=>{s+=v;if(v>(s-1)/(i+1))theta=(s-1)/(i+1)})
   w=v.map(x=>Math.max(0,x-theta))
  }
  return w.map(round)
 }
 function earlier(z,asOf,exclusive=false){
  const bouts=z.bouts.filter(b=>exclusive?b.date<asOf:b.date<=asOf)
  if(!bouts.length)return null
  const end=bouts.at(-1),div=bouts.slice().reverse().find(b=>FightWeight.limit(b.f.div))?.f.div||end.f.div
  // Exclude current record, ranking, division, external timelines and reported weight.
  return Model.profile({i:z.i,id:z.id,name:z.name,alias:z.alias,dob:z.dob,ht:z.ht,reach:z.reach,stance:z.stance,
   bouts,div,last:end.date,elo:end.newElo,asOf})
 }
 function rawAt(pair,profiles,t,n,div){
  const base=Model.forecast(...pair,n,div,t,weights)
  base.weight=FightWeight.context(pair.map(z=>FightWeight.history(z,null,scaleLedger)),FightWeight.limit(div))
  return Endurance.predict(profiles,base,n,roundFit).p
 }
 function sample(pair,t,f,ps,quoted,fit){
  const profiles=pair.map(z=>Endurance.profile(z,roundDB))
  const inputsForFight=inputs(...pair,t,f.n,profiles)
  const survival=ps??rawAt(pair,profiles,t,f.n,f.div)
  const v=components(inputsForFight,survival,fit)
  const market=quoted?noMargin(quoted[2],quoted[3]):null
  const row={id:f.id,f,t,div:f.div,n:f.n,y:+(f.w===1),market,dk:!!quoted?.[4],v,
   ages:pair.map(z=>Model.age(z,t)),exp:Math.min(...pair.map(z=>z.s.n)),
   likeness:pair.map(signature),styles:pair.map(z=>z.style)}
  if(fit.open)Object.assign(row,{raw:Model.dot(v,fit.offline),blend:market==null?null:Model.dot([...v,market],fit.open)})
  return row
 }
 function signature(z){
  const {x,y,min,ct,loss,w,l,win}=z.s
  return [(x[2]+80)/(min+10)/3,(x[1]-y[1])/(min+25)/1.4,
   (x[6]+6)*15/(min+30)/3,(x[9]+180)/(ct+900)*5,(x[7]+2)*15/(min+40),
   (win[0]+win[1]+2)/(w+l+5)*4,(z.elo-1500)/140,(x[0]-y[0])*15/(min+35)*2,
   (loss[0]+loss[1]+1)/(w+l+5)*4]
 }
 function freshPrice(f,now,board,pair){
  if(!f.id||!f.event||!f.aid||!f.bid||String(f.aid)===String(f.bid)||pair.some((z,i)=>String(z.espn)!==String(i?f.bid:f.aid)))return null
  if(f.source!=='https://www.espn.com/mma/fightcenter/_/id/'+f.event+'/league/ufc'&&
     f.source!=='https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/'+f.event+'/competitions/'+f.id+'/odds')return null
  if(f.state&&f.state!=='pre'||f.isSuspended)return null
  const dt=now-Date.parse(f.asof)
  if(f.pair||f.book!=='DraftKings'||(!Array.isArray(f.odds)||f.odds.length!==2)||!(dt>=0&&dt<180000)||!(Date.parse(f.date)>now)||
   board?.origin==='saved'||board?.stale||f.closed||f.suspended||f.manual||f.saved||f.cancelled||f.active===false||f.available===false)return null
  const implied=o=>o>0?100/(100+o):-o/(100-o)
  const total=add(f.odds.map(implied))
  return total>=.99999&&total<=1.5?noMargin(...f.odds):null
 }
 function shadow(f,pair,raw,roundsDB,board,fit,now){
  if(!roundsDB||!raw||!pair.every((z,i)=>z?.s?.n>=3&&String(z.espn)===String(i?f.bid:f.aid))||![3,5].includes(f.rounds))return null
  const profiles=pair.map(z=>Endurance.profile(z,roundsDB))
  const v=components(inputs(...pair,f.date,f.rounds,profiles),raw.p,fit)
  const m=freshPrice(f,now,board,pair),full=appendMarket(v,m)
  if(!full.every(p=>Number.isFinite(p)&&p>=0&&p<=1))return null
  return {...Object.fromEntries(full.map((p,i)=>[names[i],p])),
   'Fight-only blend':Model.dot(v,fit.offline),...(m==null?{}:{'Blend with market':Model.dot(full,fit.open)})}
 }
 // TRAINING BOUNDARY

 // Test and future rows always use the outcome-free snapshot from the prior day.
 let cache, peers=new Map(), reports=new WeakMap()
 function history(){
  if(!roundDB||!roster||!historyDB)return []
  if(cache?.db===historyDB&&cache.rounds===roundDB&&cache.roster===roster)return cache.rows
  const quotes=new Map(weights.cases.map(r=>[r[0],r]))
  const stored=new Map(replayData.rows.map(r=>[r.id,r.p]))
  const rows=[],styleNames=['Unclassified','Striker','Balanced','Grappler']
  for(const f of historyDB.fights){
   const e=historyDB.events[f.e],t=e.date
   if(t<'2025-01-01'||!f.w||Model.classify(f.method)<0||![3,5].includes(f.n)||/road to ufc/i.test(e.name))continue
   if(t<=replayData.through&&!stored.has(f.id))continue
   const frozen=intelligenceDB.frozen?.[f.id],quoted=quotes.get(f.id)
   if(frozen&&stored.has(f.id)){
    const [idA,idB,exp,ageA,ageB,stA,stB,...mini]=frozen
    if(idA!==roster[f.a]?.id||idB!==roster[f.b]?.id)continue
    const v=mini.map(p=>p/1e9)
    v.splice(4,0,stored.get(f.id))
    const market=quoted?noMargin(quoted[2],quoted[3]):null
    rows.push({id:f.id,f,t,div:f.div,n:f.n,y:+(f.w===1),market,dk:!!quoted?.[4],v,
     ages:[ageA,ageB].map(n=>n===-1?null:n),exp,styles:[styleNames[stA],styleNames[stB]],
     raw:Model.dot(v,intelligenceDB.offline),blend:market==null?null:Model.dot([...v,market],intelligenceDB.open)})
    continue
   }
   const pair=[f.a,f.b].map(j=>earlier(roster[j],t,true))
   if(pair.some(z=>!z||z.s.n<3))continue
   rows.push(sample(pair,t,f,stored.get(f.id),quoted,intelligenceDB))
  }
  rows.sort((a,b)=>a.t.localeCompare(b.t))
  cache={db:historyDB,roster,rounds:roundDB,rows}
  return rows
 }
 const brier=(rows,predict)=>avg(rows.map(r=>(predict(r)-r.y)**2))
 const score=(rows,predict)=>{
  const calls=rows.map(r=>({p:predict(r),y:r.y}))
  const decisions=calls.filter(c=>c.p!==.5)
  return {n:calls.length,acc:avg(decisions.map(c=>+(c.p>.5)===c.y?1:0)),
   brier:brier(calls,x=>x.p),log:avg(calls.map(c=>-Math.log(Math.max(1e-9,c.y?c.p:1-c.p)))),
   gap:avg(calls.map(c=>Math.max(c.p,1-c.p)-(c.p===.5?.5:+(+(c.p>.5)===c.y))))}
 }
 function paired(rows,predict,control){
  if(!rows.length)return {n:0,err:null,d:null}
  const diff=rows.map(r=>(predict(r)-r.y)**2-(control(r)-r.y)**2)
  const d=avg(diff),dates=new Map()
  rows.forEach((r,i)=>dates.set(r.t,(dates.get(r.t)||0)+diff[i]-d))
  const k=dates.size
  const err=k<20?null:1.96*Math.sqrt(add(Array.from(dates.values(),x=>x*x))*k/(k-1))/rows.length
  return {d,err,k,n:rows.length}
 }
 function cohort(r,group){
  const m=r.market==null?null:Math.max(r.market,1-r.market),age=r.ages.every(Number.isFinite)?Math.max(...r.ages):null
  switch(group){
   case 'age':return age==null?'Unknown':age<30?'Under 30':age<35?'30–34':'35+'
   case 'experience':return r.exp<6?'3–5 fights':r.exp<11?'6–10 fights':'11+ fights'
   case 'odds':return m==null?'No quote':m<.6?'50–59%':m<.7?'60–69%':m<.8?'70–79%':'80%+'
   case 'length':return r.n+' rounds'
   case 'year':return r.t.slice(0,4)
   case 'style':return r.styles.slice().sort().join(' / ')
   case 'spread':{
    const s=Math.max(...r.v)-Math.min(...r.v)
    return s<.10?'Under 10 pp':s<.20?'10–19 pp':'20+ pp'
   }
   default:return r.div
  }
 }
 function watch(rows){
  const a=rows.slice(-100,-50),b=rows.slice(-50)
  const metric=rs=>rs.length<50?null:paired(rs,r=>r.raw,r=>r.v[4]).d
  const deltas=[metric(a),metric(b)]
  return {deltas,flag:deltas.every(d=>d!=null&&d>.005)}
 }
 function report(f){
  if(!roundDB||!f||!roster||!intelligenceDB.open)return null
  const pair=sides(f)
  if(!pair.every(z=>z?.s?.n>0)||pair[0]===pair[1])return null
  if(!f.pair&&pair.some((z,i)=>String(z.espn)!==String(i?f.bid:f.aid)))return null
  const q=freshPrice(f,Date.now(),board,pair)
  const key=[f.date,f.division,f.rounds,f.a,f.b,q].join('|'),old=reports.get(f)
  if(old?.key===key&&old.roster===roster&&old.rounds===roundDB&&!f.pair)return old.value
  const fit=intelligenceDB,n=rounds(f),t=f.date||new Date().toISOString(),m=theoretical(f,n)
  const profiles=pair.map(z=>Endurance.profile(z,roundDB))
  const v=components(inputs(...pair,t,n,profiles),m.p,fit)
  const raw=Model.dot(v,fit.offline),w=q==null?fit.offline:fit.open
  const all=appendMarket(v,q),p=Model.dot(all,w)
  const spread=Math.max(...all)-Math.min(...all)
  const rows=all.map((value,i)=>({name:names[i],p:value,weight:w[i]}))
  const exp=Math.min(...pair.map(z=>z.s.n)),thin=exp<3
  const reasons=[]
  if(thin)reasons.push('At least one fighter has fewer than three measured UFC bouts. These probabilities are exploratory and excluded from forward scoring.')
  else if(exp<6)reasons.push('The less experienced fighter has '+exp+' measured UFC bouts.')
  if(pair.some(z=>!z.reach||!z.dob))reasons.push('Age or reach data is incomplete.')
  if(n===5&&profiles.some(x=>x.observed.deepFights<2))reasons.push('At least one fighter has fewer than two bouts reaching R4.')
  if(spread>=.15)reasons.push('The estimates differ by '+N(100*spread,1)+' points.')
  if(m.weight.open||m.weight.wide)reasons.push('Large weight changes have little comparable UFC evidence.')
  const archived=history(),guard=watch(archived)
  if(guard.flag)reasons.push('The challenger trailed round survival in both recent 50-fight windows.')
  const division=archived.filter(r=>r.div===f.division)
  if(division.length>=30&&paired(division,r=>r.raw,r=>r.v[4]).d>.01)reasons.push('Higher challenger error across '+division.length+' replays in this division.')
  const grade=thin?'Limited':reasons.length>1||guard.flag||spread>.25||m.weight.wide||m.weight.open?'Low':reasons.length?'Moderate':'High'
  const trailing=p>=.5?1:0,loser=last(pair[trailing])
  const pivots=rows.filter(r=>r.weight>.001).map(r=>({...r,needed:r.p+(.5-p)/r.weight}))
   .filter(r=>r.needed>0&&r.needed<1).sort((a,b)=>b.weight-a.weight)
  const h=pivots[0],adv=x=>trailing?1-x:x
  const flip=h?h.name+' would need to put '+loser+' above '+pct(adv(h.needed))+' (now '+pct(adv(h.p))+') to flip the blend with other forecasts held fixed.':
   'No individual input can reverse this lean alone. '+loser+' needs a combined shift of '+N(Math.abs(.5-p)*100,1)+' points.'
  // Compare the same production round model before and after a single, explicit event.
  let swing=''
  if(typeof OctagonMath!=='undefined'&&!thin){
   const m0=forecast(f),j=+(m0.p<.5),original=j?1-m0.p:m0.p
   const tests=situations.map(([k,desc])=>({...applyRound(m0,j,k),desc})).sort((a,b)=>a.p-b.p)
   const state=tests.find(s=>s.p<.5)||tests[0]
   const name=last(pair[j])
   swing='If '+name+' '+state.desc.toLowerCase()+', the round model '+(state.p<.5?'switches favorites':'still favors '+name)+'. '+name+' moves from '+pct(original)+' before the fight to '+pct(state.p)+' at the start of R'+(state.done+1)+'.'
  }
  const value={p,market:q,raw,spread,grade,reasons,rows,flip,swing,version:fit.version,thin}
  if(!f.pair)reports.set(f,{key,roster,rounds:roundDB,value})
  return value
 }
 function comparable(f,n,division){
  const pair=sides(f)
  if(pair.some(z=>z.s.n<3))return []
  const targets=pair.map(signature),ids=pair.map(z=>z.i)
  const asOf=[f.date||new Date().toISOString(),...pair.map(z=>z.asOf)].filter(Boolean).sort()[0].slice(0,10)
  const result=[]
  for(const r of history()){
   if(r.t>=asOf||r.n!==n||r.div!==division||ids.includes(r.f.a)||ids.includes(r.f.b))continue
   if(!r.likeness){
    const observed=[r.f.a,r.f.b].map(j=>earlier(roster[j],r.t,true))
    if(observed.some(z=>!z||z.s.n<3))continue
    r.likeness=observed.map(signature)
   }
   const distances=[0,1].map(j=>Math.sqrt(add(targets.flatMap((s,k)=>diff(s,r.likeness[j^k]).map(x=>x*x)))/18))
   const side=+(distances[1]<distances[0])
   if(distances[side]>.95)continue
   result.push({r,side,d:distances[side]})
  }
  return result.sort((a,b)=>a.d-b.d).slice(0,5)
 }
 function lookalikes(f,n,division){
  const matches=comparable(f,n,division),pair=sides(f)
  const title='Comparable fights · '+n+' rounds'
  if(!matches.length)return '<details class="mi-detail"><summary>'+title+'</summary>'+sub('No close examples in this division and format. The search needs three measured bouts per fighter and matching earlier results in the 2025+ replay.')+'</details>'
  const rows=matches.map(({r,side,d})=>{
   const ids=[r.f.a,r.f.b],z=ids.map(i=>roster[i])
   return [btn(when(r.t),"boutDetail('"+r.id+"')",'text'),esc(z[side].name),esc(z[1-side].name),esc(last(z[1-r.y]))+' · '+esc(r.f.method)+' R'+r.f.r,N(d,2)]
  })
  return '<details class="mi-detail"><summary>'+title+' · '+rows.length+'</summary>'+
   grid(['Date','Like '+esc(last(pair[0])),'Like '+esc(last(pair[1])),'Winner','Distance'],rows)+
   note('The closest prior bouts in the same division and format come from the 2025+ test. We exclude both fighters and compare pace, strike and takedown rates, control, submission pressure, finishes, knockdowns, stoppage losses and Elo before each fight. Lower distance means a closer match. These examples cannot establish a win rate.')+'</details>'
 }
 function card(f){
  const r=report(f),fit=intelligenceDB
  const launch=typeof MatchFocus!=='undefined'?btn('Matchup focus','MatchFocus.card()','subtle mf-launch'):''
  if(!r)return launch+note('Model comparison needs recorded UFC experience for both fighters and a complete round archive.')
  const pair=sides(f),who=esc(last(pair[0]))
  const ordered=r.rows.slice().sort((a,b)=>b.p-a.p),first=ordered[0],final=ordered.at(-1)
  const overview=first.p>.5&&final.p<.5?'Models disagree on the winner':'Models lean the same way'
  const models=r.rows.map((row,i)=>'<div class="mi-row"><span>'+row.name+'</span><i><u style="width:'+N(row.p*100,2)+'%"></u></i><b>'+pct(row.p)+'</b><small>'+pct(row.weight)+'</small></div>').join('')
  return panel('Model comparison',`<div class="mi-wrap">${launch}
   <div class="mi-strip"><div><small>Shadow blend · ${who}</small><strong>${pct(r.p)}</strong></div>
   <div><small>Model spread</small><strong>${N(r.spread*100,1)} pp</strong></div><div><small>Evidence quality</small><strong>${r.grade}</strong></div></div>
   <p><b>${overview}.</b> ${first.name} gives ${who} ${pct(first.p)} and ${final.name} gives ${pct(final.p)}.</p>
   ${r.swing?'<p class="mi-swing"><b>Fight scenario</b> · '+esc(r.swing)+' '+btn('Test both sides','openSim(current())','text')+'</p>':''}
   ${r.reasons.length?sub(r.reasons.map(esc).join(' ')):''}
   <details class="mi-detail"><summary>Compare forecasts and weights</summary>
   <p>${esc(r.flip)}</p>
   <div class="mi-row mi-heading"><span>Model</span><i></i><b>${who}</b><small>Weight</small></div>${models}
   ${sub((r.market==null?'No current matched DraftKings quote. The blend uses fight data only.':'The no-vig DraftKings line is included. The fight-only blend gives '+who+' '+pct(r.raw)+'.')+' The v'+fit.version+' experiment stays separate from ticket sizing. A zero weight keeps a model visible for review. Evidence quality describes data coverage and model agreement.')}
   </details>${lookalikes(f,rounds(f),f.division)}
   <div class="mi-actions">${pair.map(z=>btn(last(z)+' DNA',"profile("+z.i+",'Fighter DNA')",'text')).join('')}</div></div>`,
   btn('Scorecard',"Arena.open('models')",'text','audit'),'mi-card')
 }

 const ui={source:'priced',group:'division',engine:'blend',year:'all'}
 const groups=[['division','Division'],['age','Older fighter’s age'],['experience','Less experienced fighter'],['odds','No-vig favorite'],['length','Fight length'],['year','Year'],['style','Styles'],['spread','Model disagreement']]
 const sources=[['all','All eligible fights'],['priced','Matched openings'],['dk','DraftKings openings'],['bfo','BestFightOdds openings']]
 function change(key,v){ui[key]=v;const host=el('mi-report');if(host)host.innerHTML=inner()}
 function validSet(key,rows){
  if(key==='dk')return rows.filter(r=>r.dk)
  if(key==='bfo')return rows.filter(r=>!r.dk&&r.market!=null)
  if(key==='priced')return rows.filter(r=>r.market!=null)
  return rows
 }
 function breakdown(rows,predict,reference,label){
  const sets=new Map()
  for(const r of rows){
   const k=cohort(r,ui.group)
   if(!sets.has(k))sets.set(k,[])
   sets.get(k).push(r)
  }
  const entries=[...sets].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}))
  return grid(['Group','Fights','Accuracy','Brier',label,'Difference','Read'],entries.map(([k,rs])=>{
   const s=score(rs,predict),q=paired(rs,predict,reference),weak=s.n<30||q.err==null
   return [esc(k),s.n,pct(s.acc),N(s.brier,4),N(brier(rs,reference),4),pos(q.d)+N(q.d,4),
    weak?'Thin sample':Math.abs(q.d)<=q.err?'Unclear':q.d>0?'Higher error':'Lower error']
  }))+note('Groups below 30 fights or 20 dates are marked thin. Error comparisons use approximate 95% intervals clustered by fight date. Shared fighters and exploring multiple groups can make apparent differences unreliable.')
 }
 function calibration(rows,fn){
  const bins=[.5,.55,.6,.65,.7,.75,.8]
  const values=bins.map((lo,i)=>{
   const hi=bins[i+1]||1.01,rs=rows.filter(r=>{const p=fn(r);return Math.max(p,1-p)>=lo&&Math.max(p,1-p)<hi})
   if(!rs.length)return ''
   const mean=avg(rs.map(r=>Math.max(fn(r),1-fn(r)))),win=avg(rs.map(r=>fn(r)===.5?.5:+(+(fn(r)>.5)===r.y)))
   return '<div class="mi-cal"><span>'+Math.round(lo*100)+(hi>1?'+':'–'+Math.round(hi*100))+'% · '+rs.length+'</span><i><u style="width:'+win*100+'%"></u><b style="left:'+mean*100+'%"></b></i><strong>'+pct(mean)+' / '+pct(win)+'</strong></div>'
  }).join('')
  return values+sub('The line marks expected favorite wins. Bars show actual favorite wins. Exact 50–50 calls receive half credit here and are excluded from accuracy.')
 }
 function modelRows(market){
  const entries=[['Fight-only blend',r=>r.raw],...names.slice(0,6).map((name,i)=>[name,r=>r.v[i]])]
  return market?[['Blend with market',r=>r.blend],['Market',r=>r.market],...entries]:entries
 }
 function signed(x){return x==null?'—':pos(x)+N(x,4)}
 function inner(){
  const rows=history(),fit=intelligenceDB
  if(!rows.length)return note('Load the UFC history and round archive to compare models.')+btn('Load round archive','retryRounds()','subtle')
  const years=[...new Set(rows.map(r=>r.t.slice(0,4)))].reverse()
  const selected=validSet(ui.source,rows).filter(r=>ui.year==='all'||r.t.startsWith(ui.year))
  const market=ui.source!=='all',models=modelRows(market),reference=market?r=>r.market:r=>r.v[4],label=market?'Market':'Survival'
  const live=models.find(m=>m[0]===ui.engine)||models[0],fn=live[1]
  const dk=selected.filter(r=>r.dk).length
  const subtitle=market?num(dk)+' DraftKings and '+num(selected.length-dk)+' BestFightOdds openers. The same matchups are scored for every model.':'All estimates here are independent of betting prices.'
  const top='<div class="mi-filters"><label>Source<select onchange="Intelligence.change(\'source\',this.value)">'+opts(sources,ui.source)+'</select></label><label>Year<select onchange="Intelligence.change(\'year\',this.value)">'+opts([['all','All test years'],...years],ui.year)+'</select></label></div>'
  if(!selected.length)return top+note('No matched bouts for this selection. Try another source or year.')
  const delta=paired(selected,fn,reference),base=score(selected,fn)
  const points=delta.err==null?'Fewer than 20 dates. Uncertainty is too high to rank this sample.':
    'Difference vs '+label.toLowerCase()+' '+signed(delta.d)+' with an approximate 95% interval of '+signed(delta.d-delta.err)+' to '+signed(delta.d+delta.err)+'. '+(Math.abs(delta.d)<=delta.err?'The result is inconclusive.':delta.d<0?'Lower observed error.':'Higher observed error.')
  const rowsScored=models.map(([name,fn])=>[name,score(selected,fn),names.indexOf(name)])
  const ar=market?fit.open:fit.offline
  const scores=rowsScored.sort((a,b)=>a[1].brier-b[1].brier).map(([name,s,i])=>[
   btn(name,"Intelligence.change('engine','"+name+"')",name===live[0]?'tiny mi-active':'text'),
   N(s.brier,4),pct(s.acc),N(s.log,4),pp(s.gap),i>=0?pct(ar[i]):'—'])
  const winner=rowsScored[0][0]
  const rowHeader=market?'With market':'No market'
  const selector='<label>Inspect model<select onchange="Intelligence.change(\'engine\',this.value)">'+opts(models.map(([name])=>name),live[0])+'</select></label>'
  const result=panel('Same-fight scorecard',top+
   '<div class="mi-strip"><div><small>Eligible fights</small><strong>'+num(base.n)+'</strong></div><div><small>Fight dates</small><strong>'+num(delta.k)+'</strong></div><div><small>Lowest observed Brier</small><strong>'+winner+'</strong></div></div>'+
   sub(subtitle+' Select a model to inspect where it succeeds and misses.')+
   grid(['Forecast','Brier','Accuracy','Log loss','Calibration gap','Blend weight'],scores)+
   note('Lower Brier and log loss mean less error. A positive calibration gap means favorites were overestimated. The weights in this column apply to the '+(market?'price-aware':'fight-only')+' blend. A zero keeps a model in review without giving it a vote.'),
   '<span class="mini">'+rowHeader+'</span>','mi-card')
  const state=panel('Reliability by matchup','<div class="mi-filters">'+selector+
   '<label>Compare by<select onchange="Intelligence.change(\'group\',this.value)">'+opts(groups,ui.group)+'</select></label></div>'+
   '<p>'+esc(live[0])+' scored '+N(base.brier,4)+' Brier. '+(live[0]===(market?'Market':'Round survival')?'This is the comparison baseline.':points)+'</p>'+
   breakdown(selected,fn,reference,label)+'<h4>Probability bands</h4>'+calibration(selected,fn),'','mi-card')
  const sorted=selected.map(r=>({r,e:(r.y-fn(r))**2})).sort((a,b)=>b.e-a.e)
  const misses=sorted.filter(x=>x.e>.25).slice(0,8)
  const missTable=!misses.length?sub('No incorrect outright favorites in the selected sample.'):grid(['Date','Favorite','Chance','Winner','Result'],misses.map(({r})=>{
   const z=[roster[r.f.a],roster[r.f.b]]
   return [btn(when(r.t),"boutDetail('"+r.id+"')",'text'),esc(z[+(fn(r)<.5)].name),pct(Math.max(fn(r),1-fn(r))),esc(z[1-r.y].name),esc(r.f.method)+' · R'+r.f.r]
  }))
  const audit=panel('Largest misses · '+esc(live[0]),'<details><summary>Inspect historical calls</summary>'+missTable+sub('Select a fight date for the recorded result and round totals. Review high-confidence misses alongside the full sample above.')+'</details>')
  const w=watch(rows),auditRows=[[fit.released,'v'+fit.version+' · Shadow',rows.length,N(brier(rows,r=>r.raw),4),'Fight-only blend'],
   ['Before 2024','v1 · Control',rows.length,N(brier(rows,r=>r.v[4]),4),'Round survival']]
  return result+state+audit+panel('Version history and drift',
   grid(['Release or fit cutoff','Version','Fights','Brier','Model'],auditRows)+
   '<h4>All eligible fights · two most recent 50-bout windows</h4>'+
   kv('Previous 50 · Brier difference',signed(w.deltas[0]))+kv('Latest 50 · Brier difference',signed(w.deltas[1]))+
   sub((w.flag?'Review triggered. Challenger evidence grades are reduced.':'No two-window trigger. The current model remains in use.')+' We lower evidence quality if the challenger’s Brier is over 0.005 worse in both windows. We also downgrade for limited history, missing data, disagreement or poor division results. These are monitoring rules, not confidence intervals.')+
   '<details><summary>Method and data limits</summary>'+names.map((name,i)=>'<h4>'+name+'</h4>'+sub(descriptions[i])).join('')+
   sub('Supervised fitting used '+num(fit.trained)+' decisive UFC bouts before 2024. We fixed the nonnegative blend weights on '+fit.tuned+' fights from 2024, including '+fit.priced+' with matched quotes. The loss is mean squared probability error with a 0.01 penalty toward equal weights. The test starts in 2025 and requires three prior measured appearances per fighter.')+
   sub('The original test freezes forecasts from earlier fight dates and corrected fighter bios. New eligible bouts are reconstructed from earlier dates as results load. Opening quotes come from BestFightOdds and DraftKings via ESPN. No inferred prices are used. The mixed-source blend has no separate DraftKings fit. Filtering does not retrain the models. Data already viewed during product development can make retrospective performance optimistic.')+
   sub('Hypothetical fights, adjustments to fight conditions and historical versions of a fighter stay out of the test.')+'</details>','', 'mi-card')
 }
 function view(){
  return '<div class="mi-actions"><p>Compare seven forecasts and two blends. These results are historical replays. The experimental blend stays separate from card picks.</p>'+btn('Forward record',"Arena.open('evidence')",'subtle','audit')+'</div>'+
   '<div id="mi-report" class="mi-wrap">'+inner()+'</div>'
 }

 const traits=[
  ['Power','Knockdowns landed per 15 minutes.'],
  ['Striking defense','Share of opponents’ significant strike attempts avoided.'],
  ['Wrestling','Takedowns landed minus conceded per 15 minutes.'],
  ['Submissions','Submission attempts per 15 minutes.'],
  ['Scrambling','Recorded reversals per 15 minutes, a narrow proxy for scrambling.'],
  ['Durability','Percentage of decisive bouts without a KO/TKO loss.'],
  ['Cardio','Pace retained after R1 within the same fights.'],
  ['Recovery','Share of decisive bouts won after taking a knockdown.'],
  ['Pace','Significant strike attempts per minute.'],
  ['Finishing','KO/TKO or submission wins as a share of UFC wins.'],
  ['Strength of competition','Average pre-fight UFC Elo of opponents.'],
  ['Late rounds','Significant strikes landed minus absorbed per minute from R3 on.'],
  ['Adaptability','Share won after trailing in significant strikes at the end of R1 in bouts reaching R2.']
 ]
 function traitsFor(z){
  const s=z.s,{x,w,l,min}=s,observed=Endurance.profile(z,roundDB).observed
  const kd=z.bouts.filter(b=>b.res&&b.y?.[0]>0)
  let minutes=0,net=0,count=0,behind=[]
  for(const b of z.bouts){
   const rows=roundDB?.[b.f.id],j=+(b.f.a!==z.i)
   if(!rows||rows.length!==b.f.r||rows.length<2)continue
   if(b.res&&rows[0]?.[j]?.[1]<rows[0]?.[1-j]?.[1])behind.push(b)
   if(rows.length<3)continue
   for(let i=2;i<rows.length;i++){
    const a=rows[i][j],c=rows[i][1-j]
    if(!a||!c)continue
    const t=i===rows.length-1?b.f.t:300
    if(!t)continue
    minutes+=t/60;net+=a[1]-c[1];if(i===2)count++
   }
  }
  const share=b=>b.length?b.filter(t=>t.res===1).length/b.length:null
  return [[s.kd,s.n],[s.def,s.n,1],[min?15*(x[5]-s.y[5])/min:null,s.n],[s.sub,s.n],[min?15*x[8]/min:null,s.n],
   [w+l?1-s.loss[0]/(w+l):null,w+l,1],[observed.retention,observed.lateFights,1],[share(kd),kd.length,1],
   [min?x[2]/min:null,s.n],[w?(s.win[0]+s.win[1])/w:null,w,1],[avg(z.bouts.map(t=>t.elo)),z.bouts.length],
   [minutes?net/minutes:null,count],[share(behind),behind.length,1]]
 }
 function dna(z){
  const division=z.div||divname(z)
  if(!z.s.n)return null
  const id=division+'|'+(z.asOf||'current')
  let peer=peers.get(id)
  if(peer?.list!==roster||peer?.rounds!==roundDB){
   const filtered=z.asOf?roster.filter(r=>r.bouts.length>=3&&r.bouts[2].date<=z.asOf&&r.bouts.some(b=>b.f.div===division&&b.date<=z.asOf)).map(r=>earlier(r,z.asOf)).filter(Boolean):roster
   const rivals=filtered.filter(p=>p.s.n>=3&&p.div===division)
   peer={list:roster,rounds:roundDB,values:rivals.map(r=>({id:r.i,traits:traitsFor(r)}))}
   if(peers.size>18)peers.clear()
   peers.set(id,peer)
  }
  const sample=peer.values.filter(r=>r.id!==z.i)
  const metrics=traitsFor(z).map(([v,n,percentage],i)=>{
   const pool=sample.map(r=>r.traits[i][0]).filter(Number.isFinite)
   const percentile=Number.isFinite(v)&&pool.length>=10&&n>=1?
    (pool.filter(k=>k<v).length+.5*pool.filter(k=>k===v).length)/pool.length:null
   return {v,n,percentage,percentile,count:pool.length,label:traits[i][0],desc:traits[i][1]}
  })
  return {division,count:sample.length,metrics}
 }
 const eName=z=>z.asOf?' · '+esc(z.asOf):''
 function fighter(z){
  const result=dna(z)
  if(!result)return note('No measured UFC appearances. A divisional profile becomes available after the first measured fight.')
  const {division,count,metrics}=result
  const ready=metrics.filter(m=>m.percentile!=null&&m.n>=3&&z.s.n>=3).sort((a,b)=>b.percentile-a.percentile)
  const best=ready.slice(0,2).filter(m=>m.percentile>=.6),low=ready.at(-1)
  const brief=best.length?'Highest relative marks in '+best.map(m=>m.label.toLowerCase()+' ('+pct(m.percentile,0)+')').join(' and ')+'. ':''
  const lowText=low&&low.percentile<=.4?'Lower relative mark in '+low.label.toLowerCase()+' ('+pct(low.percentile,0)+').':''
  const bars=metrics.map(m=>{
   const ok=m.percentile!=null,thin=m.n<3||z.s.n<3,value=m.percentage?pct(m.v):N(m.v,m.label==='Strength of competition'?0:2)
   return '<div class="mi-trait"><div><b>'+m.label+'</b><small>'+value+' · n='+m.n+(thin?' · thin':'')+'</small></div>'+
    '<i aria-hidden="true"><u style="width:'+(ok?100*m.percentile:0)+'%"></u></i><strong>'+(ok?N(100*m.percentile,0):'—')+'</strong></div>'
  }).join('')
  return '<div class="mi-dna"><h4>Fighter DNA'+eName(z)+'</h4>'+
   sub('Percentiles against '+num(count)+' other fighters whose last UFC division was '+esc(division)+'. '+brief+lowText)+
   '<div class="mi-dna-grid">'+bars+'</div>'+
   '<details class="mi-detail"><summary>What the percentiles measure</summary>'+
   sub('A 90 means the observed value is above about 90% of eligible peers. Each comparison uses fighters with three or more measured bouts, across eras. Career records can span divisions. Ties receive half credit. A dash means no measurement or fewer than ten comparable peers. Thin marks use fewer than three observations or a fighter with fewer than three measured bouts. These descriptive proxies depend on tactics and opposition.')+
   metrics.map((m,i)=>'<p><b>'+m.label+'</b> · '+m.desc+' '+m.count+' peers. The sample counts '+(i===9?'wins.':'bouts.')+'</p>').join('')+'</details></div>'
 }
 function dnaPair(pair){
  const ds=pair.map(dna)
  if(ds.some(x=>!x))return ''
  const lines=ds[0].metrics.map((m,i)=>{
   const other=ds[1].metrics[i]
   const bar=x=>'<div><b>'+N(x.percentile==null?null:x.percentile*100,0)+'</b><i><u style="width:'+(x.percentile||0)*100+'%"></u></i></div>'
   return '<div class="mi-versus">'+bar(m)+'<small>'+m.label+'</small>'+bar(other)+'</div>'
  })
  return '<details class="mi-detail"><summary>Fighter DNA · division percentiles</summary><div class="mi-actions">'+pair.map(z=>'<b>'+esc(last(z))+eName(z)+'</b>').join('')+'</div>'+lines.join('')+
   note('Each side is compared with its own division. Differing divisions and eras limit direct comparisons. Use Inspect for the selected era’s raw values and sample sizes.')+
   '<div class="mi-actions">'+pair.map(z=>btn('Inspect '+last(z),'Intelligence.inspect('+z.i+',"'+(z.asOf||'')+'")','text')).join('')+'</div></details>'
 }
 function inspect(id,at){
  const z=at?earlier(roster[id],at):roster[id]
  if(z)popup(esc(z.name),fighter(z),true)
 }

 function prime(z){
  const choices=z.bouts.filter((b,i,rs)=>b.date!==rs[i+1]?.date&&Number.isFinite(b.newElo))
  return choices.sort((a,b)=>b.newElo-a.newElo||a.date.localeCompare(b.date))[0]?.date||null
 }
 function options(z){
  const first=Number(z.bouts[0]?.date?.slice(0,4)),now=new Date().getUTCFullYear(),peak=prime(z)
  if(!peak||!(first>=1990&&first<=now))return [['','Current · no prior UFC record']]
  return [['','Current'],['prime','Prime · '+peak],...Array.from({length:now-first+1},(_,i)=>[now-i,String(now-i)+(i?' · year end':' · to date')])]
 }
 function sim(f){
  const pair=sides(f)
  return '<div class="mi-era"><div class="mi-actions"><h4>Fighter era</h4>'+
   (pair.every(prime)?btn('Prime vs prime','Intelligence.selectPrime()','text'):'')+'</div>'+
   pair.map((z,i)=>'<label>'+esc(z.name)+'<select id="mi-era-'+i+'" onchange="Intelligence.eraChange()">'+opts(options(z),'')+'</select></label>').join('')+
   '<small>Prime uses peak UFC Elo. Choose an earlier year to limit each record to that date.</small></div>'
 }
 function scenario(f,selected=[el('mi-era-0')?.value,el('mi-era-1')?.value]){
  if(!selected.some(Boolean))return f
  const pair=sides(f),today=new Date().toISOString().slice(0,10)
  const eraPair=pair.map((z,i)=>{
   const v=selected[i]
   if(!v||!options(z).some(([value])=>String(value)===String(v)))return z
   const t=v==='prime'?prime(z):[today,v+'-12-31'].sort()[0]
   return t&&earlier(z,t)||z
  })
  if(!eraPair.some(z=>z.asOf))return f
  // Discard a current booking and any live quote. Use hypothetical weight defaults.
  return {pair:f.pair,eraPair,date:today,rounds:f.rounds,division:null}
 }
 function selectPrime(){
  for(const j of [0,1])el('mi-era-'+j).value='prime'
  eraChange()
 }
 function eraChange(){
  const f=scenario(simulated()),holder=el('mi-weight')
  if(holder)holder.innerHTML=weightControls(f)
  const official=el('oc-weight')
  if(official){official.checked=false;official.disabled=!!f.eraPair}
  simulate(true)
 }
 function snapshotNotes(f){
  if(!f.eraPair)return ''
  return '<div class="mi-era-note">'+f.eraPair.map(z=>'<div><small>'+esc(z.name)+' · '+(z.asOf||'Current')+'</small><b>'+z.s.n+' measured · '+Math.round(z.elo)+' Elo</b><small>'+esc(z.div)+' · age '+N(Model.age(z,f.date),1)+'</small></div>').join('')+'</div>'+
   sub('Historical profiles use only UFC performances through the date shown. Age and time off are evaluated on that date. Static physical stats and model coefficients come from the current archive. Prime selection uses career hindsight.')
 }
 // Cardio scenario changes only future stoppage hazards from R3 on and the final decision.
 function fade(m,j,amount){
  if(!amount)return m
  const hazards=m.hazards.map((h,i)=>{
   if(i<2)return h
   const raw=h.map((p,k)=>k===4?p:p*Math.exp((k>>1===j?-1:1)*amount))
   return raw.map(v=>v/add(raw))
  })
  return {...m,hazards,decision:Model.sig(Math.log(m.decision/(1-m.decision))+(j?1:-1)*amount)}
 }
 // A scenario always compares two forecasts conditional on survival to the
 // same bell. A later fatigue change never changes simulated R1/R2 hazards.
 const blendLimits={score:2,score2:2,td0:8,td1:8,kd0:3,kd1:3,fade0:55,fade1:55}
 function cleanMix(raw={}){
  const v={at:raw.at===2?2:1}
  for(const [k,b] of Object.entries(blendLimits)){
   const x=Number(raw[k])
   v[k]=Number.isInteger(x)&&x<=(b)&&x>=(k.startsWith('score')?-b:0)?x:0
  }
  if(v.score2||v.fade0||v.fade1)v.at=2
  return v
 }
 function preset(j,kind){
  const x={}
  if(kind==='lost'||kind==='combo')x.score=j?1:-1
  if(kind==='td'||kind==='combo')x['td'+(1-j)]=2
  if(kind==='kd')x['kd'+(1-j)]=1
  if(kind==='fade')x['fade'+j]=35
  return cleanMix(x)
 }
 function combine(m,settings){
  const x=cleanMix(settings),done=x.at
  const base=OctagonMath.conditional(m,done)
  const scores=x.score||x.score2?x.score+x.score2:null
  const stats=x.td0||x.td1||x.kd0||x.kd1?[0,1].map(j=>({td:x['td'+j],kd:x['kd'+j]})):null
  const loss=(x.fade0-x.fade1)/100
  const changed=loss?fade(m,loss>0?0:1,Math.abs(loss)):m
  const after=OctagonMath.update(changed,done,stats,scores)
  return {p:after.p,prior:base.p,finish:after.finish,done}
 }
 function applyRound(m,j,kind){
  const a=combine(m,preset(j,kind))
  return j?{...a,p:1-a.p,prior:1-a.prior}:a
 }
 const situations=[['lost','Loses R1 by 10–9'],['td','Concedes two takedowns in R1'],['kd','Gets knocked down in R1'],['combo','Loses R1 and concedes two takedowns'],['fade','Fades after R2']]
 let choice=0,point='lost',runData,mix=preset(0,'lost'),pairKey=''
 function redrawMix(id){
  const node=el('mi-states')
  if(node&&runData){
   node.innerHTML=branch(...runData)
   if(id)el('mi-'+id)?.focus?.({preventScroll:true})
  }
 }
 function jump(j,k){
  if(![0,1].includes(j)||!situations.some(t=>t[0]===k))return
  choice=j;point=k;mix=preset(j,k)
  redrawMix('preset')
 }
 function alter(k,value){
  if(k==='reset')mix=cleanMix()
  else{
   if(k!=='at'&&!Object.hasOwn(blendLimits,k))return
   const next={...mix,[k]:Number(value)}
   if(k==='at'&&next.at===1)Object.assign(next,{score2:0,fade0:0,fade1:0})
   mix=cleanMix(next)
  }
  point='custom';redrawMix(k)
 }
 function focus(){
  if(runData&&typeof MatchFocus!=='undefined')MatchFocus.sim(...runData,{...mix})
 }
 function branch(f,outcomes){
  const pair=sides(f),names=pair.map(z=>last(z)),v=mix
  const menu=(key,desc,values)=>'<label>'+esc(desc)+'<select id="mi-'+key+'" onchange="Intelligence.alter(this.id.slice(3),this.value)">'+opts(values,v[key])+'</select></label>'
  const counts=n=>Array.from({length:n+1},(_,i)=>i)
  const pts=[[0,'No edge entered'],[1,names[0]+' 10–9'],[-1,names[1]+' 10–9'],[2,names[0]+' 10–8'],[-2,names[1]+' 10–8']]
  const keys=Object.keys(blendLimits).filter(k=>v[k])
  const desc=k=>k.startsWith('score')?'R'+(k==='score'?1:2)+' score · '+names[+(v[k]<0)]:names[k.at(-1)]+' · '+(k.startsWith('fade')?'cardio loss':v[k]+(k.startsWith('td')?' takedowns':' knockdowns'))
  const selects=pair.map((z,i)=>'<div><b>'+esc(z.name)+'</b>'+menu('td'+i,'Takedowns landed',counts(8))+menu('kd'+i,'Knockdowns scored',counts(3))+menu('fade'+i,'Cardio loss after R2',[[0,'None'],[15,'Mild'],[35,'Moderate'],[55,'Heavy']])+'</div>').join('')
  const impacts=keys.length?'<details class="mi-detail"><summary>Effect of each assumption</summary>'+
   sub('Change in '+esc(names[0])+'’s win chance when each factor is added last at the same bell. Effects interact, so they may not add up to the total.')+
   grid(['Factor',...outcomes.map(r=>r.len+' rounds')],keys.map(k=>[esc(desc(k)),...outcomes.map(r=>pp(combine(r.m,v).p-combine(r.m,{...v,[k]:0}).p))]))+'</details>':''
  return '<div class="mi-actions"><h4>Build a round scenario</h4><button id="mi-reset" class="btn text" onclick="Intelligence.alter(&quot;reset&quot;)">Clear round changes</button></div>'+
   '<label>Quick start<select id="mi-preset" onchange="if(this.value!==&quot;custom&quot;)Intelligence.jump(+this.value[0],this.value.slice(1))">'+opts([['custom','Custom combination'],...pair.flatMap((z,j)=>situations.map(([k,t])=>[j+k,names[j]+' · '+t]))],point==='custom'?point:choice+point)+'</select></label>'+
   menu('at','Assume both reach',[[1,'Round 2'],[2,'Round 3']])+
   '<div class="mi-scores">'+menu('score','Round 1 score',pts)+(v.at===2?menu('score2','Round 2 score',pts):'')+'</div>'+
   '<div class="mi-mix">'+selects+'</div>'+
   sub('Use totals through R'+v.at+'. Cardio loss advances to R3. Returning to R2 clears later changes. A missing score adds no lead. With both scores blank the model uses no scorecard.')+
   '<div class="mi-state" aria-live="polite">'+outcomes.map(r=>{
    const a=combine(r.m,v)
    return '<div><small>'+r.len+' rounds · start of R'+(a.done+1)+'</small><div class="mi-chances">'+names.map((name,j)=>'<div><b>'+esc(name)+'</b><strong>'+pct(j?1-a.p:a.p)+'</strong><small>'+pp((j?-1:1)*(a.p-a.prior))+'</small></div>').join('')+'</div>'+
      '<div class="mi-balance"><i style="width:'+(100*a.p)+'%"></i></div>'+kv(esc(names[0])+' at this bell, unchanged',pct(a.prior))+kv('Either side finishes',pct(a.finish))+kv('Goes to decision',pct(1-a.finish))+'</div>'
   }).join('')+'</div>'+
   '<div class="mi-actions">'+btn('View in focus','Intelligence.focus()','subtle')+'<small>Hypothetical · pre-fight record unchanged</small></div>'+
   sub('The comparison holds eras, weight, camp, altitude and other settings fixed. Both estimates assume survival to the same bell. Equal cardio losses cancel in this relative model.')+impacts+
   '<details class="mi-detail"><summary>Compare every round scenario</summary>'+
   grid(['Scenario',...outcomes.map(r=>r.len+' rounds')],situations.map(([k,name])=>[name,...outcomes.map(r=>{
    const a=applyRound(r.m,choice,k)
    return pct(a.p)+' ('+pp(a.p-a.prior)+')'
   })]))+
   note('Takedowns and knockdowns use the separate live-round model with unentered stat differences neutral. The 10–9 assumption uses independent remaining rounds for decisions. Mild, moderate and heavy cardio losses apply relative shifts of 0.15, 0.35 and 0.55 to each side’s stoppage log weights from R3 and to the decision log odds. These examples are hypothetical.')+'</details>'
 }
 function branches(f,outcomes){
  if(typeof OctagonMath==='undefined')return ''
  const key=sides(f).map(z=>z.i).join('/')
  if(key!==pairKey)reset()
  pairKey=key
  runData=[f,outcomes]
  const split=outcomes.map(o=>lookalikes(f,o.len,o.m.weight.div)).join('')
  return panel('What changes after the bell?','<div id="mi-states">'+branch(f,outcomes)+'</div>'+dnaPair(sides(f))+split,'','mi-card')
 }
 function reset(){choice=0;point='lost';runData=null;mix=preset(0,'lost');pairKey=''}
 return {view,change,report,card,sim,fighter,inspect,scenario,selectPrime,eraChange,snapshotNotes,branches,jump,alter,reset,focus,combine,
  inputs,components,history,score,paired,watch,cohort,comparable,dna,prime,earlier,applyRound,fade,shadow}
})()


// A separate conditional model for fights already in progress. The pre-fight
// model, replay, shortlist and journal remain independent of manual scorecards.
const OctagonMath=(()=>{
 const sum=a=>a.reduce((s,v)=>s+v,0),clip=(x,h=3)=>Math.max(-h,Math.min(h,x))
 const logit=p=>Math.log(Math.max(1e-8,p)/Math.max(1e-8,1-p)),sig=x=>1/(1+Math.exp(-x))
 const dot=(v,w)=>v.reduce((s,x,i)=>s+x*w[i],0)
 function features(baseline,st,n,done){
  const [a,b]=st
  const d=(k,t)=>Number.isFinite(a?.[k])&&Number.isFinite(b?.[k])?clip((a[k]-b[k])/t):0
  const total=(k,t,center)=>Number.isFinite(a?.[k])&&Number.isFinite(b?.[k])?clip((a[k]+b[k])/t/Math.max(1,done)-center):0
  const signed=[d('sig',15),d('head',12),d('kd',1),d('td',2),d('sec',180),d('subs',1),d('attempts',35)]
  const left=n-done
  return {
   win:[clip(logit(baseline.p)),...signed,...signed.map(x=>x/Math.max(1,left))],
   finish:[1,clip(logit(baseline.finish)),+(n===5),+(left===1),total('sig',30,1),total('kd',1,.2),total('td',2,.5),total('sec',180,.5),total('subs',1,.4),...signed.map(Math.abs)]
  }
 }
 // The coefficients correct the conditional model at the opening of a round.
 // Reproduce with node scripts/test-octagon.mjs --fit.
 const fit={
  win:[-0.373244669,0.546076058,0.179351631,0.045657638,0.261328399,0.211135341,0.099221322,-0.155088287,0.294311257,0.220244284,0.174956499,-0.037534994,0.290337818,0.125150895,0.02354582],
  finish:[-0.008268714,0.153229978,-0.026979057,0.034037629,0.215149539,0.231944883,0.157433396,0.174173926,0.1512961,0.130817797,0.069619153,-0.06048239,-0.039144003,0.03134424,0.043741744,-0.068036833],
  context:[-0.016919153,-0.019405068,0.060861513,0.034324866,0.081838248,0.013537778,0.046593607,0.06580751,0.012320758,0.015367648,-0.016423207,-0.024985519]
 }
 function conditional(m,done){
  const remaining=m.hazards.slice(done),mass=[0,0,0,0]
  let survival=1
  for(const row of remaining){
   for(let i=0;i<4;i++)mass[i]+=survival*row[i]
   survival*=row[4]
  }
  return {p:mass[0]+mass[1]+survival*m.decision,finish:1-survival,mass}
 }
 function update(m,done,stats,score=null){
  const n=m.hazards.length,base=conditional(m,done)
  if(done>=n)return {...base,p:score===null?null:score===0?.5:+(score>0)}
  let p=base.p,finish=base.finish
  if(stats?.length===2&&done>0){
   const v=features(base,stats,n,done)
   p=sig(logit(base.p)+dot(v.win,fit.win))
   finish=sig(logit(base.finish)+dot(v.finish,fit.finish))
  }
  if(Number.isFinite(score)){
   // A user's score is a what-if assumption. Alter only the decision path.
   // Solve for the common shift implied by the observed winner probability.
   const a=base.mass[0]+base.mass[1],fin=a/Math.max(base.finish,1e-8)
   let lo=-32,hi=32
   for(let i=0;i<45;i++){
    const x=(lo+hi)/2
    if(finish*sig(logit(fin)+x)+(1-finish)*sig(logit(m.decision)+x)<p)lo=x
    else hi=x
   }
   const q=Array.from({length:n-done},(_,i)=>i)
   // Approximate a round score by independent 10-9 rounds with a split
   // allocation for ties. The entered score can also include 10-8 rounds.
   const outcomes=[1],chance=sig((logit(m.decision)+(lo+hi)/2)*.55)
   for(const r of q)for(let i=r+1;i>=0;i--)outcomes[i]=(outcomes[i]||0)*(1-chance)+(outcomes[i-1]||0)*chance
   const dec=sum(outcomes.map((v,i)=>{const x=score+2*i-q.length;return x>0?v:x<0?0:v/2}))
   p=finish*sig(logit(fin)+(lo+hi)/2)+(1-finish)*dec
  }
  return {p,finish}
 }
 // Early exchanges have no completed round. Shrink a partial R1 signal
 // toward the opening forecast by volume. Keep this outside historical grading.
 function liveUpdate(m,done,stats,score=null){
  if(done||!stats||stats.length!==2)return update(m,done,stats,score)
  const base=conditional(m,0),v=features(base,stats,m.hazards.length,0)
  const volume=sum(stats.map(s=>(s.attempts??s.sig??0)+10*(s.kd||0)+4*(s.td||0)))
  const weight=volume/(volume+45)
  // Omit the fitted prior correction when no complete round has elapsed.
  v.win[0]=0
  return {p:sig(logit(base.p)+weight*dot(v.win,fit.win)),finish:sig(logit(base.finish)+weight*dot(v.finish,fit.finish))}
 }
 function fromRows(rows,side=0){
  return [side,1-side].map(j=>{
   const field=i=>rows.every(row=>Number.isFinite(row[j]?.[i]))?sum(rows.map(row=>row[j][i])):null
   return {kd:field(0),sig:field(1),attempts:field(2),td:field(5),tries:field(6),subs:field(7),sec:field(9),head:field(10),body:field(12),leg:field(14)}
  })
 }
 function context(z,other,date,cap,rounds){
  if(z.asOf)date=new Date(Date.parse(z.asOf)+86400000).toISOString().slice(0,10)
  const years=Model.age(z,date),age=years==null?0:clip((years-30)/6),weight=cap?clip((cap-155)/45,1.6):0
  let strength=0,dur=0,wear=0,loss=0,net=0,attempt=0,pace=0,ctrl=0,style=0,count=0
  for(const b of z.bouts){
   if(!b.x||!b.y||!b.f.sec||!(b.date<date))continue
   const q=clip((b.elo-1500)/150,2)
   const min=b.f.sec/60,decay=Math.pow(.5,(Date.parse(date)-Date.parse(b.date))/86400000/730)
   const w=decay*(1+.25*q)
   strength+=decay*min*q
   dur+=w*min
   net+=w*(b.x[1]-b.y[1])
   ctrl+=w*((b.x[9]||0)-(b.y[9]||0))
   wear+=decay*(b.y[10]+16*b.y[0])
   loss+=decay*+(b.res===-1&&Model.classify(b.f.method)===0)
   if(b.style===other.style&&b.style!=='Unclassified'){style+=decay*(b.res||0);count+=decay}
   const rs=rounds?.[b.f.id],j=+(z.i!==b.f.a)
   if(!rs||rs.length<2||rs.length!==b.f.r)continue
   for(let i=1;i<rs.length;i++){
    const start=rs[0]?.[j]?.[2],v=rs[i]?.[j]?.[2],t=i===rs.length-1?b.f.t:300
    if(!Number.isFinite(start)||!Number.isFinite(v)||!t)continue
    pace+=w*(v-start*t/300)
    attempt+=w*start*t/300
   }
  }
  const adjustedNet=net/(dur+20),quality=strength/(dur+20),retention=pace/(attempt+80)
  const x=[age,age*age,age*weight,age*age*weight,quality,adjustedNet,ctrl/(dur+20)/30,wear/150,loss,style/(count+2),retention*3,retention*weight*3]
  return {x:x.map(v=>clip(v)),adjustedNet,quality,retention,wear,loss,years,count}
 }
 const effect=(a,b)=>clip(dot(a.x.map((x,i)=>x-b.x[i]),fit.context),.8)
 return {features,conditional,update,liveUpdate,fromRows,context,effect}
})()

const Octagon=(()=>{
 const M=OctagonMath
 const sum=a=>a.reduce((s,v)=>s+v,0)
 const valid=(s,ttl=180000)=>Date.parse(s)<=Date.now()&&Date.now()-Date.parse(s)<ttl
 const quality=()=>feed?.stale||failed||!valid(feed?.asof,90000)
 const pairKey=(c,f)=>[c.id,f.id,...f.ids,f.n].join('-')
 const simple=f=>({id:f.id,names:[f.a,f.b],ids:[f.aid,f.bid],n:f.rounds,division:f.division,state:'pre'})
 let feed=null,checking=false,lastPoll=0,failed=false,open=null,selected='',picked='',recent=[],updates={},previous={},scored={},review={}
 function remember(data){
  if(!data?.cards?.length)return
  const now=Date.now()
  recent=recent.filter(c=>now-Date.parse(c.date)<14*3600000)
  if(!Object.keys(previous).length)try{
   const saved=JSON.parse(accountStorage.getItem('ufc-card-v2')||'{}')
   previous=saved.cards||{};updates=saved.updates||{}
  }catch{}
  for(const c of data.cards){
   const delta=now-Date.parse(c.date)
   if(delta>=0&&delta<14*3600000&&!recent.some(v=>v.id===c.id))recent.unshift({id:c.id,name:c.name,date:c.date,state:'awaiting',url:c.url,fights:c.fights.map(simple)})
   if(delta>=0||data.origin==='saved')continue
   const prior=Array.isArray(previous[c.id])?previous[c.id].filter(r=>Array.isArray(r?.ids)&&Array.isArray(r.names)):[]
   const next=c.fights.map(f=>({id:f.id,ids:[f.aid,f.bid],names:[f.a,f.b],rounds:f.rounds,division:f.division,lb:f.weigh?.lb}))
   for(const f of next){
    const match=prior.filter(r=>r.ids.some(id=>f.ids.includes(id)))
    if(match.length!==1)continue
    const r=match[0],changes=[]
    if(!r.ids.every(i=>f.ids.includes(i)))changes.push('Opponent changed from '+r.names.join(' vs '))
    if(r.rounds!==f.rounds)changes.push('Round count changed')
    if(r.division!==f.division)changes.push('Division changed')
    if(f.lb&&String(r.lb)!==String(f.lb))changes.push('Official weights received')
    if(changes.length)updates[f.id]={text:changes.join(' · '),when:data.updated}
   }
   previous[c.id]=next
  }
  const ids=new Set(data.cards.map(c=>c.id)),fights=new Set(data.cards.flatMap(c=>c.fights.map(f=>f.id)))
  previous=Object.fromEntries(Object.entries(previous).filter(([id])=>ids.has(id)))
  updates=Object.fromEntries(Object.entries(updates).filter(([id])=>fights.has(id)))
  if(data.origin!=='saved')try{accountStorage.setItem('ufc-card-v2',JSON.stringify({cards:previous,updates}))}catch{}
 }
 function list(){
  const full=feed?.cards||[]
  return [...recent.filter(r=>!full.some(c=>r.id===c.id)),...full]
 }
 function currentEvent(){const cards=list();return cards.find(c=>c.id===selected)||cards[0]}
 function currentBout(c){return c.fights.find(f=>f.id===picked)||c.fights.find(f=>f.state==='in')||c.fights.find(f=>f.state==='pre'&&c.state!=='post')||c.fights[0]}
 function repaint(){
  const node=el('octagon-current')
  if(node&&active==='card'&&!(node.contains?.(document.activeElement)&&document.activeElement?.matches?.('select,input')))node.innerHTML=content()
 }
 async function poll(force=false){
  const now=Date.now(),hot=list().some(c=>c.state!=='post')||board?.cards?.some(c=>Date.parse(c.date)-now<600000)
  if(checking||!force&&now-lastPoll<(hot||failed?20000:180000))return
  checking=true;lastPoll=now
  try{
   const value=await api('octagon')
   if(!Array.isArray(value?.cards)||!Number.isFinite(Date.parse(value.asof))||Date.parse(value.asof)<Date.parse(feed?.asof))throw Error('Stale')
   feed=value;failed=false
   if(value.cards.some(c=>c.state==='in'&&c.id!==selected)&&!selected)open=true
  }catch{failed=true}
  finally{
   checking=false
   if(typeof Ringside!=='undefined')Ringside.observe(snapshot())
   repaint()
  }
 }
 function snapshot(){return {asof:feed?.asof,cards:list(),stale:!!feed?.stale||failed,failed,checking}}
 function redraw(){const n=el('octagon-current');if(n)n.innerHTML=content()}
 function change(kind,val){
  if(kind==='event'){selected=val;picked=''}else picked=val
  open=true;redraw()
 }
 function previousFight(c,f){
  if(!historyDB?.events||!roundDB)return null
  const ids=f.names.map(name=>resolve(name)?.i)
  if(!ids.every(Number.isInteger)||ids[0]===ids[1])return null
  const near=new Set()
  historyDB.events.forEach((e,i)=>{if(Math.abs(Date.parse(e.date+'T12:00Z')-Date.parse(c.date))<=36*3600000)near.add(i)})
  const matches=historyDB.fights.filter(b=>near.has(b.e)&&b.n===f.n&&ids.includes(b.a)&&ids.includes(b.b))
  if(matches.length!==1)return null
  const b=matches[0],side=+(b.a!==ids[0]),rows=roundDB[b.id]
  if(f.winner!==null&&b.w&&+(b.w===-1)!==(side^f.winner))return null
  return {b,side,rows:rows?.length===b.r?rows:null,replay:replayData.rows.find(r=>r.id===b.id)}
 }
 function recorded(f){
  const row=f.recorded
  if(!row)return null
  const {wins,timing}=row
  const dec=wins[0][2]+wins[1][2],p=sum(wins[0])
  if(!dec||Math.abs(sum(timing.flat())+dec-1)>1e-5)return null
  let life=1
  const hazards=timing.map(([a,b])=>{
   const r=[a/life,0,b/life,0,1-(a+b)/life]
   life-=a+b
   return r
  })
  return {p,hazards,decision:wins[0][2]/dec,methods:[0,1,2].map(i=>wins[0][i]+wins[1][i]),source:'Saved before the card · '+when(row.at,'stamp')+' ET'}
 }
 function before(c,f,past){
  if(![3,5].includes(f.n))return null
  if(f.recorded)return recorded(f)
  if(past?.replay){
   const {replay:r,side}=past
   const p=side?1-r.p:r.p,decisionMass=r.methods[2]
   // Recover the two conditional stoppage masses from the exact survival
   // and conditional winner probabilities in the frozen replay.
   const pAt=i=>side?1-r.remaining[i]:r.remaining[i]
   const decisionA=r.p-r.timing.slice(0,-1).reduce((v,x,i)=>{
    const live=1-sum(r.timing.slice(0,i))
    return v+live*r.remaining[i]-(live-x)*r.remaining[i+1]
   },0)
   const left=r.timing.at(-1)+decisionMass
   const finalShare=left?Math.max(0,Math.min(1,decisionA/left)):.5
   const decision=side?1-finalShare:finalShare
   let life=1
   const hazards=r.timing.map((t,i)=>{
    const s=1-t/life,next=i+1<f.n?pAt(i+1):decision
    const a=Math.max(0,Math.min(1-s,pAt(i)-s*next));life-=t
    return [a,0,1-s-a,0,s]
   })
   return {p,hazards,decision,methods:r.methods,source:'Historical replay · last-round split approximated'}
  }
  if(f.state==='post'||!roundDB||!f.names.every(n=>resolve(n)?.s?.n>=3))return null
  const pair=f.names.map(n=>resolve(n))
  if(pair.some(z=>z.bouts.some(b=>b.date>=c.date.slice(0,10))))return null
  const m=theoretical({a:f.names[0],b:f.names[1],id:f.id,rounds:f.n,division:f.division,date:c.date},f.n)
  return {...m,source:'Reconstructed from earlier UFC bouts'}
 }
 const fmtClock=v=>{const m=/^(\d+):([0-5]\d)$/.exec(v);return m?+m[1]*60+Number(m[2]):null}
 function statsTable(f,st){
  const fmt=v=>v==null?'—':v
  const row=(label,k,v)=>[label,...st.map(x=>fmt(x[k])+(v?' / '+fmt(x[v]):''))]
  return grid(['Cumulative totals',...f.names.map(esc)],[row('Sig. strikes','sig','attempts'),row('Knockdowns','kd'),
   row('Head','head'),row('Body','body'),row('Leg','leg'),row('Takedowns','td','tries'),row('Sub attempts','subs'),
   ['Control',...st.map(s=>s.ctrl||dur(s.sec))]])
 }
 function readScores(key){
  if(!scored[key])try{scored[key]=JSON.parse(accountStorage.getItem('score-'+key)||'null')}catch{}
  if(!Array.isArray(scored[key])||scored[key].length!==2||!scored[key].every(r=>Array.isArray(r)&&r.every(s=>['','1','2','0','-1','-2'].includes(s))))scored[key]=[[],[]]
  return scored[key]
 }
 function save(key,j,i,v){
  const cards=readScores(key)
  if(j===-2){review[key]=+v}
  else{
   if(j===-1)scored[key]=[[],[]]
   else cards[j][i]=v
   try{accountStorage.setItem('score-'+key,JSON.stringify(scored[key].map(a=>Array.from(a,v=>v||''))))}catch{}
  }
  const node=el('octagon-editor-'+key)
  if(node&&editors.has(key))node.innerHTML=editors.get(key)()
 }
 const editors=new Map()
 function editor(key,f,m,past,live=false,stale=false,delay=0){
  const draw=()=>{
   const scores=readScores(key)
   const final=f.state==='post',limit=final?Math.max(0,(f.r||1)-1):live?Math.max(0,(f.r||1)-1):f.n-1
   const done=live?limit:Math.min(limit,review[key]??(final?limit:1))
   const stats=live&&!stale&&valid(f.statsAt,90000+delay*1000)&&f.stats?f.stats.map(s=>({...s,sec:fmtClock(s.ctrl)})):
    final&&done&&past?.rows?M.fromRows(past.rows.slice(0,done),past.side):null
   const p=m?(live?M.liveUpdate:M.update)(m,done,stats):null
   const name=i=>esc(nameParts(f.names[i])[1])
   const rc=final&&f.r?Math.min(f.r,f.n):live?done:f.n
   const header=live?'Round '+(done+1)+' · '+done+' complete':`<label>Review from<select onchange="Octagon.save('${key}',-2,0,this.value)">${opts(Array.from({length:limit+1},(_,i)=>[i,i?'Start of R'+(i+1):'Opening bell']),done)}</select></label>`
   const result=p?'<div class="oc-kpis">'+kv(name(0),pct(p.p))+kv(name(1),pct(1-p.p))+kv('Finish',pct(p.finish))+kv('Decision',pct(1-p.finish))+'</div>':''
   const estimate=(row,j)=>{
    const valid=row.slice(0,done).filter(v=>v!==''&&v!=null),n=valid.length
    const full=row.slice(0,rc).filter(v=>v!==''&&v!=null)
    const [a,b]=[1,-1].map(d=>sum(full.map(v=>10+Math.min(0,d*Number(v)))))
    const q=m&&n===done&&done?M.update(m,done,stats,sum(valid.map(Number))):null
    return '<div><strong>'+(j?'Alternate':'My card')+' · '+(full.length?a+'–'+b:'Unscored')+'</strong><small>'+(q?name(0)+' '+pct(q.p)+' · '+name(1)+' '+pct(1-q.p):done&&m?'Score R1'+(done>1?'–R'+done:'')+' to compare':'')+'</small></div>'
   }
   const rows=Array.from({length:rc},(_,i)=>['R'+(i+1),...scores.map((row,j)=>`<select aria-label="${j?'Alternate':'My'} score for round ${i+1}" onchange="Octagon.save('${key}',${j},${i},this.value)">${opts([['','Unscored'],[1,'10–9'],[2,'10–8'],[0,'10–10'],[-1,'9–10'],[-2,'8–10']],row[i]||'')}</select>`)])
   return `<div class="oc-head"><h4>${final?'Round replay':live?'Live estimate':'Round scenarios'}</h4>${header}</div>${result}
    <small>${m?esc(m.source||'Round model')+' · '+(stats&&(done||live)?live?'Includes current cumulative totals, possibly a partial round':'Includes only earlier rounds':'Survival to the selected bell only'):'No independently verified pre-fight model for this matchup.'}</small>
    ${stats&&done&&!live?statsTable(f,stats):''}
    ${rc?`<div class="oc-scores">${scores.map(estimate).join('')}</div>
    <small>Points in order · ${name(0)} then ${name(1)}. Totals include all scored rounds. Estimates use only completed rounds before the selected bell.</small>
    ${grid(['Round','My card','Alternate'],rows)}${btn('Clear both cards',"Octagon.save('"+key+"',-1)",'text')}`:'<p>Scoring opens after the first round.</p>'}
    <details><summary>How to read the estimates</summary><p>A replay of 1,390 round starts in 676 fights from 2024 through December 12, 2026 reduced winner probability error (Brier) from 0.2183 to 0.1711 and finish error from 0.1629 to 0.1602. It used totals through the previous round. The model trained on 7,527 earlier round starts. Rounds from one fight are related.</p><p>Partial-round updates and personal scorecards are exploratory. Scorecards change the decision path using independent remaining 10–9 rounds, splitting ties evenly. Finish forecasts stay fixed. No official judges’ scores are assumed. Scores save on this device.</p></details>`
  }
  editors.set(key,draw)
  if(editors.size>36)editors.delete(editors.keys().next().value)
  return '<div class="oc-editor" id="octagon-editor-'+key+'">'+draw()+'</div>'
 }
 function status(f){
  const round=f.r?'R'+f.r+(f.clock?' · '+f.clock:''):''
  if(f.state==='post')return [f.winner===null?'Final':f.names[f.winner],f.method,round].filter(Boolean).join(' · ')
  if(f.state==='in')return (quality()?'Last report':'Live')+' · '+round
  return f.state==='off'?'Cancelled':f.state==='pre'?'Scheduled':'Awaiting status'
 }
 function verdict(f,m,past){
  if(!m||!Number.isInteger(f.winner))return ''
  const ahead=+(m.p<.5),actual=f.winner?1-m.p:m.p
  const method=Model.classify(f.method||past?.b?.method||''),guess=m.methods.indexOf(Math.max(...m.methods))
  const winner=esc(f.names[f.winner]),p=pct(actual),err=N((1-actual)**2,3)
  let change=''
  if(past?.rows&&past.rows.length>1){
   const series=Array.from({length:past.rows.length},(_,i)=>{
    const t=M.update(m,i,i?M.fromRows(past.rows.slice(0,i),past.side):null)
    return f.winner?1-t.p:t.p
   })
   const jumps=series.slice(1).map((p,i)=>p-series[i]),largest=Math.max(...jumps.map(Math.abs)),r=jumps.findIndex(x=>Math.abs(x)===largest)
   change=' Largest change after R'+(r+1)+' · '+pp(jumps[r])+' for '+winner+'.'
  }
  return '<div class="oc-post"><strong>'+(ahead===f.winner?'Winner matched':'Winner missed')+(method>=0?' · method '+(guess===method?'matched':'missed'):'')+'</strong><p>'+winner+' had '+p+' before the fight. Winner Brier score '+err+'.'+change+'</p></div>'
 }
 function content(){
  if(typeof Ringside!=='undefined'&&Ringside.masked())return '<div class="oc-empty">UFC scores are hidden by your Ringside settings. '+btn('Open Ringside',"Arena.open('ringside')",'text')+'</div>'
  const c=currentEvent()
  if(!c)return '<div class="oc-empty">'+(failed?'UFC scores unavailable. '+btn('Retry','Octagon.poll(true)','text'):feed?'No active UFC card · '+when(feed.asof,'stamp')+' ET':'Checking UFC results…')+'</div>'
  const f=currentBout(c),cold=quality(),hot=c.state==='in',live=f.state==='in'&&!cold
  const available=hot&&!cold?'Live card':c.state==='awaiting'?'Awaiting scores':hot?'Last score':'Latest results'
  const title=available+' · '+esc(c.name)
  const toggle=`<button class="oc-trigger" aria-expanded="${!!open}" onclick="Octagon.toggle()"><span>${title}</span><span>${open?'Close':'Open rounds'} ${icon('down',16)}</span></button>`
  if(!open)return toggle
  const past=f.state==='post'?previousFight(c,f):null
  const m=before(c,f,past)
  const at=f.statsAt?' · Stats '+when(f.statsAt,'stamp')+' ET':''
  const choices=opts(c.fights.map(b=>[b.id,b.names.join(' vs ')+' · '+(b.state==='post'?'Final':b.state==='in'?(cold?'Last report':'Live'):'Upcoming')]),f.id)
  return toggle+`<div class="oc-inside">
   <div class="oc-picks"><label>Card<select onchange="Octagon.change('event',this.value)">${opts(list().map(v=>[v.id,v.name]),c.id)}</select></label>
   <label>Bout<select onchange="Octagon.change('fight',this.value)">${choices}</select></label></div>
   <div class="oc-head"><h3>${f.names.map(esc).join(' vs ')}</h3><b>${esc(status(f))}</b></div>
   ${typeof Ringside!=='undefined'?btn('Open Ringside',"Ringside.open('"+c.id+"','"+f.id+"')",'subtle','oct'):''}
   <small>${esc(f.division)} · ${f.n||'Unconfirmed'} rounds · ${when(c.date)} · ${link(c.url,'ESPN FightCenter')}${at}</small>
   ${cold?note('Score updates are delayed. Live estimates are paused.') :''}
   ${f.stats?statsTable(f,f.stats):sub(f.state==='pre'?'Stats will appear once reported.':'Waiting for confirmed totals.')}
   ${f.state==='post'?verdict(f,m,past):''}
   ${(live||['post','pre'].includes(f.state))&&f.n?editor(pairKey(c,f),f,m,past,live,cold):''}
   <div class="oc-head"><small>Checked ${when(feed?.asof,'stamp')} ET · Updates every 30 seconds during a card</small>${btn(checking?'Checking…':'Check scores','Octagon.poll(true)','subtle','sync')}</div></div>`
 }
 function shell(){return '<section class="oc-box" id="octagon-current">'+content()+'</section>'}
 function toggle(){open=!open;redraw()}
 function humanCard(f,m){
  if(!m||!f.id||![3,5].includes(f.rounds))return ''
  const key=[f.event,f.id,f.aid,f.bid,f.rounds].join('-')
  if(!/^\d+(?:-\d+){4}$/.test(key))return ''
  return '<details class="panel oc-more"><summary>Score the fight · compare two cards</summary>'+editor(key,simple(f),m)+'</details>'
 }
 function prices(f,m){
  if(!m)return ''
  const names=sides(f).map(z=>last(z)),fresh=f.book==='DraftKings'&&valid(f.asof)&&Date.parse(f.date)>Date.now()
  const pair=fresh?f.odds:null
  const prop=fresh&&valid(f.propsAsOf||f.asof)?f.props:null
  const total=fresh&&f.total?.book==='DraftKings'&&valid(f.total.asof)?f.total:null
  const fair=p=>p>0&&p<1?am(american(1/p)):'—'
  const row=(label,p,q)=>{
   const edge=Number.isInteger(q)&&dec(q)?p-1/dec(q):null
   return [esc(label),pct(p),fair(p),am(q),edge==null?'—':'<span class="'+color(edge)+'">'+pp(edge)+'</span>']
  }
  const rows=[]
  for(let j=0;j<2;j++){
   const dog=pair&&dec(pair[j])>dec(pair[1-j])
   rows.push(row(names[j]+(dog?' · upset':' · win'),j?1-m.p:m.p,pair?.[j]))
   for(let k=0;k<3;k++)rows.push(row(names[j]+' · '+['KO/TKO','submission','decision'][k],m.wins[j][k],prop?.[k]?.[j]))
  }
  rows.push(row('Goes to decision',m.methods[2]),row('Inside distance',1-m.methods[2]))
  let alive=1
  m.hazards.forEach((h,i)=>{
   const over=alive*Math.sqrt(Math.max(0,h[4])),q=total?.round===i+.5?total.prices:null
   rows.push(row('Over '+(i+.5)+' rounds',over,q?.[0]),row('Under '+(i+.5)+' rounds',1-over,q?.[1]))
   alive*=h[4]
  })
  const base=priceForecast(f)
  let blend=null
  if(pair&&typeof UFCShortlist!=='undefined'&&UFCShortlist.assess)blend=UFCShortlist.assess(f)
  return '<details class="panel oc-more"><summary>Methods, totals and upset prices</summary>'+
    '<p>'+esc(names[0])+' win estimate</p><div class="oc-kpis">'+kv('UFC baseline',pct(base?.p))+kv('Round model',pct(m.p))+kv('DK no vig',pct(noVig(pair,0)))+kv('Top plays blend',pct(blend?.p))+'</div>'+
    sub('The baseline uses pre-fight statistics. The round model adds timing and conditioning. Top plays combines that estimate with the market and deducts a separate uncertainty margin.')+
    grid(['Market','Round model','Fair line','DK','Difference'],rows)+
    note('Difference compares the round forecast with the break-even chance. Only current DraftKings observations appear. KO prices may include DQ. Half-round totals assume constant risk within each round. These exploratory comparisons do not size bets.')+'</details>'
 }
 function movement(f){
  const change=updates[f.id],scale=f.weigh
  if(!scale&&!change)return ''
  return '<div class="oc-post">'+(change?'<strong>'+esc(change.text)+'</strong><small>Updated '+when(change.when,'stamp')+' ET · Review the new matchup.</small>':'')+
   (scale?'<p>'+link(scale.url,'Official scale readings')+' · '+[f.a,f.b].map((n,j)=>esc(n)+' '+scale.lb[j]+' lb').join(' / ')+'</p><small>Open the simulator to test the measured difference. Weigh-in mass can differ from cage weight.</small>':'')+'</div>'
 }
 function history(z){
  const index=new Map(weights.cases.map(([id,,a,b,dk])=>[id,{odds:[a,b],dk}]))
  const rows=[]
  for(const b of z.bouts.slice().reverse()){
   const r=index.get(b.f.id),j=+(z.i!==b.f.a)
   if(!r||!b.res||!dec(r.odds[j]))continue
   const q=r.odds[j],net=b.res===1?dec(q)-1:-1
   rows.push({date:b.date,name:roster[b.opp].name,result:b.res,dk:!!r.dk,q,net,dog:dec(q)>dec(r.odds[1-j]),even:q===r.odds[1-j]})
  }
  if(!rows.length)return note('No historical opening prices matched to this fighter.')
  const line=(label,group)=>[label,group.length,group.filter(r=>r.result===1).length,group.length?dollars(sum(group.map(r=>r.net))):'—',group.length?pct(sum(group.map(r=>r.net))/group.length):'—']
  return '<h4>Historical opening prices</h4>'+grid(['Sample','Bouts','Won','Net','ROI'],[line('DraftKings',rows.filter(r=>r.dk)),line('All matched',rows),line('Favorite',rows.filter(r=>!r.dog&&!r.even)),line('Underdog',rows.filter(r=>r.dog))])+
   grid(['Date','Opponent','Opener','Source','Result','Net'],rows.map(r=>[r.date,esc(r.name),am(r.q),r.dk?'DraftKings':'BestFightOdds',r.result===1?'W':'L',dollars(r.net)]))+
   note('Illustration at $1 per fight, using matched historical openers. DraftKings observations are shown separately from the combined sample. This is independent of the journal.')
 }
 function controls(f){
  const pair=sides(f)
  return `<details class="oc-controls"><summary>Camp, altitude and career trends</summary>
   <label class="oc-check"><input type="checkbox" id="oc-fit" onchange="simulate(true)">Test the opponent-adjusted model</label>
   <small>Age by division, recent opposition, strike and control margins, wear, style and pace retention.</small>
   <div class="cols">${pair.map((z,i)=>`<div><h4>${esc(last(z))}</h4>
    <label>Days of notice<input aria-label="${esc(z.name)} days of notice" id="oc-days-${i}" placeholder="Unknown" type="number" min="0" max="365" onchange="simulate(true)"></label>
    <label>Camp change<select aria-label="${esc(z.name)} camp change" id="oc-camp-${i}" onchange="simulate(true)">${opts([[0,'Neutral'],[-1,'Disrupted'],[1,'Improved']],0)}</select></label>
    <label>Altitude prep<select aria-label="${esc(z.name)} altitude prep" id="oc-prep-${i}" onchange="simulate(true)">${opts([[0,'Unknown'],[-1,'Unadapted'],[1,'Adapted']],0)}</select></label></div>`).join('')}</div>
   <label>Altitude above sea level (metres)<input type="number" placeholder="Unknown" min="0" max="4000" id="oc-height" onchange="simulate(true)"></label>
   <label>Cage size<select id="oc-cage" onchange="simulate(true)">${opts([[0,'Unspecified'],[1,'25 ft · smaller'],[-1,'30 ft · larger']],0)}</select></label>
   ${f.weigh?.lb?'<label class="oc-check"><input type="checkbox" id="oc-weight" onchange="simulate(true)">Test official scale difference · '+f.weigh.lb.join(' / ')+' lb</label>':''}
   <small>Manual conditions are sensitivity tests. Blank fields stay neutral. Official weights are used only when the exact pair is verified.</small>
   </details>`
 }
 function settings(f){
  const value=id=>{const v=Number(el('oc-'+id)?.value);return Number.isFinite(v)?v:0}
  const alt=Math.max(0,Math.min(1,value('height')/2500)),cage=value('cage')
  const adjust=[0,1].map(i=>{
   const days=el('oc-days-'+i)?.value
   const short=days!=null&&days!==''?1-Math.max(0,Math.min(1,value('days-'+i)/28)):0
   return {short,camp:value('camp-'+i),prep:value('prep-'+i)}
  })
  const weight=el('oc-weight')?.checked&&f.weigh?.lb?Math.max(-5,Math.min(5,f.weigh.lb[0]-f.weigh.lb[1])):0
  const use=!!el('oc-fit')?.checked
  if(!use&&!weight&&!cage&&!alt&&!adjust.some(x=>x.short||x.camp))return null
  return {use,adjust,weight,alt,cage}
 }
 function conditions(f,cap,values){
  const z=sides(f)
  const pair=z.map((a,i)=>M.context(a,z[1-i],f.date,cap,roundDB))
  const {use,adjust,weight,alt,cage}=values
  const tilt=use?M.effect(...pair):0
  const load=adjust.map((a,i)=>-.23*a.short+.10*a.camp+.10*alt*a.prep+.06*cage*(z[i].style==='Grappler'?1:z[i].style==='Striker'?-1:0))
  return {tilt:tilt+load[0]-load[1]+.025*weight,rate:cage*.09+.04*alt,late:alt*.14*(adjust[0].prep-adjust[1].prep)-.13*(adjust[0].short-adjust[1].short)}
 }
 function contextPanel(f,r,cfg){
  const [a,b]=sides(f),cap=r.m.weight.limit
  const pair=[M.context(a,b,f.date,cap,roundDB),M.context(b,a,f.date,cap,roundDB)]
  const baseline=cfg.scenario?theoretical(f,r.len,{...cfg,scenario:null}):r.m
  const shift=M.effect(...pair)
  const pos=Model.sig(Math.log(baseline.p/(1-baseline.p))+shift)
  const data=[['Age on fight date',v=>N(v.years,1)],['Adjusted strike margin / min',v=>N(v.adjustedNet,2)],['Opposition index',v=>N(v.quality,2)],['Later pace vs R1',v=>pct(v.retention)],['Recent head contact index',v=>N(v.wear,1)],['Recent KO losses, weighted',v=>N(v.loss,2)]]
  return panel('Opposition and career trends',grid(['Weighted evidence',esc(a.name),esc(b.name)],data.map(([label,format])=>[label,...pair.map((v,i)=>[a,b][i].s.n?format(v):'—')]))+
    '<div class="oc-kpis">'+kv(r.len+' rounds · '+esc(last(a)),pct(baseline.p))+kv('With career trends',pct(pos))+kv('Selected scenario',pct(r.p))+kv('Change',pp(r.p-baseline.p))+'</div>'+
    '<details><summary>Evidence and assumptions</summary><p>The optional model halves the weight of past fights every two years. Opponents with higher pre-fight Elo count more toward pace and striking. The opposition index uses 150 Elo points per unit above or below 1,500. Head contact combines significant head strikes absorbed and 16 units per knockdown. It measures exposure only.</p><p>A ridge regression on 5,282 pre-2024 fights tests age and pace against division weight, prior style results, opposition and exposure. Winner Brier score on 876 later fights moved from 0.2146 to 0.2144. Small differences may be noise.</p><p>Manual scenarios adjust win log odds by up to 0.23 per fighter for notice under 28 days, 0.10 for camp changes, 0.10 for altitude preparation and 0.06 for cage size by style. Short notice and altitude also affect later rounds. Measured weight differences use 0.025 per pound, capped at five pounds. These assumptions are outside the historical test.</p></details>')
 }
 return {snapshot,previousFight,before,simple,editor,pairKey,statsTable,verdict,readScores,board:shell,remember,poll,change,toggle,save,humanCard,prices,movement,history,controls,settings,conditions,contextPanel}
})()

// League-specific score generators. No fetch, current results, betting lines or
// journal state. The worker and browser share this source and the same seed.
const SportEngines=(()=>{
 const version='Sport models 1.0'
 const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0
 const prob=x=>1/(1+Math.exp(-x))
 const stat=(t,key)=>{
  const x=t?.stats?.find(v=>key.test(String(v.label||''))||key.test(String(v.description||'')))
  const text=String(x?.value??'').replaceAll(',','').trim()
  return /^[-+]?(?:\d+\.?\d*|\.\d+)%?$/.test(text)?parseFloat(text):null
 }
 const stamp=(v,d=1)=>Number(v.toFixed(d))
 const valid=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
 const short=t=>t.abbr||t.name
 const controls={
  golf:[
   ['rounds','Rounds','',2,4,1,true],['cut','Cut after two rounds','players · full field only',20,250,1,true],
   ['form','Course fit','strokes saved / round',-5,5,.1],['wind','Wind & tee draw','strokes saved / round',-3,3,.1]
  ],
  racing:[
   ['grid','Starting place','',1,100,1],['pace','Pace gain','%',-10,10,.1],
   ['pit','Extra pit time','seconds',-20,20,1],['risk','Major issue risk','%',0,100,1]
  ],
  cricket:[
   ['overs','Overs per side','',5,20,1,true],['toss','First batting side','1 or 2',1,2,1,true],
   ['power','Powerplay change','runs / over',-4,4,.5],['finish','Death overs change','runs / over',-6,6,.5],
   ['attack','Batting depth','runs',-25,25,1],['bowl','Bowling improvement','runs saved',-25,25,1],
   ['dew','Chasing conditions','runs',-20,20,1,true]
  ],
  rugby:[
   ['territory','Territory edge','%',-25,25,5],['kick','Conversion accuracy','%',20,100,5],
   ['scrum','Scrum & lineout impact','pts',-9,9,1],['penalty','Penalties conceded','goals',0,6,1]
  ],
  lacrosse:[
   ['face','Faceoff share for first side','%',20,80,1,true],['save','Goalie save rate','%',20,80,1],
   ['extra','Extra-man chances','',0,10,1],['shoot','Possession efficiency','pp',-15,15,1]
  ],
  tennis:[
   ['in','First serves in','%',25,100,1],['first','First-serve pts won','%',35,95,1],
   ['second','Second-serve pts won','%',20,90,1],['return','Return improvement','pp',-10,10,1],
   ['fatigue','Fatigue penalty','pp',0,10,1]
  ],
  boxing:[
   ['rounds','Scheduled rounds','',4,12,1,true],['stop','Stoppages per win','%',0,100,5],
   ['work','Punch output','%',-30,30,5],['accuracy','Accuracy advantage','pp',-15,15,1],
   ['late','Late-round endurance','%',-30,30,5],['chin','Knockdown resistance','%',-30,30,5]
  ],
  basketball:[
   ['pace','Possessions per side','',55,135,1,true],['eff','Offensive efficiency','pts per 100',-20,20,1],
   ['def','Defensive improvement','pts per 100',-20,20,1],['three','Three-point share','%',15,65,1],
   ['shoot','Three-point accuracy','pp',-12,12,1],['mins','Minutes restriction','pts lost',0,18,1]
  ],
  hockey:[
   ['save','Goalie save rate','%',75,99.9,.1],['danger','High-danger chances','goals',-1.5,1.5,.1],
   ['power','Power plays','',0,10,1],['pp','Power-play conversion','%',0,60,1],['pk','Penalty kill','%',40,100,1]
  ],
  soccer:[
   ['xg','Scoring rate','goals',0,6,.1],['rotation','Lineup change','%',-35,35,5],
   ['card','Minutes playing down one','min',0,90,5],['set','Set-piece edge','goals',-.6,.6,.1],
   ['agg','Previous leg goals','',0,15,1],['corner','Corner rate','per match',0,20,.5],['book','Card rate','per match',0,12,.5]
  ],
  football:[
   ['pass','Quarterback change','pts',-8,8,1],['pressure','Protection vs. pass rush','pts',-4,4,.5],
   ['red','Red-zone TD share','pp',-15,15,5],['third','Third-down success','pp',-10,10,2],
   ['pace','Extra drives per side','',-3,3,1,true],['kick','Field goal success','pp',-15,15,5],
   ['penalty','Field position & penalties','pts',-3,3,.5]
  ],
  baseball:[
   ['era','Starter ERA','',0,12,.25],['innings','Starter length','IP',1,9,1],
   ['pen','Bullpen runs allowed','per 9',1,10,.25],['bats','Lineup vs. pitching','%',-30,30,5],
   ['park','Park run factor','%',-25,25,5,true],['glove','Defense & running','runs',-.8,.8,.1]
  ]
 }
 function specs(c){return [...(controls[c.kind]||[]),...(leagueControls[c.id]||[])]}
 const leagueControls={
  cfb:[['roster','Portal & opt-outs','pts',-15,15,1],['staff','Coaching change','pts',-6,6,1]],
  cbb:[['roster','Roster turnover','pts',-12,12,1]],
  wcbb:[['roster','Rotation depth','pts',-12,12,1]],
  collegebase:[['roster','Rotation depth','runs',-3,3,.25]],
  epl:[['load','Rotation fatigue','%',-20,0,5]],ucl:[['load','Rotation fatigue','%',-20,0,5]],
  mls:[['load','Travel & altitude','%',-20,0,5]],'liga-mx':[['load','Travel & altitude','%',-20,0,5]],
  laliga:[['load','Possession advantage','%',-20,20,5]],seriea:[['load','Tactical adjustment','%',-20,20,5]],
  bundesliga:[['load','Transitions','%',-20,20,5]],ligue1:[['load','Squad quality','%',-20,20,5]],
  nwsl:[['load','International duty','%',-20,0,5]],wnba:[['roster','Travel & player availability','pts',-9,9,1]]
 }
 function readScenario(c,options){
  const input=options.audit?{}:options.scenario||{},values={}
  for(const [key,,,lo,hi,,,] of specs(c))for(const k of [key,key+'0',key+'1']){
   if(valid(input[k],lo,hi))values[k]=input[k]
  }
  return values
 }
 function prepare({s,g,options,a,b,mu,strength,bias,rng,normal,poisson,runs}){
  const {c}=s,{kind,id}=c,audit=!!options.audit,teams=[g.a,g.b],ab=teams.map(short)
  const f=[a,b],values=readScenario(c,options)
  const scenario=Object.keys(values).length>0||!!options.adjust
  const get=(k,i='',d=0)=>values[k+i]??d
  const notes=[],readings=[],series=[],detail=[]
  const add=(name,v,u='probability')=>{if(Number.isFinite(v))readings.push([name,v,u])}
  const title=names[kind]||c.label
  const start=Date.parse(g.start)
  const rest=f.map(x=>{
   const prev=Date.parse(x.form[0]?.date),days=(start-prev)/86400000
   return valid(days,0,30)?days:null
  })
  const schedule=f.map(t=>avg(t.form.map(o=>clamp((o.oppRating??1500)-1500,-250,250)))*Math.min(1,t.form.length/8))
  const fatigue=({football:[6,.75],basketball:[1.5,1.25],baseball:[.75,.11],hockey:[1.5,.16],soccer:[3.5,.08],rugby:[6,1.5],tennis:[1.3,.08],lacrosse:[2.5,.35],cricket:[1.6,.06]})[kind]
  const restShift=rest.map(d=>fatigue&&rest.every(x=>x!=null)&&!g.dateOnly&&g.id!=='custom'&&d<fatigue[0]?fatigue[1]:0)
  const sos=(schedule[0]-schedule[1])/400*s.sigma*.3
  const bonus=[0,1].map(i=>-restShift[i]+(i?-1:1)*sos/2-(options.audit?0:clamp(Number(options.loss?.[i])||0,0,2*s.sigma)))
  const expected=mu.map((v,i)=>Math.max(.08,v+bonus[i]))
  const chance=prob(clamp(strength+bias+bonus[0]-bonus[1],-3,3))
  if(!audit){
   if(f.every(t=>t.form.length))notes.push('Average opponent rating at the time of each meeting · '+[a,b].map((t,i)=>ab[i]+' '+Math.round(avg(t.form.map(r=>r.oppRating??1500)))).join(' / ')+'.')
   if(restShift.some(Boolean))notes.push('Short turnaround · '+restShift.flatMap((v,i)=>v?[ab[i]+' '+stamp(24*rest[i])+' h']:[]).join(' / ')+'. The small fatigue adjustment is a model assumption.')
  }
  const state={version,title,scenario,notes,readings,series,detail}
  const done=()=>state
  const ctx={s,c,id,kind,g,f,teams,ab,runs,options,audit,get,notes,readings,add,state,done,rng,normal,poisson,expected,chance}
  return types[kind]?.(ctx)
 }
 const names={cricket:'Twenty20 innings',rugby:'Tries & kicking',lacrosse:'Possession & faceoffs',tennis:'Serve & return',boxing:'Round-by-round outcomes',basketball:'Possession model',soccer:'Regulation goals',hockey:'Regulation & overtime',football:'Drive simulation',baseball:'Inning simulation'}
 const types={football,baseball,basketball,hockey,soccer,tennis,boxing,cricket,rugby,lacrosse}
 function football({c,id,ab,expected,options,state,get,add,notes,done,rng,normal,runs}){
  const canadian=id==='cfl',college=id==='cfb'
  const drives=(canadian?14:college?12:11)+get('pace')
  const td=canadian?.51:college?.66:.58
  const odds=expected.map((v,i)=>{
   const pts=Math.max(4,v+get('pass',i)+get('pressure',i)+get('penalty',i)+get('roster',i)+get('staff',i))
   const share=clamp(td+(pts-(college?28:23))*.006,.36,.8)
   const m=clamp((pts-(canadian?.56:0))/((canadian?14:college?12:11)*(3+share*3.97)),.07,.86)
   const chance=clamp(m*(1+get('third',i)*.009),.04,.92)
   const six=clamp(share+get('red',i)*.01,.16,.95)
   return [chance*six,chance*(1-six)*clamp(1+get('kick',i)*.012,0,1.2)]
  })
  const series=(odds)=>{
   const r=rng()
   if(r<odds[0]){
    const extra=rng()
    return extra<.052?6:extra<.974?7:8
   }
   if(r<odds[0]+odds[1])return 3
   return canadian&&rng()<.064?1:0
  }
  const counters=new Float64Array(10)
  function draw(){
   const n=clamp(Math.round(drives+normal()*1.3),6,21)
   let x=0,y=0,hx=0,hy=0
   for(let i=0;i<n;i++){
    // For the last pair of drives, the side in front can drain the clock.
    const final=i===n-1
    if(final&&x!==y&&Math.abs(x-y)<=8){
     const lead=x>y,deficit=Math.abs(x-y)
     let score=series(odds[lead?1:0])
     if(deficit<=3&&score>=6&&rng()<.58)score=3
     else if(deficit>3&&score===3)score=rng()<.28?7:0
     if(lead)y+=score
     else x+=score
    }else{
     x+=series(odds[0]);y+=series(odds[1])
    }
    if(i===Math.floor(n*.5)-1){hx=x;hy=y}
   }
   if(x===y){
    counters[0]++
    const pts=rng()<(college?.69:.47)?7:3
    if(rng()<odds[0][0]/(odds[0][0]+odds[1][0]))x+=pts
    else y+=pts
   }
   const margin=Math.abs(x-y)
   counters[1]+=+(margin===3);counters[2]+=+(margin===7);counters[3]+=n
   counters[4]+=hx;counters[5]+=hy;counters[6]+=+(hx>hy);counters[7]+=+(hx===hy)
   return [x,y]
  }
  return {draw,finish(){
   state.title=canadian?'Three-down drive model':college?'College drive model':'Drive simulation'
   add('Drives per side',counters[3]/runs,'drives');add('Overtime',counters[0]/runs)
   add('Margin of 3',counters[1]/runs);add('Margin of 7',counters[2]/runs)
   add(ab[0]+' leads at half',counters[6]/runs);add('Tied at half',counters[7]/runs)
   for(let i=0;i<2;i++)add(ab[i]+' first half',counters[4+i]/runs,'pts')
   notes.push('Each drive can end scoreless, in a field goal or in a touchdown with a conversion attempt.'+(canadian?' Canadian scoring includes single points.':'')+' Late possessions account for the score. Overtime resolves tied simulations with a scoring drive.')
   return done()
  }}
 }
 function baseball({id,ab,teams,expected,options,audit,get,state,add,notes,done,rng,normal,poisson,runs}){
  const prior=id==='collegebase'?5.8:4.35
  const pitchers=teams.map((t,i)=>{
   const arm=!audit&&t.starter
   const era=stat(arm,/^(ERA|earned run average)$/i)
   const quality=valid(era,0,12)?era:null
   const length=get('innings',i,id==='collegebase'?4:5)
   const chosen=get('era',i,quality)
   const rate=chosen==null?0:(chosen-prior)*.48
   const relief=(get('pen',i,prior)-prior)*.65
   if(!audit&&arm?.name)notes.push(ab[i]+' listed starter · '+arm.name+(quality!=null?' · '+quality.toFixed(2)+' ERA.':'. ERA unavailable.'))
   return {rate,relief,length}
  })
  if(!audit&&teams.some(t=>!t.starter?.name))notes.push('An unlisted starter uses team form. The simulator can test a different ERA or bullpen.')
  const rates=expected.map((q,i)=>{
   const opp=pitchers[1-i]
   const base=(q*(1+get('bats',i)*.01)+get('glove',i)+get('roster',i))*(1+get('park')*.01)
   const value=(start,n)=>{
    const early=clamp(opp.length-start,0,n)
    return Math.max(.03,(base*n+opp.rate*early+opp.relief*(n-early))/9)
   }
   return [value(0,1),value(1,4),value(5,4)]
  })
  let first=0,five=0,fiveA=0,fiveB=0,extra=0,shut=0
  function draw(){
   const hx=Math.max(.14,1+.405*normal()),hy=Math.max(.14,1+.405*normal())
   let x=poisson(hx*rates[0][0]),y=poisson(hy*rates[1][0])
   first+=+(x+y>0)
   x+=poisson(hx*rates[0][1]);y+=poisson(hy*rates[1][1])
   five+=x+y;fiveA+=+(x>y);fiveB+=+(y>x)
   x+=poisson(hx*rates[0][2]);y+=poisson(hy*rates[1][2])
   if(x===y){
    extra++
    for(let i=0;i<8&&x===y;i++){
     x+=poisson(.34+rates[0][2]/4);y+=poisson(.34+rates[1][2]/4)
    }
    if(x===y){if(rng()<rates[0][2]/(rates[0][2]+rates[1][2]))x++;else y++}
   }
   shut+=+(x===0||y===0)
   return [x,y]
  }
  return {draw,finish(){
   add('Run in first inning',first/runs);add('No first-inning run',1-first/runs)
   add(ab[0]+' leads after 5',fiveA/runs);add(ab[1]+' leads after 5',fiveB/runs)
   add('Tied after 5',(runs-fiveA-fiveB)/runs);add('First five total',five/runs,'runs')
   add('Extra innings',extra/runs);add('Shutout',shut/runs)
   notes.push('Run rates vary by outing. The first inning, next four and final four use separate starter and relief weights. Extra innings resolve ties. The model assumes a nine-inning game.')
   return done()
  }}
 }
 // League-specific possessions. Correlated tempo and separate three-point
 // variation drive both scores. Overtime adds a five-minute possession block.
 function basketball({id,ab,teams,s,expected,audit,get,state,add,notes,done,rng,normal,runs}){
  const pro=id==='nba',women=id==='wnba'||id==='wcbb'
  const neutral=pro?99:id==='wnba'?79:women?70:69
  const pace=get('pace','',neutral)
  const minutes=pro?48:40
  const shares=teams.map((t,i)=>{
   const made=!audit&&stat(t,/^(3PA|A3PA|3PTA)$/i),fga=!audit&&stat(t,/^(FGA|AFGA)$/i)
   const ratio=made/fga
   const observed=valid(ratio,.15,.65)
   if(observed)notes.push(ab[i]+' · '+stamp(ratio*100)+'% of reported shot attempts are threes.')
   return get('three',i,(observed?ratio:pro?.4:women?.31:.36)*100)/100
  })
  const rates=expected.map((v,i)=>{
   const pointChange=(get('eff',i)-get('def',1-i))/100
   const roster=get('roster',i)-get('mins',i)
   return clamp((v+roster)/neutral+pointChange+shares[i]*get('shoot',i)*.025,.45,1.75)
  })
  const vol=shares.map(v=>Math.sqrt(.81+v*.60)*s.sigma/Math.sqrt(neutral))
  let ties=0,blowout=0,games=0,totalA=0,totalB=0
  const score=(n,i,noise)=>Math.max(0,Math.round(rates[i]*n+vol[i]*noise))
  function draw(){
   const n=Math.round(pace+normal()*(pro?4.1:3.8)),root=Math.sqrt(n)
   games+=n
   let a=score(n,0,root*normal()),b=score(n,1,root*normal())
   if(a===b){
    ties++
    const extra=Math.ceil(n*5/minutes)
    for(let i=0;i<6&&a===b;i++){a+=score(extra,0,Math.sqrt(extra)*normal());b+=score(extra,1,Math.sqrt(extra)*normal())}
    if(a===b){if(rng()<rates[0]/(rates[0]+rates[1]))a++;else b++}
   }
   totalA+=a;totalB+=b;blowout+=+(Math.abs(a-b)>=15)
   return [a,b]
  }
  return {draw,finish(){
   add('Possessions per side',games/runs,'');add('Overtime',ties/runs)
   for(let i=0;i<2;i++)add(ab[i]+' per 100',rates[i]*100,'pts')
   add('Margin 15+',blowout/runs)
   add('Mean total',(totalA+totalB)/runs,'pts')
   notes.push('Projected pace, scoring efficiency and three-point mix vary by league. Possessions are estimated from a league baseline. Rotation changes apply only when selected.')
   return done()
  }}
 }
 function hockey({ab,teams,expected,audit,get,state,add,notes,done,rng,poisson,runs}){
  const save=teams.map((t,i)=>{
   const keeper=!audit&&t.starter
   let v=stat(keeper,/^(SV%|save percentage|save pct)$/i)
   if(valid(v,.75,.999))v*=100
   if(keeper?.name)notes.push(ab[i]+' listed goalie · '+keeper.name+(valid(v,75,99.9)?' · '+stamp(v)+'% saves.':'.'))
   return get('save',i,valid(v,75,99.9)?v:90)
  })
  const rates=expected.map((v,i)=>{
   const power=get('power',i,3)*(get('pp',i,20)+100-get('pk',1-i,80))/200
   return clamp(v-.11+(90-save[1-i])*.16+get('danger',i)+power-.6,.14,9)
  })
  const goals=rates[0]/(rates[0]+rates[1])
  let regA=0,regB=0,shoot=0,ot=0
  function draw(){
   let x=poisson(rates[0]),y=poisson(rates[1])
   if(x===y){
    ot++
    const so=rng()<.36
    if(so)shoot++
    if(rng()<(so?.5+(goals-.5)*.4:goals))x++
    else y++
   }else{
    if(x>y)regA++;else regB++
    if(Math.abs(x-y)<=2&&rng()<.20){if(x>y)x++;else y++}
   }
   return [x,y]
  }
  return {draw,finish(){
   add(ab[0]+' in regulation',regA/runs);add(ab[1]+' in regulation',regB/runs)
   add('Overtime',ot/runs);add('Shootout',shoot/runs)
   rates.forEach((v,i)=>add(ab[i]+' regulation',v,'goals'))
   notes.push('The regulation result is separate from the full-game winner. Tight games can add an empty-net goal. Overtime and shootout chances assume regular-season rules. Estimated rates use scoring history, with optional special teams and goalie changes.')
   return done()
  }}
 }
 function soccer({ab,id,teams,expected,get,state,add,notes,done,audit,rng,poisson,runs}){
  const rates=expected.map((v,i)=>{
   const xg=audit?null:stat(teams[i],/^(xG per match|xG\/G|xG per 90)$/i)
   const observed=valid(xg,.01,5)
   if(observed)notes.push(ab[i]+' reported xG per match · '+stamp(xg,2)+'.')
   const use=get('xg',i,observed?(.45*xg+.55*v):v)
   return clamp((use+get('set',i))*(1+get('rotation',i)*.01+get('load',i)*.01)
    *(1-get('card',i)*.0045+get('card',1-i)*.004),0,8)
  })
  const agg=Number.isFinite(get('agg',0,null))&&Number.isFinite(get('agg',1,null))
  const subtotal=get('agg',0)-get('agg',1)
  let both=0,over=0,first=0,other=0,advance=0
  function draw(){
   const a=poisson(rates[0]),b=poisson(rates[1])
   both+=+(a>0&&b>0);over+=+(a+b>2)
   if(a+b){if(rng()<a/(a+b))first++;else other++}
   if(agg){
    let diff=a-b+subtotal
    if(!diff)diff=poisson(rates[0]/3)-poisson(rates[1]/3)
    if(diff>0||!diff&&rng()<.5)advance++
   }
   return [a,b]
  }
  return {draw,finish(){
   add('Both teams score',both/runs);add('Over 2.5 goals',over/runs)
   add(ab[0]+' first goal',first/runs);add(ab[1]+' first goal',other/runs)
   add('No goals',(runs-first-other)/runs)
   if(agg){add(ab[0]+' advance',advance/runs);add(ab[1]+' advance',1-advance/runs)}
   for(const [k,label] of [['corner','Corners'],['book','Cards']]){
    const rates=[0,1].map(i=>get(k,i,null))
    if(rates.every(Number.isFinite))add(label+' total',rates[0]+rates[1],'')
   }
   notes.push('Regulation goals use each competition’s scoring history. Enter both previous-leg scores to simulate qualification after extra time and an even shootout. Corners and cards require rates for both teams.')
   return done()
  }}
 }
 function cricket({ab,id,f,get,add,state,notes,done,rng,normal,runs,chance}){
  const overs=Math.round(get('overs','',20)),toss=Math.round(get('toss'))
  const start=Math.min(overs,id==='ipl'?6:4),end=Math.min(overs-start,Math.min(5,Math.floor(overs/4))),middle=overs-start-end
  const form=f.map(t=>t.form.filter(v=>valid(v.for,40,330)&&valid(v.against,40,330)))
  const recent=form.map(rows=>(rows.reduce((sum,r)=>sum+r.for+r.against,0)+8*(id==='ipl'?173:159))/(2*rows.length+8))
  const rate=avg(recent)/20,edge=clamp((chance-.5)*115,-28,28)
  const bat=[0,1].map(i=>(get('attack',i)-get('bowl',1-i)+(i?-edge:edge)*.5)/20)
  const rates=bat.map((extra,i)=>[rate+extra+get('power',i),rate+extra-.55,rate+extra+1.4+get('finish',i)])
  const sums=[0,0],power=[0,0],death=[0,0]
  let chase=0,tied=0
  function draw(){
   const first=toss?toss-1:+(rng()<.5)
   const score=[0,0]
   const pitch=normal()*.5
   for(let i=0;i<2;i++){
    const base=pitch+normal()*.75
    const phase=(j,n)=>Math.max(0,Math.round((rates[i][j]+base)*n+normal()*Math.sqrt(n)*4.65))
    const a=phase(0,start),z=phase(2,end)
    score[i]=Math.max(0,Math.round(a+phase(1,middle)+z+(i!==first?get('dew'):0)))
    sums[i]+=score[i];power[i]+=a;death[i]+=z
   }
   if(score[0]===score[1])tied++
   const winner=score[0]===score[1]?(rng()<chance?0:1):+(score[1]>score[0])
   chase+=+(first!==winner)
   return [1-winner,winner]
  }
  return {draw,finish(){
   state.title=overs+' overs · scoring phases'
   for(let i=0;i<2;i++){
    add(ab[i]+' full allocation',sums[i]/runs,'runs')
    add(ab[i]+' first '+start,power[i]/runs,'runs')
    add(ab[i]+' last '+end,death[i]/runs,'runs')
   }
   add('Chasing side wins',chase/runs);add('Tie before playoff',tied/runs)
   notes.push((toss?ab[toss-1]+' bats first in this scenario.':'Batting order is randomized.')+' Both run projections use the entire allocation, even in a chase. Short games use the selected number of overs. Official revised targets come from the match feed only.')
   return done()
  }}
 }
 function rugby({ab,expected,get,add,notes,done,rng,poisson,runs}){
  const chances=expected.map((v,i)=>Math.max(.1,(v*(1+get('territory',i)/100)+get('scrum',i))*.79/6.51))
  const counts=[0,0],fours=[0,0],kicks=[0,0]
  function score(i){
   const tries=poisson(chances[i])
   let made=0
   for(let n=0;n<tries;n++)made+=+(rng()<get('kick',i,76)/100)
   const pens=poisson(get('penalty',1-i,expected[i]*.21/3))
   counts[i]+=tries;fours[i]+=+(tries>=4);kicks[i]+=made*2+pens*3
   return tries*5+made*2+pens*3
  }
  return {draw:()=>[score(0),score(1)],finish(){
   for(let i=0;i<2;i++){
    add(ab[i]+' tries',counts[i]/runs,'');add(ab[i]+' four tries or more',fours[i]/runs);add(ab[i]+' kicking',kicks[i]/runs,'pts')
   }
   notes.push('Tries, conversions and three-point kicks are modeled separately. The simulation allows a regulation draw.')
   return done()
  }}
 }
 function lacrosse({ab,expected,get,add,notes,done,rng,normal,poisson,runs}){
  const edge=(get('face','',50)-50)*.26
  const rates=expected.map((v,i)=>clamp(v/39+get('shoot',i)*.01-(get('save',1-i,50)-50)*.005,.04,.65))
  const sums=[0,0]
  let ot=0
  function draw(){
   const n=39+normal()*3
   const scores=rates.map((v,i)=>{
    const plays=Math.max(18,Math.round(n+(i?-edge:edge)))
    sums[i]+=plays
    return poisson(Math.max(.1,plays*v+(get('extra',i,3)-3)*.35))
   })
   if(scores[0]===scores[1]){ot++;scores[+(rng()>=rates[0]/(rates[0]+rates[1]))]++}
   return scores
  }
  return {draw,finish(){
   for(let i=0;i<2;i++){add(ab[i]+' possessions',sums[i]/runs,'');add(ab[i]+' per possession',rates[i],'goals')}
   add('Overtime',ot/runs)
   notes.push('A shared pace assumption and faceoff split determine possessions. Regulation ties use sudden death.')
   return done()
  }}
 }
 function tennisFormat(c,g,options={}){
  const name=g.name||g.tournament||''
  const short=/next gen atp/i.test(name)
  const five=c.id==='atp'&&!/qualif/i.test(name+' '+(g.round||''))&&(/\b(australian open|wimbledon|u\.?s\.? open|roland garros|french open)\b/i.test(name)||short)
  const bestOf=(!options.audit&&[3,5].includes(options.bestOf)&&options.bestOf)||([3,5].includes(+g.bestOf)&&+g.bestOf)||(five?5:3)
  const surface=(!options.audit&&options.surface)||g.surface||(/wimbledon/i.test(name)?'Grass':/roland garros|french open/i.test(name)?'Clay':/australian open|u\.?s\.? open/i.test(name)?'Hard':'')
  return {bestOf,short,surface:surface?String(surface).toLowerCase():''}
 }
 function tennis({g,c,id,teams,ab,options,f,add,state,notes,get,rng,runs,chance,done}){
  const format=tennisFormat(c,g,options),{surface,short,bestOf}=format
  const target=bestOf===5?3:2,limit=short?4:6
  const court=surface==='grass'?.018:surface==='clay'?-.018:0
  const logit=Math.log(chance/(1-chance))
  const hold=point=>{
   // Probability of winning before deuce, plus all deuce continuations.
   const p=point,q=1-p,win=p**4*(1+4*q+10*q*q),deuce=20*(p*q)**3
   return win+deuce*(short?p:p*p/(p*p+q*q))
  }
  const surfaceForm=f.map(x=>surface?x.form.filter(y=>tennisFormat(c,y).surface===surface):[])
  const edge=surfaceForm.map(records=>(records.reduce((a,y)=>a+y.win,0)+4)/(records.length+8)-.5)
  const points=f.map((x,i)=>{
   const first=get('in',i,62)/100
   const p=first*get('first',i,id==='atp'?72:66)/100+(1-first)*get('second',i,id==='atp'?51:47)/100
   return clamp(p+court+(i?-1:1)*logit*.021+(edge[i]-edge[1-i])*.035-get('return',1-i)*.01-get('fatigue',i)*.01,.25,.85)
  })
  const holds=points.map(hold),tie=clamp(.5+(points[0]-points[1])/2,.1,.9)
  let games=0,tieMatches=0,decider=0,cleanA=0,cleanB=0,first=0
  function draw(){
   let x=0,y=0,server=+(rng()<.5),hadTie=0
   while(x<target&&y<target){
    let u=0,v=0
    while(true){
     if((short&&u===3&&v===3)||(!short&&u===6&&v===6)){
      hadTie=1
      let l=0,r=0
      while((Math.max(l,r)<7||Math.abs(l-r)<2)&&l+r<50){
       const side=server^(((l+r+1)>>1)&1)
       if(rng()<(side?1-points[1]:points[0]))l++
       else r++
      }
      if(l===r?rng()<tie:l>r)u++
      else v++
      server=1-server
      break
     }
     if(rng()<(server?1-holds[1]:holds[0]))u++
     else v++
     server=1-server
     if(Math.max(u,v)>=limit&&(Math.abs(u-v)>=2||short))break
    }
    if(x+y===0)first+=+(u>v)
    if(u>v)x++;else y++
    games+=u+v
   }
   tieMatches+=hadTie;decider+=+(x+y===bestOf);cleanA+=+(y===0);cleanB+=+(x===0)
   return [x,y]
  }
  return {draw,finish(){
   state.title='Best of '+bestOf+' · '+(surface||'surface unknown')
   add('Total games',games/runs,'games');add('At least one tiebreak',tieMatches/runs)
   add(ab[0]+' holds',holds[0]);add(ab[1]+' holds',holds[1])
   add(ab[0]+' breaks',1-holds[1]);add(ab[1]+' breaks',1-holds[0])
   add(ab[0]+' straight sets',cleanA/runs);add(ab[1]+' straight sets',cleanB/runs)
   add('Deciding set',decider/runs);add(ab[0]+' first set',first/runs)
   notes.push('Service-point rates use tour priors and the matchup. Holds include deuce probabilities. Tiebreaks simulate individual points. '+(short?'This event uses short sets.':'Standard sets use a tiebreak at 6–6.')+' Match format comes from the feed, recognized event or simulator. Other events default to best of three.')
   if(surface)notes.push('Recorded matches on this surface · '+ab.map((v,i)=>v+' '+surfaceForm[i].length).join(' / ')+'.')
   return done()
  }}
 }
 function boxing({g,teams,ab,f,audit,get,state,add,notes,done,rng,runs,chance}){
  const rounds=Math.round(get('rounds','',valid(+g.rounds,4,12)?+g.rounds:10))
  const finish=f.map((x,i)=>{
   const historic=x.form.filter(row=>row.win===1&&/\b(?:T?KO|UD|MD|SD|PTS|RTD|D|W)\d+/i.test(row.status||''))
   const wins=!audit&&parseInt(teams[i].record,10),knockouts=!audit&&stat(teams[i],/^Knockouts$/i)
   const ratio=wins>0&&valid(knockouts,0,wins)?(knockouts+3)/(wins+6):(historic.filter(y=>/T?KO|RTD/i.test(y.status)).length+3)/(historic.length+6)
   if(!audit)notes.push(ab[i]+' · '+(wins>0&&valid(knockouts,0,wins)?knockouts+' stoppages in '+wins+' wins':historic.length+' classified previous wins')+'.')
   return clamp(get('stop',i,100*ratio)/100*(1-get('chin',1-i)*.01),0,.98)
  })
  const odds=[0,1].map(i=>get('work',i)*.009+get('accuracy',i)*.025+get('late',i)*rounds*.00065)
  const p=prob(Math.log(chance/(1-chance))+odds[0]-odds[1])
  const counts=Array.from({length:rounds},()=>[0,0]),tally=[0,0],cards=[0,0]
  function draw(){
   const win=+(rng()>=p)
   let stop=false
   for(let i=0;i<rounds;i++){
    const rate=1-Math.pow(1-finish[win],(.6+.8*(i+.5)/rounds)*(1+get('late',win)*.01*(i+1)/rounds)/10)
    if(rng()<rate){counts[i][win]++;tally[win]++;stop=true;break}
   }
   if(!stop)cards[win]++
   return [1-win,win]
  }
  return {draw,finish(){
   state.title=rounds+' rounds · stoppage model'
   for(let i=0;i<2;i++){add(ab[i]+' stoppage',tally[i]/runs);add(ab[i]+' on cards',cards[i]/runs)}
   add('Goes the distance',(cards[0]+cards[1])/runs)
   add('Ends in first half',counts.slice(0,Math.floor(rounds/2)).reduce((a,z)=>a+z[0]+z[1],0)/runs)
   state.series=counts.map((r,i)=>['R'+(i+1),(r[0]+r[1])/runs])
   state.detail=[['Stoppage',ab[0],ab[1]],...counts.map((r,i)=>['Round '+(i+1),...r.map(x=>stamp(100*x/runs,1)+'%')])]
   notes.push('The round chart shows the chance of a stoppage by either boxer. Career or historical stoppage rates use a 50% prior weighted as six wins.'+(!g.rounds?' Scheduled distance unavailable. Default is ten rounds.':''))
   return done()
  }}
 }
 // Derive projections exclusively from dated individual logs. Never merge player
 // totals from other roles and never use the game being forecast as an input.
 function player(c,athlete,cutoffMs=Date.now()){
  const seen=new Set(),rows=new Map()
  const before=Math.min(cutoffMs,Date.now())
  const logs=(athlete?.logs||[]).filter(r=>Date.parse(r.date)<before&&Array.isArray(r.stats)&&!(/cancel|postpone|suspend|DNP/i.test(r.result||'')))
   .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))
  for(const r of logs){
   const key=r.id||r.date+'|'+r.opponent
   if(seen.has(key))continue
   seen.add(key)
   const get=re=>stat(r,re)
   const push=(label,v)=>{
    if(!Number.isFinite(v)||Math.abs(v)>1500)return
    const row=rows.get(label)||{label,at:r.date,values:[]}
    if(row.values.length>=20)return
    row.values.push(v);rows.set(label,row)
   }
   const basic=items=>{for(const [k,re] of items)push(k,get(re))}
   if(c.kind==='basketball'){
    const points=get(/^(PTS|Points)$/i),boards=get(/^(REB|Rebounds)$/i),assists=get(/^(AST|Assists)$/i)
    basic([['points',/^PTS$/i],['rebounds',/^REB$/i],['assists',/^AST$/i],['minutes',/^MIN$/i],['steals',/^STL$/i],['blocks',/^BLK$/i]])
    if([points,boards,assists].every(Number.isFinite))push('points rebounds assists',points+boards+assists)
    const major=[points,boards,assists,get(/^STL$/i),get(/^BLK$/i)]
    if(major.every(Number.isFinite)){
     const doubles=major.filter(v=>v>=10).length
     push('double double',+(doubles>=2));push('triple double',+(doubles>=3))
    }
    const three=String(r.stats.find(v=>/^(3PT|3PM|3FG|3FGM)$/i.test(v.label))?.value??'').match(/^(\d+)(?:[-/]\d+)?$/)
    if(three)push('three pointers made',+three[1])
   }else if(c.kind==='football'){
    basic([['passing yards',/^pass(ing)? (yds|yards)$/i],['rushing yards',/^rush(ing)? (yds|yards)$/i],
     ['receiving yards',/^rec(e|eiving)? (yds|yards)$/i],['receptions',/^REC$/i],['targets',/^(TGTS|receiving targets)$/i],
     ['carries',/^(CAR|rushing attempts)$/i],['passing touchdowns',/^pass(ing)? (td|touchdowns)$/i]])
    const scores=[get(/^rush(ing)? (td|touchdowns)$/i),get(/^rec(e|eiving)? (td|touchdowns)$/i)]
    if(scores.some(Number.isFinite))push('anytime touchdown',+scores.some(v=>v>0))
   }else if(c.kind==='baseball'){
    const pitcher=get(/^IP$/i)!=null
    if(pitcher)push('strikeouts',get(/^(SO|K|strikeouts)$/i))
    else if(get(/^AB$/i)!=null){
     const bases=[/^H$/i,/^2B$/i,/^3B$/i,/^HR$/i].map(get)
     basic([['hits',/^H$/i],['home runs',/^HR$/i],['runs',/^R$/i],['runs batted in',/^RBI$/i]])
     if(bases.every(Number.isFinite))push('total bases',bases[0]+bases[1]+2*bases[2]+3*bases[3])
    }
   }else if(c.kind==='hockey'||c.kind==='soccer'||c.kind==='lacrosse'){
    basic([['goals',/^G$/i],['assists',/^A$/i],['shots on goal',c.kind==='hockey'?/^(S|SOG)$/i:/^SOG$/i],['points',/^PTS$/i],['saves',/^(SV|Saves)$/i]])
    if(c.kind==='soccer')basic([['shots',/^SHOT$/i],['yellow cards',/^YC$/i]])
   }else if(c.kind==='cricket')basic([['runs',/^Runs$/i],['wickets',/^Wickets$/i],['sixes',/^6s$/i]])
   else if(c.kind==='rugby')basic([['tries',/^tries$/i],['points',/^pts$/i]])
  }
  return [...rows.values()].filter(r=>r.values.length>=5).map(r=>{
   const n=r.values.length,w=r.values.map((_,j)=>Math.pow(.94,j))
   return {...r,n,mean:r.values.reduce((t,v,j)=>t+v*w[j],0)/w.reduce((t,v)=>t+v,0)}
  })
 }
 function over(row,line){
  if(!Array.isArray(row?.values)||row.values.length<5||!Number.isFinite(line))return null
  let total=1,above=.5,equal=0
  row.values.forEach((v,i)=>{
   const weight=Math.pow(.94,i)
   total+=weight;if(v>line)above+=weight;else if(v===line)equal+=weight
  })
  return {p:above/total,push:equal/total}
 }
 // Field simulations use only prior completed events. Qualifying is a
 // pre-race observation, distinct from the official starting grid.
 function fieldModel(c,entrants,options={}){
  const racing=c.kind==='racing',event=options.g||{},manual=options.manual||{}
  const n=entrants.length,order=new Map((event.field||[]).map(x=>[String(x.id),x]))
  const size=Math.max(2,event.field?.length||Math.max(n,...entrants.map(p=>p.finishes[0]?.n||20)))
  const baseNoise=({nascar:1.26,indycar:1.04,f1:.89})[c.id]||1
  const incident=({nascar:.105,indycar:.085,f1:.07})[c.id]||.08
  const finishMax=clamp(options.window||12,3,20)
  const roster=entrants.map((p,i)=>{
   const recent=p.finishes.filter(x=>!event.start||Date.parse(x.date)<Date.parse(event.start)).slice(0,finishMax)
   const x=order.get(String(p.id))||{}
   const adj=manual[p.id]||{}
   const input=(key,lo,hi,def)=>valid(adj[key],lo,hi)?adj[key]:def
   const fieldShare=(recent.reduce((s,y)=>s+(y.n-y.r)/(y.n-1),0)+1.5)/(recent.length+3)
   const course=recent.filter(y=>event.venue&&event.venue===y.venue)
   const courseForm=(course.reduce((s,y)=>s+(y.n-y.r)/(y.n-1),0)+2)/(course.length+4)
   const scoreGap=recent.flatMap(y=>y.relative||[])
   const strokes=scoreGap.reduce((s,x)=>s+x,0)/(scoreGap.length+10)
   const point=input('grid',1,100,x.qualifying)
   const grid=valid(point,1,100)&&Number.isInteger(point)?(.5-(point-1)/(Math.max(size,point)-1)):0
   const laps=recent.map(x=>x.lapPace).filter(Number.isFinite)
   const lapPace=clamp(laps.reduce((s,v)=>s+v,0)/(laps.length+1),-2,2)
   const pace=(fieldShare-.5)*3.55+(courseForm-.5)*.8+grid*(c.id==='f1'?1.8:.8)+(lapPace+input('pace',-10,10,0))*.18-input('pit',-20,20,0)*.03
   const risk=input('risk',0,100,incident*100)/100
   const ability=(fieldShare-.5)*2.85+clamp(strokes,-2,2)*.60+(courseForm-.5)*1.3+input('form',-5,5,0)+input('wind',-3,3,0)
   return {i,pace,risk,ability,strokes,qualifying:x.qualifying,first:0,top:0,podium:0,ten:0,twenty:0,cut:0,history:recent.length}
  })
  return {
   *trials(runs,rng){
    const rounds=valid(manual.rounds,2,4)&&Number.isInteger(manual.rounds)?manual.rounds:4
    const cut=!racing&&valid(manual.cut,20,n-1)&&Number.isInteger(manual.cut)&&rounds>2?manual.cut:0
    const normal=()=>Math.sqrt(-2*Math.log(rng()))*Math.cos(6.28318530718*rng())
    for(let k=0;k<runs;k++){
     if((k&15)===0)yield k/runs
     if(racing){
      const caution=rng()<(c.id==='nascar'?.63:c.id==='indycar'?.48:.30)
      for(const x of roster){
       const trouble=rng()<x.risk
       x.value=(caution?.82:1)*x.pace+normal()*baseNoise-(trouble?4.5:0)
      }
     }else{
      for(const x of roster)x.value=x.ability*2+normal()*3.9
      if(cut)roster.sort((a,b)=>b.value-a.value)
      for(let i=0;i<n;i++){
       const x=roster[i]
       if(cut&&i>=cut){x.value-=120;continue}
       x.cut++
       if(rounds>2)x.value+=x.ability*(rounds-2)+normal()*2.8*Math.sqrt(rounds-2)
      }
     }
     roster.sort((a,b)=>b.value-a.value)
     roster[0].first++
     for(let i=0;i<Math.min(20,n);i++){
      const x=roster[i]
      if(i<3)x.podium++
      if(i<5)x.top++
      if(i<10)x.ten++
      x.twenty++
     }
    }
    return roster.map(x=>({...entrants[x.i],win:x.first/runs,podium:x.podium/runs,top:x.top/runs,ten:x.ten/runs,twenty:x.twenty/runs,cut:cut?x.cut/runs:null,strokes:x.strokes,qualifying:x.qualifying,starts:x.history})).sort((a,b)=>b.win-a.win)
   }
  }
 }
 // Pairwise dynamic programming evaluates every surviving team. Weighted
 // bracket paths are exact for the given neutral-court probabilities.
 function bracket(teams,locked={}){
  if(teams.length!==64||new Set(teams.map(t=>t.id)).size!==64)return []
  const row=teams.map((t,i)=>({i,team:t,advance:[],p:1}))
  for(let k=0;k<6;k++){
   const half=2**k
   for(let off=0;off<64;off+=half*2){
    const left=row.slice(off,off+half),right=row.slice(off+half,off+2*half)
    for(const [group,opp] of [[left,right],[right,left]])for(const x of group){
     const lock=k===0?locked[off]:null
     if(lock!=null)x.advance.push(+(x.i===lock))
     else x.advance.push(x.p*opp.reduce((sum,y)=>sum+y.p*prob((x.team.rating-y.team.rating)/183),0))
    }
   }
   for(const x of row)x.p=x.advance[k]
  }
  return row
 }
 return {prepare,specs,stat,version,player,over,tennisFormat,bracket,fieldModel}
})()

// The scheduled bout is the unit of prediction. Alternative outcomes stay in
// the ledger, with only the top call per market and bout counted for learning.
const IRLMMA=(()=>{
 const sum=vs=>vs.reduce((a,b)=>a+b,0)
 const methodNames=['KO/TKO','Submission','Decision']
 const labels=['KO/TKO/DQ','Submission','Decision','Stoppage']
 const clean=s=>String(s||'').replace(/[łŁ]/g,'l').replace(/[đĐ]/g,'d').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')
 const cols=rows=>rows[0].map((_,j)=>sum(rows.map(row=>row[j])))
 const scale=(values,total)=>{const s=sum(values);return values.map(v=>s?v*total/s:total/values.length)}
 // Balance a joint distribution to its two sets of calibrated margins.
 // This keeps all six winner/method outcomes and every round hazard coherent.
 function balance(matrix,rowTotals,columnTotals){
  let rows=matrix.map(row=>row.slice())
  for(let i=0;i<64;i++){
   const totals=cols(rows)
   rows=rows.map((row,k)=>scale(row.map((v,j)=>v*columnTotals[j]/Math.max(totals[j],1e-20)),rowTotals[k]))
   if(cols(rows).every((v,j)=>Math.abs(v-columnTotals[j])<1e-12))break
  }
  return rows
 }
 function paths(m){
  let active=1
  return m.hazards.map(h=>{
   const row=h.slice(0,4).map(v=>v*active)
   active*=h[4]
   return row
  })
 }
 function calibrate(m,learn){
  if(!m||!learn?.markets||!['Moneyline','Winner by method','Method','Distance','Finish round'].some(k=>IRLLearn.change(learn,k)))return m
  const p=IRLLearn.adjust(learn,'Moneyline',m.p)
  const joint=IRLLearn.vector(learn,'Winner by method',m.wins.flat())
  const how=IRLLearn.vector(learn,'Method',m.methods)
  const distance=IRLLearn.adjust(learn,'Distance',m.methods[2])
  // The method and distance markets both estimate decision probability.
  // Average the two when both have enough evidence to adjust it.
  const decisionMass=!IRLLearn.change(learn,'Distance')?how[2]:
   !IRLLearn.change(learn,'Method')?distance:(distance+how[2])/2
  const targets=[...scale(how.slice(0,2),1-decisionMass),decisionMass]
  const wins=balance([joint.slice(0,3),joint.slice(3)],[p,1-p],targets)
  const methods=cols(wins),decision=wins[0][2]/methods[2]
  const stops=wins.flatMap(r=>r.slice(0,2))
  const timing=scale(IRLLearn.vector(learn,'Finish round',scale(m.timing,1)),sum(stops))
  const parts=balance(paths(m),timing,stops)
  let alive=1
  const hazards=parts.map((row,i)=>{
   const h=row.map(v=>v/alive)
   alive-=timing[i]
   return [...h,Math.max(0,1-sum(h))]
  })
  const remaining=[]
  for(let i=hazards.length-1;i>=0;i--){
   const h=hazards[i]
   remaining[i]=h[0]+h[1]+h[4]*(remaining[i+1]??decision)
  }
  return {...m,p,wins,m:wins.map(row=>scale(row,1)),methods,decision,hazards,remaining,timing}
 }
 function forecasts(board,model,props,learning={}){
  const events=[],now=Date.now()
  for(const c of board?.cards||[]){
   if(!c.id||!(Date.parse(c.date)>now)||!c.fights?.length)continue
   const rows=[],bouts=[],quotes=[],seen=new Set(),card=[]
   for(const source of c.fights){
    if(!source.id||!source.aid||!source.bid||String(source.aid)===String(source.bid)||seen.has(String(source.id)))continue
    const f={...source,event:c.id,date:c.date}
    const pair=model.sides(f)
    if(pair.some(z=>!z)||pair[0]===pair[1])continue
    const raw=model.forecast(f)
    if(!raw||!Number.isFinite(raw.p))continue
    const m=calibrate(raw,learning),base=model.priceForecast(f)
    const id=String(f.id),names=[f.a,f.b],matchup=names.join(' vs ')
    const n=m.hazards.length,ids=[String(f.aid),String(f.bid)]
    seen.add(id)
    card.push(f)
    const shadow=model.shadow?.(f,pair,raw,now)
    bouts.push({id,n,names,ids,uids:pair.map(z=>z.id||null),...(shadow?{shadow}:{})})
    const local=(Array.isArray(props)?props:props?.quotes||[]).filter(q=>q.book==='DraftKings'&&q.id===f.id&&q.aid===f.aid&&q.bid===f.bid&&Date.parse(q.asof)<=now)
    quotes.push(...local)
    if(f.book==='DraftKings'&&f.odds?.length===2&&Date.parse(f.asof)<=now){
     f.odds.forEach((odds,j)=>quotes.push({id:f.id,aid:f.aid,bid:f.bid,book:f.book,j,method:-1,odds,asof:f.asof}))
    }
    const price=(j,k)=>{
     const values=local.filter(q=>q.j===j&&q.method===k).map(q=>q.odds)
     const o=values.length?new Set(values).size===1?values[0]:null:
      f.book==='DraftKings'&&Date.parse(f.asof)<=now?(k===-1?f.odds?.[j]:f.props?.[k]?.[j]):null
     return Number.isInteger(o)&&Math.abs(o)>=100?{price:o}:{}
    }
    function group(market,probs,initial,describe,secondary=false){
     const best=probs.indexOf(Math.max(...probs))
     probs.forEach((p,i)=>{
      if(!Number.isFinite(p)||p<0||p>1)return
      const other=secondary||i!==best
      rows.push({key:id+':'+market+':'+i,fight:id,matchup,market,p,...describe(i),
       ...(other?{secondary:true}:{}),...(initial&&initial[i]!==p?{raw:initial[i]}:{})})
     })
    }
    const ml=j=>({pick:names[j],j,method:-1,...price(j,-1)})
    const byMethod=i=>{
     const j=Math.floor(i/3),method=i%3
     return {pick:names[j]+' · '+labels[method],j,method,...price(j,method)}
    }
    group('Moneyline',[m.p,1-m.p],[raw.p,1-raw.p],ml)
    group('Method',m.methods,raw.methods,k=>({pick:methodNames[k],method:k}))
    group('Distance',[m.methods[2],1-m.methods[2]],[raw.methods[2],1-raw.methods[2]],
     i=>({pick:i?'Inside distance':'Goes the distance',method:4+i}))
    group('Winner by method',m.wins.flat(),raw.wins.flat(),byMethod)
    group('Finish round',scale(m.timing,1),scale(raw.timing,1),i=>({pick:'R'+(i+1)+' if stopped',method:10+i}))
    group('Win by stoppage',m.wins.map(row=>row[0]+row[1]),raw.wins.map(row=>row[0]+row[1]),
     j=>({pick:names[j]+' · Stoppage',j,method:3}),true)
    const finishByRound=x=>paths(x).flatMap(([a,b,c,d])=>[a+b,c+d])
    group('Win in round',finishByRound(m),finishByRound(raw),i=>({pick:names[i%2]+' · Finish in R'+(1+(i>>1)),j:i%2,method:10+(i>>1)}),true)
    if(base){
     group('Baseline ML',[base.p,1-base.p],null,ml,true)
     group('Baseline props',base.m.flatMap((row,j)=>row.map(p=>p*(j?1-base.p:base.p))),null,byMethod,true)
    }
   }
   // Capture the same card-level blended forecasts and ranked combinations as
   // the cash screen, independent of any personal journal or manual quote.
   if(model.report&&card.length&&quotes.length){
    const report=model.report(card,quotes,learning)
    for(const t of report.candidates){
     const l=t.legs[0]
     if(!l.calibrated)continue
     const market=l.method===-1?'DK blend ML':'DK blend props'
     rows.push({key:'blend:'+t.key,market,secondary:true,pick:l.name,p:t.p,fight:String(l.id),
      matchup:l.a+' vs '+l.b,j:l.j,method:l.method,...(l.odds?{price:l.odds}:{})})
    }
    for(const t of [...report.doubles,...report.trebles]){
     rows.push({key:'parlay:'+t.key,market:'Parlay',secondary:true,p:t.p,pick:t.legs.map(l=>l.name).join(' + '),
      legs:t.legs.map(l=>({fight:String(l.id),method:l.method,j:l.j}))})
    }
   }
   if(rows.length)events.push({id:String(c.id),title:c.name,start:c.date,bouts,rows})
  }
  return events
 }
 const methodIndex=s=>/ko|knockout/i.test(s)?0:/sub/i.test(s)?1:/dec|points/i.test(s)?2:/\bdq\b|disqual/i.test(s)?3:null
 function classify(f,side,names){
  if(f.w===null||/overturn|no contest/i.test(f.method))return {void:true,actual:'No contest'}
  const j=f.w===1?side:f.w===-1?1-side:null,k=methodIndex(f.method)
  if(j===null&&f.w!==0)return null
  const name=j===null?'Draw':names[j]
  const actual=[name,f.method,f.r?'R'+f.r:''].filter(Boolean).join(' · ')
  const timed=Number.isInteger(f.r)&&Number.isFinite(f.t)&&[3,5].includes(f.n)
  const full=timed?f.r===f.n&&f.t===300:k===2&&!/tech/i.test(f.method)?true:k!==null&&k!==2?false:null
  return {j,k,draw:f.w===0,r:f.r||null,n:f.n,full,actual,elapsed:timed&&f.r>0&&f.r<=f.n&&f.t>=0&&f.t<=300?(f.r-1)*300+f.t:null}
 }
 function fromStats(b,db,pool){
  const matches=(i,j)=>{
   const a=db.fighters[i]
   if(!a)return false
   if(b.uids[j]&&a.id)return b.uids[j]===a.id
   const who=clean(b.names[j])
   return !!who&&[a.name,a.alias].some(name=>clean(name)===who)
  }
  const found=[]
  for(const f of pool)for(const j of [0,1]){
   if(matches(f.a,j)&&matches(f.b,1-j))found.push({f,j})
  }
  if(found.length!==1)return null
  const {f,j}=found[0]
  const out=classify(f,j,b.names)
  return out&&{...out,historyId:'stats-'+db.events[f.e].id}
 }
 function results({historyDB:db,scoreboard,events=[]}){
  const output=[]
  for(const event of events){
   if(!event.bouts?.length||!(Date.parse(event.start)<=Date.now()))continue
   const id=String(event.id),near=d=>Math.abs(Date.parse(d)-Date.parse(event.start))<=36*36e5
   const card=scoreboard?.cards?.find(x=>x.id===id&&near(x.start))
   const dates=new Set()
   db?.events?.forEach((e,i)=>{if(near(e.date+'T12:00:00Z'))dates.add(i)})
   const pool=dates.size?db.fights.filter(f=>dates.has(f.e)):[]
   const outcomes={}
   for(const b of event.bouts){
    const espn=card?.fights.find(x=>x.id===b.id)
    if(card?.cancelled||espn?.cancelled){
     outcomes[b.id]={void:true,actual:'Cancelled'}
     continue
    }
    if(espn?.ids?.length===2&&!b.ids.every(i=>espn.ids.includes(i))){
     outcomes[b.id]={void:true,actual:'Matchup changed'}
     continue
    }
    const exact=fromStats(b,db,pool)
    if(exact){outcomes[b.id]=exact;continue}
    const wins=(scoreboard?.rows||[]).filter(x=>x.event===id&&x.id===b.id&&near(x.date)&&
     b.ids.includes(x.winner)&&b.ids.includes(x.loser)&&x.winner!==x.loser)
    const official=espn?.result&&classify(espn.result,b.ids.indexOf(espn.ids[0]),b.names)
    if(official&&(!wins.length||b.ids[official.j]===wins[0].winner)){
     outcomes[b.id]=official
    }else if(!official&&wins.length===1){
     const j=b.ids.indexOf(wins[0].winner)
     outcomes[b.id]={j,actual:b.names[j]+' won'}
    }
   }
   const all=Object.values(outcomes)
   const ids=[...new Set(all.map(a=>a.historyId).filter(Boolean))]
   // A final main event, a completed card, or post-event UFCStats record
   // is required. A single prelim result must never close a live card.
   if(!(card?.final||card?.cancelled||ids.length||!card&&all.length===event.bouts.length))continue
   output.push({id,title:event.title,start:card?.start||event.start,outcomes,historyId:ids.length===1?ids[0]:null,
    summary:card?.cancelled?'Event cancelled':all.length+' of '+event.bouts.length+' bouts reported'+(all.length?' · '+all[0].actual:'')})
  }
  return output
 }
 function history(db,limit=12){
  if(!db?.events?.length)return []
  const cards=new Map()
  for(let i=db.events.length-1;i>=0&&cards.size<limit;i--){
   const e=db.events[i],start=e.date+'T12:00:00Z'
   if(!(Date.parse(start)<Date.now()))continue
   cards.set(i,{id:'stats-'+e.id,title:e.name,start,summary:'',count:0})
  }
  for(const f of db.fights){
   const card=cards.get(f.e)
   if(!card)continue
   const out=classify(f,0,[db.fighters[f.a].name,db.fighters[f.b].name])
   card.count++
   card.summary=card.count+' bouts'+(out?' · '+out.actual:'')
  }
  return [...cards.values()].filter(x=>x.count)
 }
 function grade(event,result){
  const pending=actual=>({status:'pending',actual:actual||'Awaiting result'})
  const settled=(ok,actual)=>({status:ok?'hit':'miss',actual})
  function assess(row){
   const o=result?.outcomes?.[row.fight]
   if(!o)return pending()
   const {actual,j,k,r,full}=o,method=row.method
   if(o.void)return {status:'void',actual}
   if(method===-1)return o.draw?{status:'push',actual}:settled(j===row.j,actual)
   if(method===4||method===5)return full==null?pending(actual+' · Awaiting time'):settled(full===(method===4),actual)
   if(o.draw)return {status:row.j==null?'void':'miss',actual}
   if(k==null)return pending(actual+' · Awaiting method')
   if(row.market==='Finish round'&&k===2)return {status:'void',actual:actual+' · No stoppage'}
   if(row.market==='Method'&&k===3)return {status:'void',actual}
   if(method>=10){
    if(o.n&&event.bouts.find(b=>b.id===row.fight)?.n!==o.n)return {status:'void',actual:actual+' · Round count changed'}
    if(!r)return pending(actual+' · Awaiting round')
    return settled((row.j==null||j===row.j)&&k!==2&&r===method-9,actual)
   }
   return settled((row.j==null||j===row.j)&&(method===3?k!==2:method===k||method===0&&k===3),actual)
  }
  return event.rows.map(row=>{
   if(!row.legs)return {...row,...assess(row)}
   const legs=row.legs.map(assess)
   // A void leg changes the parlay itself, invalidating its original forecast.
   const status=['void','pending','miss'].find(s=>legs.some(l=>l.status===s))||
    (legs.some(l=>l.status==='push')?'void':'hit')
   return {...row,status,actual:legs.map(l=>l.actual).join(' + ')}
  })
 }
 return {calibrate,forecasts,results,grade,history}
})()

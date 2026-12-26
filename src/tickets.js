// Read-only projections of tickets. A feed result never settles a journal entry.
const TicketDesk=(()=>{
 let includeHedge=true,use=null,custom={},manual={},scores={rows:[]},overrides={},lastChoices=[],lastLegs=[],counter=0
 try{overrides=JSON.parse(accountStorage.getItem('fl-leg-review-v1')||'{}')||{}}catch{}
 const key=(id,l)=>[id,l.id,l.j,l.method,l.name,l.odds].join('|')
 const played=t=>['Open','Draft'].includes(t.status)
 function tickets(){
  const list=journal.tickets.filter(t=>played(t)&&DKProjection.allowed(t)).map(t=>({...t,key:String(t.id)}))
  if(DKProjection.compatible(slip))list.push({book:'DraftKings',key:'slip',legs:slip,stake,d:calc().d,status:'Slip'})
  return list.concat(Object.values(custom))
 }
 function choose(){
  const list=tickets()
  if(use===null)use=new Set(list.filter(t=>t.status==='Open').map(t=>t.key))
  return list
 }
 function statusOf(t,l){
  const k=key(t.key,l)
  if(overrides[k])return {value:overrides[k],source:'Your update'}
  if(l.method!==-1||!l.a||!l.b)return {value:'pending',source:'Manual'}
  const r=scores.rows?.find(x=>x.id===l.id&&(!l.event||l.event===x.event))
  if(r){
   const ordered=l.aid&&l.bid?[r.winner,r.loser].map(v=>[l.aid,l.bid].indexOf(v)):r.names.map(v=>[norm(l.a),norm(l.b)].indexOf(norm(v)))
   if(ordered[0]>=0&&ordered[1]===1-ordered[0])return {value:ordered[0]===l.j?'won':'lost',source:'ESPN final'}
  }
  const z=resolve(l.a),other=resolve(l.b)
  if(z&&other&&l.date){
   const b=z.bouts.find(x=>x.opp===other.i&&Math.abs(Date.parse(x.date)-Date.parse(l.date))<=36*3600000)
   if(b&&[1,-1].includes(b.res))return {value:(b.res===1)===(l.j===0)?'won':'lost',source:'UFCStats'}
  }
  return {value:'pending',source:'Tracking'}
 }
 const vs=l=>l.a+' vs '+l.b
 function prepare(t){
  const legs=t.legs.map(leg=>{
   const l=ProfitDesk.snapshotLeg(leg)
   const status=statusOf(t,l)
   return {...l,status:status.value,report:status.source}
  })
  return {...t,book:'DraftKings',legs}
 }
 function view(data,bank,limits){
  lastChoices=choose().map(prepare)
  const taken=lastChoices.filter(t=>use.has(t.key))
  lastLegs=[]
  let controls=lastChoices.map((t,i)=>{
   const on=use.has(t.key),k=t.legs.length
   return '<article class="opTicket"><div class="opTicketHead"><label><input type="checkbox" '+(on?'checked':'')+' onchange="TicketDesk.toggle('+i+',this.checked)"><span>'+esc(t.status)+' · '+(k===1?'Single':k+' legs')+' · '+dollars(t.stake)+'<small>'+esc(t.legs.map(l=>l.name).join(' + '))+'</small></span></label>'+
    (custom[t.key]?btn('Remove','TicketDesk.drop('+i+')','text'):btn('Only this','TicketDesk.only('+i+')','text'))+'</div>'+
    (on?t.legs.map(l=>{
     const n=lastLegs.push({l,t})-1
     return '<div class="opLeg"><span>'+esc(l.name)+' '+am(l.odds)+'<small>'+esc(l.report)+' · '+esc(l.status)+(l.report==='Tracking'&&Date.parse(l.date)<=Date.now()?' · confirm status':'')+'</small></span><select aria-label="Result for '+esc(l.name)+'" onchange="TicketDesk.mark('+n+',this.value)">'+opts([['','Auto'],['pending','Pending'],['won','Won'],['lost','Lost'],['void','Void']],overrides[key(t.key,l)]||'')+'</select><b class="'+(l.status==='won'?'green':l.status==='lost'?'red':'')+'">'+esc(l.status)+'</b></div>'
    }).join(''):'')+'</article>'
  }).join('')
  if(!lastChoices.length)controls=sub('Choose a moneyline below, or build a parlay in the payout calculator. Open DraftKings bets appear here automatically.')
  const intro='<div class="panel opTracker"><div class="sectiontitle"><h3>My DraftKings tickets</h3>'+btn('Build a ticket',"switchBets('Slip')",'text','plus')+'</div>'+controls+
   (journal.tickets.some(t=>played(t)&&!DKProjection.allowed(t))?sub('Only confirmed DraftKings tickets are shown. Earlier entries remain in the journal.')+btn('View journal',"switchBets('Journal')",'text'):'')+
   '<div class="opMini">Use up to six unresolved fights. ESPN finals and recorded UFC results update matched moneylines. Confirm them against your ticket. Props and unavailable results need a manual update. This does not settle the journal.</div>'+quickEntry(data)+'</div>'
  if(!taken.length)return {head:intro,tickets:[],message:'No selected tickets',detail:'Choose a ticket to see its remaining outcomes and any final-leg hedge.'}
  const set=new Map()
  for(const t of taken)for(const l of t.legs){
   const id=String(l.id),names=[norm(l.a),norm(l.b)].join('|')
   if(!l.a||!l.b||set.has(id)&&set.get(id)!==names)return {head:intro,error:'The same fight has different opponents or an unknown order. Select the matching tickets only.'}
   set.set(id,names)
  }
  const preview=taken.filter(t=>t.status!=='Open').reduce((total,t)=>total+Number(t.stake),0)
  const remaining=Math.max(0,Math.floor((bank-preview)*100+1e-7)/100)
  let results
  try{results=Settlement.evaluate(taken)}catch(e){return {head:intro,error:e.message}}
  const out={head:intro,preview,tickets:taken,base:results,message:'Ticket outlook',detail:'All selected stakes are included in the result. Drafts and slip selections are hypothetical.'}
  if(preview>bank){out.detail='Selected draft stakes exceed available cash. No additional stake is suggested.';return out}
  if(!results.states.length){out.message='No remaining legs';out.detail='Confirm settlement at DraftKings. The journal has not changed.';return out}
  if(results.states.length!==1){out.detail='There are '+results.states.length+' fights still open. Select a single ticket to isolate its final leg, or update results as fights finish.';return out}
  const id=results.states[0].id
  const l=taken.flatMap(t=>t.legs).find(q=>String(q.id)===id&&q.status==='pending')
  const row=data.rows.find(r=>r.f.id===id&&norm(r.f.a)===norm(l.a)&&norm(r.f.b)===norm(l.b)&&(!l.aid||r.f.aid===l.aid)&&(!l.bid||r.f.bid===l.bid))
  const prices=row&&limits.DraftKings!==0?row.sides.map(a=>a.filter(q=>q.book==='DraftKings'&&MoneyMath.fresh(q.asof))):[[],[]]
  const own=manual[id]
  if(own?.book==='DraftKings'&&own.names===vs(l)&&MoneyMath.fresh(own.asof)&&limits[own.book]!==0){
   prices[own.j]=[{...own,max:limits[own.book]??remaining},...prices[own.j].filter(p=>p.book!==own.book)]
  }
  out.head+='<div class="panel opHedge"><h3>Last fight · '+esc(vs(l))+'</h3><p class="opMini">A current opposing moneyline can balance the two winner outcomes. Once the card begins, enter a live DraftKings offer. Verify previous legs before using a projection.</p>'+
    '<div class="opFields"><label>Winner<select id="opLiveSide">'+opts([['0',l.a],['1',l.b]],String(own?.j??(l.j===0?1:0)))+'</select></label><label>Sportsbook<input id="opLiveBook" value="DraftKings" readonly></label><label>Live odds<input id="opLiveOdds" type="text" placeholder="+150"></label>'+btn('Test quote','TicketDesk.live()','subtle')+'</div><div id="opLiveError" role="status"></div></div>'
  out.single=l
  const byBook={}
  for(const t of taken)if(t.status!=='Open')byBook[t.book]=(byBook[t.book]||0)+MoneyMath.cent(t.stake)
  for(const batch of prices)for(let i=0;i<batch.length;i++){
   const q=batch[i],limit=limits[q.book]
   if(limit!=null)batch[i]={...q,max:Math.max(0,MoneyMath.cent(limit)-(byBook[q.book]||0))/100}
  }
  const h=MoneyMath.hedge(results,prices,remaining)
  if(!h){
   out.detail=remaining<1?'No cash left for a hedge.':!prices[0].length&&!prices[1].length?'Waiting for an opposing quote. Enter one above to calculate a hedge.':'No supported hedge improves the lower winner payout at these prices. Check the leg results and any overridden parlay odds.'
   return out
  }
  const f=row?.f||{id,a:l.a,b:l.b,aid:l.aid,bid:l.bid,date:l.date,event:l.event}
  const hedge=ProfitDesk.single(f,h.j,h.quote,h.stake)
  const test=Settlement.evaluate(taken.concat(hedge))
  if(test.min<results.min||test.decisiveWorst?.net<=results.decisiveWorst?.net){out.detail='No single hedge improves coverage.';return out}
  out.head+='<div class="opModes opCompare"><button aria-pressed="'+!includeHedge+'" onclick="TicketDesk.project(false)">Original tickets</button><button aria-pressed="'+includeHedge+'" onclick="TicketDesk.project(true)">With hedge</button></div>'
  if(!includeHedge){
   out.message='Original tickets'
   out.detail='No hedge included. Compare a '+dollars(h.stake)+' opposing stake on '+hedge.legs[0].name+' at '+h.quote.book+' using With hedge.'
   return out
  }
  out.newBets=[hedge];out.tickets=taken.concat(hedge);out.message=test.min>0?'Positive modeled floor':test.decisiveWorst.net>0?'Both winners covered':'Reduce the worst loss'
  out.detail='A '+dollars(h.stake)+' hedge moves the lower winner result from '+dollars(h.prior)+' to '+dollars(h.net)+'. '+(test.min<=0?'Some outcomes still break even or lose. ':'')+'Confirm opposing rules and all remaining legs.'
  return out
 }
 function quickEntry(data){
  return '<div class="opTools">'+btn('Add a single','ProfitDesk.editQuote(true)','subtle','plus')+btn('All open tickets','TicketDesk.reset()','text')+'</div>'
 }
 function live(){
  const l=lastLegs.find(x=>x.l.status==='pending')?.l
  const book=el('opLiveBook').value,odds=+el('opLiveOdds').value.replace('−','-'),j=+el('opLiveSide').value
  if(!l||!MoneyMath.valid(odds)||book!=='DraftKings'||![0,1].includes(j)){el('opLiveError').textContent='Enter valid DraftKings American odds.';return}
  manual[l.id]={book,odds,j,names:vs(l),asof:new Date().toISOString(),manual:true}
  ProfitDesk.updated(true)
 }
 function add(f,j,q,s){if(q?.book!=='DraftKings')return;const k='tmp'+(++counter);custom[k]={...ProfitDesk.single(f,j,q,s),key:k,status:'Test'};choose();use.add(k)}
 function mark(i,v){
  const {t,l}=lastLegs[i],k=key(t.key,l)
  if(v)overrides[k]=v;else delete overrides[k]
  if(t.status!=='Test'&&t.status!=='Slip')try{accountStorage.setItem('fl-leg-review-v1',JSON.stringify(Object.fromEntries(Object.entries(overrides).filter(([k])=>/^\d+\|/.test(k)))))}catch{}
  ProfitDesk.updated(true)
 }
 function toggle(i,on){const k=lastChoices[i].key;if(on)use.add(k);else use.delete(k);ProfitDesk.updated(true)}
 function only(i){use=new Set([lastChoices[i].key]);ProfitDesk.updated(true)}
 function drop(i){const k=lastChoices[i].key;delete custom[k];use.delete(k);ProfitDesk.updated(true)}
 function reset(){use=null;ProfitDesk.updated(true)}
 function pick(ids){use=new Set(ids.map(String))}
 async function refreshScores(){
  if(!tickets().length)return
  try{const data=await api('results');if(Array.isArray(data.rows))scores=data}catch{}
 }
 function project(value){includeHedge=value;ProfitDesk.updated(true)}
 return {view,project,mark,live,toggle,only,add,drop,reset,pick,refreshScores}
})()

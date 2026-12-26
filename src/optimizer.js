// Planning is separate from booking and settlement. No wagers are sent anywhere.
const ProfitDesk=(()=>{
 const title='Profit Optimizer', maxCash=1e6
 const books=['DraftKings']
 const bookOptions=()=>opts(books,'DraftKings')
 const key='fightlab-optimizer-settings-v1'
 let settings={cash:'',share:10,limits:{}}
 try{settings={...settings,...JSON.parse(accountStorage.getItem(key)||'{}')}}catch{}
 let feed=null,manual=[],checking=false,lastRefresh=0,timer=null,failed=false
 let mode='cover',selected='',prices=[],display=null,expires=Infinity,menu=[],adding=false,handling=false
 const amount=n=>dollars(Math.round(n*100)/100)
 const cents=MoneyMath.cent
 const isOpen=()=>typeof document!=='undefined'&&!!el('profitDesk')&&active==='journal'&&betPage===title
 const profile=()=>typeof BankDesk==='undefined'||!ownerKey?null:BankDesk.available(0)
 const limitAmount=()=>profile()?.linked?Math.max(0,profile().balance/100):Math.max(0,Math.round((journal.budget+Model.sum(journal.tickets.map(net)))*100)/100)
 const journalOpen=()=>journal.tickets.filter(t=>t.status==='Open')
 const reserved=()=>profile()?.linked?profile().exposure/100:Model.sum(journalOpen().map(t=>t.stake))
 const cash=()=>settings.cash===''||profile()?.linked?limitAmount():+settings.cash
 const countOpen=()=>journalOpen().filter(DKProjection.allowed).length
 const forDK=()=>Math.min(usable(),settings.limits.DraftKings??maxCash)
 const usable=()=>{
  const p=profile(),free=Math.max(0,cents(cash())-cents(reserved()))/100
  return Math.min(maxCash,p?Math.min(p.room,p.single)/100:Infinity,free)||0
 }
 const cap=()=>Math.min(forDK(),Math.floor(usable()*settings.share+1e-7)/100)
 const save=()=>{try{accountStorage.setItem(key,JSON.stringify(settings))}catch{}}
 const name=(f,j)=>j?f.b:f.a
 const fightKey=f=>f.id+'-'+f.aid+'-'+f.bid
 const signed=n=>(n>0?'+':'')+amount(n)
 function snapshotLeg(l){
  const f=all().find(x=>x.id===l.id)
  const other=l.other,chosen=String(l.name||'').split(' · ')[0]
  const same=f&&(l.j===2?l.other===f.a+' vs '+f.b:chosen===name(f,l.j)&&other===name(f,1-l.j))
  const a=l.a||(same?f.a:l.j===0?chosen:l.j===1?other:l.other?.split(' vs ')[0])
  const b=l.b||(same?f.b:l.j===1?chosen:l.j===0?other:l.other?.split(' vs ')[1])
  return {...l,a,b,aid:l.aid||(same?f.aid:null),bid:l.bid||(same?f.bid:null),event:l.event||(same?f.event:null),
   date:l.date||(same?f.date:null),rounds:l.rounds||(same?rounds(f):null),method:l.method??-1}
 }
 function single(f,j,quote,stake,p=null){
  return {book:quote.book,d:dec(quote.odds),stake,p,quote,legs:[{id:f.id,a:f.a,b:f.b,j,aid:f.aid,bid:f.bid,date:f.date,event:f.event,rounds:rounds(f),method:-1,name:name(f,j),other:name(f,1-j),odds:quote.odds,src:quote.book,p,at:quote.asof,pick:'Optimizer',model:p==null?'Price comparison':'Calibrated singles',...typeof BankDesk!=='undefined'?BankDesk.picked():{}}]}
 }
 const modes=[['cover','Coverage'],['tickets','My tickets'],['value','Model picks']]
 function view(){
  const n=journalOpen().filter(DKProjection.allowed).length
  return `<section class="op" id="profitDesk">${typeof BankDesk!=='undefined'?BankDesk.quick(0):''}
   <section class="opTop"><div class="opRow"><h2>Profit Optimizer</h2><button id="opSync" class="opCheck" onclick="ProfitDesk.sync(true)">${icon('sync',17)} Refresh</button></div>
   <div class="opBank"><label>Bankroll ($)<input aria-label="Planning bankroll in dollars" type="number" inputmode="decimal" id="opBankroll" ${profile()?.linked?'readonly':''} min="0" max="1000000" step=".01" placeholder="Enter amount" value="${esc(cash()||'')}" oninput="ProfitDesk.bank(this)" onchange="ProfitDesk.bank(this)"></label>
   <label id="opCap">Pair limit<select aria-label="Maximum share of free cash per covered pair" onchange="ProfitDesk.share(this.value)">${opts([5,10,25,50,100].map(n=>[n,n+'%']),settings.share)}</select></label>
   <button onclick="ProfitDesk.access()" class="opBooks">${icon('tune',17)} DK limit</button></div>
   <div id="opFunds" class="opMini"></div>
   <div class="opModes">${modes.map(([k,v])=>'<button data-mode="'+k+'" aria-pressed="'+(k===mode)+'" onclick="ProfitDesk.mode(\''+k+'\')">'+v+(k==='tickets'&&n?' ('+n+')':'')+'</button>').join('')}</div></section>
   <div id="opStage">${stage()}</div>
   </section>`
 }
 function funds(){
  const valid=cash()>=0&&cash()<=maxCash&&Math.abs(cash()*100-cents(cash()))<1e-6
  if(el('opFunds'))el('opFunds').innerHTML=valid?'<span>'+amount(usable())+' available · '+amount(reserved())+' open'+(mode==='cover'?' · '+amount(cap())+' cap':'')+'</span> '+(settings.cash!==''?btn('Use journal','ProfitDesk.useJournal()','text'):''):'Use whole cents and a maximum of $1,000,000.'
  if(el('opCap'))el('opCap').hidden=mode!=='cover'
  if(el('opSync')){el('opSync').disabled=checking;el('opSync').innerHTML=icon('sync',17)+(checking?' Checking':' Refresh')}
 }
 function mount(on){
  clearInterval(timer)
  if(!on)return
  funds()
  if(Date.now()-lastRefresh>90000)sync()
  timer=setInterval(()=>{
   if(!isOpen()||document.hidden)return
   if(Date.now()>=expires)updated()
   if(Date.now()-lastRefresh>120000)sync()
  },6000)
 }
 if(typeof window!=='undefined'&&typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isOpen()){updated();if(Date.now()-lastRefresh>90000)sync()}})
 }
 async function sync(force=false){
  if(checking)return
  checking=true;funds()
  const check=async()=>{
   try{
    const data=await api('books')
    if(!Array.isArray(data?.quotes))throw Error()
    feed=data;failed=false
   }catch{failed=true}
  }
  const dk=force||Date.now()-Date.parse(board.updated)>120000
  await Promise.allSettled([check(),dk?refresh():null,TicketDesk.refreshScores()])
  lastRefresh=Date.now();checking=false
  updated()
 }
 function bank(node){
  const v=node.value
  if(v!==''&&(+v>maxCash||+v<0||Math.abs(+v*100-cents(+v))>1e-6||!Number.isFinite(+v))){
   settings.cash=0;updated(true);el('opFunds').textContent='Enter a valid dollar amount up to $1,000,000 with no more than two decimals.';return
  }
  settings.cash=v===''?0:+v;save();updated(true)
 }
 function useJournal(){settings.cash='';save();el('opBankroll').value=cash()||'';updated(true)}
 function share(v){settings.share=+v;save();updated(true)}
 function switchMode(k){
  mode=k;selected=''
  for(const b of document.querySelectorAll(' .opModes button[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===k))
  updated(true)
 }
 function access(){
  const inputs=books.map((b,i)=>'<label class="opBookSetting"><span><input type="checkbox" id="bk'+i+'" '+(settings.limits[b]===0?'':'checked')+'>'+esc(b)+'</span><input id="bl'+i+'" aria-label="Cash available at '+esc(b)+'" type="number" step=".01" min="1" inputmode="decimal" value="'+esc(settings.limits[b]||'')+'" placeholder="No cap"></label>').join('')
  popup('DraftKings limit',sub('The calculator uses DraftKings only. Set the available cash for new stakes or leave blank for your full bankroll. Other books remain visible in the odds tracker.')+inputs+'<p id="opErr" class="red"></p>'+btn('Apply settings','ProfitDesk.apply()','primary full')+note('These settings and your planning bankroll stay on this browser. They do not change your journal, connect accounts or confirm eligibility.'))
 }
 function apply(){
  const next={...settings.limits}
  delete next.DraftKings
  for(let i=0;i<books.length;i++){
   const v=el('bl'+i).value
   if(!el('bk'+i).checked)next[books[i]]=0
   else if(v!==''){
    if(!(+v>=1&&+v<=maxCash&&Math.abs(+v*100-cents(+v))<1e-6)){el('opErr').textContent='Enter book limits of $1 to $1,000,000 in whole cents.';return}
    next[books[i]]=+v
   }
  }
  settings.limits=next;save();modal.close();updated(true)
 }
 function updated(force=false){
  if(!isOpen())return
  funds()
  if(!force&&(modal.open||el('opStage').contains(document.activeElement)&&document.activeElement.matches('input,select'))&&Date.now()<expires)return
  const expanded=Array.from(el('opStage').querySelectorAll('details[open][data-key]'),d=>d.dataset.key)
  const live=['opLiveSide','opLiveBook','opLiveOdds'].map(k=>el(k)?.value)
  const was=display?.single?.id
  el('opStage').innerHTML=stage()
  if(was&&was===display?.single?.id)['opLiveSide','opLiveBook','opLiveOdds'].forEach((k,i)=>{if(el(k)&&live[i]!=null)el(k).value=live[i]})
  for(const d of el('opStage').querySelectorAll('details[data-key]'))if(expanded.includes(d.dataset.key))d.open=true
 }
 function build(data){
  const cashNow=forDK(),limit=cap(),open=new Set(journalOpen().flatMap(t=>t.legs.map(l=>l.id)))
  const eligible=data.rows.filter(r=>!open.has(r.f.id))
  if(mode==='tickets')return TicketDesk.view(data,usable(),settings.limits)
  if(mode==='value'){
   const check=ValueScreen.scan(eligible,cashNow),available={...settings.limits},bets=[]
   for(const pick of check.picks){
    const book=pick.quote.book,balance=available[book]??cashNow
    const size=Math.min(balance,pick.stake)
    if(size<1)continue
    available[book]=(cents(balance)-cents(size))/100
    bets.push({...single(pick.f,pick.j,pick.quote,size,pick.p),ev:pick.ev,stressP:pick.stress})
   }
   return {tickets:bets,newBets:bets,head:'',message:bets.length?'Risk-bearing singles':'No qualifying singles',detail:'Risk mode only. All selected bets can lose. Sizes use a stressed edge and a 1% cap per fight.',study:check.html}
  }
  const opps=MoneyMath.dkPairs(eligible,Math.min(limit,forDK()))
  const top=opps.find(x=>fightKey(x.f)===selected)||opps[0]
  if(!top){
   const any=eligible.find(r=>r.sum!=null)
   const skip=any&&any.sum>=1?'The closest pair totals '+pct(any.sum,2)+' implied probability. It must be below 100%. '+(any.sum>1?'Even before rounding, balancing $100 here would lose '+amount(100*(1-1/any.sum))+'.':'A 100% split only breaks even.'):'Keep the available cash uncommitted.'
   return {tickets:[],message:'No bet',watch:limit>=2?any:null,detail:limit<2?'Enter a bankroll with room for two $1 stakes under the pair limit.':!any?(checking||!lastRefresh?'Checking available books for matched prices.':'No fresh, eligible two-way DraftKings market. Refresh or enter both DraftKings prices.'):any.sum<1?'No DraftKings split clears the minimum stakes and cash limit with at least one cent of profit.':skip}
  }
  const tickets=top.prices.map((q,j)=>single(top.f,j,q,top.stakes[j]))
  return {tickets,newBets:tickets,opps,top,message:'DK split to verify',detail:'Both bets must be allowed, accepted and graded consistently by DraftKings. A draw or double refund returns $0 net. If only one stands, you can lose.'}
 }
 function nextPrice(w){
  if(!w)return ''
  const targets=w.prices.map((p,j)=>{
   const n=MoneyMath.trigger(w.prices[1-j],p,Math.min(cap(),forDK()),true)
   if(n==null)return ''
   return '<div><span>'+esc(name(w.f,j))+'<small>'+esc(p.book)+'</small></span><span>'+am(p.odds)+' → <b>'+am(n)+'</b></span></div>'
  }).join('')
  if(!targets)return ''
  return '<div class="opWatch"><strong>Price targets · closest DK pair</strong>'+targets+'<small>Either target works if the other price holds. These are calculated thresholds for a positive cent after rounding, before fees. They are not current offers.</small></div>'
 }
 function planSummary(r,plan){
  const extra=Model.sum((plan.newBets||[]).map(t=>t.stake))
  const commit=extra+(plan.preview||0)
  const cashLeft=Math.max(0,usable()-commit)
  const reserve=usable()?100*commit/usable():0
  const label=mode==='tickets'?'Selected stakes':'New stakes'
  const main=mode==='cover'&&r.stake?['Lower winner net',r.decisiveWorst.net]:['Worst net',r.min]
  const metric=(k,v)=>'<div><span>'+k+'</span><strong class="'+(v>0?'green':v<0?'red':'')+'">'+signed(v)+'</strong></div>'
  const pair=mode==='cover'&&r.stake>0
  return `<div class="opPlan ${r.stake?'opHas':''}"><div class="opRow"><span class="opLabel">${mode==='tickets'?'Ticket analysis':mode==='cover'?'DraftKings · two-way moneylines':'Experimental · loss possible'}</span><span class="opCount">${num(r.total)} ${r.total===1?'outcome':'outcomes'}</span></div>
   <div class="opVerdict"><h3>${esc(plan.message)}</h3></div>
   <div class="opNumbers">${metric(main[0],main[1])}${pair?metric('Worst net',r.min):metric('Best net',r.max)}<div><span>${label}</span><strong>${amount(r.stake)}</strong></div></div>
   <div class="opMeter"><i style="width:${Math.min(100,reserve)}%"></i></div>
   <div class="opNoteLine"><span>${amount(commit)} new</span><span>${amount(cashLeft)} uncommitted</span></div>
   <p>${esc(plan.detail)}</p>${nextPrice(plan.watch)}
   ${r.stake&&r.stress&&r.stress.net<r.min?'<div class="opStress">'+icon('info',17)+' If one ticket fails to stand, net can fall to '+signed(r.stress.net)+'.</div>':''}
   ${r.warnings.map(t=>note(esc(t))).join('')}
   ${mode!=='tickets'&&countOpen()?'<button class="opText" onclick="ProfitDesk.mode(\'tickets\')">Review '+countOpen()+' open DK tickets</button>'+sub('Plan net excludes open bets. Their stakes are reserved and their fights are skipped.'):''}
   </div>`
 }
 function ticketList(plan){
  const picks=plan.newBets||[]
  if(!picks.length)return ''
  return '<div class="panel opOrders"><div class="opRow"><h3>'+(mode==='tickets'?'Hedge projection':'Stake breakdown')+'</h3>'+(mode==='cover'&&picks.some(t=>t.quote.manual)?'<span class="opMini">Manual example</span>':btn('Save drafts','ProfitDesk.draft()','text','save'))+'</div>'+
   (plan.opps?.length>1?'<label>Compare '+plan.opps.length+' eligible pairs<select class="full" onchange="ProfitDesk.select(this.value)">'+opts(plan.opps.map(x=>[fightKey(x.f),x.f.a+' vs '+x.f.b+' · '+signed(x.floor)]),fightKey(plan.top.f))+'</select></label>':'')+
   picks.map((t,i)=>{
    const l=t.legs[0],z=resolve(l.name)
    return '<div class="opOrder"><div class="opName">'+(z?photo(z):'')+'<div><b>'+esc(l.name)+'</b> '+(z?rankChip(z):'')+'<small>Moneyline · vs '+esc(l.other)+'</small><span>'+esc(t.book)+' · '+am(l.odds)+'</span></div></div>'+
     '<div class="opSize"><b>'+amount(t.stake)+'</b><small>Returns '+amount(t.stake+MoneyMath.gain(cents(t.stake),l.odds)/100)+'</small></div></div>'+
     '<div class="opMini">'+(t.quote.manual?'Entered price':link(t.quote.source,'Price source'))+' · '+when(t.quote.asof,'stamp')+' ET'+(t.ev!=null?' · Estimate '+pct(t.p)+' · Stress '+pct(t.stressP)+' · Est. ROI '+pct(t.ev):'')+'</div>'
   }).join('')+
   '<div class="opWarning">Verify the same fighters, two-way rules, accepted prices and limits at each book. Quotes can move between orders. No bet is submitted.</div></div>'
 }

 function scanTable(data){
  const rows=data.rows.filter(r=>r.quotes.length||feed?.history?.[[r.f.id,r.f.aid,r.f.bid].join('/')])
  const enabled=new Set(rows.flatMap(r=>r.quotes.filter(q=>q.max>0).map(q=>q.book)))
  const matched=rows.filter(r=>r.sum!=null).length
  const cross=rows.filter(r=>MoneyMath.closest([r])).length
  const labels=rows.map((r,i)=>{
   const sum=r.sum,positive=sum!=null&&sum<1
   const athletes=[r.f.a,r.f.b].map((s,j)=>{
    const q=r.prices[j],z=sides(r.f)[j]
    return '<div class="opPriceLine">'+(z?photo(z):'')+'<span>'+esc(s)+' '+rankChip(z,r.f.division)+'</span><span>'+esc(q?.book||'—')+'</span><b>'+am(q?.odds)+'</b></div>'
   }).join('')
   const gridRows=r.quotes.map(q=>[esc(q.book)+(q.max?'':' · off'),am(q.odds[0]),am(q.odds[1]),(q.manual?'Entered':link(q.source,'Source'))+' · '+when(q.asof,'time')+' ET'])
   return '<details class="opFight" data-key="f'+esc(fightKey(r.f))+'"><summary><span class="opMatch">'+athletes+'</span><span class="opPct '+(positive?'green':'')+'">'+(sum==null?'—':pct(sum,2))+'<small>'+(positive?'Compare':sum==null?'Incomplete':'Total')+'</small></span></summary>'+
    '<div class="opLineDetail">'+sub(when(r.f.date)+' · '+esc(r.f.division||'Division TBA'))+grid(['Book',esc(nameParts(r.f.a)[1]),esc(nameParts(r.f.b)[1]),'Observed'],gridRows)+
    (r.prices[0]?sub('At '+am(r.prices[0].odds)+' for '+esc(r.f.a)+', '+esc(r.f.b)+' must beat '+am(-r.prices[0].odds)+' for a positive split before rounding.'):'')+
    btn('Edit DK price','ProfitDesk.editQuote(false,'+i+')','text','plus')+BookHistory.view(r.f,feed?.history)+'</div></details>'
  }).join('')
  prices=rows
  const feeds=(feed?.feeds||[]).map(f=>esc(f.name)+' · '+(f.ok?f.n+' pairs':'unavailable')).join('  /  ')
  return '<section class="panel opBoard"><div class="opRow"><h3>All books · tracking</h3> '+btn('DK price','ProfitDesk.editQuote(false)','text','plus')+'</div>'+
   '<div class="opFeed"><b>'+enabled.size+' books</b><span>'+matched+' of '+data.rows.length+' fights priced</span><span>'+cross+' across books</span><span>'+data.stale+' expired</span></div>'+
   '<p class="opMini">Best observed prices across books. Only DraftKings quotes feed your calculator and card picks. Tap a matchup to see each book.</p>'+
   (labels||note(checking||!lastRefresh?'Checking scheduled fights…':'No fresh cash lines matched. Stale quotes cannot trigger a plan.'))+
   '<p class="opMini">'+(failed?'Multi-book feed unavailable. ':'')+feeds+(feeds?'<br>':'')+'DraftKings via ESPN · '+when(board.updated,'stamp')+' ET'+(board.failed?' · '+board.failed+' source requests incomplete':'')+(data.conflict?' · '+data.conflict+' conflicting pairs excluded':'')+'</p>'+
   (manual.length?btn('Clear entered prices','ProfitDesk.clear()','text'):'')+'</section>'
 }
 function stage(){
  manual=manual.filter(q=>MoneyMath.fresh(q.asof))
  const data=MoneyMath.gather(all(),feed,manual,{DraftKings:settings.limits.DraftKings})
  const plan=build(MoneyMath.dkRows(data))
  display=plan
  expires=Math.min(Infinity,...data.rows.flatMap(r=>r.quotes.map(q=>Date.parse(q.asof)+300000)),...data.rows.filter(r=>r.quotes.length).map(r=>Date.parse(r.f.date)),...(plan.newBets||[]).map(t=>Date.parse(t.quote.asof)+300000))
  let state='',matrix=''
  try{
   if(plan.error)throw Error(plan.error)
   const result=Settlement.evaluate(plan.tickets)
   state=planSummary(result,plan)+ticketList(plan)
   if(plan.tickets.length)matrix=OutcomeGrid.view(plan.tickets,result)
  }catch(e){state=note(esc(e.message))}
  const methods='<details class="panel opRules" data-key="rules"><summary>How the optimizer makes a decision</summary>'+
   '<p>Coverage compares both sides of a single DraftKings two-way moneyline. The same book rarely offers a positive split. Always check that both sides are permitted. The other books are for price tracking only. The default limit is 10% of available cash, with a $1 minimum per order and one pair at a time. Limits are editable. An uncovered fight or a quote mismatch can cause a loss.</p>'+
   '<p>All amounts are before taxes, charges and account restrictions. Draws push two-way moneylines. No contests and cancellations refund unresolved legs in this calculation. A void in an ordinary parlay removes that leg. Market-specific rules, early settlements, boosts and voided tickets can differ. '+link('https://sportsbook.draftkings.com/help/sport-rules/mma','Example MMA rules')+'</p>'+
   '<p>Coverage excludes props and parlays from automatic selections. Use My tickets for those markets and final-leg hedges. Model picks are separate and can lose the full stake. A positive estimated return cannot guarantee any payout.</p>'+
   '<p>Prices refresh about every two minutes while this page is open and expire after five minutes. Observation time does not establish current availability. Manual prices override the whole pair for that book until expiry. Only pre-event quotes enter the scan. Live hedge prices must be entered separately.</p></details>'
  const boardView=scanTable(data)
  return '<div class="opLayout"><div class="opCol">'+(mode==='tickets'?plan.head:'')+state+(plan.study?'<div class="panel opStudy">'+plan.study+'</div>':'')+matrix+'</div><div class="opCol">'+boardView+methods+'</div></div>'
 }
 function editQuote(add=false,index=-1){
  adding=add
  menu=all().filter(f=>Date.parse(f.date)>Date.now())
  const f=prices[index]?.f||prices[0]?.f||menu[0]
  if(!f){notify('There are no pre-event bouts to price.');return}
  popup(add?'Test a cash single':'Enter a two-way moneyline',
    '<div class="opForm"><label>Upcoming fight<select id="opBout" onchange="ProfitDesk.swap()">'+opts(menu.map((x,i)=>[i,x.a+' vs '+x.b+' · '+when(x.date)]),menu.indexOf(f))+'</select></label>'+
    '<label>Sportsbook<select id="opBook" onchange="ProfitDesk.swap()">'+bookOptions(books.find(b=>settings.limits[b]!==0))+'</select></label>'+
    '<div id="opFields"></div><div id="opError" class="red" role="status"></div>'+btn(add?'Add to scenarios':'Compare prices','ProfitDesk.accept()','primary full')+
    sub(add?'Only this scenario changes. The journal stays untouched.':'Enter signed American odds. A blank side is unavailable. New prices replace this book’s pair for five minutes.')+'</div>')
  swap()
 }
 function swap(){
  const f=menu[+el('opBout').value],book=el('opBook').value
  const q=prices.find(r=>fightKey(r.f)===fightKey(f))?.quotes.find(q=>q.book===book)
  if(adding)el('opFields').innerHTML='<label>Selection<select id="opChoice" onchange="ProfitDesk.fillOdds()">'+opts([[0,f.a],[1,f.b]],0)+'</select></label><div class="opFields"><label>Odds<input id="opOwn" type="text" placeholder="+110"></label><label>Stake ($)<input id="opTestStake" type="number" min=".01" step=".01" inputmode="decimal" placeholder="Amount"></label></div>'
  else el('opFields').innerHTML='<div class="opFields">'+[0,1].map(j=>'<label>'+esc(name(f,j))+'<input type="text" id="opSide'+j+'" autocomplete="off" placeholder="'+(q?.odds[j]?'Current '+am(q.odds[j]):'American odds')+'"></label>').join('')+'</div>'
  if(adding)fillOdds()
 }
 function fillOdds(){
  const f=menu[+el('opBout').value],book=el('opBook').value
  const quote=prices.find(r=>fightKey(r.f)===fightKey(f))?.quotes.find(q=>q.book===book)
  const o=quote?.odds[+el('opChoice').value]
  el('opOwn').value=o?am(o):''
 }
 function accept(){
  const f=menu[+el('opBout').value],book=el('opBook').value
  const error=t=>{el('opError').textContent=t}
  if(!f||!all().some(x=>fightKey(x)===fightKey(f))||!(Date.parse(f.date)>Date.now()))return error('The booking changed. Refresh your quotes.')
  if(book!=='DraftKings')return error('Only DraftKings odds are accepted.')
  if(settings.limits[book]===0&&!adding)return error('Enable DraftKings in DK limit first.')
  const read=id=>{const s=el(id).value.trim().replace('−','-');return s===''?null:/^[+-]?\d+$/.test(s)?Number(s):NaN}
  const at=new Date().toISOString()
  if(adding){
   const j=+el('opChoice').value,odds=read('opOwn'),s=+el('opTestStake').value
   if(!MoneyMath.valid(odds)||!(s>=.01&&s<=maxCash&&Math.abs(s*100-cents(s))<1e-6))return error('Use American odds and a positive dollar stake in whole cents.')
   TicketDesk.add(f,j,{book,odds,manual:true,asof:at},s)
  }else{
   const odds=[read('opSide0'),read('opSide1')]
   if(!odds.some(MoneyMath.valid)||odds.some(o=>o!=null&&!MoneyMath.valid(o)))return error('Use signed whole odds such as −135 or +110.')
   manual=manual.filter(q=>fightKey(f)!==fightKey(q)||q.book!==book)
   manual.push({id:f.id,aid:f.aid,bid:f.bid,book,odds,asof:at,manual:true})
  }
  modal.close();selected='';updated(true)
 }
 async function draft(){
  const plan=display,items=plan?.newBets
  if(handling||!items?.length||!items.every(t=>t.book==='DraftKings'))return
  if(mode==='cover'&&items.some(t=>t.quote.manual)){notify('Manual coverage is for comparison only.');return}
  if(Date.now()>=expires||!items.every(t=>MoneyMath.fresh(t.quote.asof))){updated(true);notify('Prices expired. Check the current plan.');return}
  if(Model.sum(items.map(t=>t.stake))>usable()+.00001)return notify('Insufficient free cash. Review bankroll.')
  const now=Date.now()
  const tickets=items.map((t,i)=>({id:now+i,book:t.book,stake:t.stake,d:t.d,p:t.p,status:'Draft',legs:t.legs}))
  handling=true
  const ok=await saveJournal({...journal,tickets:[...tickets,...journal.tickets]})
  handling=false
  if(ok){
   TicketDesk.pick(tickets.map(x=>x.id).concat(mode==='tickets'?plan.tickets.filter(t=>t.key).map(t=>t.key):[]))
   switchMode('tickets');notify('Drafts saved. No wagers placed.')
  }
 }
 function openSlip(){TicketDesk.pick(['slip']);mode='tickets';switchBets(title)}
 function openTicket(id){TicketDesk.pick([id]);mode='tickets';switchBets(title)}
 function select(v){selected=v;updated(true)}
 function dkMarket(){
  return MoneyMath.dkRows(MoneyMath.gather(all(),feed,manual,{DraftKings:settings.limits.DraftKings}))
 }
 function watch(){mode='cover';active='journal';switchBets(title)}
 function assign(value){
  if(!Number.isFinite(value)||value<0||value>maxCash||Math.abs(100*value-cents(value))>1e-6)return false
  settings.cash=value;save();return true
 }
 return {view,mount,sync,bank,dkMarket,assign,cash,forDK,usable,watch,reserved,checking:()=>checking,useJournal,share,mode:switchMode,access,apply,updated,bookOptions,snapshotLeg,single,editQuote,swap,fillOdds,accept,openSlip,openTicket,select,draft,clear(){manual=[];updated(true)}}
})()

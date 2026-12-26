// Each card uses only the DraftKings cash market. Edits stay scoped to
// the athletes and schedule they were entered for, and expire after 5 minutes.
const DKCards=(()=>{
 const DK='DraftKings',tabs=['Moneylines','Props','Parlays']
 const ids=f=>[f.id,f.aid,f.bid,f.date].join('/')
 const identity=c=>c.fights.map(ids).join(';')
 const activePage=()=>active==='journal'&&betPage==='Card picks'&&el('dkCards')
 const selected=()=>event?board.cards.find(c=>c.id===event):eventNow()||board.cards[0]
 const stamp=v=>when(v,'stamp')+' ET'
 const dollar=v=>(v>0?'+':'')+dollars(v)
 const meta=(label,val,cl='')=>'<span><small>'+esc(label)+'</small><b class="'+cl+'">'+esc(val)+'</b></span>'
 const manual=new Map(),overrides=new Map()
 const settings={gate:0,length:2}
 const options=(key,v)=>{
  if(key==='gate'&&[0,80,90,95].includes(+v))settings.gate=+v
  if(key==='length'&&[2,3].includes(+v))settings.length=+v
  update(true)
 }
 let event='',tab=0,sort='Value',memo=[],propFeed=null,checking=false,timer=null,last=0,expiry=Infinity,input=null,problem='',current=null,working=false
 const sig=l=>[l.id,l.j,l.method].join(':')
 function route(id){event=id||'';tab=0}
 function market(){
  const data=ProfitDesk.dkMarket()
  const quotes=new Map(),conflicts=new Set()
  const add=(q,override=false)=>{
   if(q.book!==DK||!MoneyMath.valid(q.odds)||!MoneyMath.fresh(q.asof))return
   const id=sig(q),old=quotes.get(id)
   if(override){conflicts.delete(id);quotes.set(id,q);return}
   if(old&&old.odds!==q.odds){conflicts.add(id);return}
   if(!old||Date.parse(old.asof)>Date.parse(q.asof))quotes.set(id,q)
  }
  for(const r of data.rows){
   const q=r.quotes[0]
   if(q)q.odds.forEach((odds,j)=>add({...q,j,odds,method:-1}))
  }
  const byid=new Map(data.rows.map(r=>[r.f.id,r.f]))
  for(const q of propFeed?.quotes||[]){
   const f=byid.get(q.id)
   if(f&&q.aid===f.aid&&q.bid===f.bid)add(q)
  }
  for(const [k,q] of manual){
   const f=byid.get(q.id)
   if(!f||q.booking!==ids(f)||!MoneyMath.fresh(q.asof)){manual.delete(k);continue}
   add(q,true)
  }
  for(const k of conflicts)quotes.delete(k)
  return [...quotes.values()]
 }
 function analyze(card,lines=market()){
  const open=new Set(journal.tickets.filter(t=>t.status==='Open').flatMap(t=>t.legs.map(l=>l.id)))
  const prices=lines.filter(q=>card.fights.some(f=>f.id===q.id)),parlay={}
  for(const [key,o] of overrides){
   if(!MoneyMath.fresh(o.asof)){overrides.delete(key);continue}
   if(o.event===card.id&&o.identity===identity(card))parlay[key]=o
  }
  const bankroll=ProfitDesk.forDK()
  const cutoff=settings.gate?Conformal.data(settings.gate).q:null
  const report=DKModel.build(card.fights,bankroll,prices,open,parlay,cutoff)
  report.slips=SlipList.make(report,bankroll,settings.length)
  report.priced=new Set(prices.filter(q=>q.method===-1).map(q=>q.id)).size
  expiry=Math.min(Date.parse(card.date),...[...prices,...Object.values(parlay)].map(x=>Date.parse(x.asof)+300000),Date.now()+300000)
  return {...report,prices,card}
 }
 function view(){
  const bank=ProfitDesk.cash()
  return `<section id="dkCards" class="dk">
   <div class="dk-funds">
    <div class="dk-brand"><span class="dk-logo">DK</span><div><h2>Bet slips</h2><small>DraftKings only</small></div></div>
    <div class="dk-cash"><label for="dkBank">Bankroll (USD)</label><div><input id="dkBank" type="number" min="0" max="1000000" step=".01" inputmode="decimal" value="${esc(bank)}" oninput="DKCards.bank(this.value)"><button onclick="DKCards.preset(100)" data-value="100" aria-pressed="${bank===100}">$100</button><button onclick="DKCards.preset(250)" data-value="250" aria-pressed="${bank===250}">$250</button></div></div>
    <div class="dk-status"><div id="dkBalance">${balance()}</div><button class="dk-refresh" id="dkSync" onclick="DKCards.sync(true)">${icon('sync',17)} Refresh</button></div>
   </div>
   <div class="dk-row"><h3>Choose a card</h3><button onclick="DKCards.edit()" id="dkManual" ${selected()?'':'disabled'}>Add DK odds ${icon('plus',16)}</button></div>
   <div class="dk-rail" id="dkRail">${rail()}</div><div id="dkBody">${body()}</div></section>`
 }
 function balance(){
  const held=ProfitDesk.reserved(),free=ProfitDesk.forDK()
  return problem?'<span class="red">'+esc(problem)+'</span>':'<b>'+dollars(free)+' free</b><small>'+dollars(held)+' open'+(free<ProfitDesk.usable()?' · DK limit':'')+'</small>'
 }
 function shortDate(date){return new Date(date).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'})}
 function rail(){
  const cur=selected(),lines=market()
  return board.cards.map((c,i)=>{
   const f=c.fights[0],head=c.name.split(':')[0],count=new Set(lines.filter(q=>q.method===-1&&c.fights.some(x=>x.id===q.id)).map(q=>q.id)).size
   const label=c.name.includes(':')?c.name.split(':').slice(1).join(':').trim():nameParts(f.a)[1]+' vs '+nameParts(f.b)[1]
   return `<button onclick="DKCards.choose(${i})" aria-pressed="${cur===c}"><span>${esc(head.replace('UFC Fight Night','Fight Night'))} <time>${shortDate(c.date)}</time></span><b>${esc(label)}</b><small>${c.fights.length} fights · ${count?count+' priced':'Awaiting lines'}</small></button>`
  }).join('')
 }
 function choose(i){
  const c=board.cards[i]
  if(!c)return
  event=c.id;tab=0;subLocation('picks/'+event);update(true);focusCard()
 }
 function focusCard(){
  const btn=el('dkRail')?.querySelector?.('[aria-pressed=true]')
  if(!btn)return
  const rail=el('dkRail'),diff=btn.getBoundingClientRect().left-rail.getBoundingClientRect().left
  if(diff<0||diff+btn.offsetWidth>rail.clientWidth)rail.scrollLeft+=diff
 }
 function selectLeg(l){
  const z=l.j===2?null:sides(l.f)[l.j]
  const text=l.method===-1?'Moneyline':l.name.split(' · ').slice(1).join(' · ')
  const title=z?esc(l.j?l.b:l.a)+' '+rankChip(z,l.f.division):esc(l.name)
  return `<div class="dk-leg">${z?photo(z):'<span class="avatar">'+icon('clock',17)+'</span>'}<div><b>${title}</b><small>${z?esc(text)+' · vs ':''}${esc(l.other)}</small></div><strong>${l.odds?am(l.odds):'—'}</strong></div>`
 }
 function ticket(t,chosen=false){
  const i=memo.push(t)-1,par=t.legs.length>1
  const tag=par?t.legs.length+'-leg parlay':t.legs[0].method===-1?'Moneyline':'Prop'
  const status=t.stake>0?'Plan stake '+dollars(t.stake):t.reason||'Compare'
  const net=t.stake>0?dollar(t.win/100):t.minOdds?am(t.minOdds):'—'
  const watch=t.d==null,offer=t.estimated?'Est. '+am(t.odds):t.confirmed?'Entered '+am(t.odds):''
  const sources=t.legs.map(l=>l.source).filter(Boolean)
  const why=t.paperOnly?'Paper only. A confirmed quote does not validate the probability. This market cannot receive a recommended cash stake.':t.estimated?'Enter the combined DK price before a parlay can qualify. Displayed odds multiply individual lines.':watch?'Target price only. Enter the DK offer to compare it with the model.':t.stake?'The win amount excludes the original stake.':t.reason==='Alternative only'?'A higher-ranked ticket takes this place in the plan. Alternatives are excluded from the totals.':''
  return `<article class="dk-ticket ${chosen?'dk-chosen':''}">
   <div class="dk-row"><span class="dk-eyebrow">${esc(tag)}${offer?' · '+esc(offer):''}</span><span class="dk-decision ${t.stake?'green':''}">${esc(status)}</span></div>
   ${t.legs.map(selectLeg).join('')}
   <div class="dk-stats">${meta('Hit chance',pct(t.p))}${meta(t.d?'Est. ROI':'Fair odds',t.d?pct(t.roi):am(american(1/t.p)),t.d?color(t.roi):'')}${meta(t.stake?'Win net':'Target odds',net,t.stake?'green':'')}</div>
   <div class="dk-scale" aria-hidden="true"><i style="width:${t.p*100}%"></i>${t.d?'<b style="left:'+100/t.d+'%"></b>':''}</div>
   <div class="dk-note">Stress ${pct(t.low)}${t.d?' · Break-even '+pct(1/t.d):' · Target before rounding'}</div>
   <details data-ticket="${esc(t.key)}"><summary>How this was priced</summary>
    ${why?'<p>'+esc(why)+'</p>':''}
    ${kv('UFC model',pct(t.raw))}${kv('After stress',pct(t.low))}${kv('Target after stress',am(t.minOdds))}
    ${t.d?kv('Stressed ROI',pct(t.stress)):''}${t.stake?kv('Estimated average net',dollar(t.ev)):''}
    ${par?'<p>Leg probabilities assume independent fights. Verify the combined price and rule on voided legs.</p>':''}
    <p>${t.paperOnly?'The winner model has no independent test for this ticket type.':t.calibrated?'Moneylines blend the round model with market odds adjusted for the book’s margin.':'Model only. Both DraftKings prices are needed to size this ticket.'} ${t.legs.some(l=>l.method>=0)?'Props use modeled finish patterns.':''}</p>
    <p>${t.asof?'Oldest observed price · '+esc(stamp(t.asof))+' · ':''}${sources.length?link(sources[0],'Quote source'):'DraftKings'}</p></details>
   <div class="dk-buttons">${btn(par?'Confirm DK odds':watch?'Enter DK odds':'Edit DK odds','DKCards.edit('+i+')',watch?'subtle':'text')}${!watch?btn('Open calculator','DKCards.load('+i+')','subtle','bets'):''}</div>
  </article>`
 }

 function body(){
  memo=[]
  const c=selected()
  if(!c||Date.parse(c.date)<=Date.now())return note(board.cards.length?'This card is no longer available. Select another upcoming card.':'No upcoming cards on the schedule.')
  if(problem)return note(esc(problem))
  const r=current=analyze(c),picks=r.picks
  const shortlist=tab===0?r.singles:tab===1?r.props.concat(r.watch):r.doubles.concat(r.trebles)
  const rows=shortlist.filter(t=>!t.stake)
  if(sort==='Chance')rows.sort((a,b)=>b.p-a.p)
  else rows.sort((a,b)=>+(b.d!=null)-+(a.d!=null)||b.growth-a.growth||(b.stress??-2)-(a.stress??-2)||b.p-a.p)
  const empty=tab===0?picks.some(t=>t.legs.length===1&&t.legs[0].method===-1)?'All eligible moneylines are included above.':'No other eligible two-way prices. Enter a current DraftKings line to compare.':tab===1?'No eligible props on this card. Add a current quote or check another matchup.':'A parlay needs eligible prices on at least two separate fights on this card. Enter more DK lines or select another card.'
  const tip=tab===2? 'Paper only. Combined prices are estimates unless entered. No cash stake is suggested.':tab===1?'Paper only. Unpriced props show a hypothetical target. No cash stake is suggested.':'The bar shows win probability. The tick marks the break-even point. Targets include a margin for forecast error.'
  return SlipList.view(r,settings)+
   (typeof Evidence!=='undefined'?Evidence.badge():'')+
   '<details class="sl-compare" data-ticket="compare"><summary>Compare all markets and prices</summary>'+
   (picks.length?'<h3>Ready slips · price details</h3><div class="dk-grid">'+picks.map(t=>ticket(t,true)).join('')+'</div>':'')+
   '<div class="dk-row"><h3>Compare bets</h3><button onclick="DKCards.edit()">Add DK odds '+icon('plus',16)+'</button></div>'+
   '<div class="dk-tools"><div>'+tabs.map((t,i)=>'<button aria-pressed="'+(i===tab)+'" onclick="DKCards.show('+i+')">'+t+'</button>').join('')+'</div><select aria-label="Sort comparisons" onchange="DKCards.order(this.value)">'+opts([['Value','Best value'],['Chance','Most likely']],sort)+'</select></div>'+
   '<p class="dk-note">'+tip+'</p>'+(rows.length?'<div class="dk-grid">'+rows.slice(0,12).map(t=>ticket(t)).join('')+'</div>':note(empty))+
   '</details><details class="panel dk-method" data-ticket="method"><summary>Sources, staking rules and limits</summary>'+
   '<p>Available cash reserves all open stakes and respects your DK limit. The plan ranks up to three tickets by estimated bankroll growth after stress. It skips open fights, overlapping fighters and anyone with fewer than three measured UFC appearances.</p>'+
   '<p>Win estimates are lowered by at least 5 percentage points per moneyline and 7.5 per prop. Stakes use a fraction of Kelly with a $1 minimum. Only moneyline singles can receive a suggested cash stake, capped at 1% of available cash. Method, distance, round and parlay projections remain paper-only. A price target clears the stressed break-even point before stake rounding.</p>'+
   '<p>Cash prices only. The fixed caps limit losses. Props and parlays have no verified profitability. The model assumes independent fights and excludes taxes, fees and special offers. Confirm every price and rule.</p>'+
   '<p>DraftKings via ESPN · '+esc(stamp(board.updated))+' · '+(propFeed?.feeds||[]).map(x=>esc(x.name)+' '+(x.ok?x.n+' props':'unavailable')).join(' / ')+' · Quotes expire after five minutes. Your device saves the planning bankroll. Manual offers stay in this tab.</p>'+
   btn('View singles backtest',"ProfitDesk.mode('value');switchBets('Profit Optimizer')",'text')+'</details>'+
   (manual.size||overrides.size?btn('Clear card price edits','DKCards.clear()','text'):'')
 }
 function update(force=false){
  if(!activePage()||(!force&&modal.open))return
  const railEl=el('dkRail'),area=el('dkBody')
  const open=Array.from(area.querySelectorAll('details[open]'),d=>d.dataset.ticket)
  const pos=railEl.scrollLeft
  railEl.innerHTML=rail();railEl.scrollLeft=pos
  area.innerHTML=body()
  if(el('dkManual'))el('dkManual').disabled=!selected()
  for(const d of area.querySelectorAll('details'))if(open.includes(d.dataset.ticket))d.open=true
  el('dkBalance').innerHTML=balance()
  for(const b of document.querySelectorAll('.dk-cash button'))b.setAttribute('aria-pressed',String(!problem&&Number(b.dataset.value)===ProfitDesk.cash()))
  el('dkSync').disabled=checking;el('dkSync').innerHTML=icon('sync',17)+(checking?' Checking':' Refresh')
 }
 function bank(v){
  problem=ProfitDesk.assign(+v)?'':'Use $0 to $1,000,000 and up to two decimals.'
  update(true)
 }
 function preset(n){el('dkBank').value=n;bank(n)}
 async function sync(force=false){
  if(checking)return
  checking=true;update()
  const props=async()=>{try{const data=await api('dk-props');if(Array.isArray(data.quotes))propFeed=data}catch{}}
  try{await Promise.allSettled([ProfitDesk.sync(force),props()])}
  finally{checking=false;last=Date.now();update()}
 }
 function tick(){
  if(document.hidden||!activePage())return
  if(Date.now()-last>120000)sync()
  else if(Date.now()>=expiry)update()
 }
 function mount(on){
  clearInterval(timer);if(!on)return
  focusCard();tick();timer=setInterval(tick,5000)
 }
 if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',tick)
 function show(n){tab=n;update(true)}
 function order(v){sort=v;update(true)}
 function choices(f){
  const list=[['ml','Both moneylines'],['2:4','Goes the distance'],['2:5','Ends inside distance']]
  for(const j of [0,1]){
   const label=(j?f.b:f.a)+' · '
   for(const [i,m] of [...propNames,'Win by stoppage'].entries())list.push([j+':'+i,label+m])
   for(let k=0;k<rounds(f);k++)list.push([j+':'+(10+k),label+'Finish in R'+(k+1)])
  }
  return list
 }
 function edit(i){
  const c=selected(),t=memo[i],l=t?.legs[0],par=t?.legs.length>1
  if(!c)return
  input={c,signature:identity(c),t,par}
  const form=par?sub(t.legs.map(l=>esc(l.name)).join(' + '))+kv('Combined estimate',am(american(t.legs.reduce((a,b)=>a*b.d,1))))+field('dkPrice','Combined DK odds',t.confirmed?t.odds:null):
   '<label>Fight<select class="full" id="dkFight" onchange="DKCards.fields()">'+opts(c.fights.map((f,n)=>[n,f.a+' vs '+f.b]),l?c.fights.indexOf(l.f):0)+'</select></label><div id="dkType"></div><div class="opFields" id="dkFields"></div>'
  popup(par?'Confirm DraftKings parlay':'Enter DraftKings odds','<div class="opForm">'+form+sub('Use signed American cash odds. Edits expire in five minutes and apply only to this card. No wager will be placed.')+'<p class="red" id="dkErr" role="alert"></p>'+btn('Apply DK odds','DKCards.accept()','primary full')+'</div>')
  if(!par)fields(l&&l.method!==-1?l.j+':'+l.method:'ml')
 }
 function field(id,label,value){return '<label>'+esc(label)+'<input id="'+id+'" type="text" placeholder="+140 or -160" autocomplete="off" value="'+esc(value?am(value):'')+'"></label>'}
 function fields(k='ml'){
  const f=input.c.fights[+el('dkFight').value]
  el('dkType').innerHTML='<label>Market<select class="full" id="dkWhat" onchange="DKCards.fields(this.value)">'+opts(choices(f),k)+'</select></label>'
  const prices=market().filter(q=>q.id===f.id)
  const value=(j,m)=>prices.find(q=>q.j===j&&q.method===m)?.odds
  const [j,m]=k.split(':').map(Number)
  el('dkFields').innerHTML=k==='ml'?field('dkA',f.a,value(0,-1))+field('dkB',f.b,value(1,-1)):field('dkPrice','DK odds',value(j,m))
 }
 function accept(){
  const {c,signature,t,par}=input,err=m=>el('dkErr').textContent=m
  if(!selected()||selected().id!==c.id||signature!==identity(selected())||Date.parse(c.date)<=Date.now())return err('This card changed. Refresh before entering prices.')
  const read=k=>{const v=el(k).value.trim().replace('−','-');return /^[+-]?\d+$/.test(v)?+v:NaN},asof=new Date().toISOString()
  const invalid='Use whole American odds of +100 or higher or −100 or lower.'
  if(input.batch){
   const additions=[]
   for(const [n,l] of t.legs.entries()){
    const f=l.f
    for(const j of [0,1]){
     const odds=read('dkSide'+n+'_'+j)
     if(!MoneyMath.valid(odds))return err(invalid)
     additions.push({j,method:-1,odds,asof,book:DK,id:f.id,aid:f.aid,bid:f.bid,booking:ids(f),manual:true})
    }
   }
   if(par||t.legs[0].method!==-1){
    const odds=read('dkPrice')
    if(!MoneyMath.valid(odds))return err(invalid)
    if(par)overrides.set(t.key,{odds,asof,book:DK,event:c.id,identity:signature})
    else{
     const {j,method,f}=t.legs[0]
     additions.push({j,method,odds,asof,book:DK,id:f.id,aid:f.aid,bid:f.bid,booking:ids(f),manual:true})
    }
   }
   for(const q of additions)manual.set(sig(q),q)
   modal.close();update(true)
   const chosen=current.picks.find(x=>x.key===t.key)
   notify(chosen?'Price qualified. Review the new stake of '+dollars(chosen.stake)+'.':'Pass at this price or another slip ranked higher. Check the updated card.')
   return
  }
  if(par){
   const odds=read('dkPrice')
   if(!MoneyMath.valid(odds))return err(invalid)
   if(!t.legs.every(l=>MoneyMath.fresh(l.asof)))return err('Refresh the expired legs first.')
   overrides.set(t.key,{odds,asof,book:DK,event:c.id,identity:signature});tab=2
  }else{
   const f=c.fights[+el('dkFight').value],k=el('dkWhat').value
   const values=k==='ml'?[[0,-1,read('dkA')],[1,-1,read('dkB')]]:[[...k.split(':').map(Number),read('dkPrice')]]
   if(!values.every(x=>MoneyMath.valid(x[2])))return err(invalid)
   for(const [j,method,odds] of values){
    const q={j,method,odds,asof,book:DK,id:f.id,aid:f.aid,bid:f.bid,booking:ids(f),manual:true}
    manual.set(sig(q),q)
   }
   tab=k==='ml'?0:1
  }
  modal.close();update(true)
 }

 function buildTicket(t){
  const legs=t.legs.map(({f,source,...l})=>({...l,book:DK,src:DK,at:l.asof,manual:!source,model:'DK card picks'}))
  return {book:DK,legs,stake:t.stake,p:t.p,d:t.d}
 }
 function freshReport(){
  if(!selected()||Date.parse(selected().date)<=Date.now()||problem||!current||current.card.id!==selected().id||identity(current.card)!==identity(selected()))return null
  return analyze(selected())
 }
 const fingerprint=t=>[t.key,t.legs.map(l=>[l.aid,l.bid,l.odds].join()).join(),t.stake,t.d,t.estimated].join('/')
 function validPlan(){
  const r=freshReport()
  if(!r?.picks.length||r.picks.map(fingerprint).join('|')!==current.picks.map(fingerprint).join('|')){
   update(true);notify('The plan changed. Review the updated tickets.');return null
  }
  return r.picks.map(buildTicket)
 }
 function results(){
  const tickets=validPlan()
  if(!tickets)return
  popup('DraftKings · plan outcomes',OutcomeGrid.view(tickets,Settlement.evaluate(tickets)),true)
 }
 async function save(){
  if(working)return
  const items=validPlan()
  if(!items)return
  const ts=Date.now(),tickets=items.map((t,i)=>({...t,status:'Draft',id:ts+i}))
  const key=t=>JSON.stringify([t.book,t.stake,t.d,t.legs.map(l=>[l.id,l.j,l.method,l.odds])])
  const existing=new Set(journal.tickets.filter(t=>t.status==='Draft').map(key))
  const next=tickets.filter(t=>!existing.has(key(t)))
  if(!next.length)return notify('These drafts are already in your journal.')
  working=true
  try{
   if(await saveJournal({...journal,tickets:[...next,...journal.tickets]})){
    notify('Drafts saved. No bets placed.');update(true)
   }
  }finally{working=false}
 }
 function load(i,replace=false){
  const t=memo[i],r=freshReport()
  if(!t||!r||!t.d||![...r.singles,...r.props,...r.doubles,...r.trebles,...r.picks].some(q=>fingerprint(t)===fingerprint(q))){
   update(true);notify('Refresh this ticket and check its price first.');return
  }
  if(slip.length&&!replace){popup('Replace the current slip?',sub('Your unsaved selections will be replaced.')+btn('Replace slip','DKCards.load('+i+',true)','primary')+btn('Cancel','modal.close()','text'));return}
  slip=buildTicket(t).legs;stake=t.stake||0;quoted=t.confirmed?String(t.odds):''
  modal.close();switchBets('Slip');window.scrollTo(0,0)
 }
 function reviewed(){
  const r=freshReport()
  const key=list=>JSON.stringify(list.map(t=>[fingerprint(t),t.amount,t.target,t.ready,t.odds,t.legs.map(l=>[l.a,l.b])]))
  if(!r||!r.slips.length||key(r.slips)!==key(current.slips)){
   update(true);notify('The lines or selections changed. Check the updated slips.');return null
  }
  return r
 }
 function copySlip(i){
  const r=reviewed()
  if(!r)return
  const ts=typeof i==='number'?[r.slips[i]].filter(Boolean):r.slips.filter(t=>t.ready===(i==='ready'))
  if(ts.length)return SlipList.copy(SlipList.copyText(r.card,ts))
 }
 function openReady(i){
  const t=reviewed()?.slips[i]
  if(t?.ready)load(memo.push(t)-1)
 }
 function check(i){
  const r=reviewed(),t=r?.slips[i]
  if(!t||t.ready)return
  const c=r.card,par=t.legs.length>1
  input={c,t,signature:identity(c),par,batch:true}
  const html=t.legs.map((l,n)=>{
   const value=j=>r.prices.find(q=>l.id===q.id&&q.j===j&&q.method===-1)?.odds
   return '<h4>'+esc(l.name)+(l.method===-1?' · Moneyline':'')+'</h4><div class="opFields">'+[0,1].map(j=>field('dkSide'+n+'_'+j,(j?l.b:l.a)+' ML',value(j))).join('')+'</div>'
  }).join('')
  const offer=par?field('dkPrice','Combined parlay price',t.confirmed?t.odds:null):t.legs[0].method!==-1?field('dkPrice','Prop price',t.odds):''
  popup('Check DraftKings odds','<div class="opForm">'+sub('Confirm both moneylines for each fight'+(par?' and the combined parlay price':offer?' and the prop price':'')+'. Updated odds may change the recommendation. Prices expire in five minutes.')+html+offer+'<p id="dkErr" class="red" role="alert"></p>'+btn('Check this slip','DKCards.accept()','primary full')+'</div>')
 }
 function clear(){manual.clear();overrides.clear();update(true)}
 return {view,options,copySlip,openReady,check,choose,show,order,route,bank,preset,save,load,results,edit,fields,accept,update,sync,mount,clear}
})()

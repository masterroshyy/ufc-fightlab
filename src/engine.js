// Engine — the paper-trading engine's section inside FightLab.
//
// The engine (engine/feed.py, running server-side in the daily cycle)
// locks paper picks in an immutable ledger, runs its own Monte Carlo
// on the locked set, and enriches each pick with Groq (a one-line why
// and a news/injury flag). All of that is cached into feed.json; this
// page fetches feed.json — or the baked snapshot in engine-feed.js —
// and calls nothing itself. No odds calls, no Groq calls, no keys
// exist in the browser. Pool mode below is the only in-page
// simulation, and it is a what-if on the engine's published set,
// alongside (never replacing) the Theoretical fights fight sim.
//
// Rendering reuses the app's own anatomy: DK ticket cards (same
// classes as dk-cards.js), My bets tiles, Model report panels. Dates
// and stamps come from the feed, never from constants here.
const Engine=(()=>{
 let feed=null,loading=false,loadTried=false,usingSnapshot=false
 let lastChecked=0,pendingFeed=null
 let bbTab='place'
 const pool={amount:200,split:4,sort:'edge',sport:'all',when:'auto',trials:10000,results:null,lastRun:null,selected:null}
 let carPos=0,autoTimer=null,carTimer=null
 const sd=v=>v==null?'—':(v>0?'+':'')+dollars(v)
 const cap=s=>s?s[0].toUpperCase()+s.slice(1):''
 const meta=(label,val,cl='')=>'<span><small>'+esc(label)+'</small><b class="'+cl+'">'+esc(val)+'</b></span>'
 const bigStat=(label,val,cl='',sub='')=>'<div class="tile"><div class="eyebrow">'+esc(label)+'</div><strong class="'+cl+'">'+esc(val)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>'
 const info=(key,label)=>' <button type="button" class="eng-info" aria-haspopup="dialog" aria-label="Explain '+esc(label)+'" onclick="Engine.explain(\''+key+'\')">i</button>'
 const legRow=p=>'<div class="dk-leg">'+engAvatar(p,43)+'<div><b>'+esc(p.selection)+'</b><small>Moneyline · vs '+esc(p.opponent||'')+'</small></div><strong>'+(p.odds_american?am(p.odds_american):'—')+'</strong></div>'

 // -- feed loading ---------------------------------------------------
 // Fork (BetLab): check for a new daily feed on return. Keep the
 // reviewed slip and its explanations together until the user switches.
 function feedNotice(){
  if(pendingFeed)return btn('Review updated picks · '+when(pendingFeed.generated_at,'stamp')+' ET','Engine.reviewFeed()','full')
  if(usingSnapshot)return note('Showing the saved engine feed. Refresh to check for newer picks and prices.')
  return ''
 }
 function reviewFeed(){
  if(!pendingFeed||active!=='engine')return
  if(slipsBusy){notify('Paper slips are syncing. Try again in a moment.');return}
  feed=pendingFeed
  pendingFeed=null
  usingSnapshot=false
  resetPool()
  carPos=0
  shortIds=[]
  if(pool.sport!=='all'&&!sportsPresent().some(x=>x.key===pool.sport))pool.sport='all'
  pool.selected=pool.sport==='all'&&pool.when==='auto'?null:filtPicks().map(p=>p.pick_id)
  placedNotice=null
  slipConfirmId=null
  if(bbTab==='metrics')loadMetrics()
  render()
 }
 async function load(){
  if(loading||(feed&&!usingSnapshot&&Date.now()-lastChecked<180000))return
  loading=true;loadTried=true
  const initial=!feed
  // Fork (BetLab): do not let a partial response take down the landing
  // page. Both copies have the external engine's unchanged feed shape.
  const ready=f=>f?.bankroll?.headline&&f.training&&
   [f.picks,f.settled,f.passes,f.gate?.criteria,f.gate?.failing].every(Array.isArray)
  try{
   const r=await fetch('/feed.json',{cache:'no-store'})
   if(r.ok){
    const data=await r.json()
    if(ready(data)){
     lastChecked=Date.now()
     if(initial)feed=data
     else{
      const current=Date.parse((pendingFeed||feed).generated_at)
      const received=Date.parse(data.generated_at)
      if(Number.isFinite(received)&&(!Number.isFinite(current)||received>current))pendingFeed=data
      if(data.generated_at===feed.generated_at)usingSnapshot=false
     }
    }
   }
  }catch{}
  const saved=typeof window!=='undefined'?window.ENGINE_FEED_SNAPSHOT:globalThis.ENGINE_FEED_SNAPSHOT
  if(!feed&&ready(saved)){feed=saved;usingSnapshot=true}
  loading=false
  if(active!=='engine')return
  if(initial)render()
  else{
   const notice=el('engFeedNotice')
   if(notice&&notice.innerHTML!==feedNotice())notice.innerHTML=feedNotice()
  }
 }
 // Fork (BetLab): data requests are tied to entry, never their own renders.
 // Update only the returning panel so an active field or swipe survives.
 function mount(entering){
  if(!loadTried||entering)load()
  if(entering&&slipsError)slipsTried=false
  loadSlips()
  if(entering&&bbTab==='metrics')loadMetrics()
  if(bbTab==='place'&&feed)heroMount()
  else if(poolJob||autoTimer)resetPool()
 }

 // -- model panel verdict (feed panel block; absent on older feeds) --
 function panelNote(p){
  const pan=p.panel;if(!pan||!pan.verdict)return ''
  const say={lock:'the models agree',cap:'the models disagree — the panel stakes its most skeptical price',reject:'the models disagree — the panel would pass',pass:'below the panel bar'}[pan.verdict]||''
  return '<div class="dk-note">Panel · '+esc(cap(pan.verdict))+(say?' — '+esc(say):'')+(pan.spread==null?'':' · Spread '+(pan.spread*100).toFixed(1)+' pts')+'</div>'
 }
 function panelRows(p){
  const pan=p.panel;if(!pan||!pan.verdict)return ''
  let out=kv('Panel verdict',esc(cap(pan.verdict)))+(pan.spread==null?'':kv('Panel spread',(pan.spread*100).toFixed(1)+' pts'))
  if(pan.models)for(const k of ['champion','challenger','logistic'])if(pan.models[k]!=null)out+=kv('Panel · '+cap(k),pct(pan.models[k]))
  return out
 }

 // -- hero: money first (fork change: one seamless flow — put in
 // an amount and the engine generates the slip for it; one quiet
 // filter row for when/sport; any priced fight or game below can
 // be searched and simulated; the full pool block below the hero
 // stays for depth) --
 const epct=x=>x==null?'—':(x>0?'+':'')+N(x*100,1)+'%'
 function verdictBadge(p){
  const pan=p.panel;if(!pan||!pan.verdict)return ''
  const label={lock:'Models agree',cap:'Models disagree — smaller stake',reject:'Models disagree — engine passed',pass:'Below the bar'}[pan.verdict]||('Panel · '+cap(pan.verdict))
  return '<span class="eng-verdict '+esc(pan.verdict)+'">'+esc(label)+'</span>'
 }
 // -- slip generation (fork change: the engine builds the slip
 // for the amount put in — best value first, and every dollar
 // accounted for on the slip's face) --
 // Qualifying picks: locked ledger picks whose price still pays
 // better than the model's own chance — expected value per $1 =
 // model chance × decimal odds − 1, above zero. Stakes weight
 // by that value: $5 steps, $5 minimum, at most 8 bets, and
 // no per-bet maximum — paper slips carry no cap (Sarmad's
 // decision, 2026-12-26). Rounding dust goes back in $5
 // steps, in rank order, so the stakes sum exactly to the
 // amount put in whenever the rules allow; whatever cannot
 // be placed under those rules is reported as left over,
 // never silently dropped. Deterministic: same feed, amount
 // and filters in — the same slip out.
 const GEN={step:5,min:5,maxBets:8}
 function genSlip(picks,amount){
  const A=Math.max(0,Math.floor(+amount||0))
  const empty={lines:[],placed:0,leftover:amount,allBack:0,stakes:new Map()}
  if(!picks||!picks.length||A<GEN.min)return empty
  const qual=picks.map(p=>({p,ev:p.model_prob*p.odds_decimal-1}))
   .filter(x=>x.ev>0)
   .sort((a,b)=>(b.ev-a.ev)||(b.p.edge-a.p.edge)||(a.p.pick_id-b.p.pick_id))
  if(!qual.length)return empty
  const set=qual.slice(0,Math.min(GEN.maxBets,Math.floor(A/GEN.min)))
  // Water-fill: split A across the set in proportion to
  // value. No per-bet cap, so nothing is pinned: every bet
  // takes its full value-weighted share and the whole
  // amount distributes in one pass.
  const raw=new Map(set.map(x=>[x.p.pick_id,0]))
  let rest=A
  const w=set.reduce((a,x)=>a+x.ev,0)
  for(const x of set)raw.set(x.p.pick_id,rest*(x.ev/w))
  rest=0
  const placeable=rest<=0
  const lines=set.map(x=>({p:x.p,ev:x.ev,stake:Math.floor((raw.get(x.p.pick_id)||0)/GEN.step)*GEN.step}))
   .filter(l=>l.stake>=GEN.min)
  if(!lines.length)return empty
  let placed=lines.reduce((a,l)=>a+l.stake,0)
  if(placeable&&placed<A){
   // Rounding dust goes back in $5 steps, in rank order.
   // With no per-bet cap the dust simply fits; only a
   // remainder smaller than the $5 step stays left over
   // below.
   let dust=A-placed
   for(const l of lines){
    if(dust<GEN.step)break
    const add=Math.floor(dust/GEN.step)*GEN.step
    if(add>0){l.stake+=add;placed+=add;dust-=add}
   }
  }
  const stakes=new Map(lines.map(l=>[l.p.pick_id,l.stake]))
  const disp=[...lines].sort((a,b)=>(b.stake*(b.p.odds_decimal-1)-a.stake*(a.p.odds_decimal-1))||(b.ev-a.ev)||(a.p.pick_id-b.p.pick_id))
   .map(l=>({p:l.p,stake:l.stake,win:l.stake*(l.p.odds_decimal-1)}))
  // Allocate from whole dollars as before. Return every unused cent.
  const leftover=(Math.round(amount*100)-placed*100)/100
  return {lines:disp,placed,leftover,allBack:lines.reduce((a,l)=>a+l.stake*l.p.odds_decimal,0),stakes}
 }
 // A started game is never placeable, so the generator's pool
 // drops any pick whose start time has passed at generation
 // time — for every When filter (a Tonight slip generated at
 // 7 PM must not carry a 4:30 PM kickoff). The pick itself
 // stays in the feed, the ledger and Paper results and keeps
 // settling normally; only this pool changes. A pick with no
 // readable start time cannot be saved by the worker.
 const scheduled=p=>Number.isSafeInteger(p?.pick_id)&&p.pick_id>0&&Date.parse(p.starts_at)>Date.now()
 const nextTwoDays=48*3600*1000
 let genCache={key:'',gen:null},visibleSlip=null
 function generation(){
  if(!feed)return {lines:[],placed:0,leftover:pool.amount,allBack:0,stakes:new Map()}
  // Calendar filters roll over at midnight in New York, even on DST days.
  const now=Date.now()
  const day=pool.when==='tonight'||pool.when==='week'?dayNumber(now):null
  const key=[feed.generated_at,feed.picks.length,pool.amount,pool.sport,pool.when,day].join('|')
  if(genCache.feed!==feed||genCache.key!==key||now>=genCache.expires){
   // The server rejects duplicate IDs. Keep exact repeats once and
   // omit ambiguous IDs instead of choosing a conflicting quote.
   const picks=new Map()
   for(const p of filtPicks()){
    if(!picks.has(p.pick_id))picks.set(p.pick_id,p)
    else if(JSON.stringify(picks.get(p.pick_id))!==JSON.stringify(p))picks.set(p.pick_id,null)
   }
   const gen=genSlip([...picks.values()].filter(scheduled),pool.amount)
   const starts=gen.lines.map(l=>Date.parse(l.p.starts_at)).filter(Number.isFinite)
   // A future game can enter the rolling window before any current pick
   // starts. This also gives a previously empty slip a finite expiry.
   let expires=Math.min(...starts)
   if(pool.when==='2days'){
    for(const p of feed.picks){
     if(pool.sport!=='all'&&sportKeyOf(p)!==pool.sport)continue
     const enters=Date.parse(p.starts_at)-nextTwoDays
     if(enters>now&&enters<expires)expires=enters
    }
   }
   genCache={feed,key,gen,expires}
  }
  return genCache.gen
 }
 // Stakes at the current view: the generated slip's stake for a
 // pick on it; a pick the generator passed over shows the
 // engine's own ledger stake, so cards and the digest always
 // carry a real number. The Pool predictor below the fold
 // sizes its own simulation from its own Total pool field.
 const scaledStake=p=>{const s=generation().stakes.get(p.pick_id);return s!=null?s:p.stake}
 const scaledWin=p=>scaledStake(p)*(p.odds_decimal-1)
 const poolStake=p=>p.stake*(pool.amount/1000)
 // When a bet starts, in plain words (America/New_York): a relative
 // day plus the time, so a beginner sees when it resolves next to
 // what it pays.
 // Fork (BetLab): share formatters across all rows, and use calendar
 // parts instead of parsing a locale-dependent date string on iOS.
 const easternTime=opts=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',...opts})
 const dayFmt=easternTime({year:'numeric',month:'2-digit',day:'2-digit'})
 const hourFmt=easternTime({hour:'numeric',hourCycle:'h23'})
 const clockFmt=easternTime({hour:'numeric',minute:'2-digit'})
 const dateFmt=easternTime({weekday:'short',month:'short',day:'numeric'})
 function dayNumber(t){
  const date=Object.fromEntries(dayFmt.formatToParts(t).map(x=>[x.type,x.value]))
  return Date.UTC(+date.year,date.month-1,+date.day)/86400000
 }
 function dueLabel(p){
  if(!p.starts_at)return ''
  const t=new Date(p.starts_at);if(isNaN(t))return ''
  if(+t<=Date.now())return 'Scheduled start passed'
  const days=dayDiff(+t),time=clockFmt.format(t)
  if(days===0)return (+hourFmt.format(t)>=17?'Tonight':'Today')+' · '+time
  return (days===1?'Tomorrow':dateFmt.format(t))+' · '+time
 }
 // Plain-money lines (fork change: the group are beginners — money
 // and chances in plain words first, American odds small and
 // secondary, every term glossed where it appears).
 function moneyLine(p){
  const g=scaledStake(p),win=g*(p.odds_decimal-1)
  const source=generation().stakes.has(p.pick_id)?'On slip':'Ledger'
  return `<div class="eng-money" data-mid="${p.pick_id}"><span>${source} <b>${dollars(g)}</b></span><span>To win <b class="eng-win">${dollars(win)}</b></span></div>`
 }
 function splitLineFor(r,n){
  if(!r||pool.split<2)return ''
  const base=r.totalIn
  return '<div class="eng-splitline">Split '+pool.split+' ways · per person: <b>'+dollars(base/pool.split)+'</b> in · typical <span class="'+color(r.median/pool.split)+'">'+sd(r.median/pool.split)+'</span> · best '+sd(r.best/pool.split)+' · worst '+sd(r.worst/pool.split)+'</div>'
 }
 function splitStepper(){
  return '<span class="eng-splitstep">Split between <button type="button" class="btn tiny" aria-label="Fewer people" onclick="Engine.splitSet('+(pool.split-1)+')">−</button><b>'+pool.split+'</b><button type="button" class="btn tiny" aria-label="More people" onclick="Engine.splitSet('+(pool.split+1)+')">+</button> people</span>'
 }
 function splitSet(n){pool.split=Math.max(2,Math.min(8,+n||4));resetPool();render()}
 function slideRow(min,max,step,val,label){
  const pctv=max>min?((val-min)/(max-min)*100):0
  return '<div class="eng-sliderow"><input type="range" class="eng-range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'" style="--p:'+pctv+'%" aria-label="'+label+'" oninput="Engine.heroSlide(this.value,this)" onchange="Engine.heroSlideEnd()"></div>'
 }
 let pendingSlipFrame=0
 function heroSlide(v,inp){
  v=+v||0
  pool.amount=v
  const s=inp&&inp.classList&&inp.classList.contains('eng-range')?inp:(typeof document!=='undefined'?document.querySelector('.eng-range'):null)
  if(s){const mn=+s.min||0,mx=+s.max||0;if(mx>mn)s.style.setProperty('--p',((v-mn)/(mx-mn)*100)+'%')}
  const val=el('engSlideVal');if(val)val.textContent=dollars(v)
  resetPool()
  // Fork (BetLab): touch events can outpace the screen refresh. Keep
  // the native range live and avoid rebuilding every card during a drag.
  if(typeof requestAnimationFrame!=='function'){syncChips();refreshSlip();return}
  if(!pendingSlipFrame)pendingSlipFrame=requestAnimationFrame(()=>{
   pendingSlipFrame=0
   if(active==='engine'&&bbTab==='place'){syncChips();refreshSlip()}
  })
 }
 function heroSlideEnd(){
  if(pendingSlipFrame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(pendingSlipFrame)
  pendingSlipFrame=0
  const keepFocus=typeof document!=='undefined'&&document.activeElement?.classList?.contains('eng-range')
  render()
  if(keepFocus)document.querySelector('.eng-range')?.focus({preventScroll:true})
 }
 function syncChips(){
  if(typeof document==='undefined')return
  document.querySelectorAll('.eng-herofield .eng-chip').forEach(b=>{
   const n=+b.textContent.replace(/[^0-9]/g,'')
   b.setAttribute('aria-pressed',String(pool.amount===n))
  })
  document.querySelectorAll('.eng-herofield .eng-amt input').forEach(inp=>{inp.value=pool.amount})
 }
 function refreshMoney(){
  if(typeof document==='undefined'||!feed)return
  document.querySelectorAll('[data-mid]').forEach(e=>{const p=feed.picks.find(x=>String(x.pick_id)===e.getAttribute('data-mid'));if(p)e.outerHTML=moneyLine(p)})
  document.querySelectorAll('[data-dstake]').forEach(e=>{const p=feed.picks.find(x=>String(x.pick_id)===e.getAttribute('data-dstake'));if(p)e.textContent=dollars(scaledStake(p))})
 }
 // The slip re-fills itself while the slider moves: generation
 // is cheap arithmetic over the locked slate, so the whole
 // slip body simply re-renders at the new amount.
 function refreshSlip(){
  if(typeof document==='undefined'||!feed)return
  const b=el('engSlipBody');if(b)ViewPosition.paint(b,slipBodyHTML())
  const t=el('engSlipTitle');if(t)t.textContent=slipTitle()
  const split=el('engAllocation');if(split)split.innerHTML=allocationHTML()
 }
 function confWord(c){return c>=70?'High':c>=50?'Solid':c>=35?'Fair':'Low'}
 function bestAm(p){
  const raw=+p.best_price
  if(!isFinite(raw)||!p.best_book)return null
  const bp=Math.abs(raw)>=100?Math.round(raw):raw>=2?Math.round((raw-1)*100):raw>1?-Math.round(100/(raw-1)):null
  return bp==null||bp===p.odds_american?null:bp
 }
 // The slip dropdown's best price: the feed carries
 // best_price_american / best_book outright (older feeds used
 // best_price). Only a price that actually beats the DraftKings
 // price on the pick counts — otherwise the line renders nothing.
 function bookName(b){
  if(!b)return ''
  const map={draftkings:'DraftKings',fanduel:'FanDuel',betmgm:'BetMGM',caesars:'Caesars',espnbet:'ESPN BET',betrivers:'BetRivers',fanatics:'Fanatics'}
  return map[String(b).toLowerCase()]||cap(String(b).replace(/[-_]/g,' '))
 }
 function slipBest(p){
  const bp=p.best_price_american==null?bestAm(p):+p.best_price_american
  const dk=dec(p.odds_american)
  return p.best_book&&Number.isFinite(bp)&&dk&&dec(bp)>dk?{am:bp,book:p.best_book}:null
 }
 function panelPlain(pan){
  const sp=pan.spread
  if(pan.verdict==='lock')return 'All three models are close — they agree on this one.'
  if(pan.verdict==='cap')return 'The models disagree'+(sp!=null?' — they are '+(sp*100).toFixed(0)+' points apart':'')+'. That is why the stake is smaller: the engine bets its most careful price.'
  if(pan.verdict==='reject')return 'The models disagree too much — the engine would pass on this one.'
  if(pan.verdict==='pass')return 'This one is below the panel bar.'
  return ''
 }
 // Fork (BetLab): use the same dialog from a slip, a pick card or a search result.
 function breakEven(p){
  const odds=Number.isFinite(p.odds_decimal)&&p.odds_decimal>1?p.odds_decimal:dec(p.odds_american)
  return odds?pct(1/odds):'—'
 }
 // The feed can contain a newer observation than the price used to grade
 // a paper pick. Only show a change if we can establish the time order.
 function priceHistory(p){
  if(!p)return ''
  const movement=p.movement
  const pricedAt=Date.parse(p.priced_at)
  const lockedAt=Date.parse(p.locked_at)
  const at=Number.isFinite(pricedAt)?pricedAt:lockedAt
  const seen=Date.parse(movement?.last_seen)
  if(!Number.isFinite(at)){
   if(Number.isFinite(seen)&&movement.last_american===p.odds_american)
    return '<p class="eng-quote">Observed '+when(seen,'stamp')+' ET</p>'
   return ''
  }
  const lines=['Price recorded '+when(at,'stamp')+' ET']
  if(seen>at&&(!Number.isFinite(lockedAt)||seen>lockedAt)&&
     am(movement.last_american)!=='—'&&movement.last_american!==p.odds_american){
   lines.push('Later observation <b>'+am(movement.last_american)+'</b> · '+when(seen,'stamp')+' ET')
  }
  return '<p class="eng-quote">'+lines.join('<br>')+'</p>'
 }
 function whyInfo(kind,id,selection){
  return `<button type="button" class="eng-info" aria-label="${kind==='pass'?'Why the model passed':'Why this bet'} · ${esc(selection)}" aria-haspopup="dialog"
   data-kind="${esc(kind)}" data-id="${esc(id)}" onclick="Engine.whyBet(this.dataset.kind,this.dataset.id)">i</button>`
 }
 function showReason(p,body,title='Why this bet'){
  const opponent=p.opponent?' vs '+esc(p.opponent):''
  const due=dueLabel(p)
  const time=due&&Date.parse(p.starts_at)>Date.now()?due+' ET':due
  const context=[sportOf(p),time].filter(Boolean).map(esc).join(' · ')
  const model=p.model_version?'<p class="muted">Model · '+esc(p.model_version)+'</p>':''
  popup(title,'<div class="eng-why"><div class="eng-why-match">'+pairArt(p,30)+'<span><strong>'+esc(p.selection)+'</strong>'+opponent+'</span></div>'+
   '<p class="muted">'+context+'</p>'+body+model+'</div>')
 }
 function slideMath(input,outId,dec){
  const o=el(outId);if(!o)return
  const v=+input.value||0
  o.innerHTML='Put in <b>'+dollars(v)+'</b> → win <b class="green">'+dollars(v*(dec-1))+'</b> · back <b>'+dollars(v*dec)+'</b>'
 }
 function whatIf(p,outId){
  const g=Math.max(5,Math.round(scaledStake(p)/5)*5)
  return '<div class="eng-whatif"><span class="eng-flabel">Try your own amount on this one</span>'
   +'<div class="eng-sliderow"><input type="range" min="5" max="'+Math.max(500,g)+'" step="5" value="'+g+'" aria-label="Your amount on this bet" oninput="Engine.slideMath(this,\''+outId+'\','+p.odds_decimal+')"></div>'
   +'<div class="eng-whatif-out" id="'+outId+'">Put in <b>'+dollars(g)+'</b> → win <b class="green">'+dollars(g*(p.odds_decimal-1))+'</b> · back <b>'+dollars(g*p.odds_decimal)+'</b></div></div>'
 }
 function whyBet(kind,id){
  if(kind==='slip'){
   // Explain the row actually on screen, even if its start time just passed.
   const line=(visibleSlip||generation()).lines.find(l=>String(l.p.pick_id)===String(id))
   if(line)showReason(line.p,slipWhyHTML(line.p,line.stake))
   return
  }
  const e=searchIndex().find(x=>x.kind===kind&&String(x.id)===String(id));if(!e)return
  const p=e.p,isPick=kind==='pick'
  let h=''
  const reason=isPick?p.why:p.reason||p.why
  if(reason)h+='<p>'+esc(reason)+'</p>'
  h+='<div>'
   +kv('Model win probability',pct(p.model_prob))
   +kv('Market without margin',pct(p.market_prob))
   +kv('Edge',pp(p.edge))
   +kv('Break-even at '+am(p.odds_american),breakEven(p))
   +'</div>'
   +'<p>Edge compares the model with the market after removing the bookmaker’s margin. Break-even is the win rate needed to cover the stake at these odds.</p>'
   +'<div>'
   +kv(isPick?'DraftKings paper price':'DraftKings price recorded',am(p.odds_american))
  const bp=isPick?slipBest(p):null
  if(bp)h+=kv('Best recorded price',am(bp.am)+' at '+esc(bookName(bp.book)))
  if(!isPick&&p.target_american)h+=kv('Target price',am(p.target_american))
  h+='</div>'+priceHistory(p)
  const pan=p.panel
  if(pan&&pan.models){
   h+='<div class="eyebrow">The model panel</div><div>'
   if(pan.models.champion!=null)h+=kv('Champion model',pct(pan.models.champion,0)+' chance')
   if(pan.models.challenger!=null)h+=kv('Challenger model',pct(pan.models.challenger,0)+' chance')
   if(pan.models.logistic!=null)h+=kv('Stats model',pct(pan.models.logistic,0)+' chance')
   h+='</div><p>'+esc(panelPlain(pan))+'</p>'
  }
  if(p.confidence!=null){
   h+='<div>'+kv('Confidence score',p.confidence+' · '+confWord(p.confidence))+'</div>'
   if(p.confidence===49)h+='<p>Capped: bets like this'+(p.segment?' ('+esc(p.segment)+'s)':'')+' are held at 49 until they have proven themselves.</p>'
  }
  if(p.news_flag)h+='<p class="red">News check · '+esc(p.news_flag)+'</p>'
  if(isPick)h+=whatIf(p,'engWhyOut')
  showReason(p,h,isPick?'Why this bet':'Why the model passed')
 }
 // The slip breakdown uses the amount currently allocated to this selection.
 function slipWhyHTML(p,stake){
  const back=stake*p.odds_decimal,win=back-stake
  let h='<div class="eng-receipt">'+
   kv(esc(p.book||'DraftKings')+' paper odds',am(p.odds_american)+' ('+N(p.odds_decimal,2)+')')+
   kv('Paper stake',dollars(stake))+
   kv('Return if it wins',dollars(back))+
   kv('Profit if it wins','<span class="eng-win">'+dollars(win)+'</span>')+'</div>'
  h+=priceHistory(p)
  if(p.why)h+='<p>'+esc(p.why)+'</p>'
  h+='<p>The model estimates a <b>'+pct(p.model_prob)+'</b> chance to win. At '+am(p.odds_american)+', the break-even win rate is <b>'+breakEven(p)+'</b>.</p>'
  h+='<p>After removing the bookmaker’s margin, the market estimate is '+pct(p.market_prob)+'. The model differs by <b>'+pp(p.edge)+'</b>.</p>'
  const bp=slipBest(p)
  if(bp)h+='<p>Best recorded price <b>'+am(bp.am)+'</b> at '+esc(bookName(bp.book))+'.</p>'
  const pan=p.panel
  if(pan&&pan.verdict){
   const label={lock:'Models agree',cap:'Models disagree — smaller stake',reject:'Models disagree — engine passed',pass:'Below the panel bar'}[pan.verdict]||('Panel · '+cap(pan.verdict))
   h+='<div>'+kv('Model panel',label)+'</div><p>'+esc(panelPlain(pan))+'</p>'
  }
  if(p.confidence!=null){
   h+='<div>'+kv('Confidence score',p.confidence+' · '+confWord(p.confidence))+'</div>'
   const reason=p.confidence_reason||p.conf_reason
   if(reason)h+='<p>'+esc(reason)+'</p>'
   else if(p.confidence===49)h+='<p>Capped at 49: bets like this'+(p.segment?' ('+esc(p.segment)+'s)':'')+' are held there until they have proven themselves.</p>'
  }
  if(p.news_flag)h+='<p class="red">News check · '+esc(p.news_flag)+'</p>'
  return h
 }
 // Fork (BetLab): expand only the remaining lines of this slip in place.
 function morePicks(){
  const rest=el('engSlipRest'),button=el('engSlipMore')
  if(!rest||!button)return
  rest.hidden=!rest.hidden
  button.setAttribute('aria-expanded',String(!rest.hidden))
 }
 // -- group paper slips (fork change: the slip can be PLACED —
 // saved to the account's own paper portfolio via /api/slips
 // (KV-backed on the server), then graded in Paper results
 // against the feed's settled outcomes. The signature mirrors
 // the server's duplicate guard: same feed state, same amount,
 // same picks at the same stakes = the same slip.) --
 let groupSlips=null,slipsBusy=false,slipsTried=false,slipsError=false
 let placedNotice=null,slipConfirmId=null
 function slipSig(gen){
  return feed.generated_at+'|'+gen.placed.toFixed(2)+'|'+gen.lines.map(l=>l.p.pick_id+':'+l.stake+':'+l.p.odds_decimal).sort().join(',')
 }
 async function slipsApi(method,body,id){
  if(method==='DELETE'){
   const headers={'X-FightLab-Account':accountId,...(ownerKey?{'X-FightLab-Owner':ownerKey}:{})}
   const res=await fetch('/api/slips/'+encodeURIComponent(id),{method:'DELETE',headers})
   const v=await res.json().catch(()=>({}))
   if(!res.ok)throw Object.assign(Error(v.error||'Could not remove that slip'),{status:res.status})
   return v
  }
  return api('slips',body)
 }
 async function loadSlips(){
  if(groupSlips!==null||slipsBusy||slipsTried)return
  slipsTried=true;slipsBusy=true
  try{
   if(typeof api==='function'){
    const r=await api('slips')
    if(r&&Array.isArray(r.slips))groupSlips=r.slips
    else slipsError=true
   }
  }catch(e){slipsError=true}
  slipsBusy=false
  if(typeof active!=='undefined'&&active==='engine'&&feed){
   const actions=el('engPlaceActions'),paper=el('engPaperRows')
   if(bbTab==='place'&&actions)actions.innerHTML=placeRowHTML(generation())
   if(bbTab==='results'&&paper)paper.innerHTML=groupBlock()
  }
 }
 function placeRowHTML(gen){
  if(!gen.lines.length)return ''
  if(slipsBusy)return '<div class="eng-placerow"><button class="btn primary full" type="button" disabled>Loading paper slips…</button></div>'
  const mine=groupSlips?groupSlips.find(s=>s.sig===slipSig(gen)):null
  if(mine)return '<div class="eng-placerow eng-placerow2"><button type="button" class="btn primary" disabled>Already placed</button><button type="button" class="btn" onclick="Engine.viewPaperBets(\''+mine.id+'\')">View paper bets</button></div>'
  return '<div class="eng-placerow"><button type="button" class="btn primary full" onclick="Engine.placeSlip()">Place these paper bets</button></div>'
 }
 // -- post-place confirmation (fork change: placing answers
 // "where did they go?" on the spot — a small bar in his pinbar
 // tones with the slip summary and a View paper bets action
 // that flips to Paper results and lands on the slip itself,
 // scrolled into view with a brief accent outline. The same
 // route serves the Already placed state.) --
 function placedNoticeHTML(){
  if(!placedNotice)return ''
  const msg=placedNotice.dup?'That slip is already placed.':'Placed: '+num(placedNotice.n)+' bet'+(placedNotice.n===1?'':'s')+', '+dollars(placedNotice.total)+' in'
  return '<div class="eng-placednote"><span>'+esc(msg)+'</span>'
   +'<button type="button" class="btn tiny" onclick="Engine.viewPaperBets(\''+placedNotice.id+'\')">View paper bets</button>'
   +'<button type="button" class="eng-noteclose" aria-label="Dismiss" onclick="Engine.dismissPlaced()">×</button></div>'
 }
 function dismissPlaced(){placedNotice=null;render()}
 function viewPaperBets(id){
  placedNotice=null;slipConfirmId=null;bbTab='results';render()
  const go=()=>{const e=document.getElementById('eng-slip-'+id);if(!e)return;e.scrollIntoView({block:'center'});e.classList.add('eng-slipflash');setTimeout(()=>e.classList.remove('eng-slipflash'),2000)}
  if(typeof requestAnimationFrame!=='undefined')requestAnimationFrame(()=>setTimeout(go,30));else setTimeout(go,30)
 }
 function removeAsk(id){slipConfirmId=id;render()}
 function removeCancel(){slipConfirmId=null;render()}
 async function placeSlip(){
  if(slipsBusy||!feed)return
  const gen=generation()
  // After kickoff the same amount may now be allocated to different
  // picks. Show the new stakes before accepting another placement.
  if(gen!==visibleSlip){render();notify('The slip changed. Review the updated picks and stakes.');return}
  if(!gen.lines.length)return
  slipsBusy=true
  try{
   const payload={total_in:gen.placed,feed_generated_at:feed.generated_at,
    lines:gen.lines.map(l=>({pick_id:l.p.pick_id,selection:l.p.selection,opponent:l.p.opponent||'',sport:l.p.sport||'',stake:l.stake,odds_american:l.p.odds_american,odds_decimal:l.p.odds_decimal,starts_at:l.p.starts_at}))}
   const r=await slipsApi('POST',payload)
   if(r&&r.slip){
    groupSlips=[r.slip,...(groupSlips||[]).filter(s=>s.id!==r.slip.id)]
    placedNotice={id:r.slip.id,dup:!!r.duplicate,n:r.slip.lines.length,total:r.slip.total_in}
   }
  }catch(e){notify(e.status===409?e.message:'Could not save the paper slip. Try again.')}
  slipsBusy=false
  if(active==='engine')render()
 }
 async function deleteSlip(id){
  if(slipsBusy)return
  slipsBusy=true;slipConfirmId=null
  try{await slipsApi('DELETE',null,id);groupSlips=(groupSlips||[]).filter(s=>s.id!==id);notify('Slip removed.')}
  catch(e){notify(e&&e.message?e.message:'Could not remove that slip.')}
  slipsBusy=false
  if(active==='engine')render()
 }
 // -- DraftKings handoff (fork change: a checklist a human
 // follows into the DK app themselves. It never places
 // anything, never touches a DraftKings account or credential
 // — each line says which price to tap, which stake to type,
 // and links to the sport's DraftKings league page (pages
 // verified live on sportsbook.draftkings.com; no per-event
 // deep links are fabricated — a wrong link is worse than
 // none). A line whose game has already started is marked
 // skip: a pregame bet cannot be placed on a started game,
 // and DK's live price would be a different bet. Ticks and
 // got-prices on a PLACED slip persist on the slip record
 // via PATCH /api/slips/:id/dk; on the not-yet-placed
 // generated slip they live in memory only.) --
 const DK_LEAGUES={
  americanfootball_nfl:{url:'https://sportsbook.draftkings.com/leagues/football/nfl',label:'NFL'},
  basketball_nba:{url:'https://sportsbook.draftkings.com/leagues/basketball/nba',label:'NBA'},
  icehockey_nhl:{url:'https://sportsbook.draftkings.com/leagues/hockey/nhl',label:'NHL'},
  mma_mixed_martial_arts:{url:'https://sportsbook.draftkings.com/leagues/mma/ufc',label:'UFC'},
  baseball_mlb:{url:'https://sportsbook.draftkings.com/leagues/baseball/mlb',label:'MLB'},
  tennis_atp:{url:'https://sportsbook.draftkings.com/leagues/tennis/atp',label:'ATP'},
  tennis_wta:{url:'https://sportsbook.draftkings.com/leagues/tennis/wta',label:'WTA'}}
 const DK_HOME={url:'https://sportsbook.draftkings.com/',label:'DraftKings'}
 function dkLeague(key,label){
  if(key&&DK_LEAGUES[key])return DK_LEAGUES[key]
  const s=String(label||'')
  if(/mma|ufc/i.test(s))return DK_LEAGUES.mma_mixed_martial_arts
  const t=s.split('·')[0].trim().toUpperCase()
  for(const k in DK_LEAGUES)if(DK_LEAGUES[k].label===t)return DK_LEAGUES[k]
  return DK_HOME
 }
 let dkCtx=null,dkDraft={},dkDraftSig='',dkTimer=null
 const dkStarted=l=>{const t=Date.parse(l.starts_at);return !isNaN(t)&&t<=Date.now()}
 function dkLineFromPick(l){
  const p=l.p
  return {pick_id:p.pick_id,selection:p.selection,opponent:p.opponent||'',sport_key:p.sport_key||'',sport:sportOf(p),starts_at:p.starts_at,stake:l.stake,
   quote:p.dk_price_american==null||p.dk_price_american===p.odds_american?p:null,
   dk_american:p.dk_price_american!=null?p.dk_price_american:p.odds_american,
   odds_decimal:p.dk_price_decimal!=null?p.dk_price_decimal:p.odds_decimal}
 }
 function dkLineFromSlip(l){
  // Older saved slips have no price timestamps. Match the exact paper
  // selection before linking it to any observations in the current feed.
  const quote=feed.picks.find(p=>p.pick_id===l.pick_id&&p.selection===l.selection&&
   (p.opponent||'')===l.opponent&&p.starts_at===l.starts_at&&p.odds_american===l.odds_american)
  return {pick_id:l.pick_id,selection:l.selection,opponent:l.opponent||'',sport_key:'',sport:l.sport||'',starts_at:l.starts_at,stake:l.stake,
   quote,dk_american:l.odds_american,odds_decimal:l.odds_decimal}
 }
 function dkLines(){
  if(!dkCtx)return []
  if(dkCtx.kind==='gen')return dkCtx.lines
  const s=(groupSlips||[]).find(x=>x.id===dkCtx.id)
  return s?s.lines.map(dkLineFromSlip):[]
 }
 function dkMarks(){
  if(!dkCtx)return {}
  if(dkCtx.kind==='gen')return dkDraft
  const s=(groupSlips||[]).find(x=>x.id===dkCtx.id)
  return {...s?.dk,...dkPending.get(dkCtx.id)}
 }
 // Keep pending edits separate from confirmed data. Slips share a
 // storage document, so serialize requests and batch rapid changes.
 const dkPending=new Map()
 let dkSaving=false
 function dkSetMark(pickId,mark){
  const alert=el('dkAlert');if(alert)alert.textContent=''
  if(dkCtx.kind==='gen'){dkDraft[pickId]=mark;return}
  const {id}=dkCtx
  if(!dkPending.has(id))dkPending.set(id,{})
  dkPending.get(id)[pickId]=mark
  dkSave()
 }
 async function dkPatch(id,lines){
  const headers={'X-FightLab-Account':accountId,...(ownerKey?{'X-FightLab-Owner':ownerKey}:{})}
  const res=await fetch('/api/slips/'+encodeURIComponent(id)+'/dk',{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({lines})})
  const v=await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error(v.error||'Could not save that'),{status:res.status})
  return v
 }
 async function dkSave(){
  if(dkSaving)return
  dkSaving=true
  try{
   while(dkPending.size){
    const [id,pending]=dkPending.entries().next().value
    const sent=Object.entries(pending)
    let failed=false
    try{
     const r=await dkPatch(id,sent.map(([key,mark])=>({pick_id:Number(key),...mark})))
     if(r.slip?.id!==id||!r.slip.dk)throw Error('Missing handoff')
     const slip=groupSlips?.find(s=>s.id===id)
     if(slip)slip.dk=r.slip.dk
    }catch{failed=true}
    for(const [key,mark] of sent)if(pending[key]===mark){
     delete pending[key]
     if(failed&&dkCtx?.id===id)dkPaintRow(Number(key))
    }
    if(!Object.keys(pending).length)dkPending.delete(id)
    if(failed){
     if(dkCtx?.id===id)dkRefreshHead()
     dkMessage('Could not save the checklist update. Try again.',id)
    }
    if(active==='engine'&&bbTab==='results')render()
   }
  }finally{dkSaving=false}
 }
 function dkMessage(text,id){
  const alert=el('dkAlert')
  if(alert&&modal.open&&dkCtx?.id===id)alert.textContent=text
  else notify(text)
 }
 function dkHeadHTML(lines,marks){
  const live=lines.filter(l=>!dkStarted(l)),gone=lines.filter(l=>dkStarted(l))
  const stake=live.reduce((a,l)=>a+l.stake,0)
  const back=live.reduce((a,l)=>a+l.stake*(dec(l.dk_american)||l.odds_decimal),0)
  let h='<div class="eng-slipamount eng-dk-totals"><div><small>Total stake</small><b>'+dollars(stake)+'</b></div><div><small>Return if all win</small><b>'+dollars(back)+'</b></div><div><small>Profit if all win</small><b class="eng-win">'+dollars(back-stake)+'</b></div></div>'
  if(gone.length){
   const gs=gone.reduce((a,l)=>a+l.stake,0)
   h+='<p class="eng-dk-skipnote"><b>'+dollars(gs)+'</b> on '+gone.length+' started bet'+(gone.length===1?'':'s')+' — not counted above. Skip '+(gone.length===1?'it':'them')+' on DraftKings.</p>'
  }
  const ticked=live.filter(l=>marks[l.pick_id]&&marks[l.pick_id].placed).length
  h+='<p class="eng-dk-progress" id="dkProgress">DraftKings: '+ticked+' of '+live.length+' placed</p>'
  return h
 }
 function dkRowHTML(l,marks){
  const m=marks[l.pick_id]||{}
  const head='<div class="eng-dk-main">'+engAvatar(l,24)+'<b>'+esc(l.selection)+'</b>'+(l.opponent?'<small> vs '+esc(l.opponent)+'</small>':'')
   +'<span class="eng-dk-due">'+esc(dueLabel(l))+'</span></div>'
  if(dkStarted(l)){
   return '<div id="dk-row-'+l.pick_id+'" class="eng-dk-row eng-dk-started">'+head
    +'<p class="eng-dk-skipmsg">Already started — skip this one on DraftKings</p>'
    +'<div class="eng-dk-act"><label class="eng-dk-tick"><input type="checkbox" disabled'+(m.placed?' checked':'')+'> Placed</label></div></div>'
  }
  const lg=dkLeague(l.sport_key,l.sport)
  return '<div id="dk-row-'+l.pick_id+'" class="eng-dk-row">'+head
   +'<p class="eng-dk-guide">Paper odds <b>'+am(l.dk_american)+'</b> · Stake <b>'+dollars0(l.stake)+'</b></p>'
   +priceHistory(l.quote)
   +'<a class="eng-dk-link" href="'+lg.url+'" target="_blank" rel="noopener">Open '+esc(lg.label)+' on DraftKings</a>'
   +'<div class="eng-dk-act"><label class="eng-dk-tick"><input type="checkbox" '+(m.placed?'checked':'')+' onchange="Engine.dkTick('+l.pick_id+',this.checked)"> Placed</label>'
   +'<span class="eng-dk-got" id="dk-got-'+l.pick_id+'"'+(m.placed?'':' hidden')+'><label>Price you got <input type="text" inputmode="text" placeholder="+344 / -110" value="'+(m.got_price!=null?am(m.got_price):'')+'" onchange="Engine.dkGot('+l.pick_id+',this.value)"></label></span></div></div>'
 }
 const DK_GUIDE='<details class="eng-dk-guidebox"><summary>First time on DraftKings? Here’s how a bet goes in</summary><ol>'
  +'<li>Open the sport’s page from the link on any line below.</li>'
  +'<li>Find the game and tap the odds number next to our pick’s name — that drops it into your bet slip (the counter at the bottom of the DK app).</li>'
  +'<li>Open the bet slip, and type the stake from this sheet into the stake box for that bet.</li>'
  +'<li>Check the “to win” number looks sane, then tap Place bet.</li>'
  +'<li>Come back here and tick Placed, and type the price you actually got if it changed.</li></ol></details>'
 function dkSheetHTML(){
  const lines=dkLines(),marks=dkMarks()
  return '<div class="eng-dk">'
   +'<div id="dkHead">'+dkHeadHTML(lines,marks)+'</div><div id="dkAlert" role="alert"></div>'
   +'<p class="eng-dk-note">Totals use saved paper odds. Verify the current moneyline and payout in DraftKings. This checklist only records your updates.</p>'
   +DK_GUIDE
   +lines.map(l=>dkRowHTML(l,marks)).join('')
   +'<p class="eng-dk-caution">DraftKings will offer you extra bets and boosts while you place these. Ignore all of it. Place only what’s on this sheet.</p>'
   +'</div>'
 }
 function dkOpen(kind,id){
  if(kind==='gen'){
   const gen=visibleSlip||generation(),sig=slipSig(gen)
   if(sig!==dkDraftSig){dkDraftSig=sig;dkDraft={}}
   // Freeze the displayed stakes while this checklist is open.
   dkCtx={kind,lines:gen.lines.map(dkLineFromPick)}
  }else dkCtx={kind:'slip',id}
  popup('Take to DraftKings',dkSheetHTML(),true)
  dkWatchStarts()
 }
 function dkPaintRow(id){
  const row=el('dk-row-'+id),line=dkLines().find(l=>l.pick_id===id)
  if(row&&line)row.outerHTML=dkRowHTML(line,dkMarks())
 }
 function dkWatchStarts(){
  clearTimeout(dkTimer)
  if(!modal.open||!el('dkHead'))return
  const now=Date.now()
  let next=Infinity
  for(const l of dkLines()){
   const at=Date.parse(l.starts_at)
   if(at<=now)dkPaintRow(l.pick_id)
   else if(at<next)next=at
  }
  dkRefreshHead()
  if(Number.isFinite(next))dkTimer=setTimeout(dkWatchStarts,Math.min(next-now,2147483647))
 }
 function dkRefreshHead(){
  const h=el('dkHead');if(h)h.innerHTML=dkHeadHTML(dkLines(),dkMarks())
 }
 function dkTick(pickId,on){
  if(!dkLines().some(l=>l.pick_id===pickId&&!dkStarted(l))){dkWatchStarts();return}
  const cur={...(dkMarks()[pickId]||{placed:false,got_price:null})}
  cur.placed=!!on
  if(!on){
   cur.got_price=null
   const input=el('dk-got-'+pickId)?.querySelector('input')
   if(input)input.value=''
  }
  dkSetMark(pickId,cur)
  const got=el('dk-got-'+pickId);if(got)got.hidden=!on
  dkRefreshHead()
 }
 function dkGot(pickId,v){
  if(!dkMarks()[pickId]?.placed||!dkLines().some(l=>l.pick_id===pickId&&!dkStarted(l))){dkWatchStarts();return}
  const raw=String(v||'').trim()
  const cur={...(dkMarks()[pickId]||{placed:false,got_price:null})}
  if(!raw){cur.got_price=null}
  else{
   const n=Number(raw)
   if(!/^[+-]?[0-9]+$/.test(raw)||Math.abs(n)<100||Math.abs(n)>100000){
    dkMessage('Enter the price like +344 or -110.',dkCtx.id)
    const inp=el('dk-got-'+pickId)?.querySelector('input')
    if(inp)inp.value=cur.got_price!=null?am(cur.got_price):''
    return
   }
   cur.got_price=n
  }
  dkSetMark(pickId,cur)
 }
 // The Paper results card's quiet handoff line: how much of
 // this slip the owner actually put on DraftKings, and — once
 // every line carries a got price — how those prices compared
 // with the slip's, in plain words.
 function dkCardNote(s){
  const dk=s.dk||{}
  const ticked=s.lines.filter(l=>dk[l.pick_id]&&dk[l.pick_id].placed).length
  if(!ticked)return ''
  let h='<div class="eng-dkcard">DraftKings: '+ticked+' of '+s.lines.length+' placed'
  const priced=s.lines.filter(l=>dk[l.pick_id]?.placed&&dk[l.pick_id].got_price!=null)
  if(s.lines.length&&priced.length===s.lines.length){
   const avg=priced.reduce((a,l)=>{const g=dec(dk[l.pick_id].got_price),o=dec(l.odds_american);return a+(g&&o?(g-o)/o*100:0)},0)/priced.length
   h+=' · Got prices '+(Math.abs(avg)<0.5?'matched the slip’s':avg<0?'averaged '+Math.abs(avg).toFixed(0)+'% worse than the slip’s':'averaged '+avg.toFixed(0)+'% better than the slip’s')
  }
  return h+'</div>'
 }

 // Grading by join: the feed's settled list carries the outcome
 // per pick_id; a slip line's return is computed at the SLIP's
 // own stake and the price on the line — never the engine's.
 function settledByPick(){
  const m=new Map()
  for(const b of feed.settled||[])if(b.pick_id!=null)m.set(b.pick_id,b.result)
  return m
 }
 function lineGrade(line,results){
  const r=results.get(line.pick_id)
  if(!r)return {status:'Pending',profit:null,back:null}
  if(r==='win')return {status:'Won',profit:line.stake*(line.odds_decimal-1),back:line.stake*line.odds_decimal}
  if(r==='loss')return {status:'Lost',profit:-line.stake,back:0}
  return {status:'Push',profit:0,back:line.stake}
 }
 function slipGrade(slip,results){
  let settled=0,back=0,settledStakes=0,pendingStakes=0
  const lines=slip.lines.map(l=>{
   const g=lineGrade(l,results)
   if(g.status==='Pending')pendingStakes+=l.stake
   else{settled++;back+=g.back;settledStakes+=l.stake}
   return {...l,...g}
  })
  return {lines,settled,total:slip.lines.length,back,profit:back-settledStakes,pendingStakes}
 }
 // -- pick cards: his Top Plays anatomy (.tp-card) throughout —
 // meta row, pick row (selection + price), match line, the
 // plain-money line, his dl stats, his model-vs-price bar (fill =
 // the model's chance, white tick = the price's), confidence as
 // the same bar at meter size, verdict + why in the foot. An
 // engine pick and one of his picks share one silhouette. --
 function confRow(p){
  // The engine's real confidence from the feed: number, plain word
  // band, and his bar as the meter. Bands never round up — most
  // picks sit at 46–49 (segment caps), so Fair is common and
  // honest. No confidence in the feed → omit, never invent.
  if(p.confidence==null)return ''
  const c=Math.max(0,Math.min(100,p.confidence)),word=confWord(c)
  return '<div class="eng-confoot"><span>Confidence <b>'+c+'</b> · '+word+'</span><span class="tp-bar eng-confbar" aria-hidden="true"><i style="width:'+c+'%"></i></span></div>'
 }
 function pickCard(p,rankLabel,top=false){
  const due=dueLabel(p)
  return '<article class="tp-card eng-card eng-pcard'+(top?' eng-top':'')+'">'
   +matchupHTML(p)
   +'<div class="eng-pcard-main">'
   +'<div class="tp-meta"><span>'+esc(rankLabel)+' · Moneyline</span>'+(due?'<time>'+esc(due)+'</time>':'')+'</div>'
   +'<div class="tp-pick"><h3>'+esc(p.selection)+'</h3><b>'+am(p.odds_american)+'</b></div>'
   +'<p class="tp-match">vs '+esc(p.opponent||'')+' · '+esc(p.lane_label||cap(p.lane||''))+'</p>'
   +moneyLine(p)
   +'<dl><div><dt>Model</dt><dd>'+pct(p.model_prob,1)+'</dd></div><div><dt>Market</dt><dd>'+pct(p.market_prob,1)+'</dd></div><div><dt>Edge</dt><dd class="eng-win">'+pp(p.edge)+'</dd></div></dl>'
   +'<div class="tp-bar" aria-hidden="true"><i style="width:'+(p.model_prob*100)+'%"></i><em style="left:'+(p.market_prob*100)+'%"></em></div>'
   +confRow(p)
   +bestLine(p)
   +'<div class="tp-foot">'+verdictBadge(p)+'<span class="eng-whybtn">Why this bet'+whyInfo('pick',p.pick_id,p.selection)+'</span></div>'
   +'</div></article>'
 }
 // Best price across US books (feed best_price/best_book, added by
 // the engine upgrade; absent on older feeds — render nothing then).
 // One quiet line, never louder than the edge. best_price may arrive
 // as American odds or decimal; normalize to American for display.
 function bestLine(p){
  const bp=slipBest(p)
  if(!bp)return ''
  return '<div class="eng-bestline">Paper '+am(p.odds_american)+' · Best recorded <b>'+am(bp.am)+'</b> ('+esc(bookName(bp.book))+')</div>'
 }
 // -- the question bar's filters (fork change: the hero asks —
 // how much, which sport, how soon; Auto/All is the default for
 // everything, so answering nothing still gets the full
 // recommendation) --
 function sportLabel(k){return {mma_mixed_martial_arts:'MMA',basketball_nba:'NBA',americanfootball_nfl:'NFL',icehockey_nhl:'NHL',baseball_mlb:'MLB',tennis_atp:'ATP',tennis_wta:'WTA'}[k]||''}
 function sportOf(p){return sportLabel(p.sport_key)||String(p.sport||p.lane_label||'').split('·')[0].trim()}
 function sportKeyOf(p){return p.sport_key||sportOf(p)}
 function sportsPresent(){
  if(!feed)return []
  const seen=[]
  for(const p of feed.picks){const k=sportKeyOf(p);if(!seen.find(s=>s.key===k))seen.push({key:k,label:sportOf(p)})}
  return seen
 }
 function dayDiff(t){return dayNumber(t)-dayNumber(Date.now())}
 function whenOK(p){
  if(pool.when==='auto'||!p.starts_at)return true
  const t=new Date(p.starts_at).getTime();if(isNaN(t))return true
  const d=dayDiff(t)
  if(pool.when==='tonight')return d===0
  if(pool.when==='2days')return d>=0&&t-Date.now()<=nextTwoDays
  if(pool.when==='week')return d>=0&&d<=6
  return true
 }
 function filtPicks(){
  if(!feed)return []
  return feed.picks.filter(p=>(pool.sport==='all'||sportKeyOf(p)===pool.sport)&&whenOK(p))
 }
 function applyFilters(){pool.selected=filtPicks().map(p=>p.pick_id);resetPool();carPos=0;render()}
 function poolSport(k){if(pool.sport===k)return;pool.sport=k;applyFilters()}
 function poolWhen(k){if(pool.when===k)return;pool.when=k;applyFilters()}
 function emptyMsg(){
  const cand=pool.sport==='all'?feed.picks:feed.picks.filter(p=>sportKeyOf(p)===pool.sport)
  const sLabel=pool.sport==='all'?'':(cand.length?sportOf(cand[0]):sportLabel(pool.sport))
  const whenWord={tonight:'tonight','2days':'in the next 2 days',week:'this week',auto:''}[pool.when]
  if(!cand.length)return 'No '+(sLabel||'')+' picks right now.'
  const next=[...cand].filter(p=>new Date(p.starts_at).getTime()>=Date.now()).sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)))[0]
  if(!next)return 'No '+(sLabel?sLabel+' ':'')+'picks'+(whenWord?' '+whenWord:'')+' — no more '+(sLabel||'picks')+' in the current feed.'
  const dl=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric'}).format(new Date(next.starts_at))
  return 'No '+(sLabel?sLabel+' ':'')+'picks'+(whenWord?' '+whenWord:'')+' — next '+(sLabel||'up')+': '+dl+'.'
 }

 // -- the shortlist (fork change: the answer-first block — the
 // soonest slate, ranked by the biggest profit at the current
 // stake, with the why on the card's face) --
 let shortIds=[]
 function shortlist(){
  if(!feed||!feed.picks.length)return {label:'',list:[],slate:[],empty:''}
  const base=filtPicks()
  if(!base.length)return {label:'',list:[],slate:[],empty:emptyMsg()}
  const now=Date.now(),tz='America/New_York'
  const dstr=t=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t))
  const all=base.filter(scheduled)
  if(!all.length)return {label:'',list:[],slate:[],empty:'No upcoming picks match these filters.'}
  let set,label
  if(pool.when!=='auto'){
   set=all;label={tonight:'Tonight','2days':'Next 2 days',week:'This week'}[pool.when]
  }else{
   set=all.filter(p=>dstr(p.starts_at)===dstr(now));label='Tonight'
   if(set.length<3){
    const h48=all.filter(p=>new Date(p.starts_at).getTime()<=now+nextTwoDays)
    if(h48.length>set.length){set=h48;label='Next 48 hours'}
   }
   if(!set.length){
    const first=[...all].sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at)))[0]
    const d0=dstr(first.starts_at)
    set=all.filter(p=>dstr(p.starts_at)===d0)
    label='Next up: '+new Intl.DateTimeFormat('en-US',{timeZone:tz,weekday:'short',month:'short',day:'numeric'}).format(new Date(first.starts_at))
   }
  }
  if(pool.sport!=='all')label+=' · '+sportOf(base[0])
  const list=[...set].sort((a,b)=>(scaledWin(b)-scaledWin(a))||(b.edge-a.edge)).slice(0,5)
  return {label,list,slate:set,empty:''}
 }
 function shortBlock(){
  const sl=shortlist()
  if(sl.empty)return '<div class="eng-short"><div class="sectiontitle"><h3>Upcoming picks</h3></div><div class="note">'+esc(sl.empty)+'</div></div>'
  if(!sl.list.length)return ''
  shortIds=sl.list.map(p=>p.pick_id)
  return '<div class="eng-short"><div class="sectiontitle"><h3>Upcoming picks</h3></div>'
   +'<div class="eng-short-sub"><b>'+esc(sl.label)+'</b> · Ranked by potential profit, then model edge.</div>'
   +'<div class="eng-car" role="region" aria-label="Upcoming picks" tabindex="0">'+sl.list.map((p,i)=>pickCard(p,'#'+(i+1)+' · '+sportOf(p))).join('')+'</div>'
   +'<div class="eng-cta">'+btn('Simulate upcoming picks','Engine.simShortlist()','primary full','bolt')+'</div></div>'
 }
 // -- the slip (fork change: the page hands them the answer —
 // the engine generates a ready-made slip for the amount put
 // in, aimed at most potential profit: the best-value picks
 // from the locked slate, sized by genSlip, lines ranked by
 // the profit each makes if it hits. Totals are plain
 // arithmetic, checkable in your head. Built to fit a phone's
 // first screen whole: at most five lines shown, the rest of
 // the slip compressed into one line, the totals never off
 // the face of the slip, and any money the generator could
 // not responsibly place named as left over.) --
 // slip lines use whole dollars when the amount is whole
 // ($30 → win $285); cents appear only when they are real.
 const dollars0=n=>{if(n==null||!isFinite(n))return '—';const v=Math.round(n*100)/100;return '$'+(v%1===0?Math.abs(v).toLocaleString('en-US'):Math.abs(v).toFixed(2))}
 // Fork (BetLab): use the generated lines and totals verbatim. Odds and
 // opponents also stay available when the compact layout uses short names.
 function slipLine(l){
  const p=l.p,due=dueLabel(p),id=p.pick_id
  const opponent=p.opponent?' vs '+esc(p.opponent):''
  return `<div class="eng-slipitem">
   <div class="eng-slipline" data-slip="${id}">
    ${engAvatar(p,34,false)}
    <span class="eng-slipmain">
     <span class="eng-slipname"><span class="eng-fullname">${esc(p.selection)}</span><span class="eng-shortname">${esc(shortName(p))}</span></span>
     <span class="eng-slipdue">${esc(due)}<span class="eng-opponent">${opponent}</span></span>
    </span>
    <span class="eng-slipprice">${am(p.odds_american)}</span>
    <span class="eng-slipnums"><b><span class="eng-sr">Stake </span>${dollars0(l.stake)}</b><b class="eng-win"><span class="eng-sr">Potential profit </span>${dollars0(l.win)}</b></span>
    ${whyInfo('slip',id,p.selection)}
   </div>
  </div>`
 }
 function slipTotalsHTML(gen){
  if(!gen||!gen.lines.length)return ''
  return `<div class="eng-slipamount">
    <div><small>Total stake</small><b>${dollars(gen.placed)}</b></div>
    <div><small>Return if all win</small><b>${dollars(gen.allBack)}</b></div>
    <div><small>Profit if all win</small><b class="eng-win">${dollars(gen.allBack-gen.placed)}</b></div>
   </div>`
 }
 // Fork (BetLab): use the same team identities and logo sources as
 // the scoreboard. Partial nickname matches can pair unrelated teams.
 const isMMA=p=>/mma|ufc/i.test(sportOf(p))
 // The feed stores full names and external competition keys. Older
 // slips only carry a sport label. Resolve the league before either side.
 const artKeys={
  americanfootball_ncaaf:'cfb',americanfootball_cfl:'cfl',basketball_ncaab:'cbb',
  basketball_wncaab:'wcbb',basketball_wnba:'wnba',baseball_ncaa:'collegebase',
  soccer_epl:'epl',soccer_uefa_champs_league:'ucl',soccer_usa_mls:'mls',
  soccer_spain_la_liga:'laliga',soccer_italy_serie_a:'seriea',soccer_germany_bundesliga:'bundesliga',
  soccer_france_ligue_one:'ligue1',soccer_mexico_ligamx:'liga-mx',soccer_usa_nwsl:'nwsl',
  cricket_ipl:'ipl',cricket_big_bash:'bbl',boxing_boxing:'boxing'
 }
 const artLeagues=new Map()
 function artLeague(p){
  if(isMMA(p))return null
  if(!artLeagues.size){
   for(const c of sportLeagues)for(const label of [c.id,c.label,c.league])artLeagues.set(norm(label),c)
  }
  const key=String(p.sport_key||'')
  const code=Object.hasOwn(artKeys,key)?artKeys[key]:/^tennis_(atp|wta)_/.exec(key)?.[1]
  return artLeagues.get(norm(code||sportLabel(key)||key))||artLeagues.get(norm(sportOf(p)||p.lane))
 }
 function teamArt(p){
  const league=artLeague(p)
  return league&&!LeagueModel.individual(league.kind)?Sports.teamMark(league.id,{name:p.selection}):null
 }
 // The hero slip line's short name (fork change: full names
 // truncated to "Philadelphia Ea…" at phone width — the line
 // uses his scoreboard's short forms instead: the team nickname
 // for team sports, the surname for fighters. Cards below keep
 // the full name; the line just needs to be read at a glance.)
 function shortName(p){
  const art=teamArt(p)
  if(art&&art.label)return art.label
  const name=String(p.selection||'')
  if(isMMA(p))return name.trim().split(/\s+(?!Jr\.?$|Sr\.?$|III?$)/i).pop()
  return name
 }
 function initialsOf(name){
  return String(name||'').split(' ').filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'–'
 }
 function engAvatar(p,size,lazy=true){
  const s=size||26,name=String(p.selection||'')
  const league=artLeague(p)
  if(league){
   const art=Sports.badge(league.id,{name},LeagueModel.individual(league.kind),'',lazy)
   return '<span class="eng-avatar eng-sport" style="width:'+s+'px;height:'+s+'px">'+art+'</span>'
  }
  let img=''
  if(isMMA(p)){
   let z=byName&&resolve(name)
   // This feed appends Jr. to Garcia's roster name. Match only his
   // verified UFC ID for the picture and keep the ledger name intact.
   if(!z&&norm(name)==='stevegarciajr')z=roster?.find(x=>x.id==='97cf1a2c7c5e7889')
   if(z)img=Headshots.tag('ufc',z,{lazy,className:'eng-avatar-img'})
  }
  return '<span class="eng-avatar" style="width:'+s+'px;height:'+s+'px" aria-hidden="true"><b>'+esc(initialsOf(name))+'</b>'+img+'</span>'
 }
 function pairArt(p,size){
  const rival=p.opponent?engAvatar({...p,selection:p.opponent},size):''
  return '<span class="eng-pair-art">'+engAvatar(p,size)+rival+'</span>'
 }
 function matchupHTML(p){
  const a=teamArt(p),b=teamArt({...p,selection:p.opponent||''})
  const left=a?a.color:(isMMA(p)?'#667d48':'#587aa0'),right=b?b.color:(isMMA(p)?'#947cbf':'#587aa0')
  return '<div class="eng-matchup" style="--left:'+left+';--right:'+right+'">'
   +'<span class="eng-mside">'+engAvatar(p,34)+'<b>'+esc(p.selection)+'</b></span>'
   +'<span class="eng-mvs">vs</span>'
   +'<span class="eng-mside eng-mright">'+engAvatar({...p,selection:p.opponent||''},34)+'<b>'+esc(p.opponent||'')+'</b></span></div>'
 }
 function slipTitle(){
  const n=generation().lines.length
  return 'Paper slip'+(n?' · '+num(n)+(n===1?' pick':' picks'):'')
 }
 function slipBodyHTML(){
  const gen=generation()
  visibleSlip=gen
  if(!filtPicks().length)return note(esc(emptyMsg()))
  if(!gen.lines.length)return note(dollars(pool.amount)+' left over. No picks qualify at this amount.')
  const MAX=5,lines=gen.lines
  const shown=lines.length>MAX?lines.slice(0,MAX-1):lines
  let body=`<div class="eng-columns" aria-hidden="true"><span>Selection · ET</span><span class="eng-slipprice">Odds</span><span>Stake</span><span>To win</span></div>
   <div class="eng-sliplines">${shown.map(slipLine).join('')}</div>`
  if(lines.length>shown.length){
   const rest=lines.slice(shown.length),restIn=rest.reduce((a,l)=>a+l.stake,0)
   body+=`<div id="engSlipRest" hidden>${rest.map(slipLine).join('')}</div>
    <button type="button" class="eng-slipmorebtn" id="engSlipMore" aria-expanded="false" aria-controls="engSlipRest" onclick="Engine.morePicks()">
     <span>Show ${num(rest.length)} more · ${dollars(restIn)} staked</span><span>Show fewer picks</span>${icon('down',16)}
    </button>`
  }
  if(gen.leftover>0)body+='<div class="eng-slipmore">'+dollars(gen.leftover)+' left over. No additional stake fits the current picks.</div>'
  body+='<div id="engSlipTotals" aria-live="polite">'+slipTotalsHTML(gen)+'</div>'
  body+='<div id="engPlaceActions">'+placeRowHTML(gen)+'</div>'
  body+='<div class="eng-placerow eng-dkbtnrow"><button type="button" class="btn full" onclick="Engine.dkOpenGen()">Take to DraftKings</button></div>'
  body+='<p class="eng-slipnote">Paper only. Results update daily at noon.</p>'
  return body
 }
 // Fork (BetLab): visualize allocated stakes only. Never size or round a line here.
 function allocationHTML(){
  const totals=new Map()
  for(const {p,stake} of generation().lines){
   const sport=sportOf(p)||'Other'
   totals.set(sport,(totals.get(sport)||0)+stake)
  }
  if(!totals.size)return ''
  const groups=[...totals]
  return `<div class="eng-flabel">Stake by sport</div>
   <div aria-hidden="true" class="eng-distribution">${groups.map(([,v])=>`<i style="flex:${v}"></i>`).join('')}</div>
   <div class="eng-key">${groups.map(([sport,v])=>`<span>${esc(sport)} <b>${dollars0(v)}</b></span>`).join('')}</div>`
 }
 function slipBlock(){
  const chip=(pressed,js,label)=>'<button type="button" class="btn eng-chip" aria-pressed="'+pressed+'" onclick="'+js+'">'+label+'</button>'
  const group=(name,items)=>`<div class="eng-filtergrp" role="group" aria-label="${name}">
    <span class="eng-flabel">${name}</span><div>${items}</div>
   </div>`
  const timing=[['auto','Auto'],['tonight','Tonight'],['2days','Next 2 days'],['week','This week']]
  const ctl=`<section class="panel eng-panel eng-slipctl" aria-labelledby="engBudget">
   <div class="eng-qrow"><h3 id="engBudget">${icon('tune',20)}Slip amount</h3><span class="eng-slideval" id="engSlideVal">${dollars(pool.amount)}</span></div>
   <div class="eng-field eng-herofield"><div class="eng-ctlrow">
    ${[50,100,200,400].map(n=>chip(pool.amount===n,'Engine.amtChip('+n+')','$'+n)).join('')}
    <label class="eng-amt"><i>$</i><input type="number" inputmode="decimal" min="0" step="0.01" value="${pool.amount}" aria-label="Total amount to put in" onchange="Engine.amtSet(this.value)"></label>
   </div></div>
   ${slideRow(25,1000,5,pool.amount,'Total amount to put in')}
   <div class="eng-filterrow">
    ${group('When',timing.map(([k,l])=>chip(pool.when===k,"Engine.poolWhen('"+k+"')",l)).join(''))}
    ${group('Sport',chip(pool.sport==='all',"Engine.poolSport('all')",'All')+
     sportsPresent().map(sp=>chip(pool.sport===sp.key,"Engine.poolSport('"+esc(sp.key)+"')",esc(sp.label))).join(''))}
   </div>
   <div id="engAllocation">${allocationHTML()}</div>
   <p class="eng-guide">Select ${icon('info',16)} to see a pick’s odds, model and payout.</p>
  </section>`
  return `<div class="eng-hero">
   <section class="panel eng-panel eng-ticket" aria-labelledby="engSlipTitle">
    <div class="sectiontitle"><h3>${icon('bets',20)}<span id="engSlipTitle">${slipTitle()}</span>${info('slip','paper slip')}</h3><span class="mini">${esc(when(feed.generated_at,'full'))}</span></div>
    <div id="engSlipBody">${slipBodyHTML()}</div>
   </section>${ctl}
  </div>`
 }
 function simShortlist(){
  if(!shortIds.length)return
  pool.selected=[...shortIds];resetPool()
  render()
  notify('Simulating just the shortlist — '+shortIds.length+' picks.')
 }
 function scheduleAuto(){
  if(autoTimer)clearTimeout(autoTimer)
  if(pool.results||bbTab!=='place')return
  autoTimer=setTimeout(()=>{
   autoTimer=null
   if(active==='engine'&&bbTab==='place'&&!pool.results&&feed?.picks.length&&selPicks().length)runPool()
  },300)
 }
 function carStep(){const c=el('engCar');if(!c||!c.firstElementChild)return 0;return c.firstElementChild.getBoundingClientRect().width+15}
 function carIndex(){const c=el('engCar');if(!c)return 0;const w=carStep();return w?Math.max(0,Math.round(c.scrollLeft/w)):0}
 function carGo(i){const c=el('engCar');if(c)c.scrollTo({left:i*carStep(),behavior:'smooth'})}
 function carMove(d){carGo(carIndex()+d)}
 function carDots(){const d=el('engDots');if(!d||!d.children)return;const i=carIndex();for(let j=0;j<d.children.length;j++)d.children[j].classList.toggle('on',j===i)}
 function heroMount(){
  const c=el('engCar')
  if(c){const w=carStep();if(w)c.scrollLeft=carPos*w;carDots()
   c.addEventListener('scroll',()=>{carPos=carIndex();if(carTimer)clearTimeout(carTimer);carTimer=setTimeout(carDots,60)},{passive:true})}
  scheduleAuto()
 }
 function displayPicks(){
  const r=filtPicks()
  if(pool.sort==='soon')return [...r].sort((a,b)=>String(a.starts_at||'').localeCompare(String(b.starts_at||'')))
  if(pool.sort==='prize')return [...r].sort((a,b)=>scaledWin(b)-scaledWin(a))
  return [...r].sort((a,b)=>(b.edge-a.edge)||(segRank(a)-segRank(b)))
 }
 // -- below the slip: the browsing. Everything here is optional
 // — the slip above is the recommendation; this panel opens
 // every pick up in full. Sizing and the when/sport filters
 // live in the hero now, so nothing here re-sizes the slip. --
 function exploreBlock(){
  const byEdge=rankedPicks()
  if(!byEdge.length)return ''
  const ranked=displayPicks()
  const chip=(pressed,js,label)=>'<button type="button" class="btn eng-chip" aria-pressed="'+pressed+'" onclick="'+js+'">'+label+'</button>'
  const summary='<p class="eng-summary"><b>'+num(ranked.length)+' of '+num(byEdge.length)+' picks</b> match your filters. The edge compares the model with the market after removing the bookmaker’s margin.</p>'
  const sortRow='<div class="eng-sortrow"><h3>Compare picks</h3><div role="group" aria-label="Sort picks">'
   +[['edge','Best edge'],['soon','Soonest'],['prize','Highest profit']].map(([k,l])=>chip(pool.sort===k,'Engine.poolSort(\''+k+'\')',l)).join('')+'</div></div>'
  const carPicks=ranked.slice(0,12)
  const car=ranked.length?'<div class="eng-carwrap"><div class="eng-car" id="engCar" tabindex="0" role="region" aria-label="Ranked picks">'+carPicks.map((p,i)=>pickCard(p,'#'+(i+1)+' · '+sportOf(p),i===0)).join('')+'</div></div>':''
  const rows=ranked.map((p,i)=>'<div class="eng-drow"><span class="eng-drank">'+(i+1)+'</span><span class="eng-dname">'+engAvatar(p,20)+' '+esc(p.selection)+'</span><span class="eng-dodds">'+am(p.odds_american)+'</span><span class="eng-dedge">'+pp(p.edge)+'</span><span class="eng-dstake" data-dstake="'+p.pick_id+'">'+dollars(scaledStake(p))+'</span></div>').join('')
  const all=ranked.length?'<details id="engAllDetails"><summary>All '+num(ranked.length)+' picks</summary><div class="eng-digest">'+rows+'</div></details>':''
  const search='<div class="eng-search"><span class="eng-flabel">Search a fight or game</span>'
   +'<input type="search" placeholder="Try a name — Morales, Lakers, Brady…" aria-label="Search a fight or game" oninput="Engine.searchQ(this.value)">'
   +'<div id="engSearchOut"></div><div id="engSimCard"></div></div>'
  const passLine=feed.passes.length?'<div class="note">Waiting on price: '+feed.passes.map(p=>'<b>'+esc(String(p.selection).split(' ').slice(-1)[0])+' '+am(p.target_american)+'</b>').join(' · ')+'</div>':''
  return '<section class="panel eng-panel" id="engExplore">'
   +'<div class="sectiontitle"><h3>Explore picks</h3></div>'
   +summary+shortBlock()+sortRow+car+all+search+passLine
   +'</section>'
 }
 // -- search the priced universe: the engine's picks and its
 // target-price passes — everything the feed honestly prices.
 // Unpriced events are never invented; his Theoretical fights
 // simulator covers hypothetical matchups. --
 function searchIndex(){
  if(!feed)return []
  const picks=feed.picks.map(p=>({kind:'pick',id:p.pick_id,label:p.selection+' vs '+(p.opponent||''),sub:(p.lane_label||cap(p.lane||''))+' · '+am(p.odds_american)+' · Edge '+pp(p.edge),p}))
  const passes=feed.passes.map(p=>({kind:'pass',id:p.event_id,label:p.selection+' vs '+(p.opponent||''),sub:'Engine pass · target '+am(p.target_american)+' · Edge '+pp(p.edge),p}))
  return [...picks,...passes]
 }
 function searchQ(v){
  const out=el('engSearchOut');if(!out)return
  const q=String(v||'').trim().toLowerCase()
  if(q.length<2){out.innerHTML='';return}
  // Keep the six-result limit from hiding upcoming matchups behind older
  // ledger entries. A search may match either side of a game.
  const now=Date.now()
  const upcoming=e=>Date.parse(e.p.starts_at)>now
  const hits=searchIndex()
   .filter(e=>(e.p.selection+' '+(e.p.opponent||'')+' '+(e.p.event||'')).toLowerCase().includes(q))
   .sort((a,b)=>Number(upcoming(b))-Number(upcoming(a)))
   .slice(0,6)
  out.innerHTML=hits.length?hits.map(e=>'<button type="button" class="eventrow" data-kind="'+esc(e.kind)+'" data-id="'+esc(e.id)+'" onclick="Engine.simCard(this.dataset.kind,this.dataset.id)">'+pairArt(e.p,24)+'<span class="eng-search-label"><b>'+esc(e.label)+'</b><small>'+esc(e.sub)+'</small></span><span><span class="green">Simulate</span></span></button>').join('')
   :note('Nothing priced matches that — search covers the engine’s current picks and its target-price passes only.')
 }
 function simCard(kind,id){
  const e=searchIndex().find(x=>x.kind===kind&&String(x.id)===String(id));if(!e)return
  const p=e.p,box=el('engSimCard');if(!box)return
  const isPick=kind==='pick',inSel=isPick&&(!pool.selected||pool.selected.includes(p.pick_id)),due=dueLabel(p)
  box.innerHTML='<article class="tp-card eng-card eng-simcard eng-pcard">'+matchupHTML(p)+'<div class="eng-pcard-main">'
   +'<div class="tp-meta"><span>'+(isPick?'Engine pick':'Engine pass')+' · Moneyline</span>'+(due?'<time>'+esc(due)+'</time>':'')+'</div>'
   +'<div class="tp-pick"><h3>'+esc(p.selection)+'</h3><b>'+am(p.odds_american)+'</b></div>'
   +'<p class="tp-match">vs '+esc(p.opponent||'')+' · '+esc(p.lane_label||p.sport||cap(p.lane||''))+'</p>'
   +(isPick?moneyLine(p):'')
   +(isPick
     ?'<dl><div><dt>Model</dt><dd>'+pct(p.model_prob)+'</dd></div><div><dt>Market</dt><dd>'+pct(p.market_prob)+'</dd></div><div><dt>Edge</dt><dd class="green">'+pp(p.edge)+'</dd></div></dl>'
      +'<div class="tp-bar" aria-hidden="true"><i style="width:'+(p.model_prob*100)+'%"></i><em style="left:'+(p.market_prob*100)+'%"></em></div>'
      +confRow(p)
     :'<dl><div><dt>Target price</dt><dd>'+(p.target_american?am(p.target_american):'—')+'</dd></div><div><dt>Model says</dt><dd>~'+pct(p.model_prob,0)+'</dd></div><div><dt>Edge</dt><dd class="green">'+pp(p.edge)+'</dd></div></dl>')
   +'<div>'
   +kv('Engine suggests on this one',isPick?dollars(p.stake):'—')
   +kv('On your slip',isPick&&generation().stakes.has(p.pick_id)?dollars(scaledStake(p)):'—')
   +'</div>'
   +(isPick?bestLine(p):'')
   +'<div class="tp-foot">'+(isPick?verdictBadge(p):'')+'<span class="eng-whybtn">'+(isPick?'Why this bet':'Why the model passed')+whyInfo(kind,id,p.selection)+'</span></div>'
   +(isPick?whatIf(p,'engSimOut'):'')
   +(isPick
     ?(inSel?note('Already in your simulation.'):'<div class="eng-cta">'+btn('Add to my simulation','Engine.addToSim('+p.pick_id+')','primary full','bolt')+'</div>')
     :note(esc(p.reason)+'. The engine bets this only at '+am(p.target_american)+' or better, so it stays out of the simulation at today’s price.'))
   +'</div></article>'
  if(box.scrollIntoView)box.scrollIntoView({block:'nearest'})
 }
 function addToSim(id){
  const cur=pool.selected?[...pool.selected]:feed.picks.map(p=>p.pick_id)
  if(!cur.includes(id))cur.push(id)
  pool.selected=cur;resetPool()
  render()
  const p=feed.picks.find(x=>x.pick_id===id)
  if(p)notify(p.selection+' added — simulation updated.')
 }

 // -- tickets (his DK anatomy, fed by the ledger) --------------------
 function pickTicket(p){
  const d=p.odds_decimal,stress=Math.max(0,p.model_prob-.05),roi=p.model_prob*d-1
  const groq=(p.why?'<p>'+esc(p.why)+'</p>':'')+(p.news_flag?'<p class="red">News check · '+esc(p.news_flag)+'</p>':'')
  return '<article class="dk-ticket dk-chosen">'
  +'<div class="dk-row"><span class="dk-eyebrow">Moneyline · Entered '+am(p.odds_american)+'</span><span class="dk-decision green">Plan stake '+dollars(p.stake)+'</span></div>'
  +legRow(p)
  +'<div class="dk-stats">'+meta('Hit chance',pct(p.model_prob))+meta('Est. ROI',pct(roi),roi>0?'green':'red')+meta('Win net',dollars(p.win_net),'green')+'</div>'
  +'<div class="dk-scale" aria-hidden="true"><i style="width:'+(p.model_prob*100)+'%"></i><b style="left:'+(100/d)+'%"></b></div>'
  +'<div class="dk-note">Stress '+pct(stress)+' · Break-even '+pct(1/d)+'</div>'
  +panelNote(p)
  +'<details data-ticket="engine-'+p.pick_id+'"><summary>How this was priced</summary>'
  +groq
  +kv('Engine model',pct(p.model_prob))+kv('Market, no vig',pct(p.market_prob))+kv('Edge',pp(p.edge))+kv('After stress',pct(stress))
  +(p.confidence==null?'':kv('Confidence score',p.confidence+' / 100'))+panelRows(p)+kv('Segment',esc(cap(p.segment||'')))+kv('Model version',esc(p.model_version))
  +kv('Priced',esc(when(p.priced_at,'stamp'))+' ET · DraftKings')
  +'<p>Locked in the paper ledger before the event. Locked picks are immutable — the engine cannot edit or delete a loser after the fact.</p></details></article>'
 }
 function passTicket(p){
  const d=p.odds_decimal,stress=Math.max(0,p.model_prob-.05)
  return '<article class="dk-ticket">'
  +'<div class="dk-row"><span class="dk-eyebrow">Moneyline · DK '+am(p.odds_american)+'</span><span class="dk-decision">Watch for a price</span></div>'
  +legRow(p)
  +'<div class="dk-stats">'+meta('Hit chance',pct(p.model_prob))+meta('Current odds',am(p.odds_american))+meta('Target odds',p.target_american?am(p.target_american):'—')+'</div>'
  +'<div class="dk-scale" aria-hidden="true"><i style="width:'+(p.model_prob*100)+'%"></i><b style="left:'+(100/d)+'%"></b></div>'
  +'<div class="dk-note">Stress '+pct(stress)+' · Target before rounding</div>'
  +'<details data-ticket="engine-pass-'+esc(p.event_id)+'"><summary>How this was priced</summary>'
  +kv('Engine model',pct(p.model_prob))+kv('Market, no vig',pct(p.market_prob))+kv('Edge',pp(p.edge))+kv('After stress',pct(stress))+kv('Target after stress',p.target_american?am(p.target_american):'—')
  +'<p>'+esc(p.reason)+'. The engine bets this only at '+am(p.target_american)+' or better — the whole price where the stressed chance clears break-even with the 4% edge the runner requires.</p></details></article>'
 }

 // -- the full tickets, further down the view (fork change: the hero
 // above is the digest of this same set; this panel is the detail —
 // pricing disclosures, per-model panel rows, stress tests) --
 function ticketsPanel(){
  const ranked=rankedPicks()
  let body='<div class="dk"><div class="dk-grid">'
   +(ranked.length?ranked.map(pickTicket).join(''):note('No open engine picks right now.'))
   +'</div></div>'
  if(feed.passes.length)body+='<div class="eyebrow eng-hero-sub">Target prices · engine passes</div>'
   +'<div class="dk"><div class="dk-grid">'+feed.passes.map(passTicket).join('')+'</div></div>'
  body+=note('Every locked pick as its full ticket, ranked by edge — how it was priced, the model panel’s verdict and the stress test. Passes sit beneath at the target price that would change the engine’s mind.')
  return panel('Full tickets'+info('panel','model panel'),'<details><summary>View '+num(ranked.length)+' tickets and '+num(feed.passes.length)+' target prices</summary>'+body+'</details>')
 }

 // -- the view toggle (fork change: three ways into Best Bets —
 // place the paper bets, see how the paper trading is doing, or
 // open the metrics dashboard. His .tp-tabs segmented control;
 // Place bets is the landing state and the slip below is
 // untouched by switching.) --
 function betsTabsHTML(){
  return '<div class="tp-tabs eng-bettabs" role="group" aria-label="Best Bets view">'
   +'<button type="button" aria-pressed="'+(bbTab==='place')+'" onclick="Engine.betsTab(\'place\')">Place bets</button>'
   +'<button type="button" aria-pressed="'+(bbTab==='results')+'" onclick="Engine.betsTab(\'results\')">Paper results</button>'
   +'<button type="button" aria-pressed="'+(bbTab==='metrics')+'" onclick="Engine.betsTab(\'metrics\')">Metrics</button></div>'
 }
 function setBetsTab(t){
  bbTab=(t==='results'||t==='metrics')?t:'place';placedNotice=null;slipConfirmId=null
  if(bbTab==='metrics')loadMetrics()
  if(bbTab==='results'&&slipsError){slipsTried=false;slipsError=false;loadSlips()}
  render()
  if(typeof document!=='undefined')document.querySelector?.('.eng-bettabs [aria-pressed=true]')?.focus?.({preventScroll:true})
 }

 // -- paper results (fork change: how the paper trading is
 // doing, at a glance — computed from the feed's own settled
 // list and gate block, the ledger's real numbers. Record,
 // profit and ROI are plain sums over settled bets; the gate
 // line quotes the gate's own count and criteria.) --
 function perfStats(){
  const s=feed.settled||[]
  let w=0,l=0,push=0,staked=0,profit=0
  for(const b of s){staked+=+b.stake||0;profit+=+b.profit||0;if(b.result==='win')w++;else if(b.result==='loss')l++;else if(b.result==='push')push++}
  return {n:s.length,w,l,push,staked,profit,roi:staked>0?profit/staked:null}
 }
 function laneLabelFor(b){
  const lane=(feed.bankroll.lanes||[]).find(x=>x.lane===b.lane)
  return lane?lane.label:(b.sport||cap(b.lane||''))
 }
 function engineRecordBlock(){
  const st=perfStats(),g=feed.gate
  let body='<div class="tiles">'
   +tile('Record',st.w+'–'+st.l+(st.push?'–'+st.push:''))
   +tile('Paper profit',sd(st.profit),st.profit>0?'green':st.profit<0?'red':'')
   +tile('ROI',st.roi==null?'—':epct(st.roi),st.roi!=null&&st.roi>0?'green':st.roi!=null&&st.roi<0?'red':'')
   +tile('Bets settled',num(st.n))
   +'</div>'
  if(g){
   body+='<div class="eng-gatebar"><div class="tp-bar" aria-hidden="true"><i style="width:'+Math.min(100,(g.settled/g.needed)*100)+'%"></i></div>'
    +'<p><b>'+esc(laneLabelFor(g))+'</b> · '+num(g.settled)+' of '+num(g.needed)+' bets settled for model validation.'
    +(g.failing&&g.failing.length?' '+num(g.failing.length)+' checks still pending.':' All checks passed.')+'</p></div>'
  }
  if(!st.n)return panel('Engine record · All sports',body+note('No settled results in this feed yet.'))
  const byLane=new Map()
  for(const b of feed.settled){
   if(!byLane.has(b.lane))byLane.set(b.lane,{label:laneLabelFor(b),n:0,w:0,l:0,push:0,profit:0})
   const r=byLane.get(b.lane);r.n++;r.profit+=+b.profit||0
   if(b.result==='win')r.w++;else if(b.result==='loss')r.l++;else if(b.result==='push')r.push++
  }
  const rows=[...byLane.values()].sort((a,b)=>b.n-a.n)
  body+=grid(['Sport','Settled','W–L','Profit'],rows.map(r=>[esc(r.label),num(r.n),r.w+'–'+r.l+(r.push?'–'+r.push:''),'<span class="'+color(r.profit)+'">'+sd(r.profit)+'</span>']))
  body+='<div class="eyebrow eng-hero-sub">Latest results</div>'
  body+=feed.settled.slice(0,8).map(b=>{
   const res=b.result==='win'?'<span class="green">Won</span>':b.result==='loss'?'<span class="red">Lost</span>':'<span>Push</span>'
   return '<div class="eng-drow"><span class="eng-dname">'+engAvatar(b,20)+' '+esc(b.selection)+'</span><span class="eng-dres">'+res+'</span>'
    +(b.clv!=null?'<span class="eng-dclv">CLV '+epct(b.clv)+'</span>':'')
    +'<span class="eng-dprofit '+color(b.profit)+'">'+sd(b.profit)+'</span></div>'
  }).join('')
  return panel('Engine record · All sports',body)
 }
 // -- the group's own placed slips (fork change: the Paper
 // results dashboard leads with OUR paper bets — every slip
 // this account placed, graded line by line against the feed.
 // Back so far counts only settled lines; what is still riding
 // is named as pending, never blended into the profit.) --
 function slipCard(s,g){
  const placed=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(s.placed_at))
  const status=num(g.settled)+' of '+num(g.total)+' settled'+(g.settled?' · '+sd(g.profit)+' so far':' · all pending')
  const rows=g.lines.map(l=>{
   const due=l.status==='Pending'?dueLabel(l):''
   const right=l.status==='Pending'
    ?'<span class="eng-dres">Pending</span>'+(due?'<span class="eng-dclv">'+esc(due)+'</span>':'')
    :'<span class="eng-dres">'+(l.status==='Won'?'<span class="green">Won</span>':l.status==='Lost'?'<span class="red">Lost</span>':'Push')+'</span><span class="eng-dprofit '+color(l.profit)+'">'+sd(l.profit)+'</span>'
   return '<div class="eng-drow"><span class="eng-dname">'+engAvatar(l,20)+' '+esc(l.selection)+' <small>vs '+esc(l.opponent||'')+'</small></span><span class="eng-dstake2">'+dollars(l.stake)+' @ '+am(l.odds_american)+'</span>'+right+'</div>'
  }).join('')
  // Removal (fork change: an accident undo, offered only while
  // every line is still pending — the endpoint enforces the
  // same rule — and confirmed inline, never one-tap final.)
  // The DraftKings handoff button is always on the card: the
  // sheet is a checklist for the human, independent of how
  // the paper grading is going.
  let foot='<div class="eng-slipcard-foot"><button type="button" class="btn tiny" onclick="Engine.dkOpenSlip(\''+s.id+'\')">Take to DraftKings</button></div>'
  if(g.settled===0){
   foot+=slipConfirmId===s.id
    ?'<div class="eng-slipcard-foot eng-confirmrow"><span>Remove this slip?</span><button type="button" class="btn tiny" onclick="Engine.deleteSlip(\''+s.id+'\')">Remove</button><button type="button" class="btn tiny subtle" onclick="Engine.removeCancel()">Keep</button></div>'
    :'<div class="eng-slipcard-foot"><button type="button" class="btn tiny subtle" onclick="Engine.removeAsk(\''+s.id+'\')">Remove slip</button></div>'
  }
  return '<article class="eng-slipcard" id="eng-slip-'+s.id+'"><div class="eng-slipcard-head"><span><b>'+esc(placed)+'</b> · '+dollars(s.total_in)+' in</span><span class="eng-slipcard-status">'+esc(status)+'</span></div>'
   +dkCardNote(s)
   +'<details><summary>See the bets</summary>'+rows+'</details>'+foot+'</article>'
 }
 function groupBlock(){
  if(groupSlips===null)return panel('Your paper slips',note(slipsError?'Could not load your paper bets — reopen this tab in a moment.':'Loading your paper bets…'))
  if(!groupSlips.length)return panel('Your paper slips',note('No paper bets placed yet — generate a slip and tap Place these paper bets.'))
  const results=settledByPick()
  let totIn=0,totBack=0,totSettledStakes=0,pendLines=0,pendStakes=0
  const grades=groupSlips.map(s=>{
   const g=slipGrade(s,results)
   totIn+=s.total_in;totBack+=g.back;totSettledStakes+=g.lines.reduce((a,l)=>a+(l.status==='Pending'?0:l.stake),0)
   pendLines+=g.total-g.settled;pendStakes+=g.pendingStakes
   return g
  })
  const profit=totBack-totSettledStakes
  let body='<div class="tiles">'
   +tile('Total in',dollars(totIn))
   +tile('Back so far',dollars(totBack))
   +tile('Profit so far',sd(profit),profit>0?'green':profit<0?'red':'')
   +tile('Still pending',num(pendLines)+(pendLines===1?' bet':' bets'))
   +'</div>'
  if(pendLines)body+='<p class="eng-groupsub">'+dollars(pendStakes)+' still riding on '+num(pendLines)+' unsettled bet'+(pendLines===1?'':'s')+' — profit counts settled bets only.</p>'
  body+=groupSlips.map((s,i)=>slipCard(s,grades[i])).join('')
  return panel('Your paper slips',body)
 }
 function resultsBlock(){
  return '<div id="engPaperRows">'+groupBlock()+'</div>'+engineRecordBlock()
 }

 // -- metrics dashboard (fork change: the standing roll-up —
 // the engine's combined record from the feed's metrics block,
 // the group's own slip totals from /api/metrics (aggregates
 // only, served by worker/group-slips.js), and the picks due
 // in the next 24 hours. Every number is the ledger's or the
 // slips store's; nothing is computed up here beyond display.) --
 let groupMetrics=null,metricsBusy=false,metricsError=false
 async function loadMetrics(){
  if(metricsBusy)return
  metricsBusy=true;metricsError=false
  try{
   if(typeof api==='function'){
    const r=await api('metrics')
    if(r&&Array.isArray(r.accounts)&&r.combined)groupMetrics=r
    else metricsError=true
   }
  }catch(e){metricsError=true}
  metricsBusy=false
  if(typeof active!=='undefined'&&active==='engine'&&bbTab==='metrics'){
   const panelRoot=el('engGroupMetrics')
   if(panelRoot)panelRoot.innerHTML=groupMetricsPanel()
  }
 }
 function groupMetricsPanel(){
  if(metricsError||groupMetrics===null)return panel('Group paper slips',note(metricsError?'Could not load the group numbers — reopen this tab in a moment.':'Loading the group numbers…'))
  const row=a=>[
   esc(cap(a.account)),num(a.slips),num(a.settled_lines),
   a.wins+'–'+a.losses+(a.pushes?'–'+a.pushes:''),
   '<span class="'+color(a.profit)+'">'+sd(a.profit)+'</span>',
   a.roi==null?'—':epct(a.roi)]
  const c=groupMetrics.combined
  const rows=groupMetrics.accounts.map(row)
  rows.push(['<b>Everyone</b>','<b>'+num(c.slips)+'</b>','<b>'+num(c.settled_lines)+'</b>',
   '<b>'+c.wins+'–'+c.losses+(c.pushes?'–'+c.pushes:'')+'</b>',
   '<b class="'+color(c.profit)+'">'+sd(c.profit)+'</b>',
   '<b>'+(c.roi==null?'—':epct(c.roi))+'</b>'])
  return panel('Group paper slips',
   grid(['Account','Slips','Settled bets','W–L','Profit','ROI'],rows)
   +note('Placed paper slips, graded at each slip’s own stakes and prices. Totals only — your own slips, line by line, live in Paper results.'))
 }
 function dueSoonPanel(){
  const due=(feed.metrics&&feed.metrics.due_soon)||[]
  if(!due.length)return panel('Due soon',note('No open picks start in the next 24 hours.'))
  const rows=due.map(d=>'<div class="eng-drow"><span class="eng-dname">'+engAvatar(d,20)+' '+esc(d.selection)+(d.opponent?' <small>vs '+esc(d.opponent)+'</small>':'')+'</span><span class="eng-dres">'+esc(String(d.sport||'').split('(')[0].trim())+'</span><span class="eng-dclv">'+esc(dueLabel(d))+'</span><span class="eng-dprofit">'+am(d.odds_american)+'</span></div>').join('')
  return panel('Due soon · next 24 hours',rows+note('Open engine picks starting in the next day, soonest first. Times are Eastern.'))
 }
 function metricsBlock(){
  const m=feed.metrics
  if(!m)return panel('Metrics',note('No metrics in this feed yet — they arrive with the next engine update.'))+'<div id="engGroupMetrics">'+groupMetricsPanel()+'</div>'+dueSoonPanel()
  const g=m.gate||{settled:0,needed:300,status:'RED',failing:[]}
  const gateWord=g.status==='READY'?'Gate passed':g.status==='WATCH'?'Getting closer':'Still proving itself'
  const gateCls=g.status==='READY'?'green':g.status==='WATCH'?'':'red'
  let body='<div class="tiles">'
   +tile('Paper profit',sd(m.profit),m.profit>0?'green':m.profit<0?'red':'')
   +tile('Record',m.wins+'–'+m.losses+(m.pushes?'–'+m.pushes:''))
   +tile('ROI',m.roi==null?'—':epct(m.roi),m.roi!=null&&m.roi>0?'green':m.roi!=null&&m.roi<0?'red':'')
   +tile('Gate progress',num(g.settled)+' of '+num(g.needed))
   +'</div>'
  body+='<div class="eng-gatebar"><div class="tp-bar" aria-hidden="true"><i style="width:'+Math.min(100,(g.settled/g.needed)*100)+'%"></i></div>'
   +'<p><b class="'+gateCls+'">'+esc(gateWord)+'</b> · '+num(g.settled)+' of '+num(g.needed)+' settled bets before real money is even discussed.'
   +(g.failing&&g.failing.length?' Still to prove: '+esc(g.failing.join(' · '))+'.':' Every gate check passes.')+'</p></div>'
  body+='<div>'
   +kv('Model accuracy · Brier',(m.brier_model==null?'—':N(m.brier_model,3))+' · market '+(m.brier_market==null?'—':N(m.brier_market,3)))
   +kv('Average closing-line value',m.clv==null?'—':epct(m.clv))
   +'</div>'
  body+=grid(['Sport','Settled','W–L','Profit','ROI','Avg CLV','Bankroll'],
   (m.lanes||[]).map(l=>[esc(l.sport),num(l.settled),l.wins+'–'+l.losses+(l.pushes?'–'+l.pushes:''),
    '<span class="'+color(l.profit)+'">'+sd(l.profit)+'</span>',
    l.roi==null?'—':epct(l.roi),l.clv==null?'—':epct(l.clv),
    l.bankroll==null?'—':dollars(l.bankroll)]))
  body+=note('Every lane started with $1,000 paper. Brier scores prediction accuracy — lower is better, and the model only adds value where it beats the market’s number. Closing-line value says whether the prices we took beat the final market price.')
  return panel('Engine metrics',body)+'<div id="engGroupMetrics">'+groupMetricsPanel()+'</div>'+dueSoonPanel()
 }

 // -- panels -----------------------------------------------------------
 function simPanel(){
  const s=feed.simulation
  if(!s)return ''
  return panel('Engine simulation'+info('sim','engine simulation'),
   '<p class="eng-summary">'+esc(laneLabelFor(s)||'Engine')+' · '+num(s.n_picks)+' picks · '+dollars(s.starting_bankroll)+' starting bankroll</p>'+
   '<div class="tiles">'
   +tile('Median ending',dollars(s.median_ending),s.median_ending>=s.starting_bankroll?'green':'red')
   +tile('Mean ending',dollars(s.mean_ending))
   +tile('Band · 5th–95th',dollars(s.p5_ending)+' – '+dollars(s.p95_ending))
   +tile('Profit chance',pct(s.p_profit),'green')+'</div>'
   +kv('Simulations',num(s.sims)+' runs · '+num(s.n_picks)+' locked picks · seed '+s.seed)
   +kv('Ruin chance',pct(s.p_ruin))
   +kv('Worst / best run',dollars(s.min_ending)+' / '+dollars(s.max_ending))
   +kv('Computed','Server-side by the engine · '+esc(when(s.run_at,'stamp'))+' ET')
   +note('The engine runs this Monte Carlo on its locked picks during the daily cycle, on the server — these are the engine’s numbers, not a browser estimate. Each run settles every pick on the model’s own probability. It shows what the probabilities imply, not whether they are right; the gate below is the judge of that.'))
 }
 function gatePanel(){
  const g=feed.gate
  return panel('Model validation · '+esc(laneLabelFor(g))+info('gate','the gate'),
   '<div class="tiles">'
   +tile('Gate status',esc(g.status),g.status==='READY'?'green':'red')
   +tile('Settled bets',num(g.settled)+' / '+num(g.needed))
   +tile('Criteria failing',num(g.failing.length))
   +tile('All open picks',num(feed.picks.length))+'</div>'
   +grid(['Check','Status','Now'],g.criteria.map(c=>[esc(c.name),c.ok?'<span class="green">Pass</span>':'<span class="red">Not yet</span>',esc(c.detail)]))
   +note('The engine stays on paper until every check passes on '+num(g.needed)+' settled bets. No manual override exists in the engine — a lane earns real-money consideration, it is never granted it.'))
 }
 function trainingPanel(){
  const t=feed.training,m=t.mma
  const rows=(t.leagues||[]).map(l=>'<tr><td>'+esc(l.label)+'</td><td>'+(l.benched?'<span class="red">Training only</span>':'<span class="green">Paper lane ready</span>')+'</td><td>'+(l.games_counted==null?'—':num(l.games_counted))+'</td><td>'+pct(l.accuracy)+'</td><td>'+(l.brier==null?'—':N(l.brier,3))+'</td><td>'+(l.calibration_error==null?'—':N(l.calibration_error*100,1)+' pts')+'</td></tr>').join('')
  return panel('Training report',
   (m?kv('MMA · model',esc(m.model_version||''))+kv('MMA · training bets',num(m.bets_locked||0)+' locked · '+num(m.wins||0)+' won')+kv('MMA · training ROI',pct(m.roi))+kv('MMA · Brier, model vs market',N(m.brier_model,3)+' / '+N(m.brier_market,3)):'')
   +'<div class="tablewrap"><table><thead><tr><th>Sport</th><th>Status</th><th>Counted</th><th>Accuracy</th><th>Brier</th><th>Cal. error</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
   +(t.soccer?'<div class="caution">'+esc(t.soccer.note)+'</div>':'')
   +note('Training is walk-forward replay on historical data — no future results leak into a price. A sport with no historical odds reports accuracy only; its market test is the live paper lane itself.'))
 }
 function movePanel(){
  const rows=[...feed.picks,...feed.passes].filter(p=>p.movement)
  if(!rows.length)return ''
  return panel('Odds movement · engine fights',
   grid(['Fight','Open','Last','Move','High','Low'],rows.map(p=>[esc(p.selection),am(p.movement.open_american),am(p.movement.last_american),'<span class="'+color(p.movement.move_american)+'">'+(p.movement.move_american>0?'+':'')+p.movement.move_american+'</span>',am(p.movement.high_american),am(p.movement.low_american)]))
   +note('From the engine’s own odds snapshots, taken every cycle. Prices are DraftKings via the provider chain.'))
 }
 function lanesPanel(){
  const lanes=feed.bankroll.lanes||[]
  if(lanes.length<2)return ''
  return panel('Lanes',grid(['Lane','Bankroll','Staked (open)','Settled','Free'],
   lanes.map(l=>[esc(l.label),dollars(l.current),dollars(l.staked_open),num(l.settled_bets)+' · '+sd(l.settled_profit),dollars(l.free)]))
   +note('Every lane starts at $1,000 paper and faces the same gate. Lanes are comparable because the rules never change between them.'))
 }

 // -- pool mode (bankroll-level what-if; the fight sim is untouched) --
 function amtSet(v){
  const cents=Math.round(Number(v)*100)
  pool.amount=Number.isSafeInteger(cents)&&cents>0?cents/100:0
  resetPool();render()
 }
 function amtChip(n){amtSet(n)}

 function poolSort(k){if(pool.sort===k)return;pool.sort=k;carPos=0;render()}
 function poolTrials(v){pool.trials=+v||10000;resetPool();scheduleAuto()}
 const segRank=p=>p.segment==='favorite'?0:p.segment==='underdog'?1:2
 const rankedPicks=()=>[...feed.picks].sort((a,b)=>(b.edge-a.edge)||(segRank(a)-segRank(b)))
 const selPicks=()=>!feed?[]:pool.selected?feed.picks.filter(p=>pool.selected.includes(p.pick_id)):[...feed.picks]
 function pickTop(){
  if(!feed||!feed.picks.length){
   const o=el('poolOut')
   if(o)o.innerHTML=note('No qualifying engine picks right now — the engine has no locked pick with an edge worth staking, so there is nothing to simulate. The set appears here after the next cycle locks picks.')
   return
  }
  // The engine's best current set across every lane: the locked picks
  // (passes and target prices are never included), ranked by edge,
  // favorites ahead of underdogs at equal edge — the order the training
  // evidence supports. Stakes follow the engine's own staking rules at
  // the pool size, via runPool's scaling.
  pool.selected=rankedPicks().map(p=>p.pick_id)
  resetPool()
  render()
  runPool()
  const out=el('poolOut');if(out&&out.scrollIntoView)out.scrollIntoView({block:'center'})
 }
 function poolToggle(id){
  const cur=pool.selected?[...pool.selected]:feed.picks.map(p=>p.pick_id)
  const i=cur.indexOf(id)
  if(i>=0)cur.splice(i,1);else cur.push(id)
  pool.selected=cur;resetPool()
  render()
 }
 let poolOpen=false
 function poolDetails(d){if(d.isConnected)poolOpen=d.open}
 function poolSetRows(){
  if(!feed||!feed.picks.length)return ''
  const rows=rankedPicks().map(p=>{
   const on=!pool.selected||pool.selected.includes(p.pick_id)
   return '<div class="dk-leg eng-pickrow'+(on?'':' eng-off')+'">'+engAvatar(p,43)+'<div><b>'+esc(p.selection)+'</b><small>Moneyline · vs '+esc(p.opponent||'')+' · Edge '+pp(p.edge)+' · '+esc(cap(p.segment||''))+'</small></div><div class="eng-odds"><strong>'+am(p.odds_american)+'</strong><span class="mini">'+dollars(poolStake(p))+'</span></div><button type="button" class="btn tiny '+(on?'subtle':'primary')+'" onclick="Engine.poolToggle('+p.pick_id+')">'+(on?'Unpick':'Include')+'</button></div>'
  }).join('')
  return '<details class="eng-set" id="engPoolSet"'+(poolOpen?' open':'')+' ontoggle="Engine.poolDetails(this)"><summary>Pool selections · '+num(selPicks().length)+' of '+num(feed.picks.length)+'</summary>'+rows+'</details>'
 }
 // Fork (BetLab): run the original seeded simulation away from the
 // phone's rendering thread. Return only the histogram and summary.
 let poolJob=null
 function resetPool(){
  if(autoTimer)clearTimeout(autoTimer)
  autoTimer=null
  poolJob?.cancel()
  pool.results=null;pool.lastRun=null
 }
 function simulatePool({legs,n}){
  const totalIn=legs.reduce((a,l)=>a+l.stake,0)
  let state=987654321
  const rng=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  const res=new Float64Array(n)
  for(let i=0;i<n;i++){let pnl=0;for(const l of legs)pnl+=rng()<l.prob?l.win:-l.stake;res[i]=pnl}
  // Typed numeric sort avoids a million boxed values for a long run.
  const sorted=res.slice().sort()
  const median=sorted[Math.floor(n/2)],best=sorted[n-1],worst=sorted[0]
  const pProfit=res.reduce((a,x)=>a+(x>0?1:0),0)/n
  const B=24,counts=new Array(B).fill(0),span=(best-worst)||1
  res.forEach(x=>{counts[Math.min(B-1,Math.floor((x-worst)/span*B))]++})
  const maxC=Math.max(...counts),medBucket=Math.min(B-1,Math.floor((median-worst)/span*B))
  return {totalIn,median,best,worst,pProfit,B,counts,span,maxC,medBucket}
 }
 function runPool(){
  resetPool()
  if(!feed||!feed.picks.length){notify('No engine picks to simulate yet.');return}
  const picks=selPicks()
  if(!picks.length){notify('No picks selected — include at least one ticket, or tap Pick top bets for me.');return}
  // The Pool predictor sizes its own simulation from its own
  // Total pool field — stakes scale from the engine's $1,000
  // lane stakes — independent of the hero's generated slip.
  const legs=picks.map(p=>({prob:p.model_prob,stake:poolStake(p),win:poolStake(p)*(p.odds_decimal-1)}))
  const input={legs,n:pool.trials}
  if(input.n>=10000&&typeof Worker==='function'&&typeof Blob==='function'&&typeof URL!=='undefined'&&typeof URL.createObjectURL==='function'){
   let url,worker,observer,timer
   const job={
    cancel(){
     if(timer)clearTimeout(timer)
     observer?.disconnect()
     worker?.terminate()
     if(url)URL.revokeObjectURL(url)
     if(poolJob===job)poolJob=null
    }
   }
   poolJob=job
   try{
    const code=simulatePool.toString()+';self.onmessage=e=>self.postMessage(simulatePool(e.data))'
    url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    worker=new Worker(url)
    if(typeof MutationObserver==='function'){
     observer=new MutationObserver(()=>{if(poolJob===job&&active!=='engine')resetPool()})
     observer.observe(main,{attributes:true,attributeFilter:['data-page']})
    }
    worker.onmessage=event=>{
     if(job!==poolJob)return
     if(active!=='engine'||bbTab!=='place')return resetPool()
     job.cancel()
     showPool(event.data,picks.length)
    }
    worker.onerror=worker.onmessageerror=event=>{
     event.preventDefault?.()
     if(job!==poolJob)return
     if(active!=='engine'||bbTab!=='place')return resetPool()
     job.cancel()
     showPool(simulatePool(input),picks.length)
    }
    timer=setTimeout(()=>{
     if(poolJob!==job)return
     resetPool()
     const o=el('poolOut')
     if(o)o.innerHTML=note('The pool simulation timed out. Try fewer trials or run it again.')
    },45000)
    worker.postMessage(input)
    pool.results=note('Running '+num(input.n)+' pool simulations…')
    const o=el('poolOut');if(o)o.innerHTML=pool.results
    return
   }catch{job.cancel()}
  }
  showPool(simulatePool(input),picks.length)
 }
 function showPool({totalIn,median,best,worst,pProfit,B,counts,span,maxC,medBucket},count){
  const hist='<div class="pool-hist" aria-hidden="true">'+counts.map((c,i)=>{const mid=worst+(i+.5)/B*span;return '<i class="'+(i===medBucket?'med':mid<0?'neg':'')+'" style="height:'+Math.max(2,c/maxC*100)+'%"></i>'}).join('')+'</div>'
  pool.lastRun={median,best,worst,pProfit,totalIn}
  pool.results='<div class="eng-tiles">'
   +bigStat('Typical result',sd(median),median>0?'green':median<0?'red':'','Best '+sd(best)+' · Worst '+sd(worst))
   +bigStat('Profit chance',pct(pProfit),'green',num(pool.trials)+' trials')
   +bigStat('Money in',dollars(totalIn),'','Typical back '+dollars(totalIn+median))
   +'</div>'
   +hist
   +splitLineFor(pool.lastRun,count)
   +note('Split the result between however many people you set — each person’s share is the pool’s result divided by that count. Simulation only — no bets are placed, and past simulation is not a promise.')
  const o=el('poolOut');if(o)o.innerHTML=pool.results
 }
 function poolPanel(){
  return panel('Pool predictor'+info('pool','pool predictor'),
   '<div class="eng-pool"><div class="eng-controls">'
   +'<div class="eng-field eng-poolfield"><span class="eng-flabel">Total pool</span><div class="eng-ctlrow">'
   +[100,200,400,1000].map(n=>'<button type="button" class="btn eng-chip" aria-pressed="'+(pool.amount===n)+'" onclick="Engine.amtChip('+n+')">$'+n+'</button>').join('')
   +'<span class="eng-amt"><i>$</i><input type="number" inputmode="decimal" min="0" step="0.01" value="'+pool.amount+'" aria-label="Total pool amount" onchange="Engine.amtSet(this.value)"></span></div></div>'
   +'<div class="eng-field"><span class="eng-flabel">Trials</span><select onchange="Engine.poolTrials(this.value)">'+opts([[1000,'1,000'],[10000,'10,000'],[100000,'100,000'],[1000000,'1,000,000']],pool.trials)+'</select></div>'
   +'<div class="eng-field"><span class="eng-flabel">Split</span><div class="eng-ctlrow">'+splitStepper()+'</div></div></div>'
   +poolSetRows()
   +'<div class="eng-cta">'+btn('Pick top bets for me','Engine.pickTop()','primary full','bolt')+'</div>'
   +btn('Run pool simulation','Engine.runPool()','','sim')
   +'<div id="poolOut">'+(pool.results||note('Runs the selected set at the pool size — stakes scale from the engine’s $1,000 lane stakes, and every pick settles on the model’s own probability. This is a bankroll what-if beside the fight simulator, not a replacement for it.'))+'</div></div>')
 }

 // -- explainers (his circled-i treatment, his popup) ------------------
 const EXPLAIN={
  slip:['Paper slip','Each row is a separate practice bet. Stake is the amount assigned to the pick. To win is the profit if it wins. The return includes your stake. Tap the info icon beside a pick to see the matchup, odds and reasoning. Saving a paper slip records it under Paper results.'],
  gate:['The gate','The engine must settle 300 paper bets with positive closing-line value and profit, a Brier score better than the market’s, calibration error under 5 points and max drawdown under 25% before real money is even discussed. Until then everything is paper.'],
  pool:['Pool predictor','A what-if for a pooled bankroll. Set the total pool, and the engine’s current picks are replayed thousands of times at that scale; the result can be split between as many people as you set. Nothing here places a bet.'],
  panel:['Model panel','Every pick is priced independently by three model families — the champion, a challenger refit, and a logistic model on stat differentials that shares nothing with either — with the de-vigged market as the standing skeptic. Lock means they agree. Cap means they disagree, and the panel stakes the pick on its most skeptical price instead of the champion’s.'],
  sim:['Engine simulation','The engine’s own Monte Carlo, computed on the server during the daily cycle over the exact picks locked in the ledger. The Theoretical fights page simulates individual matchups; this simulates the bankroll.'],
  confidence:['Confidence','A 0–100 stamp on each pick. It is hard-capped at 49 while the pick’s segment (favorites, underdogs) has little settled history or poor calibration — the engine refuses to sound sure before it has earned it.']}
 function explain(key){const e=EXPLAIN[key];if(e)popup(e[0],'<p>'+esc(e[1])+'</p>')}

 // -- the view -----------------------------------------------------------
 function view(){
  const stamp=feed&&feed.odds_checked_at?'<span class="eng-stamp">'+icon('clock',15)+' Odds checked '+esc(when(feed.odds_checked_at,'stamp'))+' ET</span>':''
  const head=`<div class="eng-head"><div><h1>Best Bets</h1><div class="eng-context"><span>DraftKings · Paper trading only</span>${stamp}</div></div>${feed?betsTabsHTML():''}</div>`
  // Fork (BetLab): keep the first paper slip in view on small screens.
  const shortcuts=typeof Briefing==='undefined'?'':Briefing.links()
  if(!feed)return head+shortcuts+note(loading?'Loading the engine feed…':'Engine feed unavailable. Refresh to try again.')
  const h=feed.bankroll.headline,picks=feed.picks
  const expNet=picks.reduce((a,p)=>a+p.stake*(p.model_prob*p.odds_decimal-1),0)
  let out=head+'<div id="engFeedNotice" aria-live="polite">'+feedNotice()+'</div>'
  // Fork change — order: (a) the slip (the recommendation, sized
  // to fit a phone's first screen whole), (b) the controls and
  // browsing panel, (c) Pool predictor, (d) the ledger detail
  // (full tickets, bankroll, simulation, settled, gate, training,
  // movement, lanes).
  if(bbTab==='results'){out+=shortcuts+resultsBlock();return out}
  if(bbTab==='metrics'){out+=shortcuts+metricsBlock();return out}
  out+=placedNoticeHTML()
  out+=picks.length?slipBlock()+shortcuts+exploreBlock():shortcuts+panel('Top bets',note('No open engine picks right now.'))
  out+=poolPanel()
  out+=ticketsPanel()
  out+='<h3 class="eng-ledger">Engine ledger · '+esc(h.label||laneLabelFor(h))+'</h3><div class="tiles">'+tile('Bankroll',dollars(h.total))+tile('Staked',dollars(h.staked))+tile('Free cash',dollars(h.free))+tile('Expected net · All '+num(picks.length)+' picks',sd(expNet),expNet>0?'green':expNet<0?'red':'')+'</div>'
  out+=simPanel()
  out+=panel('Settled results',feed.settled.length?grid(['Lane','Selection','Result','Stake','P/L'],feed.settled.map(b=>[esc(b.lane),esc(b.selection),esc(cap(b.result)),dollars(b.stake),'<span class="'+color(b.profit)+'">'+sd(b.profit)+'</span>'])):note('No settled engine bets yet.'+(picks.length?' First up: '+esc(picks[0].selection)+' · '+esc(when(picks[0].starts_at,'full'))+'.':'')))
  out+=gatePanel()
  out+=trainingPanel()
  out+=movePanel()
  out+=lanesPanel()
  return out
 }
 return {view,mount,load,poolDetails,runPool,pickTop,poolToggle,amtSet,amtChip,splitSet,heroSlide,heroSlideEnd,slideMath,whyBet,morePicks,betsTab:setBetsTab,placeSlip,deleteSlip,viewPaperBets,dismissPlaced,removeAsk,removeCancel,dkOpenGen:()=>dkOpen('gen'),dkOpenSlip:id=>dkOpen('slip',id),dkTick,dkGot,poolSort,poolSport,poolWhen,poolTrials,explain,carMove,carGo,searchQ,simCard,addToSim,simShortlist,
         reviewFeed,get tab(){return bbTab},get feed(){return feed},get pool(){return pool},get lastRun(){return pool.lastRun}}
})()

// Fork: one-tap route to Best Bets, called by the Best Bets buttons in
// his league bar (sports.js) and Arena tab bar (command.js). Declared as
// a plain bundle global like his own go() — no window.* assignment, so
// the bundle still evaluates in DOM-less test contexts. go() leaves
// Arena on its own; a sport board needs its own leave first.
function flBestBets(){
 if(typeof Viewing!=='undefined'&&Viewing.blocked())return
 if(active==='sport'&&typeof Sports!=='undefined')Sports.leave()
 if(typeof roster!=='undefined'&&!roster&&typeof init==='function'){
  // A direct sports URL skipped the UFC bootstrap. The shared navigation
  // needs that roster before exposing search and the simulator.
  active='engine';modal.close();subLocation('engine')
  main.innerHTML=sub('Opening Best Bets…')
  init()
  return
 }
 go('engine',true)
}

// Install: one more nav section, in the app's own idiom. titles drives
// setNav() and readRoute(); render() is wrapped so 'engine' dispatches
// here and every other view keeps the original renderer untouched.
//
// Fork changes (ours, marked): Best Bets (this section) LEADS the nav
// instead of sitting last, and it is the landing view for every account.
// boot.js resolves an empty hash via readRoute('') and falls back to
// 'card'; mapping only the empty route to 'engine' makes the slip what
// the app opens on, while every explicit hash (#card, #sim/…, #plays)
// and every nav tap keeps his original routing exactly as it was.
// The two v41 mechanisms that used to override this landing in the real
// login flow are disarmed at their source, each with its own fork mark:
// boot.js no longer rewrites a bare login to the account's home-sport
// board (chris → NFL, zach → MLB), and Arena's "Start on Home when
// signing in" pref no longer auto-opens Command Center (command.js).
// His Command Center and sport boards remain one tap away via their
// normal entries; only the default landing is ours.
//
// v39 note: his render() now early-returns for the arena/sport routes
// and only calls setNav() when data-page changes — the wrapper mirrors
// that: league bar + nav refresh happen on the switch into Engine,
// not on every Engine re-render. His own Top Plays (a My bets
// sub-page ranking his in-app models) is untouched; Engine is the
// separate paper-engine view — the external engine's locked ledger.
if(typeof titles!=='undefined'){
 titles.engine=['bolt','Best Bets']
 const _flRest={...titles};for(const k of Object.keys(titles))delete titles[k]
 titles.engine=_flRest.engine;for(const k of Object.keys(_flRest))if(k!=='engine')titles[k]=_flRest[k]
 if(typeof shortTitles!=='undefined')shortTitles.engine='Best Bets'
 if(typeof readRoute==='function'){
  const _flReadRoute=readRoute
  readRoute=function(key){return key?_flReadRoute(key):'engine'}
 }
 const _flRender=render
 render=function(){
  if(active==='engine'){
   if(typeof Viewing!=='undefined'&&Viewing.on()&&roster)return Arena.open(Viewing.target())
   const entering=main.getAttribute?.('data-page')!=='engine'
   if(entering){
    // Fork (BetLab): clear the previous sports archive's responsive mode,
    // and stop UFC-only timers before showing the shared navigation.
    document.body?.classList?.remove('sp-mode')
    main.removeAttribute?.('data-league')
    if(typeof ProfitDesk!=='undefined')ProfitDesk.mount(false)
    if(typeof DKCards!=='undefined')DKCards.mount(false)
    if(typeof document!=='undefined')document.title='Best Bets • BetLab'
    if(typeof Sports!=='undefined'&&typeof window!=='undefined'&&window.location)Sports.leagueBar()
    setNav()
   }
   if(main.setAttribute)main.setAttribute('data-page','engine')
   const restore=typeof ViewPosition!=='undefined'?ViewPosition.capture(main,'engine/'+Engine.tab):null
   ViewPosition.paint(main,Engine.view())
   Engine.mount(entering)
   if(entering&&typeof syncClock==='function')syncClock()
   restore?.()
   return
  }
  _flRender()
 }
}

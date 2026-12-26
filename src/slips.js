// Price-qualified selections have priority. Drafts use separate fights and
// remain out of the active stake, journal and outcome grid until repriced.
const SlipList=(()=>{
 const type=t=>t.legs.length>1?t.legs.length+'-leg parlay':t.legs[0].method===-1?'Moneyline':'Prop'
 const names=l=>[l.aid,l.bid].map(String)
 const product=(ls,k)=>ls.reduce((x,l)=>x*l[k],1)
 const market=l=>l.method===-1?'Moneyline':l.method===4?'Fight goes the distance · Yes':l.method===5?'Fight goes the distance · No':l.method===3?'To win inside the distance':l.method>=10?'To win in round '+(l.method-9):'Method of victory · '+propNames[l.method]
 const pick=l=>l.j===2?l.other:l.j===0?l.a:l.b
 const stamp=d=>when(d,'stamp')+' ET'
 const price=n=>n==null?'—':am(n)
 // Find the first whole line to support a specified number of cents,
 // including fractional Kelly and the floor on real monetary returns.
 function floor(t,stake,free){
  if(!(stake>=100&&free>=10000&&t.low>0&&t.low<1))return null
  const fraction=t.legs.length>1?1/16:t.legs[0].method===-1?1/4:1/8
  const passes=o=>{
   const b=dec(o)-1,w=MoneyMath.gain(stake,o)
   return free*fraction*(t.low-(1-t.low)/b)+1e-9>=stake&&t.low*w>(1-t.low)*stake&&
    t.low*Math.log1p(w/free)+(1-t.low)*Math.log1p(-stake/free)>0
  }
  const line=i=>i<0?i-100:i+100
  let lo=-99900,hi=99900
  if(!passes(line(hi)))return null
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2)
   if(passes(line(mid)))hi=mid
   else lo=mid+1
  }
  return line(lo)
 }
 function make(report,bank,length=2){
  const free=MoneyMath.cent(bank),used=new Set(),slips=[]
  const clear=l=>names(l).every(n=>!used.has(n))
  const append=t=>{
   if(!t||!t.legs.every(clear)||slips.length>=3)return false
   const stake=t.stake?MoneyMath.cent(t.stake):Math.max(100,Math.floor(free*(t.legs.length>1?.0025:t.legs[0].method===-1?.01:.005)))
   const target=floor(t,stake,free)
   if(target==null&&!t.stake)return false
   const ready=!!t.stake
   slips.push({...t,paperOnly:t.legs.length>1||t.legs[0].method!==-1,ready,target,amount:stake/100,profit:ready?t.win/100:MoneyMath.gain(stake,target)/100})
   t.legs.flatMap(names).forEach(n=>used.add(n))
   return true
  }
  report.picks.forEach(append)
  const ordered=report.candidates.slice().sort((a,b)=>b.p-a.p||a.key.localeCompare(b.key))
  const ml=ordered.filter(t=>t.legs[0].method===-1&&t.p>.5)
  const props=ordered.filter(t=>t.legs[0].method>=0)
  const has=k=>slips.some(t=>type(t)===k)
  const single=()=>ml.some(t=>append(t))
  const parlay=()=>{
   const legs=[],ids=new Set()
   for(const t of ml){
    const l=t.legs[0]
    if(!clear(l)||names(l).some(x=>ids.has(x)))continue
    legs.push(l);names(l).forEach(x=>ids.add(x))
    if(legs.length===length)break
   }
   if(legs.length!==length)return
   const key=legs.map(l=>l.key).sort().join('|')
   const known=[...report.doubles,...report.trebles].find(t=>t.key===key)
   if(known){append(known);return}
   append({key,legs,estimated:true,stake:0,low:product(legs,'stress'),p:product(legs,'p'),raw:product(legs,'raw'),
    d:legs.every(l=>l.d)?product(legs,'d'):null,calibrated:legs.every(l=>l.calibrated)})
  }
  const n=ml.filter(t=>t.legs.every(clear)).length
  if(!has('Moneyline')&&n>length)single()
  const hasCombo=()=>slips.some(t=>t.legs.length>1)
  if(!hasCombo())parlay()
  if(!hasCombo()&&slips.length>report.picks.length){
   // A smaller bankroll may only support a combination that includes
   // the strongest leg. Never displace a confirmed selection to do this.
   const t=slips.pop()
   t.legs.flatMap(names).forEach(x=>used.delete(x))
   parlay()
  }
  if(!has('Moneyline'))single()
  if(!has('Prop'))props.some(t=>append(t))
  if(slips.length<3)single()
  return slips
 }
 function copyText(card,items){
  const ready=items.filter(t=>t.ready)
  const out=['DraftKings • '+card.name,'Event starts '+stamp(card.date)+' • '+new Date(card.date).getUTCFullYear(),
   'Separate tickets • '+dollars(Model.sum(ready.map(t=>t.amount)))+' total ready stake']
  for(const [i,t] of items.entries()){
   out.push('',(i+1)+'. '+type(t)+' • '+(t.ready?'READY TO CHECK':t.paperOnly?'PAPER ONLY':'WAIT FOR PRICE'))
   for(const l of t.legs)out.push(pick(l)+(l.j===2?'':' vs '+l.other)+' | '+market(l)+(l.odds?' | DK '+price(l.odds):''))
   const qualifier=t.legs.length>1?'combined ':''
   if(t.ready)out.push('Stake '+dollars(t.amount)+' at '+qualifier+price(t.odds)+' or better. Net win '+dollars(t.profit)+' at that price.','Oldest quote '+stamp(t.asof)+'. Recheck in DK.')
   else if(t.paperOnly)out.push('Hypothetical price '+price(t.target)+'. No suggested cash stake.')
   else out.push('No bet yet. Target '+qualifier+price(t.target)+' or better for '+dollars(t.amount)+'. Reprice in FightLab before staking.')
  }
  return out.join('\n')
 }
 async function copy(text){
  try{await navigator.clipboard.writeText(text);notify('Copied. Check each selection and price in DraftKings.')}
  catch{
   popup('Copy DraftKings selections','<textarea class="slip-clipboard" aria-label="DraftKings checklist" readonly>'+esc(text)+'</textarea>'+sub('Select the text and choose Copy.'))
   modal.querySelector('textarea').select()
  }
 }
 function leg(l){
  const z=l.j===2?null:sides(l.f)[l.j]
  const direct=/^https:\/\/sportsbook\.draftkings\.com\/event\/\d+\?outcomes=0ML\d+_\d+$/.test(l.direct||'')&&MoneyMath.fresh(l.asof)
  return '<div class="dk-leg">'+(z?photo(z):'<span class="avatar">'+icon('clock')+'</span>')+
    '<div><b>'+esc(pick(l))+'</b><small>'+esc(market(l))+'</small>'+(z?'<small>vs '+esc(l.other)+'</small>':'')+'</div>'+
    '<div class="sl-price">'+(l.odds?'<strong>'+price(l.odds)+'</strong>':'')+(direct?link(l.direct,'Open in DK'):'')+'</div></div>'
 }
 function html(t,i){
  const par=t.legs.length>1,ready=t.ready
  const given=ready?t.odds:t.target
  const minimum=par?'Combined odds':'Ticket odds'
  const metric=(label,x)=>'<div><small>'+label+'</small><b>'+x+'</b></div>'
  const status=t.paperOnly?'Paper only':ready?'Ready to check':t.confirmed||(!par&&t.odds&&t.calibrated)?'Pass at this line':par?'Check combined price':'Wait for price'
  const explanation=t.paperOnly?'Experimental projection. Enter a price for paper comparison only.':ready?'Odds checked '+stamp(t.asof):t.confirmed?'Entered '+am(t.odds)+' · below the required price':par?'Verify the full parlay in DraftKings.':t.legs[0].odds?'Refresh the odds before staking.':'No current DK price. Check again when posted.'
  return '<article class="dk-ticket sl-ticket '+(ready?'dk-chosen':'')+'">'+
   '<div class="dk-row"><h3>'+type(t)+'</h3><span class="dk-decision '+(ready?'green':'')+'">'+status+'</span></div>'+
   '<div class="sl-legs">'+t.legs.map(leg).join('')+'</div>'+
   '<div class="sl-amount">'+metric(t.paperOnly?'Paper amount':ready?'Stake':'If qualified',dollars(t.amount))+metric(ready?minimum:par?'Min. combined':'Min. odds',price(given))+metric(ready?'Win net':'Net at min.',dollars(t.profit))+'</div>'+
   '<div class="sl-meta">Model '+pct(t.p)+' · '+(ready?'Returns ':'At target, returns ')+dollars(t.profit+t.amount)+'</div>'+
   '<div class="sl-foot">'+esc(explanation)+'</div>'+
   '<div class="dk-buttons">'+btn(t.paperOnly?'Copy paper test':ready?'Copy slip':'Copy target','DKCards.copySlip('+i+')',ready?'primary':'subtle','copy')+
   btn(ready?'Calculator':'Check odds',ready?'DKCards.openReady('+i+')':'DKCards.check('+i+')','text')+'</div></article>'
 }
 function view(r,settings){
  const {card,priced,slips,picks}=r
  const count=picks.length,total=Model.sum(picks.map(t=>t.stake)),drafts=slips.length-count
  const status=count?count+' ready to check · '+dollars(total)+' at risk':'No qualifying bet yet'
  const names=card.name.split(':').slice(1).join(':').trim()||card.name
  const context=card.name.includes(':')?card.name.split(':')[0]:'UFC'
  const tip=!r.eligible?'No eligible fights. Each fighter needs three measured UFC bouts and no open bet.':!slips.length?ProfitDesk.forDK()<100?'At least $100 in free cash is needed for a $1 ticket within the 1% cap.':'No moneylines pass this filter on the selected card.':
    (drafts?'Targets are conditional. Recheck them before staking. ':'')+'Only moneyline singles qualify for a cash plan.'
  const filter='<select aria-label="Conformal filter for suggested slips" onchange="DKCards.options(\'gate\',this.value)">'+opts([[0,'All picks'],[80,'80% conformal'],[90,'90% conformal'],[95,'95% conformal']],settings.gate)+'</select>'
  const format='<select aria-label="Preferred draft parlay size" onchange="DKCards.options(\'length\',this.value)">'+opts([[2,'2-leg draft'],[3,'3-leg draft']],settings.length)+'</select>'
  const cta=slips.length?(count?btn('Copy ready slips','DKCards.copySlip(\'ready\')','primary','copy'):'')+(drafts?btn('Copy targets','DKCards.copySlip(\'draft\')','subtle','copy'):''):''
  return '<section class="dk-summary sl-head"><div class="dk-versus">'+sides(card.fights[0]).map(z=>photo(z)).join('')+'</div>'+
    '<div class="dk-eyebrow">'+esc(context)+' · '+stamp(card.date)+'</div><h2>'+esc(names)+'</h2>'+
    '<div class="dk-sub">'+priced+' of '+card.fights.length+' fights priced · '+r.prices.filter(q=>q.method!==-1).length+' props · '+r.eligible+' eligible fights</div></section>'+
    '<div class="sl-options"><div><h3>Your DraftKings slips</h3><span class="'+(count?'green':'')+'">'+status+'</span></div><div class="sl-controls">'+filter+format+'</div></div>'+
    (settings.gate?'<p class="dk-note">Moneylines only. Each leg must be the sole fighter in the '+settings.gate+'% prediction set. This target applies to winner coverage across fights.</p>':'')+
    '<div class="sl-grid">'+slips.map(html).join('')+'</div>'+
    '<div class="sl-check"><div>'+esc(tip)+(slips.length&&!slips.some(t=>t.legs.length>1)?' No '+settings.length+'-leg draft fits the remaining fights and stake limits.':'')+'</div><div class="dk-buttons">'+cta+'</div></div>'+
    (count?'<div class="dk-buttons sl-manage">'+btn('Save ready slips as drafts','DKCards.save()','subtle','save')+btn('See all outcomes','DKCards.results()','text','audit')+'</div>':'')+
    '<details class="sl-info" data-ticket="slip-info"><summary>How these slips are selected</summary>'+
    '<p>Ready slips use fresh DK prices and clear the risk checks. They can lose the full stake. Props and parlays stay paper-only, even with a confirmed price. Odds can change or be unavailable in your state.</p>'+
    '<p>Each draft uses a different fight from the other slips. We start with the most likely moneyline, combine distinct favorites for the preferred parlay, then look for a likely method of victory. On smaller cards, we use the available fights. Each target is the minimum price to support the displayed stake at the current estimate after a probability reduction and cent rounding. Better means a smaller negative number in magnitude or a larger positive number.</p>'+
    '<p>Unpriced drafts use the round model alone. Adding both moneylines updates the estimate and may change the pick or target. Parlay legs assume independent outcomes. The optional conformal filter screens winner predictions only. It has no coverage guarantee for a parlay.</p>'+
    btn('See historical results',"go('audit')",'text','audit')+'</details>'
 }
 return {make,floor,copyText,copy,view,type}
})()

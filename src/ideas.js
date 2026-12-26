// Prices always remain separate from the statistical estimates. Manual prices are
// scoped to this tab, fighter identities and a five-minute window, like feed observations.
let betPage='Top plays',marketPage='Prices'
const TicketLab=(()=>{
 const state={group:'Singles',rank:'Value',event:'',prob:0,unit:10,book:'Round model',limit:8,manual:{},showThin:false,filters:false}
 const maxAge=300000
 const valid=o=>Number.isInteger(+o)&&Math.abs(+o)>=100&&Math.abs(+o)<=1000000
 const fresh=t=>Number.isFinite(Date.parse(t))&&MoneyMath.fresh(t)
 const key=(f,j,k)=>[f.id,f.aid,f.bid,j,k].join('/')
 let pool=[],display=[],available=[]
 function probabilities(f,p,blend){
  const noMargin=f.book==='DraftKings'&&f.odds?.every(valid)&&fresh(f.asof)?noVig(f.odds,0):null
  if(blend==='50% market'&&noMargin!=null)return (p+noMargin)/2
  return p
 }
 function legs(){
  const allLegs=[]
  for(const f of all()){
   if(state.event&&state.event!==f.event||Date.parse(f.date)<=Date.now()||!roundDB)continue
   const z=sides(f),sample=Math.min(...z.map(x=>x.s.n))
   if(sample<3&&!state.showThin)continue
   const m=forecast(f)
   if(!m)continue
   const win=probabilities(f,m.p,state.book)
   function push(j,k,label,p,quote,method=false){
    if(!(p>0&&p<1))return
    const id=key(f,j,k),manual=state.manual[id],mine=manual&&fresh(manual.at)
    const price=mine?manual.price:f.book==='DraftKings'&&valid(quote)&&fresh(f.asof)?+quote:null
    const t=mine?manual.at:f.asof
    const d=price?dec(price):null
    allLegs.push({id:f.id,key:id,j,method:k,name:label,other:j===0?f.b:j===1?f.a:f.a+' vs '+f.b,odds:price??'',p,d,at:t,
     stale:!price&&valid(quote),manual:!!mine,prop:method,sample,rounds:rounds(f),date:f.date,
     book:'DraftKings',src:price?'DraftKings':'No quote',event:f.event,otherPrice:k===-1&&fresh(f.asof)?f.odds?.[1-j]:null,
     model:state.book==='50% market'&&fresh(f.asof)&&f.odds?.every(valid)?'50% market':'Round model'})
   }
   for(let j=0;j<2;j++){
    const n=j?f.b:f.a,w=j?1-win:win
    push(j,-1,n,w,f.odds?.[j])
    for(let k=0;k<3;k++)push(j,k,n+' · '+propNames[k],w*m.m[j][k],f.props?.[k]?.[j],true)
    push(j,3,n+' · Win by stoppage',w*(m.m[j][0]+m.m[j][1]),null,true)
    let live=1
    for(let k=0;k<m.hazards.length;k++){
     const h=m.hazards[k]
     push(j,10+k,n+' · Finish in R'+(k+1),w/(j?1-m.p:m.p)*live*(h[2*j]+h[2*j+1]),null,true)
     live*=h[4]
    }
   }
   const goes=win*m.m[0][2]+(1-win)*m.m[1][2]
   push(2,4,'Goes the distance',goes,null,true)
   push(2,5,'Ends inside distance',1-goes,null,true)
  }
  return allLegs
 }
 function measure(legs){
  const d=legs.every(l=>l.d)?legs.reduce((v,l)=>v*l.d,1):null
  const p=legs.reduce((v,l)=>v*l.p,1),low=legs.reduce((v,l)=>v*Math.max(0,l.p-.05),1)
  return {legs,d,p,roi:d?p*d-1:null,stress:d?low*d-1:null}
 }
 function rank(c){
  if(state.rank==='Hit rate')return c.p
  if(state.rank==='Stress test')return c.stress??-2
  return c.roi??-2
 }
 function candidates(ls){
  const top=(a,b)=>rank(b)-rank(a)||b.p-a.p
  const size=state.group==='2 legs'?2:state.group==='3 legs'?3:1
  let out=[]
  if(size===1)out=ls.filter(l=>state.group==='Singles'?!l.prop&&l.d:state.group==='Props'?l.prop&&l.d:!l.d&&l.prop).map(l=>measure([l]))
  else{
   // Only keep the top eligible selection on each fight. This is sufficient
   // for maximizing a product of positive, independent per-leg scores.
   const winners=new Map()
   for(const l of ls.filter(l=>l.d&&l.p>=.2)){
    const pick=measure([l])
    if(pick.roi<=0&&state.rank!=='Hit rate')continue
    const prev=winners.get(l.id)
    if(!prev||top(pick,prev)<0)winners.set(l.id,pick)
   }
   const list=[...winners.values()].map(z=>z.legs[0])
   for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    if(size===2)out.push(measure([list[i],list[j]]))
    else for(let k=j+1;k<list.length;k++)out.push(measure([list[i],list[j],list[k]]))
   }
  }
  return out.filter(v=>v.p*100>=state.prob).sort(top)
 }
 function fair(p){
  const v=american(1/p)
  return am(v)
 }
 function card(x,i){
  const {legs,d,p,roi,stress}=x,unit=state.unit
  const body=legs.map(l=>{
   const fight=all().find(f=>f.id===l.id)
   const face=l.j<2&&fight?photo(sides(fight)[l.j]):'<span class="avatar">'+icon('clock',19)+'</span>'
   return `<div class="ideaPick"><button onclick="pickCard('${l.event}','${l.id}')">${face}<span>${legTitle(l,fight)}${l.method===-1?' · ML':''}
    <small>${l.j===2?'':'vs '}${esc(l.other)} · ${when(l.date)} · ${l.rounds} RD</small></span></button>
    <span>${l.odds?am(l.odds):'—'}${legs.length>1?'<small>'+pct(l.p)+'</small>':''}</span></div>`
  }).join('')
  const tag=legs.length>1||legs.some(l=>l.prop)?'Paper only':!d?'Needs a quote':roi<=0?'Below break-even':stress<=0?'Fragile at −5 pp':'Positive at −5 pp'
  const metric=(t,v,c='')=>'<div><small>'+t+'</small><strong class="'+c+'">'+v+'</strong></div>'
  const source=Array.from(new Set(legs.map(l=>l.manual?'DraftKings · entered':l.src))).join(' + ')
  const earliest=legs.reduce((v,l)=>l.at&&(!v||l.at<v)?l.at:v,null)
  const thin=legs.some(l=>l.sample<3)
  const label=legs.length>1?legs.length+'-leg parlay · '+am(american(d)):legs[0].prop?'Prop':'Single'
  const gauge=d?`<div class="ti-gauge" title="Purple shows estimated win chance. The white tick marks break-even.">
    <div><span>Break-even ${pct(1/d)}</span><b class="${color(p-1/d)}">${pp(p-1/d)} edge</b></div>
    <div aria-hidden="true"><i style="width:${p*100}%"></i><b style="left:${100/d}%"></b></div></div>`:''
  return `<section class="ideaCard"><div class="row btw"><span class="eyebrow">${label}</span>
   <span class="ideaTag ${d&&stress>0?'green':d&&roi<=0?'red':''}">${thin?'Limited history · ':''}${tag}</span></div>
   ${body}
   <div class="ideaStats">${metric('Win chance',pct(p))}${metric('Fair odds',fair(p))}${metric('Est. ROI',d?pct(roi):'—',d?color(roi):'')}</div>
   ${gauge}
   <div class="ideaNet">${kv('Return on '+dollars(unit),d?dollars(unit*d):'—')}${kv('Estimated average net',d?dollars(unit*roi):'—')}${kv('Loss on miss',dollars(-unit))}</div>
   <details><summary>Model risk and assumptions</summary>
    ${kv('Break-even chance',d?pct(1/d):'—')}${kv('Model minus break-even',d?pp(p-1/d):'—')}${kv('ROI if each leg is 5 pp lower',d?pct(stress):'—')}
    <p>${esc([...new Set(legs.map(l=>l.model))].join(' + '))} · ${legs.map(l=>l.sample).join(' / ')} prior bouts for the less experienced fighter in each matchup.</p>
    ${legs.some(l=>l.prop)?'<p>Prop probabilities are estimates. DQs, voids and technical decisions can settle differently under book rules.</p>':''}
    ${legs.length>1?'<p>One selection per fight. Product odds and chances assume independent outcomes. Verify the actual parlay price.</p>':''}</details>
   <div class="ideaFoot"><small>${esc(source)}${d&&earliest?' · '+when(earliest,'stamp')+' ET':''}</small>
   ${legs.length===1?btn(d?'Edit price':'Test price','TicketLab.quote('+i+')','text'):''}
   ${d?btn(legs.length>1?'Load slip':'Add to slip','TicketLab.load('+i+')','subtle','plus'):''}</div></section>`
 }
 function renderList(){
  pool=legs()
  available=pool.filter(l=>l.d)
  const result=candidates(pool),cnt=available.filter(l=>!l.prop).length,props=available.length-cnt
  display=result.slice(0,state.limit)
  const n=result.filter(r=>r.roi>0).length
  const empty=state.group==='Props'?'No eligible priced props. Use Prop watch to see model prices and enter an actual quote.':state.group.includes('legs')?'No combination meets these filters. Value parlays require a positive estimate on every leg from different bouts.':'No selections meet these filters.'
  return `<div class="ideaMeta"><span>${cnt} moneylines · ${props} priced props</span><span>${state.group==='Prop watch'?'Ranked by win chance':n+' positive estimates / '+result.length+' candidates'}</span></div>`+
   (display.length?'<div class="ideaGrid">'+display.map(card).join('')+'</div>':note(empty))+
   (result.length>display.length?btn('Show more','TicketLab.more()','subtle full'):'')+
   (state.group==='Props'&&!props?btn('Show prop watch',"TicketLab.tab('Prop watch')",'subtle'):'')
 }
 function view(){
  const tab=t=>`<button class="${t===state.group?'active':''}" onclick="TicketLab.tab('${t}')">${t}</button>`
  const select=(k,label,values)=>`<label>${label}<select onchange="TicketLab.set('${k}',this.value)">${opts(values,state[k])}</select></label>`
  if(state.event&&!board.cards.some(c=>c.id===state.event))state.event=''
  return `<div class="panel ideaBox"><div class="sectiontitle"><h3>Compare tickets</h3>${btn('Check prices','refresh(true)','text','sync')}</div>
   <div class="tabs">${['Singles','Props','2 legs','3 legs','Prop watch'].map(tab).join('')}</div>
   <button class="ti-show" aria-expanded="${state.filters}" aria-controls="ti-filters" onclick="TicketLab.filters(this)">${icon('filter',16)}<span id="ti-label">${selection()}</span>${icon('down',16)}</button>
   <div id="ti-filters" class="${state.filters?'shown':''}"><div class="ideaFilters">${select('event','Event',[['','All cards'],...board.cards.map(c=>[c.id,c.name])])}
   ${state.group==='Prop watch'?'':select('rank','Rank by',[['Value','Expected ROI'],['Hit rate','Win chance'],['Stress test','ROI at −5 pp']])}
   ${select('prob','Min. chance',[[0,'Any'],[20,'20%'],[35,'35%'],[50,'50%'],[60,'60%'],[70,'70%']])}
   ${select('book','Estimate',['Round model','50% market'])}
   <label>Test stake ($)<input aria-label="Example stake" type="number" min="0" step=".01" value="${state.unit}" oninput="TicketLab.amount(this.value)"></label></div>
   <label class="row"><input type="checkbox" ${state.showThin?'checked':''} onchange="TicketLab.set('showThin',this.checked)"> Include matchups with fewer than three prior measured fights</label>
   </div>
   <div class="ti-risk">${icon('info',17)}<span>Model estimates can overstate returns. ${state.group==='Singles'?'Only moneylines have a historical return test.':'Props and parlays have no verified profitability.'} The stress test lowers each leg’s chance by 5 percentage points.</span></div>
   <div id="ideaResults">${renderList()}</div>
   <details><summary>Prices, assumptions and limits</summary>
   <p>Prices expire after five minutes. Use Check prices to refresh. DraftKings prices come through ESPN. Check the accepted price and rules. Manual quotes stay in this tab. Fair odds are rounded estimates. A real price above the exact break-even return is needed for positive expected value.</p>
   <p>The default estimate uses the scheduled weight and length with historical round data. The optional blend averages this forecast with the two-way no-vig win chance when available and keeps the model’s method proportions. It falls back to the round model where needed.</p>
   <p>Parlays combine the highest-ranked eligible leg per fight with a 20% minimum chance per leg. Independence may fail. Ticket estimates exclude fees, limits, voids and price changes. A lower-probability long shot can have higher expected value and still usually lose. The stress test is a sensitivity check, not a confidence bound.</p>
   <p>${link('https://sportsbook.draftkings.com/help/sport-rules/mma','DraftKings MMA settlement rules')}</p></details></div>`+'<div id="ti-replay">'+profitReplay()+'</div>'
 }
 function selection(){
  const sort=state.group==='Prop watch'||state.rank==='Hit rate'?'Win chance':state.rank==='Value'?'Expected ROI':'ROI at −5 pp'
  return esc(sort+' · '+state.book+' · '+dollars(state.unit)+(state.event||state.showThin||+state.prob?' · Filtered':''))
 }
 function filters(button){
  state.filters=!state.filters
  button.setAttribute('aria-expanded',String(state.filters))
  el('ti-filters').classList.toggle('shown',state.filters)
 }
 function update(){
  if(el('ideaResults'))el('ideaResults').innerHTML=renderList()
  if(el('ti-label'))el('ti-label').innerHTML=selection()
 }
 function tab(v){state.group=v;state.limit=8;render()}
 function set(k,v){
  state[k]=v;state.limit=8;update()
  if(k==='book'&&el('ti-replay'))el('ti-replay').innerHTML=profitReplay()
 }
 function more(){state.limit+=12;update()}
 function amount(v){state.unit=Number.isFinite(+v)&&+v>0?+v:0;update()}
 function quote(i){
  const leg=display[i].legs[0]
  popup('Test a DraftKings price','<h4>'+legTitle(leg)+'</h4>'+kv('Model chance',pct(leg.p))+kv('Fair American odds',fair(leg.p))+
    '<label>DraftKings American odds<input id="ownPrice" type="text" placeholder="+180 or −125" value="'+esc(leg.odds)+'" oninput="TicketLab.preview('+i+')"></label><div id="ownResult"></div>'+
    btn('Use for comparison','TicketLab.accept('+i+')','primary')+(leg.manual?btn('Clear price','TicketLab.clear('+i+')','text'):'')+note('Use a DraftKings offer. Manual entries expire after five minutes.'))
  preview(i)
 }
 function preview(i){
  const l=display[i].legs[0],o=el('ownPrice').value.replace(/−/g,'-')
  el('ownResult').innerHTML=valid(o)?kv('Estimated ROI',pct(l.p*dec(o)-1))+kv('Return on '+dollars(state.unit),dollars(state.unit*dec(o)))+kv('Estimated average net',dollars(state.unit*(l.p*dec(o)-1))):note('Enter an integer price of +100 or greater, or −100 or lower.')
 }
 function accept(i){
  const l=display[i].legs[0],v=+el('ownPrice').value.replace(/−/g,'-')
  if(!valid(v))return preview(i)
  state.manual[l.key]={price:v,at:new Date().toISOString()};modal.close()
  state.prob=0;state.rank='Value';tab(l.prop?'Props':'Singles')
 }
 function clear(i){delete state.manual[display[i].legs[0].key];modal.close();update()}
 function load(i,replace=false){
  const entry=display[i]
  if(!entry||!entry.legs.every(l=>fresh(l.at)&&Date.parse(l.date)>Date.now())){notify('Quote expired. Check prices again.');return}
  if(slip.length&&entry.legs.length>1&&!replace){popup('Replace the slip?',sub('Loading this parlay replaces the current unsaved selections.')+btn('Load parlay','TicketLab.load('+i+',true)','primary')+btn('Cancel','modal.close()','text'));return}
  if(entry.legs.length>1)slip=[]
  for(const l of entry.legs)slip=[...slip.filter(z=>z.id!==l.id),{...l}]
  if(slip.length>1||slip.some(l=>l.method>=0))stake=0
  else if(!stake)stake=state.unit
  quoted='';betPage='Slip';modal.close();render()
 }
 return {state,view,update,set,tab,amount,more,quote,preview,accept,clear,load,valid,measure,candidates,legs,filters}
})()

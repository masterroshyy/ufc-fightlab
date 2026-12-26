
// Display preferences are local and do not modify the model or the saved journal.
const Studio=(()=>{
 // The swatch and the dashboard share the same palette in studio.css.
 const collections={
  classic:[
   ['oxblood','Oxblood','Graphite · Burgundy · Silver'],
   ['slate','Slate','Slate blue · Aqua · Gold'],
   ['volt','Volt','Midnight · Lime · Violet'],
   ['ice','Glacier','Deep blue · Ice · Coral'],
   ['gold','Ringside','Graphite · Gold · Aqua'],
   ['afterglow','Afterglow','Berry · Fuchsia · Peach'],
   ['canopy','Canopy','Pine · Jade · Linen'],
   ['foundry','Foundry','Umber · Copper · Denim'],
   ['prism','Prism','Indigo · Lilac · Cyan'],
   ['noir','Noir','Black · Pearl · Steel']
  ],
  vivid:[
   ['miami','Miami','Teal · Aqua · Hot pink'],
   ['solar','Solar','Cobalt · Sun · Periwinkle'],
   ['nitro','Nitro','Carbon · Orange · Ice'],
   ['sakura','Sakura','Plum · Blush · Mint'],
   ['arcade','Arcade','Purple · Lime · Orchid'],
   ['regatta','Regatta','Navy · Coral · Sky'],
   ['dune','Dune','Sand · Ivory · Turquoise'],
   ['ultraviolet','Ultraviolet','Ink · Lavender · Citron'],
   ['racing','Racing','Green · Lemon · Blue'],
   ['inferno','Inferno','Wine · Scarlet · Gold']
  ],
  cyber:[
   ['ghostwire','Ghostwire','Ink · Cyan · Neon pink'],
   ['terminal','Terminal','Pine · Neon · Amber'],
   ['overdrive','Overdrive','Onyx · Red · Lime'],
   ['ionstorm','Ion Storm','Navy · Cobalt · Lime'],
   ['hologram','Hologram','Iris · Mint · Violet'],
   ['synthwave','Synthwave','Plum · Mango · Pink'],
   ['reactor','Reactor','Teal · Lemon · Blue'],
   ['lasergrid','Laser Grid','Carbon · Pink · Jade'],
   ['mainframe','Mainframe','Pitch · Iris · Ember'],
   ['cryo','Cryo','Abyss · Frost · Blue']
  ],
  gothic:[
   ['bloodrose','Bloodrose','Wine · Ruby · Gilt'],
   ['cathedral','Cathedral','Violet · Lilac · Amber'],
   ['gargoyle','Gargoyle','Iron · Silver · Rust'],
   ['absinthe','Absinthe','Yew · Jade · Mauve'],
   ['reliquary','Reliquary','Oak · Brass · Sapphire'],
   ['widow','Widow','Damson · Rose · Ice'],
   ['vespers','Vespers','Lapis · Blue · Apricot'],
   ['ossuary','Ossuary','Soot · Bone · Garnet'],
   ['nightshade','Nightshade','Plum · Orchid · Moss'],
   ['candlelit','Candlelit','Claret · Copper · Opal']
  ],
  terra:[
   ['aurora','Aurora','Fjord · Mint · Lilac'],
   ['alpenglow','Alpenglow','Dusk · Peach · Sky'],
   ['tidepool','Tidepool','Lagoon · Aqua · Melon'],
   ['redwood','Redwood','Bark · Fern · Clay'],
   ['bluehour','Blue Hour','Denim · Sky · Wheat'],
   ['firefly','Firefly','Olive · Citron · Blue'],
   ['lotus','Lotus','Fig · Blush · Willow'],
   ['mesa','Mesa','Clay · Saffron · Teal'],
   ['alpine','Alpine','Fir · Ice · Honey'],
   ['saltflats','Salt Flats','Shale · Pearl · Coral']
  ]
 }
 const groups=Object.keys(collections).map(id=>[id,id[0].toUpperCase()+id.slice(1)])
 const schemes=Object.values(collections).flat()
 const root=typeof document!=='undefined'?document.documentElement:null
 const defaultScheme=({chris:'slate',zach:'gold'})[root?.dataset?.account]||'oxblood'
 let current=defaultScheme,compact=false
 try{const prefs=JSON.parse(accountStorage.getItem('fightlab-appearance')||'{}')
  if(schemes.some(x=>x[0]===prefs.key))current=prefs.key
  compact=prefs.compact===true
 }catch{}
 function apply(){
  if(!root?.dataset)return
  root.dataset.scheme=current
  root.dataset.density=compact?'compact':'normal'
  const bar=document.querySelector?.('meta[name="theme-color"]')
  if(bar&&typeof getComputedStyle==='function')bar.content=getComputedStyle(root).getPropertyValue('--bg').trim()||'#09090c'
 }
 apply()
 const collection=key=>Object.keys(collections).find(group=>collections[group].some(s=>s[0]===key))
 const schemeTitle=()=>schemes.find(s=>s[0]===current)[1]
 function showCollection(group){
  if(!groups.some(([id])=>id===group))return
  for(const n of modal.querySelectorAll('[data-collection]'))n.setAttribute('aria-pressed',String(n.dataset.collection===group))
  for(const n of modal.querySelectorAll('.ds-choices'))n.hidden=n.dataset.group!==group
 }
 function choose(key){
  if(schemes.some(s=>s[0]===key))current=key
  if(key==='compact')compact=true
  if(key==='normal')compact=false
  apply()
  try{accountStorage.setItem('fightlab-appearance',JSON.stringify({key:current,compact}))}catch{}
  for(const n of modal.querySelectorAll('[data-pref]'))n.setAttribute('aria-pressed',String([current,compact?'compact':'normal'].includes(n.dataset.pref)))
  const name=modal.querySelector?.('.ds-active-name')
  if(name)name.textContent=schemeTitle()
 }
 function settings(){
  const tile=([key,title,subtitle])=>`<button type="button" class="ds-scheme" aria-pressed="${current===key}" data-pref="${key}" onclick="Studio.choose('${key}')">
   <span class="ds-preview" aria-hidden="true"><svg viewBox="0 0 104 32" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M0 8H104M0 16H104M0 24H104M20 0V32M52 0V32M84 0V32" stroke="#ffffff12"/>
    <path d="M0 26 13 19 25 22 38 14 48 17 63 9 73 12 87 4 99 8" stroke="var(--g)" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
    <path d="M0 6 13 9 25 5 38 10 48 8 63 19 73 17 87 27 99 23" stroke="var(--second)" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
   </svg></span>
   <span class="ds-name"><b>${title}</b><small>${subtitle}</small></span><i aria-hidden="true"></i></button>`
  const active=collection(current)
  popup('Appearance',`<div class="ds-picker-bar">
   <div class="ds-collections" role="group" aria-label="Color collections">${groups.map(([id,name])=>
    `<button type="button" aria-pressed="${active===id}" data-collection="${id}" onclick="Studio.showCollection('${id}')">${name}</button>`).join('')}</div>
   </div>
   ${groups.map(([id,name])=>`<div class="ds-choices" role="group" data-group="${id}" aria-label="${name} colors"${id===active?'':' hidden'}>${collections[id].map(tile).join('')}</div>`).join('')}
   <div class="ds-spacing"><b>Layout</b><div>${['normal','compact'].map((key,i)=>`<button data-pref="${key}" aria-pressed="${compact===!!i}" onclick="Studio.choose('${key}')">${i?'Compact':'Standard'}</button>`).join('')}</div></div>
   <div class="ds-end"><div class="ds-selection"><span class="ds-active-name" aria-live="polite">${schemeTitle()}</span><small>Saved on this device</small></div>${btn('Done','modal.close()','primary')}</div>`)
 }
 // Compare probabilities after removing the book's overround. Missing, conflicting
 // and partial outcome sets stay in model-only mode. The underlying quotes never change.
 function comparison(p,quotes,stamp,label,draw=false){
  const market=Array.isArray(quotes)&&quotes.length===(draw?3:2)&&quotes.every(q=>Number.isInteger(q)&&Math.abs(q)>=100)&&Date.parse(stamp)
  if(!market)return ''
  const implied=quotes.map(x=>1/dec(x)),sum=implied.reduce((n,v)=>n+v,0),book=implied.map(v=>v/sum)
  const age=Date.now()-Date.parse(stamp)
  const source=(age<0||age>=180000?'Saved DK':'DK')+' · no vig · '+when(stamp,'stamp')+' ET'
  return `<div class="ds-switch" data-model="${p.slice(0,book.length).join(',')}" data-book="${book.join(',')}" data-source="${esc(source)}" data-caption="${esc(label)}" role="group" aria-label="Probability basis">
  <button aria-pressed="true" onclick="Studio.switchBasis(this,0)">Model</button><button aria-pressed="false" title="${esc(source)}" onclick="Studio.switchBasis(this,1)">DK no vig</button></div>`
 }
 // Retain the selected chart during periodic renders of the same event.
 // Reapply it to the latest probabilities, never to the previous quotes.
 let eventKey='',showMarket=false,finish=-1
 function restore(host,key){
  if(key!==eventKey){eventKey=key;showMarket=false;finish=-1;return}
  if(showMarket){
   const toggle=host.querySelector?.('.ds-switch button:last-child')
   if(toggle)switchBasis(toggle,1)
   else showMarket=false
  }
  if(finish>=0){
   const row=host.querySelectorAll?.('.ds-paths button[data-percent]')?.[finish]
   if(row&&row.getAttribute('aria-pressed')!=='true')method(row,finish)
  }
 }
 function switchBasis(node,showBook){
  showMarket=!!showBook
  const wrap=node.closest('.ds-switch'),fst=wrap.closest('.ds-prob'),data=wrap.dataset
  const probs=(showBook?data.book:data.model).split(',').map(Number)
  wrap.querySelectorAll('button').forEach((bt,i)=>bt.setAttribute('aria-pressed',String(i===showBook)))
  fst.querySelectorAll('.ds-number').forEach((n,i)=>n.textContent=pct(probs[i]))
  fst.querySelectorAll('.ds-weight').forEach(n=>n.style.width=probs[+n.dataset.i]*100+'%')
  const draw=fst.querySelector('.ds-draw')
  if(draw)draw.textContent='Draw '+pct(probs[2])
  fst.querySelector('.ds-origin').textContent=showBook?data.source:data.caption
 }
 function moneyline(p,q,stamp){
  const ctrl=comparison([p,1-p],q,stamp,'Round model')
  if(!ctrl)return ''
  return `<div class="ds-prob"><div class="ds-prob-head"><strong class="ds-number">${pct(p)}</strong>${ctrl}<strong class="ds-number">${pct(1-p)}</strong></div>
   <div class="ds-bar"><i class="ds-weight" data-i="0" style="width:${p*100}%"></i><i class="ds-weight" data-i="1" style="width:${(1-p)*100}%"></i></div>
   <small class="ds-origin" aria-live="polite">Round model</small></div>`
 }
 function teamProb(g,m,simulated){
  const p=m.probs,q=g.odds,caption=num(m.runs)+' simulations'
  const ctrl=!simulated&&q?.book==='DraftKings'&&(!q.draw||m.draws)&&comparison(p,[q.a,q.b,...m.draws?[q.draw]:[]],q.asof,caption,m.draws)
  if(!ctrl)return ''
  return `<div class="sp-probs ds-prob"><div class="ds-prob-head"><strong class="ds-number">${pct(p[0])}</strong>${ctrl}<strong class="ds-number">${pct(p[1])}</strong></div>
   <div class="ds-bar">${(m.draws?[0,2,1]:[0,1]).map(j=>`<i class="ds-weight" data-i="${j}" style="width:${p[j]*100}%"></i>`).join('')}</div>
   <small class="ds-description">${m.draws?`<b class="ds-draw">Draw ${pct(p[2])}</b> · `:''}<span class="ds-origin" aria-live="polite">${caption}</span></small></div>`
 }
 function methodsDisplay(f,m){
  if(!m)return sub('Round data unavailable.')
  const vals=m.m.map((items,j)=>items.map(x=>x*(j?1-m.p:m.p)))
  const total=i=>vals[0][i]+vals[1][i]
  const segments=['KO / TKO','Submission','Decision']
  const fighters=sides(f)
  const ring=(r,i)=>{
   const circ=2*Math.PI*r,part=total(i)
   return `<g fill="none" stroke-width="8" data-arc="${i}"><circle cx="84" cy="84" r="${r}" stroke="#ffffff12"/>
    <circle cx="84" cy="84" r="${r}" stroke="var(--g)" stroke-dasharray="${circ*vals[0][i]} ${circ}"/>
    <circle cx="84" cy="84" r="${r}" stroke="var(--p)" stroke-dashoffset="${-circ*vals[0][i]}" stroke-dasharray="${circ*vals[1][i]} ${circ}"/>
    <circle cx="84" cy="84" r="${r}" stroke="#ffffff80" stroke-width="1" stroke-dashoffset="${-circ*part}" stroke-dasharray="1 ${circ}"/></g>`
  }
  const detail=(title,p,i)=>`data-percent="${pct(p)}" data-name="${title}" aria-pressed="${i===-1}" onclick="Studio.method(this,${i})"`
  return `<div class="ds-outcomes"><button class="ds-rings" aria-label="Show combined probability of a finish" ${detail('Finish',total(0)+total(1),-1)}>
   <svg aria-hidden="true" viewBox="0 0 168 168">${[77,64,51].map(ring).join('')}</svg>
   <span aria-live="polite"><b>${pct(total(0)+total(1))}</b><small>Finish</small></span></button>
   <div class="ds-paths"><div><span>Method</span>${fighters.map(z=>`<b>${esc(last(z))}</b>`).join('')}</div>
   ${segments.map((k,i)=>`<button ${detail(k,total(i),i)}><span>${k}</span><b>${pct(vals[0][i])}</b><b>${pct(vals[1][i])}</b></button>`).join('')}</div></div>
   <small class="ds-explain">Tap a method to see its total. Tap the rings to return to the chance of a finish.</small>`
 }
 function method(n,i){
  const group=n.closest('.ds-outcomes'),center=group.querySelector('.ds-rings')
  if(i!==-1&&n.getAttribute('aria-pressed')==='true'){n=center;i=-1}
  finish=i
  group.querySelectorAll('button[data-percent]').forEach(k=>k.setAttribute('aria-pressed',String(k===n)))
  group.querySelectorAll('g[data-arc]').forEach((g,j)=>g.style.opacity=i===-1||j===i?'1':'.18')
  center.querySelector('b').textContent=n.dataset.percent
  center.querySelector('small').textContent=n.dataset.name
 }
 return {choose,settings,showCollection,restore,switchBasis,moneyline,teamProb,methodsDisplay,method}
})()

// A single, reusable explanation layer. Static text stays in the glossary packs,
// while game-specific examples are read from the same numbers as the display.
const FightGuide=(()=>{
 const key=s=>String(s??'').trim().toLowerCase().replace(/[−–—]/g,'-').replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/\s*([/·])\s*/g,'$1').replace(/\s*\(\$\)\s*$/,'').replace(/[ :]+$/,'')
 function glossary(kind='',league=''){
  const exact=new Map(),rules=[],entries=[]
  function add(names,title,body,example){
   const definition=[title,body,example],aliases=names.split('|').map(key)
   entries.push({aliases,definition})
   for(const alias of aliases)exact.set(alias,definition)
  }
  function match(re,...definition){rules.unshift([re,definition])}
  HelpCore(add,match,kind)
  HelpBetting(add,match)
  if(kind)HelpSports(add,match,kind,league)
  else HelpMMA(add,match)
  HelpWeather(add,match)
  for(const {definition} of entries)if(!exact.has(key(definition[0])))exact.set(key(definition[0]),definition)
  const resolve=name=>{
   const s=String(name||'').trim().replace(/\s+/g,' ')
   return exact.get(key(s))||rules.find(([re])=>re.test(s))?.[1]||exact.get(key(s.split(/\s+·\s+| \([\d,]+\)/)[0]))
  }
  return {entries,resolve}
 }
 if(typeof MutationObserver==='undefined'||typeof document==='undefined'||!document.createElement)return {glossary}
 const one=(root,sel)=>root?.querySelector(sel),all=(root,sel)=>Array.from(root?.querySelectorAll(sel)||[])
 const raw=node=>Array.from(node?.childNodes||[]).filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim().replace(/\s+/g,' ')
 const text=node=>node?.textContent.trim().replace(/\s+/g,' ')||''
 const named=(tag,cl,txt)=>{const n=document.createElement(tag);n.className=cl;if(txt)n.textContent=txt;return n}
 const dollar=HelpExamples
 let page,book,kind,league,enabled=true
 try{enabled=accountStorage.getItem('fightlab-info')!=='off'}catch{}
 document.documentElement.classList.toggle('fh-hidden',!enabled)
 function refresh(){
  const next=main.dataset.page==='sports'?main.dataset.league:'ufc'
  if(page===next)return
  page=next;league=sportLeagues.find(l=>l.id===next);kind=league?.kind||''
  book=glossary(kind,next)
 }
 const defs=new WeakMap()
 const lookup=s=>book.resolve(s)
 const cls=(node,s)=>node.matches(s)
 const near=(node,s)=>node.closest(s)
 const question=el('fh-guide')
 const tip=named('div','fh-tip')
 tip.id='fh-tip'
 tip.setAttribute('role','tooltip')
 tip.setAttribute('popover','manual')
 tip.hidden=true
 const tipHeading=named('div','fh-tiphead'),tipTitle=named('strong','fh-tiptitle')
 const dismiss=named('button','fh-dismiss','×')
 dismiss.type='button'
 dismiss.setAttribute('aria-label','Close explanation')
 tipHeading.append(tipTitle,dismiss)
 const tipBody=named('p','fh-meaning'),example=named('p','fh-example')
 tip.append(tipHeading,tipBody,example)
 let anchor=null,pinned=false,timer=0,raf=0,ignore=null
 function closeTip(back=false){
  clearTimeout(timer)
  if(!anchor)return
  const prev=anchor
  anchor=null;pinned=false
  prev.removeAttribute('aria-describedby')
  prev.setAttribute('aria-expanded','false')
  if(tip.hidePopover&&tip.matches(':popover-open'))tip.hidePopover()
  tip.hidden=true
  if(back&&prev.isConnected){ignore=prev;prev.focus({preventScroll:true});ignore=null}
 }
 function position(){
  if(!anchor)return
  if(!anchor.isConnected||!anchor.getClientRects().length)return closeTip()
  const r=anchor.getBoundingClientRect(),vv=window.visualViewport
  const x=vv?.offsetLeft||0,y=vv?.offsetTop||0,W=vv?.width||document.documentElement.clientWidth,H=vv?.height||window.innerHeight
  if(r.bottom<y||r.top>y+H||r.right<x||r.left>x+W)return closeTip()
  tip.style.width=Math.min(346,W-24)+'px'
  const above=r.top-y-18,below=H+y-r.bottom-18
  tip.style.maxHeight=Math.max(92,Math.max(above,below))+'px'
  const height=tip.offsetHeight,w=tip.offsetWidth,under=below>=height||below>=above
  const left=Math.max(x+10,Math.min(r.left+r.width/2-w/2,x+W-w-10))
  tip.style.left=Math.round(left)+'px'
  tip.style.top=Math.round(Math.max(y+8,Math.min(under?r.bottom+7:r.top-height-7,y+H-height-8)))+'px'
  tip.style.setProperty('--fh-x',Math.min(w-23,Math.max(22,r.left+r.width/2-left))+'px')
  tip.classList.toggle('fh-above',!under)
 }
 function reposition(){if(anchor&&!raf)raf=requestAnimationFrame(()=>{raf=0;position()})}
 function present(btn,keep=false){
  clearTimeout(timer)
  if(!enabled||!btn?.isConnected||!defs.has(btn))return
  if(anchor!==btn)closeTip()
  const [title,meaning,ex]=defs.get(btn)
  anchor=btn;pinned=keep
  tipTitle.textContent=title;tipBody.textContent=meaning
  example.textContent=ex||'';example.hidden=!ex
  btn.setAttribute('aria-expanded','true')
  btn.setAttribute('aria-describedby',tip.id)
  tip.classList.toggle('fh-pinned',keep)
  const root=near(btn,'dialog')||document.body
  if(tip.parentElement!==root)root.appendChild(tip)
  tip.hidden=false
  if(tip.showPopover&&!tip.matches(':popover-open'))tip.showPopover()
  position()
  tip.scrollTop=0
 }
 const trigger=n=>n?.closest?.('button.fh-info')
 const leave=()=>{clearTimeout(timer);if(!pinned)timer=setTimeout(()=>closeTip(),230)}
 document.addEventListener('pointerover',ev=>{
  if(ev.pointerType==='touch'||pinned)return
  if(tip.contains(ev.target)){clearTimeout(timer);return}
  const btn=trigger(ev.target)
  if(!btn)return
  clearTimeout(timer);present(btn)
 })
 document.addEventListener('pointerout',ev=>{
  if(ev.pointerType!=='touch'&&(trigger(ev.target)||tip.contains(ev.target)))leave()
 })
 document.addEventListener('focusin',ev=>{
  const btn=trigger(ev.target)
  if(btn&&btn!==ignore&&btn!==anchor)present(btn)
  else if(anchor&&!btn&&!tip.contains(ev.target))closeTip()
 })
 document.addEventListener('focusout',ev=>{
  if(anchor&&(trigger(ev.target)||tip.contains(ev.target))&&!tip.contains(ev.relatedTarget)&&!trigger(ev.relatedTarget))leave()
 })
 document.addEventListener('pointerdown',ev=>{
  if(anchor&&!trigger(ev.target)&&!tip.contains(ev.target))closeTip()
 },true)
 document.addEventListener('click',ev=>{
  const btn=trigger(ev.target)
  if(btn){
   ev.stopPropagation();ev.preventDefault()
   if(anchor===btn&&pinned)closeTip()
   else present(btn,true)
  }else if(dismiss.contains(ev.target)){ev.stopPropagation();ev.preventDefault();closeTip(true)}
  else if(anchor&&!tip.contains(ev.target))closeTip()
 },true)
 document.addEventListener('keydown',ev=>{
  if(!anchor)return
  if(ev.key==='Escape'){ev.stopImmediatePropagation();ev.preventDefault();closeTip(true)}
  else if(ev.key==='Tab'&&pinned)closeTip()
 },true)
 document.addEventListener('scroll',reposition,true)
 window.addEventListener('resize',reposition)
 window.visualViewport?.addEventListener('resize',reposition)
 window.visualViewport?.addEventListener('scroll',reposition)
 modal.addEventListener('close',()=>closeTip())
 function gameHelp(box){
  const rows=all(box,'.sp-game-team,.fighterline').map(n=>{
   const name=raw(one(n,'.boutName')||one(n,':scope>span:not(.sp-avatar)'))
   const value=text(one(n,'b.price')||one(n,':scope>b'))
   return {name,value,price:/^[+\-−]\d{3,}$/.test(value)?Number(value.replace('−','-')):0}
  })
  if(!rows.length)return null
  const prices=rows.filter(x=>x.price)
  if(prices.length){
   return ['DraftKings moneyline','These prices are for picking the winner. The figures below show profit on a winning $10 bet. You also get the $10 back. A losing bet costs $10.',prices.map(x=>x.name+' ('+x.value+') earns about '+dollar.profit(x.price)+'.').join(' ')]
  }
  return ['Reading this matchup',rows.some(x=>/\d/.test(x.value))?'These numbers are the recorded scores. A highlighted winner has the better final result. Tap the matchup for the full breakdown.':'The names are the two competitors. A dash means there is no verified price here. Tap the matchup to see what information is available.',kind?'The listed time is Eastern time.':'The division is the weight class. A rank shows position within that division.']
 }
 function compareHelp(node){
  const parent=node.parentElement,meta=JSON.parse(parent.dataset.guideRow)
  const cells=Array.from(parent.children).map(raw)
  return dollar.row(meta,cells,!!one(node.closest('.wx-compare'),':scope>div:first-child')?.textContent.includes('What-if'))
 }
 function chartHelp(node){
  const hero=near(node,'.sp-hero,.hero'),teams=all(hero,'.sp-club strong,.heroPerson .name strong').map(text)
  const vals=all(hero,'.ds-number,.sp-probs .sp-info strong,.chance').map(text)
  const market=!!one(hero,'.ds-switch button:last-child[aria-pressed=true]'),toggle=!!one(hero,'.ds-switch')
  const draw=text(one(hero,'.ds-draw'))
  return [market?'DraftKings without its margin':'Win probabilities',market?'The prices were converted to percentages and scaled to add up to 100%. Switch to Model for FightLab’s own estimate.':'Each percentage is the estimated chance of winning. The two ends match the names above. '+(toggle?'Model uses FightLab’s forecast. DK no vig turns DraftKings prices into chances with its built-in margin removed.':'A middle segment represents a draw when available.'),teams.length===2&&vals.length===2?[teams[0]+' '+vals[0],draw,teams[1]+' '+vals[1]].filter(Boolean).join(' · '):'A 60% chance still leaves room for a different result roughly four times in ten.']
 }
 function marketHelp(node,s){
  const def=lookup(s),rows=all(near(node,'table'),'tbody tr'),out=[]
  const unit=({hockey:'goals',soccer:'goals',lacrosse:'goals',baseball:'runs',tennis:'sets',cricket:'runs'})[kind]||'points'
  for(const row of rows){
   const quote=one(row.cells[node.cellIndex],'.sp-q')
   if(!quote)continue
   const team=raw(one(row,'.sp-mini-title'))||text(row.cells[0])
   const price=Number(raw(quote).replace('−','-')),line=text(one(quote,'small')).replace('−','-')
   if(s==='Moneyline'&&dollar.price(price))out.push(team+' ('+dollar.price(price)+') earns about '+dollar.profit(price)+' on a winning $10 bet.')
   if(s==='Spread'&&line&&Number.isFinite(Number(line)))out.push(dollar.cover(team,Number(line),unit))
   if(s==='Total'&&/^[OU] /.test(line)){
    const t=Number(line.slice(2))
    if(Number.isFinite(t))out.push(line.startsWith('O')?'Over '+t+' needs at least '+(Math.floor(t)+1)+' '+unit+'.':'Under '+t+' needs '+(Math.ceil(t)-1)+' '+unit+' or fewer.')
   }
  }
  if(!out.length)return def
  return [def[0],s==='Total'?'Add both scores. O means over the line and U means under. An exact match usually returns the stake.':s==='Moneyline'?'Pick who wins. The amount below is profit. You also get the $10 stake back on a win. A loss costs $10.':def[1],out.join(' ')]
 }
 function metricHelp(node){
  const s=raw(node)||text(node)
  if(cls(node,'.fh-game,.fh-fight'))return gameHelp(node)
  if(cls(node,'.fh-wx'))return lookup(text(one(node,'.wx-name'))==='Matchup factors'?'Indoor matchup factors':'Game weather')
  if(cls(node,'.sp-title h1')&&s==='Scoreboard')return [league.label+' scoreboard',lookup('Sport basics')?.[1]||lookup(s)[1],lookup(s)[1]]
  if(cls(node,'.wx-actions'))return lookup('What-if')
  if(cls(node,'.event-top'))return ['When does it start?','This countdown is to the start of the whole event, including the preliminary fights. The letters d, h and m stand for days, hours and minutes.','ET means Eastern time. Individual fight times depend on how long earlier fights last. Select the event name to change cards.']
  if(cls(node,'.tabs.cardTabs'))return ['Exploring a fight','Overview summarizes the matchup. Fight stats compares what each fighter does. Style matchups shows results against similar opponents. History lists past bouts. Model factors explains what affects the forecast.']
  if(cls(node,'.tabs.dir'))return lookup('Roster')
  if(cls(node,'.tabs.betNav'))return text(node).includes('Prices')?lookup('Reading prices and trends'):['My bets','Card picks and Ideas show possible selections. Optimizer tests stake sizes. Payout estimates what a ticket could return. Hedge tests an opposite bet. Journal tracks results.','Using these tools does not place a bet.']
  if(cls(node,'.tabs')&&near(node,'dialog'))return ['Fighter profile','Summary gives the basics. UFC stats and Trends show performance. UFC history covers the promotion, Pro history includes other organizations, and Style splits groups past opponents by fighting habits.']
  if(cls(node,'.tabs'))return ['Choosing a bet type','Singles need one result. A prop depends on a particular detail, such as how the fight ends. For a two or three leg parlay, all the selections must win under the ticket rules.']
  if(cls(node,'.band')&&near(node,'.boutlist'))return ['Fight order','Prelims are the early fights. The main card is the featured group. The main event is usually the last fight, shown first here. The order can change.']
  if(cls(node,'[data-guide-row]>b'))return compareHelp(node)
  if(cls(node,'.ds-origin,.probLabel,.sp-probs:not(.ds-prob) .sp-info>span'))return chartHelp(node)
  if(cls(node,'.wx-compare>div:first-child>small'))return lookup('Weather '+s)||lookup(s)
  if(cls(node,'.wx-place strong'))return lookup('Roof')
  if(cls(node,'.wx-source'))return lookup('Weather source')
  if(cls(node,'.wx-reasons p:first-child'))return lookup(/context|no automatic|alone does not/i.test(s)?'Game weather':/off|stays out/i.test(s)?'Roof':/your scenario/i.test(s)?'What-if':'Weather effect')
  if(cls(node,'.wx-section>small:last-child')&&/DraftKings/.test(s))return lookup('Weather DK')
  if(cls(node,'.wx-section>small')&&/paired trials/.test(s))return ['Paired trials',lookup('Paired trials')[2],'A push usually returns the stake. This table leaves pushes out of the win percentage. Fair odds show the price that would break even at the estimated chance.']
  if(cls(node,'.wx-metrics small:first-of-type'))return lookup(s)
  if(cls(node,'.sp-hero-date')){
   const record=lookup('Record')
   return ['Reading the teams',record?.[1]||'The date and venue above the names identify the event.',lookup('Form')?.[1]||'Select a name to look at recent results.']
  }
  if(cls(node,'.fightlabel'))return ['Fight details','The weight class groups fighters of similar size. A round lasts up to five minutes. A fight can end early by stoppage or go to the judges.','The record shows wins, losses and draws. W means win, L loss, D draw and NC no contest. Newest is on the right. # is a division rank. NR means unranked.']
  if(cls(node,'.hero .under>span'))return lookup('Sample size')
  if(cls(node,'.sp-asidehead .sp-switch'))return lookup('Schedule filters')
  if(cls(node,'.sp-sub .sp-switch'))return ['Matchup views','Overview shows the forecast. Head to head compares past meetings. Game data has statistics and reports when available. Lines shows how betting prices changed.']
  if(cls(node,'.sp-toolbar .sp-switch'))return ['Odds views','Game lines are prices for the contest. The value screen compares predictions with prices. Player props are bets on an individual statistic. Following filters your favorites.']
  if(cls(node,'.sp-sync small,.sync>span'))return lookup('Checked')
  if(cls(node,'.sp-total'))return lookup('Combined score')||lookup('Total')
  if(cls(node,'.sp-key span')&&near(node,'.sp-log'))return lookup(s.split(' ')[0])||lookup('Game trend')
  if(cls(node,'.sp-key span')&&near(node,'.sp-linechart'))return ['Reading the chart','The color links this name to the matching line. The number beside it is the most recent plotted value. Select a point to inspect that observation.']
  if(cls(node,'.sp-stat>small')&&s==='First side')return lookup('Largest move team')
  if(cls(node,'.sp-stats>div>small')){
   const native=node.parentElement.title
   const entry=lookup(s)||lookup(native)
   if(entry)return entry
   if(native&&native!==s)return [s,native,'Check the season and competition on this profile before comparing players.']
  }
  if(cls(node,'.ds-paths>div>span'))return ['How a fight can end','KO / TKO means a knockout or a stoppage due to strikes. A submission means a fighter gives up or is stopped by a hold. A decision means the judges pick the winner.','Each cell is the chance that fighter wins that way. Select a row to combine both fighters’ chances.']
  if(cls(node,'.form')&&!kind)return lookup('Recent UFC results')
  if(cls(node,'.sp-form'))return lookup('Form')
  if(cls(node,'.rp-score>.eyebrow'))return lookup('Winner accuracy')
  if(cls(node,'.rp-line'))return /^95%/.test(s)?lookup('95% interval'):['Changed picks','Counts cases where the new model picked a different winner. Gained means the new pick was correct. Lost means the previous pick was correct.']
  if(cls(node,'.opPct>span')&&/total/i.test(s))return lookup('Combined implied probability')
  if(near(node,'.tb-journal')&&s==='Status')return lookup('Ticket status')
  if(near(node,'.om-money')&&s==='Open')return lookup('Opening line')
  if(near(node,'.op')&&s==='Coverage')return lookup('Pair coverage')
  if(cls(node,'.kv>span')){
   if(!kind&&s==='Points')return lookup('FightMatrix points')
   if(!kind&&s==='Team')return lookup('Fight team')
  }
  if(cls(node,'th')){
   if(near(node,'.sp-markets')&&/^(Moneyline|Spread|Total)$/.test(s))return marketHelp(node,s)
   const columns=all(node.parentNode,'th').map(text)
   if(s==='Open')return lookup('Opening line')
   if(s==='Status'&&columns.includes('Reported'))return lookup('Injury report')
   if(s==='Observed'&&columns.includes('Open'))return lookup('Price observation')
   if(s==='Status'&&columns.some(x=>/stake|ticket|net/i.test(x)))return lookup('Ticket status')
   if(s==='Accuracy'&&near(node,'#replay,.priorReport'))return lookup('Winner accuracy')
   if(s==='Leg'||s==='Legs')return lookup('Betting legs')
   if(s==='Total'&&columns.some(x=>/stake|profit/i.test(x)))return lookup('Total at risk')
   if(!lookup(s)){
    if(columns.some(x=>/opening|observation|price/i.test(x)))return lookup('American odds')
    if(columns.includes('Metric')||columns.includes('Measure')||columns.includes('Recent results'))return [s,'These are the results for '+s+'. Read across each row to compare the two competitors. The middle or left column names the measurement.']
   }
  }
  if(cls(node,'td')){
   const col=text(node.closest('table')?.tHead?.rows[0]?.cells[node.cellIndex])
   if(!/^(metric|measure|stat|statistic|recent results|category)$/i.test(col))return
   if(col==='Measure'&&/^(Total|Significant|Head|Body|Leg|At distance|Clinch|Ground)$/.test(s))return [s+' strikes',s==='Total'?'All recorded strikes, including short strikes at close range.':(lookup(s+' strikes')||lookup('Significant strikes'))[1],'The first number counts strikes landed. The second counts attempts.']
  }
  if(cls(node,'select'))return lookup(node.getAttribute('aria-label'))||lookup(node.selectedOptions[0]?.textContent)
  if(cls(node,'label')&&s==='Test line')return lookup('Test line')
  if(cls(node,'summary')&&/review individual predictions/i.test(s))return lookup('Review individual predictions')
  if(cls(node,'h3')&&s==='DraftKings'&&near(node,'.sp-markets'))return ['DraftKings prices','Moneyline means who wins. Spread adds a head start or handicap. Total is both scores combined. Tap a price to add it to your simulated slip.', 'Plus and minus numbers are payout prices. No money changes hands here.']
  if(cls(node,'h3,h4')&&s==='Method'&&near(node,'.sp'))return lookup('Method and limits')
  return lookup(s)||lookup(text(node))
 }
 const selectors=[
  '.sp-title h1','.pageTitle h1','h2','h3','h4','summary','th','td:first-child','td:nth-child(2)','label',
  'select[aria-label]:not(label select):not(.sp-league):not(td select)',
  '.fh-game','.fh-fight','.event-top','.boutlist>.band','.tabs','.fh-wx','.wx-actions','.sp-hero-date','.fightlabel','.hero .under>span','.ds-origin','.probLabel','.sp-probs:not(.ds-prob) .sp-info>span','.ds-paths>div>span',
  '.sp-asidehead .sp-switch','.sp-sub .sp-switch','.sp-toolbar .sp-switch','.sp-sync small','.sync>span','.listtop .mini','.sectiontitle .mini',
  '.wx-metrics small:first-of-type','.wx-hours>div:first-child>small','.wx-compare>div:first-child>small','[data-guide-row]>b','.wx-place strong','.wx-source','.wx-reasons p:first-child','.wx-section>small',
  '.sp-stat>small','.sp-stats>div>small','.sp-track-row .sp-info small','.sp-total','.sp-key>span','.sp-log .sp-key>span','.sp-bio .sp-form',
  '.tape>span','.duel>div:first-child>span','.kv>span:first-child','.eyebrow','.tile>small','.rsRow>span','.rsFighter span','.rsCards>span','.rsLabels>span','.weightCaption','.weightCol>small','.wc-line>span','.resultBox .route>small:first-child','.sourcegrid small','.wc-bands>span:first-child','.bellCaption>b','.ra-metric span','.rp-key span','.bio .form','.rp-line','.cf-line>span','.cf-bar>span','.cf-split>div>b',
  '.sl-amount small','.dk-stats small','.dk-decision','.ideaStats small','.ideaTag','.opNumbers>div>span','.opLabel','.opWatch strong','.ml-stats>div>span','.tb-line>span','.og-head>span','.opPct>span','.om-money small','.dk-eyebrow','.ml-scale span','.ml-money small','.dc-meta span','.rf-stats small'
 ].join(',')
 function decorate(node){
  if(!node.isConnected||near(node,'button,a,option,[contenteditable=true],.fh-tip,#fh-dictionary,svg,[aria-hidden=true]'))return
  // These sections explain their own grades, confidence and alert settings.
  if(near(node,'.irl-filters,.irla-controls,.irla-nav,#rc-root,#ar-challenge,#bl-digest,.px-item'))return
  if(node.matches('label')&&node.querySelector('label'))return
  if(one(node,':scope > .eng-info,:scope > .fh-info,:scope > .fh-label > .fh-info')||node.matches('select')&&trigger(node.nextElementSibling))return
  const def=metricHelp(node)
  if(!def?.[1])return
  const btn=named('button','fh-info')
  btn.type='button'
  btn.setAttribute('aria-label','Explain '+def[0])
  btn.setAttribute('aria-expanded','false')
  defs.set(btn,def)
  if(node.matches('select'))node.after(btn)
  else if(node.matches('label')){
   const t=Array.from(node.childNodes).find(x=>x.nodeType===3&&x.textContent.trim())
   if(!t){node.appendChild(btn);return}
   const holder=named('span','fh-label')
   node.insertBefore(holder,t);holder.append(t,btn)
  }else node.appendChild(btn)
 }
 function scan(root){
  if(!root?.isConnected||root.nodeType!==1||near(root,'.fh-info,.fh-tip,.fh-label,#fh-dictionary'))return
  if(cls(root,selectors))decorate(root)
  all(root,selectors).forEach(decorate)
 }
 const changes=new MutationObserver(list=>{
  const roots=new Set()
  for(const change of list){
   if(near(change.target,'.fh-tip,.fh-info,.fh-label,#fh-dictionary'))continue
   for(const n of change.addedNodes){
    if(n.nodeType===1&&n.matches('.fh-info,.fh-label,.fh-tip'))continue
    if(n.nodeType===1)roots.add(n)
    else if(n.nodeType===3&&n.textContent.trim()&&change.target.matches(selectors))roots.add(change.target)
   }
  }
  if(anchor&&!anchor.isConnected)closeTip()
  if(!roots.size)return
  refresh()
  for(const root of roots)if(!roots.has(root.parentElement))scan(root)
  reposition()
 })
 for(const root of [main,modal])changes.observe(root,{subtree:true,childList:true})
 refresh()
 scan(main);scan(modal)

 const guide=named('dialog','fh-dictionary')
 guide.id='fh-dictionary'
 guide.setAttribute('aria-labelledby','fh-guide-title')
 guide.innerHTML=`<div class="fh-top"><div class="fh-flex"><h2 id="fh-guide-title">How to read BetLab</h2><button type="button" class="fh-dismiss" aria-label="Close guide">×</button></div>
  <p>Hover over an ⓘ or tap it for an explanation. Tap again or press Escape to close it.</p>
  <div class="fh-search">${icon('search',19)}<input type="search" placeholder="Search odds, stats or terms" aria-label="Search the glossary"></div>
  <div class="fh-flex"><span class="fh-count" role="status"></span><label><input type="checkbox">Show ⓘ buttons</label></div>
 </div><div class="fh-list"></div>`
 document.body.appendChild(guide)
 const search=one(guide,'input[type=search]'),check=one(guide,'input[type=checkbox]'),results=one(guide,'.fh-list')
 let visible=[]
 function guideList(){
  const q=key(search.value)
  const rows=new Map()
  function include(def){
   if(!rows.has(def[0]))rows.set(def[0],def)
  }
  if(!q){
   for(const term of ['How to read BetLab','Best Bets','Confidence score',kind?'Sport basics':'UFC / MMA','Header','Reading the board',kind?'Scoreboard':'Fight card','Model vs DK','American odds','Moneyline','Spread','Total','Fair odds','Percentage points']){const d=lookup(term);if(d)include(d)}
   visible.forEach(include)
  }else{
   const ranked=[]
   for(const {definition,aliases} of [...book.entries,...visible.map(definition=>({definition,aliases:[]}))]){
    const fields=[key(definition[0]),...aliases]
    const score=fields.includes(q)?0:fields.some(f=>f.startsWith(q))?1:q.length<=2?4:fields.some(f=>f.includes(q))?2:key(definition[1]).includes(q)?3:4
    if(score<4)ranked.push({score,definition})
   }
   ranked.sort((a,b)=>a.score-b.score||a.definition[0].localeCompare(b.definition[0]))
   ranked.forEach(r=>include(r.definition))
  }
  results.replaceChildren()
  one(guide,'.fh-count').textContent=q?rows.size+' result'+(rows.size===1?'':'s'):'Essentials & this screen'
  if(!rows.size)results.append(named('p','fh-empty','No matching terms. Try “spread”, “odds” or a shorter abbreviation.'))
  for(const [title,body,ex] of rows.values()){
   const item=named('details','fh-term')
   item.append(named('summary','',title),named('p','',body))
   if(ex)item.append(named('p','fh-example',ex))
   if(rows.size===1||!results.children.length)item.open=true
   results.append(item)
  }
  guide.scrollTop=0
 }
 function openGuide(){
  closeTip()
  refresh()
  visible=all(modal.open?modal:main,'.fh-info').map(b=>defs.get(b)).filter(Boolean)
  search.value='';check.checked=enabled;guideList()
  guide.showModal()
  one(guide,'.fh-dismiss').focus({preventScroll:true})
 }
 question?.addEventListener('click',openGuide)
 check.onchange=()=>{
  enabled=check.checked
  document.documentElement.classList.toggle('fh-hidden',!enabled)
  try{accountStorage.setItem('fightlab-info',enabled?'on':'off')}catch{}
 }
 one(guide,'.fh-dismiss').onclick=()=>guide.close()
 guide.addEventListener('click',ev=>{
  if(ev.target!==guide)return
  const r=guide.getBoundingClientRect()
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)guide.close()
 })
 search.oninput=guideList
 return {glossary,openGuide}
})()

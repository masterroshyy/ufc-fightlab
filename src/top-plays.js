// Inputs come from each sport's own model. All probabilities are unconditional:
// a push returns the stake, so the win probability needed is (1-push)/decimal.
const TopPlays=(()=>{
 const supported=new Set(['ufc','nfl','nba','mlb','nhl','cfb','cbb'])
 const modes={value:'Best value',likely:'Most likely',public:'Most backed',gap:'Biggest disagreements',avoid:'Avoid'}
 const source='https://dknetwork.draftkings.com/draftkings-sportsbook-betting-splits/'
 const cache=new Map(),pending=new Set()
 let mode='value',lastView,serial=0,display=[],timer
 const fresh=(stamp,now,window)=>Date.parse(stamp)<=now&&now-Date.parse(stamp)<window
 function candidate(row,now){
  const {price,p,push,n,start,asof}=row
  if(!row.event||!Number.isInteger(price)||Math.abs(price)<100||Math.abs(price)>100000||!(n>=3)||!Number.isFinite(n)||
   !Number.isFinite(p)||!Number.isFinite(push)||p<=0||p>=1||push<0||p+push>1+1e-8||
   !fresh(asof,now,180000)||!(Date.parse(start)>now))return
  const d=dec(price),needed=(1-push)/d,low=Math.max(0,Math.min(row.low??p-.03,p-.03))
  if(!Number.isFinite(low))return
  const ev=p*d+push-1,edge=low-needed
  // Round the stressed break-even price toward a strictly profitable whole quote.
  const prob=low/(1-push),cut=prob>=.5?-100*prob/(1-prob):100*(1-prob)/prob
  const target=low<=0?null:Math.floor(cut+1e-8)+1
  return {...row,needed,low,edge,ev,target:target===-99?101:target}
 }
 function teamMatch(value,name,abbr){
  const q=norm(value),t=norm(name),s=norm(abbr)
  if(!q||!t)return false
  if(q===t)return true
  const words=String(name).split(/\s+/)
  // The DK title can use the team code in place of a city. Require the
  // entire nickname and an exact code, not just shared city or surname.
  return s.length>=2&&words.some((_,i)=>i>0&&q===s+norm(words.slice(i).join(' ')))
 }
 function backing(x,league,feed,now){
  if(!feed||!Array.isArray(feed.rows)||!fresh(feed.checked,now,1200000))return
  const ufc=league==='ufc',total=['over','under'].includes(x.key),spread=x.key?.startsWith('spread')
  if(x.key==='draw'||x.market==='3-way moneyline')return
  const m=total?'total':spread?'spread':'moneyline'
  const home=v=>teamMatch(v,x.home,x.homeAbbr),away=v=>teamMatch(v,x.away,x.awayAbbr)
  const hits=feed.rows.filter(r=>{
   if(r.market!==m||r.line!==(x.line??null)||!Number.isInteger(r.price)||Math.abs(r.price)<100||
    ![r.bets,r.handle].every(v=>Number.isFinite(v)&&v>=0&&v<=100))return false
   const t=Date.parse(r.start)
   if(!(t>now)||Math.abs(t-Date.parse(x.start))>(ufc?420:15)*60000)return false
   if(!(home(r.home)&&away(r.away)||ufc&&home(r.away)&&away(r.home)))return false
   return total?norm(r.selection)===x.key:(x.key==='a'||x.key==='spreadA'?home:away)(r.selection)
  })
  return hits.length===1?hits[0]:null
 }
 function rank(state,sort,feed,now=Date.now()){
  const valid=state.rows.map(row=>candidate(row,now)).filter(Boolean)
  const pairs=new Map()
  for(const r of valid){
   r.backing=backing(r,state.leagueId,feed,now)
   const k=JSON.stringify([r.event,r.market,r.asof])
   const group=pairs.get(k)||[]
   group.push(r);pairs.set(k,group)
  }
  for(const group of pairs.values()){
   const expected=group[0].market==='3-way moneyline'?3:2
   const total=group.reduce((v,r)=>v+1/dec(r.price),0)
   if(group.length!==expected||new Set(group.map(r=>r.key)).size!==expected||total<.99999||total>1.2)continue
   for(const r of group){
    r.marketChance=(1-r.push)/dec(r.price)/total
    r.gap=r.p-r.marketChance
   }
  }
  const available=valid.filter(x=>!x.inSlip&&!x.logged)
  const cmp=(x,y)=>y.edge-x.edge||y.n-x.n||y.p-x.p||x.event.localeCompare(y.event)
  const ranked=sort==='public'?available.filter(x=>x.backing?.bets>50).sort((x,y)=>y.backing.bets-x.backing.bets||y.backing.handle-x.backing.handle||cmp(x,y)):
   sort==='likely'?available.slice().sort((x,y)=>y.p-x.p||cmp(x,y)):
   sort==='gap'?available.filter(x=>Number.isFinite(x.gap)).sort((x,y)=>Math.abs(y.gap)-Math.abs(x.gap)||cmp(x,y)):
   sort==='avoid'?available.filter(x=>x.ev<0).sort((x,y)=>x.ev-y.ev||cmp(x,y)):
   available.filter(x=>x.edge>1e-8).sort(cmp)
  const seen=new Set(),rows=[]
  for(const item of ranked){
   if(seen.has(item.event))continue
   rows.push(item);seen.add(item.event)
   if(rows.length===3)break
  }
  return {rows,valid,available,blocked:new Set(valid.filter(x=>x.inSlip||x.logged).map(x=>x.event)).size}
 }
 function getSplits(id){
  if(!supported.has(id)||pending.has(id)||Date.now()-cache.get(id)?.at<120000)return
  pending.add(id)
  api('splits/'+id).then(value=>cache.set(id,{value,at:Date.now()})).catch(()=>cache.set(id,{value:null,at:Date.now()})).finally(()=>{
   pending.delete(id)
   if(lastView?.leagueId===id&&el('fl-plays'))redraw()
  })
 }
 function redraw(){
  const target=el('fl-plays')
  if(target&&lastView)target.innerHTML=inner(lastView)
 }
 function toggle(value){if(Object.hasOwn(modes,value)){mode=value;redraw()}}
 function act(id,index,kind){
  if(id!==serial||!el('fl-plays'))return notify('Review the updated plays first.')
  if(kind==='refresh'||kind==='browse')return lastView[kind]()
  const row=display[index]
  if(!row)return
  if(kind==='details')return row.details()
  if(!candidate(row,Date.now())){redraw();return notify('That line expired. Refresh prices.')}
  if(!AccountJournal.ready(lastView.leagueId==='ufc'?0:1))return notify('Reconnect the journal before adding a play.')
  if(kind==='alert'&&typeof Pulse!=='undefined')return Pulse.alert(row,lastView.leagueId)
  if(mode==='avoid'||row.edge<=1e-8)return notify('This selection does not clear the price test.')
  if(typeof BankDesk!=='undefined'){
   if(BankDesk.paused())return notify('Review your limits and cooldown in the journal.')
   return BankDesk.withPick(modes[mode],row,row.add)
  }
  row.add()
 }
 const action=(title,index,kind,cls='',ic='')=>btn(title,"TopPlays.act("+serial+","+index+",'"+kind+"')",cls,ic)
 const metric=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>'
 function card(x,i,feed){
  const b=x.backing,publicView=mode==='public',pass=x.edge>1e-8
  const gap=x.p-x.needed
  const tip=mode==='avoid'?'Negative model return':pass?'Clears price test':'Below price test'
  const support=b?'<div class="tp-split"><div><b>'+pct(b.bets/100,0)+'</b> of bets <span>·</span> <b>'+pct(b.handle/100,0)+'</b> of money</div><small>DK Network · '+when(feed.checked,'time')+' ET'+(b.price!==x.price?' · at '+am(b.price):'')+'</small></div>':''
  return `<article class="tp-card">
   <div class="tp-meta"><span>${esc(x.market)}</span><time>${when(x.start,'stamp')} ET</time></div>
   <div class="tp-pick"><h3>${esc(x.label)}</h3><b>${am(x.price)}</b></div>
   <p class="tp-match">${esc(x.match)}</p>
   ${publicView?support:''}
   <dl>${metric('Model win',pct(x.p))}${metric('Break-even',pct(x.needed))}${metric('Edge',pp(gap))}</dl>
   <div class="tp-bar" aria-hidden="true"><i style="width:${x.p*100}%"></i><em style="left:${x.needed*100}%"></em></div>
   <p class="tp-evidence">${esc(x.reason)}</p>
   ${Number.isFinite(x.gap)?'<small>Market without margin '+pct(x.marketChance)+' · Model gap '+pp(x.gap)+'</small>':''}
   ${typeof BankDesk!=='undefined'?BankDesk.change(x):''}
   ${!publicView?support:''}
   <div class="tp-foot"><span class="tp-rule ${pass?'':'tp-pass'}">${tip}</span><span>Model EV ${pos(x.ev)}${pct(x.ev)}</span></div>
   <small>${x.push>0?'Push '+pct(x.push)+' · ':''}${x.target&&x.target<=100000?'Needs '+am(x.target)+' or better · ':''}Line checked ${when(x.asof,'time')} ET</small>
   <div class="tp-actions">${action('Matchup',i,'details','subtle')}${pass?action('Add to slip',i,'add','primary','plus'):action('View odds',i,'browse','subtle')}${typeof Pulse!=='undefined'?action('Price alert',i,'alert','text'):''}</div>
  </article>`
 }
 function inner(s){
  serial++
  const now=Date.now(),id=s.leagueId,feed=cache.get(id)?.value,publicView=mode==='public'
  const {rows,valid,available,blocked}=rank(s,mode,feed,now)
  display=rows
  if(typeof BankDesk!=='undefined'){
   BankDesk.observe(id,valid)
   if(BankDesk.paused())return BankDesk.pauseBanner()
   if(mode==='value'&&rows.length)BankDesk.capture(id,rows)
  }
  const loaded=available.some(x=>x.backing)
  const src=feed?.source?.startsWith(source)?feed.source:source
  const url=link(src,'DraftKings betting splits')
  const expires=valid.flatMap(x=>[Date.parse(x.asof)+180000,Date.parse(x.start)])
  if(fresh(feed?.checked,now,1200000))expires.push(Date.parse(feed.checked)+1200000)
  clearTimeout(timer)
  if(expires.length)timer=setTimeout(redraw,Math.max(10,Math.min(...expires)-now+5))
  const count=valid.length?new Set(valid.map(x=>x.event)).size:0
  const message=s.emptyReason||(!s.upcoming?'No upcoming events are listed on this board.':!s.priced?'No DraftKings lines are listed for these events.':
   !valid.length?'No eligible current lines. Refresh to check for complete pregame markets under three minutes old.':
   !available.length?'The eligible matchups are already in your slip or on open tickets.':
   publicView?(!supported.has(id)?'This competition has no supported public betting splits.':
    pending.has(id)?'Checking public betting splits…':!loaded?'No recent splits match the listed teams, start times and markets.':'No matched selection has a majority of bets.'):
   mode==='avoid'?'No negative model returns among eligible offers.':mode==='gap'?'Complete markets are needed to compare both estimates.':
   'No price clears the model’s margin for error. Check the lines again before the event.')
  const explain=publicView?'Ranked by share of DraftKings bets. Money share breaks ties. Popularity alone doesn’t imply value.':
   mode==='likely'?'Highest estimated win chances. A short price may still have a negative expected return.':
   mode==='gap'?'Largest absolute gaps between the model and DraftKings after removing the sportsbook margin. Gaps can signal missing information.':
   mode==='avoid'?'Lowest estimated return per dollar. These prices fall below break-even under the model, even before the error margin.':
   'Up to three singles, ranked by their edge after a margin for error. One per matchup.'
  const help=id==='ufc'?'The UFC estimate blends the round model with the market, using at least three measured UFC fights per fighter. We subtract at least five percentage points from the win estimate.':
   'Each side needs at least five results. We run 10,000 trials per matchup and subtract three percentage points from the estimated win chance.'
  return `<div class="tp-header"><div><div class="tp-kicker">DraftKings · ${esc(s.league)}</div><h2>${mode==='value'?'Top plays':modes[mode]}</h2></div>
   <div class="tp-tabs" role="group" aria-label="Rank plays">${Object.entries(modes).map(([k,label])=>`<button aria-pressed="${mode===k}" onclick="TopPlays.toggle('${k}')">${label}</button>`).join('')}</div></div>
   <p class="tp-intro">${explain}</p>
   ${typeof BankDesk!=='undefined'?BankDesk.quick(id==='ufc'?0:1):''}
   <div class="tp-counts"><span><b>${s.upcoming}</b> upcoming</span><span><b>${s.priced}</b> with odds</span><span><b>${count}</b> evaluated</span>${blocked?'<span>'+blocked+' already covered</span>':''}
   ${Date.parse(s.checked)?'<small>Board · '+when(s.checked,'stamp')+' ET</small>':''}</div>
   ${rows.length?'<div class="tp-list">'+rows.map((x,i)=>card(x,i,feed)).join('')+'</div>':
   '<div class="tp-empty"><div>'+icon('filter',23)+'</div><div><h3>'+(publicView?'No matched plays':'No qualifying plays')+'</h3><p>'+esc(message)+'</p></div></div>'}
   <div class="tp-tools">${action('Refresh prices',0,'refresh','subtle','sync')}${action('Browse odds',0,'browse','text')}${publicView||loaded?url:''}</div>
   <details class="tp-notes"><summary>How these plays are selected</summary>
   <p>${help} This is a sensitivity check, not a confidence interval. A play qualifies only if the reduced probability still beats the price. The displayed edge uses the original estimate. The white marker shows break-even.</p>
   <p>Break-even equals the chance of a non-push divided by decimal odds. Model EV is the estimated net return per dollar staked, including refunds on pushes. Estimates can be wrong. Verify the line before betting.</p>
   <p>Most backed covers matched markets with over half the tickets in the ${url} table. Percentages refer to bets and dollars across jurisdictions. We exclude unmatched data and show only observations from the past 20 minutes. Splits can reflect a different price. A missing split is unknown.</p>
   <p>Open tickets and games on this profile’s slip are excluded. Adding a play builds a slip only. It never places a wager or creates a journal entry.</p></details>`
 }
 function view(state){
  if(lastView?.leagueId!==state.leagueId)mode='value'
  lastView=state
  if(state.rows.length)getSplits(state.leagueId)
  return '<section id="fl-plays" class="tp" aria-label="DraftKings shortlist">'+inner(state)+'</section>'
 }
 return {view,toggle,act,rank,candidate,backing}
})()


let testSource='All sources',testYear='All years',threshold=5
function auditView(){
 const s=weights.stats,t=s.total
 return pageTitle('Model report','Historical replay · Jan 1, 2024 through '+when(s.through),btn('Data sources','sources()','subtle','data'))+
 `<div class="irla-report"><p>Review pre-event forecasts against actual results.</p>${IRL.archiveLink('ufc')}${typeof Intelligence!=='undefined'?btn('Compare models',"Arena.open('models')",'subtle','audit'):''}</div>${replayView()}
 <details class="priorReport"><summary>Original UFC baseline and historical price test</summary>
 ${sub('This earlier model remains the reference for odds and historical price comparisons. The separate round simulator above uses a narrower test sample.')}
 <div class="tiles">${tile('Eligible test bouts',num(t.n))+tile('Winner accuracy',pct(t.acc))+tile('Brier score',N(t.brier,3))+tile('Avg. favorite forecast',pct(t.conf))}</div>
 <div class="cols">${panel('Performance by sample',grid(['Sample','Bouts','Correct','Brier'],[...s.byYear,s.low,s.high].map((r,i)=>[[2024,2025,2026,'Under 3 fights','Both 3+'][i],r.n,pct(r.acc),N(r.brier,3)]))+note('A Brier score is the mean squared probability error. Lower is better. A constant 50% forecast scores 0.250. Fight counts refer to prior measured UFC appearances.'))}
 ${panel('Calibration',grid(['Model band','Bouts','Forecast','Actual wins'],s.bins.map((r,i)=>[i===5?'75%+':(50+5*i)+'–'+(55+5*i)+'%',r.n,pct(r.conf),pct(r.acc)]))+note('For each group of model favorites, compare the average forecast with their observed win rate. Bands include the lower boundary.'))}</div>
 ${panel('Historical price test',`<div class="filters"><select aria-label="Odds source" onchange="testSource=this.value;updateTest()">${opts(['All sources','BestFightOdds','DraftKings'],testSource)}</select><select aria-label="Test year" onchange="testYear=this.value;updateTest()">${opts(['All years','2024','2025','2026'],testYear)}</select>
 <label class="row">Minimum edge <input id="edge" type="range" min="0" max="25" step="1" value="${threshold}" oninput="threshold=+this.value;updateTest()"><output id="edgeval">${threshold} pp</output></label></div><div id="test">${backtest()}</div>`+
 note('Illustration using $1 per qualifying fight at the recorded opening price, one side only. Edge means model chance less break-even. Unknown timestamps, line availability, limits and changing information prevent treating this as an executable result. Exploring cutoffs on the same sample can overfit.'))}
 ${panel('What the model knows',`<div class="readgrid"><div><h4>Winner</h4><p>Regularized logistic regression fit on ${num(s.trained)} decisive fights from 2001–2023. The 24 inputs include Elo, prior opponent ratings, recent and career production, age, reach, layoff, control and style history. Rates shrink toward neutral when samples are small. A fighter needs one prior measured bout for a forecast.</p></div>
 <div><h4>Chronological test</h4><p>Weights stay fixed after training. Stats update after each fight date, keeping same-day results out of that date’s features. The replay uses the current corrected archive and static bios, not time-stamped historical snapshots. Missing paired age or reach differences are neutral. UFC Elo starts at 1,500 and uses K = 36.</p></div>
 <div><h4>Method and rounds</h4><p>A second regression estimates KO, submission and decision conditional on a winner. Given the actual winner, it selected the method correctly ${pct(t.methodAcc)} of the time on eligible test bouts. This baseline has no round timing component. The separate simulator above models round timing directly.</p></div>
 <div><h4>Coverage limits</h4><p>Draws and no contests are excluded from winner testing. The tested model uses UFC data. Present-day rankings would leak future results into the backtest. Limited-sample scenarios can use separate professional records and have no validated accuracy. The model excludes betting odds, medical information and unrecorded bouts. Model disagreement can signal error on either side.</p></div></div>`+styleKey())}</details>`
}
function updateTest(){el('edgeval').textContent=threshold+' pp';el('test').innerHTML=backtest()}
function backtest(){
 const by=new Map(historyDB.fights.map(f=>[f.id,f]));let total=0,correct=0,marketCorrect=0,nFav=0,bm=0,bs=0,pl=0,peak=0,dd=0,picks=[],returns=[],curve=[0]
 for(let [id,p,x,y,dk] of weights.cases){
  const f=by.get(id);if(!f)continue
  const date=historyDB.events[f.e].date
  if((testSource!=='All sources'&&testSource!==(dk?'DraftKings':'BestFightOdds'))||(testYear!=='All years'&&!date.startsWith(testYear)))continue
  let win=f.w===1,q=noVig([x,y],0);total++;correct+=Number(win===(p>=.5));if(q!==.5){nFav++;marketCorrect+=Number(win===(q>.5))}bm+=(q-win)**2;bs+=(p-win)**2
  const va=p-1/dec(x),vb=1-p-1/dec(y),e=Math.max(va,vb);if(e<threshold/100)continue
  let first=va>=vb,hit=first===win,net=hit?dec(first?x:y)-1:-1;pl+=net;curve.push(pl);peak=Math.max(pl,peak);dd=Math.max(dd,peak-pl);returns.push(net);picks.push([date,esc(roster[first?f.a:f.b].name),am(first?x:y),pct(first?p:1-p),pp(e),dollars(net),btn('Inspect',`boutDetail('${id}')`,'text')])
 }
 if(!total)return note('No matched opening prices for those filters. The DraftKings sample begins in October 2026.')
 let n=picks.length,mean=pl/n,spread=1.96*Math.sqrt(Model.sum(returns.map(x=>(x-mean)**2))/(n-1)/n)
 return `<div class="tiles">${tile('Matched fights',num(total))+tile('Qualifying bets',num(n))+tile('Net at $1 each',dollars(pl),color(pl))+tile('Historical ROI',pct(mean),color(mean))}</div>
 <div class="cols"><div>${kv('Model accuracy',pct(correct/total))+kv('Market favorites, ex. ties',pct(marketCorrect/nFav))+kv('Model / market Brier',N(bs/total,3)+' / '+N(bm/total,3))}</div><div>${kv('Peak-to-trough loss',dollars(dd))+kv('Approx. 95% ROI interval',n>=30?pct(mean-spread)+' to '+pct(mean+spread):'Too few bets')+kv('Test wins',returns.filter(r=>r>0).length+' / '+n)}</div></div>
 ${chart([curve],['Cumulative net by qualifying bet'],['Start',...picks.map(x=>x[0])],x=>dollars(x))}
 ${note('Accuracy and Brier use all matched fights. The ROI interval is a normal approximation assuming independent bets. Shared fighters and events can make the true uncertainty larger.')}${n?`<details><summary>Inspect qualifying fights (${n})</summary>${grid(['Date','Selection','Open','Model','Edge','Net','Result'],picks.reverse())}</details>`:''}`
}
function sources(){
 const rows=all(),ranked=matrix.filter(z=>z.rank)
 popup('Data and updates',`<h4>Card and line coverage</h4>${kv('ESPN schedule',board.cards.length+' events · '+rows.length+' bouts')+kv('DraftKings via ESPN',rows.filter(f=>f.odds).length+' priced bouts')+kv('Retrieved',when(board.updated,'stamp')+' ET')}
 ${sub('Checks on open when the snapshot is older than 15 minutes, then every 15 minutes while visible. Closed markets and incomplete quotes have no active price. Updates depend on public feeds.')}
 ${board.failed?note('Some detail requests did not return. Verified two-sided prices remain available. Previously captured openers are retained for unchanged opponents.') :''}
 <div class="actions">${btn('Refresh odds','modal.close();refresh(true)','primary','sync')}${btn('Update records','updateRecords()','subtle','data')}</div><div id="recordstatus"></div>
 <h4>Historical coverage</h4>${kv('UFCStats',num(historyDB.fights.length)+' bouts · '+num(historyDB.events.length)+' events')+kv('Most recent event',when(historyDB.events.at(-1).date))+kv('FightMatrix',ranked.length+' ranked · '+when(ranked[0]?.date))}
 ${sub('Results and round totals come from the '+link('https://github.com/Greco1899/scrape_ufc_stats','Greco1899 UFCStats mirror')+'. The archive includes early events and select Road to UFC bouts. Some early control fields and round records are missing. The updater adds new events when the mirror publishes complete data. Rankings and pro timelines come from '+link('https://www.fightmatrix.com/mma-ranks/','FightMatrix')+'. Pro history is available for linked profiles where the source responds.')}
 <h4>Weigh-ins and round forecasts</h4>
 ${sub(num(Object.keys(scaleLedger).length)+' historical UFC bouts matched to official '+link('https://www.ufc.com/news/understanding-ufc-weight-classes-and-weigh-ins','UFC weigh-in')+' reports through '+when(replayData.through)+'. Each fighter’s recent records in the simulation link to the original reports. New bookings use the scheduled division. Prior weigh-in data is a dated snapshot.')}
 <h4>Roster and professional histories</h4>
 ${sub('The scheduled checks run at 8 AM and 6 PM Eastern. '+link('https://www.roster.watch/','Roster Watch')+' supplies listing changes. See Roster for all sources, unconfirmed removals and signings. '+link('https://www.sherdog.com/','Sherdog')+' provides a second timeline for many prospects and scheduled fighters. Linked Tapology pages can be reviewed separately. Automatic Tapology access was unavailable.')}
 ${sub('Pro timelines refresh on demand and may use a stored copy for five days. The method counts used in scenarios start with the Dec 23, 2026 snapshot. Opening a newer timeline updates those methods in this session. Select the preferred provider in the simulation.')}
 <h4>Price sources</h4>${sub(link('https://www.espn.com/mma/schedule/_/league/ufc','ESPN schedule')+' · '+link('https://www.espn.com/mma/odds','ESPN odds')+' · '+link('https://sportsbook.draftkings.com/leagues/mma/ufc','DraftKings')+'. The tracker requires the DraftKings provider label and matching competitors. ESPN supplies athlete images and event times.')}
 ${sub('Backtest uses BestFightOdds openers through Oct 10, 2026 via '+link('https://doi.org/10.5281/zenodo.23458636','Bair, UFC Data v0.1.1')+' ('+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'), matched and reordered by fighter identity, then DraftKings openers via ESPN through Dec 12, 2026.')}
 ${btn('Review the model',"go('audit')",'subtle','audit')}<p class="muted">Independent tool. No affiliation with UFC, ESPN or DraftKings. Fonts under OFL · <a href="/barlowcondensed.txt">Barlow</a> · <a href="/inter.txt">Inter</a></p>`)
}


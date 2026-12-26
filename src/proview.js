
const infoGrid=data=>`<div class="sourcegrid">${data.map(([k,v])=>`<div><small>${k}</small><b>${esc(v??'—')}</b></div>`).join('')}</div>`
function membership(z){
 const r=z.current,d=sdIndex[z.id]
 return (r?`<div class="box"><div class="row btw"><b>${esc(r.status)} · ${esc(r.div)}</b><span class="tag">${esc(ufcRank(z)?.full||'UFC ranking unavailable')}</span></div>
 ${r.ranks?.length>1?kv('Multi-division rankings',r.ranks.map(t=>esc(t.div)+' '+(t.rank||'Champ')).join(' · ')):''}
 ${r.p4p?kv('UFC pound for pound','#'+r.p4p):''}
 ${ufcRank(z)?kv(link(directory.rankingSource,'Official UFC rankings'),(directory.sources?.media?.live===false?'Saved ':'Checked ')+when(directory.sources?.media?.checked||directory.updated,'stamp')+' ET'):''}
 ${r.signed?kv('Signing reported',esc(r.signed)):''}${r.until?kv('Suspension listed to',esc(r.until)):''}
 ${r.latest?kv('Last observed change',link(r.latest.url,r.latest.kind+' · '+when(r.latest.date))):''}
 <div class="resources">${[link(r.ufc,r.ufc?'UFC':''),link(r.profile,r.profile?'Listing':''),link(r.watchPage,r.watchPage?'Roster Watch':''),link(r.report,r.report?'Conflicting report':'')].join('')}</div></div>`:note('Historical profile. No active roster match.'))+
 `<div class="row btw"><h4>Professional record by source</h4>${btn('Fight history',"profile("+z.i+",'Pro history')",'text')}</div>
 ${infoGrid([['FightMatrix',z.fm?.record],['Sherdog',d?.record],['Roster',r?.record||null],['ESPN',z.espnRecord]])}
 ${note('Totals can differ by source. Never add these records together. Amateur results stay separate.')}`
}
function proMain(z){
 let uid=z.id
 return `<div class="filters">${z.fm?btn('FightMatrix',`loadLog(${z.i},'fm')`,'subtle'):''}
 ${extras.sdLinks[uid]?btn('Sherdog',`loadLog(${z.i},'sd')`,'subtle')+btn('Amateur',`loadLog(${z.i},'am')`,'subtle'):''}
 ${uid?btn('Import table',`loadLog(${z.i},'manual')`,'subtle'):''}
 </div><div class="resources">${z.fm?link(z.fm.url,'FightMatrix'):''}${extras.sdLinks[uid]?link(extras.sdLinks[uid],'Sherdog'):''}${extras.tap[uid]?link(extras.tap[uid],'Tapology'):''}</div><div id="pro${z.i}"></div>`
}
function careerRows(rows,z,title,amateur=false){
 const first=z.bouts[0]?.date,prior=rows.filter(v=>v.date&&(!first||v.date<first)),ko=rows.filter(v=>v.result==='W'&&Model.classify(v.method)===0).length,su=rows.filter(v=>v.result==='W'&&Model.classify(v.method)===1).length
 if(!rows.length)return note('No recorded results available from this source.')
 const table=grid(['Date','Opponent','Result','Method','Round','Time','Prior rank','Event'],rows.map(r=>[when(r.date),esc(r.opp),esc(r.result),esc(r.method||'—'),r.round>0?esc(r.round):'—',esc(r.time||'—'),esc(r.rank||'—'),esc(r.event||'—')]))
 const lineRecord=['W','L','D'].map(k=>rows.filter(x=>x.result===k).length).join('-'),stated=title.startsWith('FightMatrix')?z.fm?.record:title.startsWith('Sherdog')&&!amateur?sdIndex[z.id]?.record:null
 let index=-1
 return `<h4>${title}</h4>${stated&&stated!==lineRecord?note('The timeline totals '+lineRecord+' while the provider lists '+esc(stated)+'. Results are displayed as published.'):''}${infoGrid([['Listed results',rows.length],['Before UFC',prior.length],['KO / TKO wins',ko],['Sub wins',su]])}
 <div class="filters"><select aria-label="Timeline filter" onchange="for(let tr of el('timeline').querySelectorAll('tbody tr'))tr.hidden=this.value!=='All'&&!tr.classList.contains(this.value)">${opts([['All','All fights'],['prior','Before UFC'],['W','Wins'],['L','Losses'],['finish','Stoppages']])}</select></div>
 <div id="timeline">${table.replace(/<tr>/g,()=>{let r=rows[index++];if(!r)return '<tr>';let k=Model.classify(r.method);return `<tr class="${esc(r.result)} ${prior.includes(r)?'prior':''} ${k===0||k===1?'finish':''}">`})}</div>
 ${note(amateur?'Amateur results are excluded from all projections.':'Before UFC means before the earliest UFC bout in this dataset. A timeline can include exhibitions or no contests and may be shorter than a provider’s career summary.')}`
}
let pendingManual=[]
async function loadLog(i,key){
 let z=roster[i],e=el('pro'+i)
 if(!e)return
 e.dataset.key=key
 if(key==='manual'){
  e.innerHTML=note('Paste a professional fight table you have permission to use, including from Tapology. Use one fight per line in this order. Date | Result | Opponent | Method | Round | Event. Review before saving on this browser. Only the method mix in thin-sample simulations is replaced.')+
   `<textarea rows="5" aria-label="Your pro history rows" id="proinput" placeholder="YYYY-MM-DD | W | Opponent | Decision | 3 | Event"></textarea><div class="actions">${btn('Review rows','reviewRows('+i+')','subtle')+ (importedRows[z.id]?.length?btn('Use source data','saveRows('+i+',true)','subtle'):'')}</div><div id="reviewRows">${importedRows[z.id]?.length?careerRows(importedRows[z.id],z,'Saved personal data'):''}</div>`
  return
 }
 e.innerHTML=note('Checking career results…')
 try{
  let d=await api(key==='fm'?'pro/'+z.fm.url.split('/').at(-2):'sherdog/'+z.id)
  if(e.dataset.key!==key)return
  const rows=(key==='fm'?d.rows:key==='am'?d.amateur:d.history)||[]
  if(key==='sd'&&d.record)sdIndex[z.id]=d
  if(key==='fm'&&rows.length)externalLogs[z.id||z.fm?.url]=rows
  e.innerHTML=(d.stale?note('Refresh unavailable. Displaying stored results where available.'):'')+careerRows(rows,z,key==='fm'?'FightMatrix · pro fights':key==='am'?'Sherdog · amateur fights':'Sherdog · pro fights',key==='am')
 }catch{e.innerHTML=note('Record feed unavailable. Try the other source or use the profile links above.')}
}
function reviewRows(i){
 pendingManual=parseTapology(el('proinput').value)
 el('reviewRows').innerHTML=pendingManual.length?careerRows(pendingManual,roster[i],'Review imported rows')+btn('Save '+pendingManual.length+' rows','saveRows('+i+',false)','primary'):note('No valid rows found. Check dates, column order and W/L/D/NC result codes.')
}
function saveRows(i,clear){
 const z=roster[i],next={...importedRows}
 if(clear)delete next[z.id];else next[z.id]=pendingManual
 try{accountStorage.setItem('fight-imports',JSON.stringify(next));importedRows=next;loadLog(i,'manual');if(active==='sim')simulate()}catch{el('reviewRows').innerHTML=note('Unable to save in this browser.')}
}

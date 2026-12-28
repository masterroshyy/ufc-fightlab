// Public ESPN UFC calendar and ESPN-hosted DraftKings moneylines. All times UTC.
// No credentials. The caller should cache the last success and rate-limit refresh.
const DAY=86400000;
const iso=t=>new Date(t).toISOString();
const ymd=t=>iso(t).slice(0,10).replace(/-/g,'');
const clean=s=>String(s??'').trim().slice(0,120);
const digits=s=>/^\d{1,12}$/.test(s||'');
const normal=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const dk=p=>normal(p?.name)==='draftkings';
function price(p){
 const s=clean(p).replace('−','-');
 if(!/^[+-]?\d{3,6}$/.test(s))return null;
 return Math.abs(+s)>=100&&Math.abs(+s)<=100000?+s:null;
}
function pair(a,b){
 const x=price(a), y=price(b);
 return x!==null&&y!==null?[x,y]:null;
}
// Only the provider's own per-athlete deep links. Never infer an event
// or selection ID, and never forward gateway affiliate parameters.
function directLink(href){
 try{
  const u=new URL(href)
  if(u.origin!=='https://sportsbook.draftkings.com')return null
  const path=u.searchParams.get('preurl')||href
  return /^https:\/\/sportsbook\.draftkings\.com\/event\/\d+\?outcomes=0ML\d+_\d+$/.test(path)?path:null
 }catch{return null}
}
const live=s=>!!s&&!s.suspended&&!s.isSuspended&&s.available!==false&&s.active!==false&&!s.closed
function upcoming(e,now,remaining=false){
 const started=Date.parse(e.date)<=now
 if(remaining?(!started||e.status?.type?.state!=='in'||now-Date.parse(e.date)>=12*3600000):started)return null
 if(!remaining&&e.status?.type?.state&&e.status.type.state!=='pre'||/CANCEL|POSTPON|SUSPEND|DELAY/i.test(e.status?.type?.name)||!digits(e.id)||!Array.isArray(e.competitions)||!Number.isFinite(Date.parse(e.date)))return null;
 const venue=e.competitions[0]?.venue||{}, loc=venue.address||{}, name=clean(e.name);
 const first=normal(name.split(':').pop().split(/\s+vs\.?\s+/i)[0]);
 const card={id:String(e.id),name,date:iso(e.date),location:[loc.city,loc.state||loc.country].filter(Boolean).map(clean).join(', '),venue:clean(venue.fullName),
 url:'https://www.espn.com/mma/fightcenter/_/id/'+e.id+'/league/ufc',fights:[]};
 for(const c of [...e.competitions].reverse()){
  if(!live(c)||c.cancelled||!digits(c.id)||c.competitors?.length!==2||c.status?.type?.state!=='pre'||/CANCEL|POSTPON|SUSPEND|DELAY/i.test(c.status?.type?.name))continue;
  const sides=[...c.competitors].sort((a,b)=>a.order-b.order);
  const fighter=s=>clean(s.athlete?.displayName||s.athlete?.fullName);
  if(sides.some(s=>!digits(s.id)||!fighter(s)||/\b(TBA|TBD|Opponent TBA)\b/i.test(fighter(s)))||sides[0].id===sides[1].id)continue;
  if(!card.fights.length&&first&&normal(fighter(sides[1])).endsWith(first)&&!normal(fighter(sides[0])).endsWith(first))sides.reverse();
  const [a,b]=sides,record=x=>clean(x.records?.find(r=>r.name==='overall')?.summary);
  // Repeated card or broadcast segment dates do not identify bout starts.
  const t=Date.parse(c.startDate||c.date)
  const uniqueClock=c.timeValid!==false&&t>Date.parse(e.date)&&t<=Date.parse(e.date)+12*3600000&&
   e.competitions.filter(q=>Date.parse(q.startDate||q.date)===t).length===1
  if(remaining&&(!uniqueClock||t<=now||!live(c)))continue
  card.fights.push({...(uniqueClock?{boutStart:iso(t)}:{}),id:String(c.id),a:fighter(a),b:fighter(b),aid:String(a.id),bid:String(b.id),ar:record(a),br:record(b),ac:clean(a.athlete?.flag?.alt),bc:clean(b.athlete?.flag?.alt),
   division:clean(c.type?.abbreviation),rounds:Number(c.format?.regulation?.periods)||null,seg:'',astats:{},bstats:{},odds:null,open:null,book:null,asof:null,source:null});
 }
 return card.fights.length?card:null;
}
function rejectPrices(f,conflict=false){
 if(conflict)f.dkMoneylineConflict=true
 Object.assign(f,{odds:null,props:null,total:null,asof:null,book:null,dkLinks:null,source:null})
}
function fightcenter(html,card,updated,start){
 const marker="window['__espnfitt__']=";
 const i=html.indexOf(marker), end=html.indexOf('</script>',i);
 if(i<0||end<0)throw Error('No FightCenter payload');
 const pkg=JSON.parse(html.slice(i+marker.length,end).trim().replace(/;$/,'')).page?.content?.gamepackage;
 if(!Array.isArray(pkg?.cardSegs))throw Error('No fight sections');
 const ev=pkg.hdr?.evt
 if(String(ev?.id)!==card.id||ev.status!=='pre'||!(Math.abs(Date.parse(ev.dt)-Date.parse(card.date))<3600000))throw Error('Changed event')
 const found=new Set();
 for(const section of pkg.cardSegs)for(const m of section.mtchs||[]){
   const f=card.fights.find(f=>f.id===String(m.id));
   if(!f||m.status?.state!=='pre'||/CANCEL|POSTPON|SUSPEND|DELAY/i.test(m.status?.det)||!(Math.abs(Date.parse(m.dt)-Date.parse(card.date))<=DAY))continue;
   const sides=[m.awy,m.hme], a=sides.find(x=>String(x?.id)===f.aid),b=sides.find(x=>String(x?.id)===f.bid);
   if(!a||!b||normal(a.dspNm)!==normal(f.a)||normal(b.dspNm)!==normal(f.b))continue;
   found.add(f.id);
   for(const [k,s] of [['astats',a],['bstats',b]])for(const field of ['age','ht','rch','stnce','wt','sigstrkacc','sigstrklpm','subavg','tdacc','tdavg']){
    if(s.stats?.[field]!==undefined) f[k][field]=field==='age'?(Number(s.stats.age)||null):clean(s.stats[field]);
   }
   f.seg=clean(section.hdr);
   if(!dk(a.bets?.provider)||!dk(b.bets?.provider)||f.dkMoneylineConflict)continue;
   const current=start-Date.parse(updated)<180000
   const ambiguous=s=>{
    const moneylines=s.bets.odds?.filter(o=>o.type==='moneyline')
    return moneylines?.length>1||moneylines?.[0]?.values?.length>1
   }
   if(current&&(ambiguous(a)||ambiguous(b))){rejectPrices(f,true);continue}
   function selection(s,type='moneyline'){
    const rows=s.bets.odds?.filter(o=>o.type===type),o=rows?.[0],v=o?.values?.[0]
    return rows?.length===1&&o?.values?.length===1&&live(s.bets)&&live(o)&&live(v)?v:null
   }
   function money(s,type){return selection(s,type)?.odds??null}
   const props=['knockout','submission','points'].map(type=>[price(money(a,type)),price(money(b,type))])
   if(props.some(row=>row.some(x=>x!=null)))Object.assign(f,{props,propsAsOf:updated,propsSource:card.url});
   const odds=pair(money(a),money(b));
   // FightCenter may repeat a bout across sections. Never let the last
   // row silently replace a different current price for the same fighter.
   if(current&&odds&&f.odds&&odds.some((v,i)=>v!==f.odds[i])){rejectPrices(f,true);continue}
   if(odds)Object.assign(f,{odds,book:'DraftKings',asof:updated,source:card.url,dkLinks:[a,b].map(x=>directLink(selection(x)?.link?.href))});
 }
 return found;
}
function core(json,f,url,updated,start){
 // A delayed secondary feed can still supply an opening line. It cannot
 // replace or revoke a newer, current FightCenter observation.
 const currentCenter=f.odds&&start-Date.parse(f.asof)<180000
 const delayed=start-Date.parse(updated)>=180000
 const reject=conflict=>{if(!delayed)rejectPrices(f,conflict)}
 const items=(json.items||[]).filter(o=>dk(o.provider))
 if(items.length>1){reject(true);return}
 for(const o of items){
  if(!live(o)||o.current&&!live(o.current)){reject();return}
  if(o.$ref&&!o.$ref.replace(/^http:/,'https:').startsWith(url+'/')){reject();return}
  const sides=[o.homeAthleteOdds,o.awayAthleteOdds];
  const athleteID=s=>String(s?.athlete?.id||(/\/athletes\/(\d+)(?:[/?#]|$)/.exec(s?.athlete?.$ref||'')||[])[1]||'');
  const a=sides.find(x=>athleteID(x)===f.aid),b=sides.find(x=>athleteID(x)===f.bid);
  if(!a||!b){reject();return}
  if([a,b].some(s=>!live(s)||s.current&&!live(s.current)||s.current?.moneyLine&&!live(s.current.moneyLine))){
   reject();return
  }
  const odds=pair(...[a,b].map(q=>q.current?q.current.moneyLine?.american:q.moneyLine));
  const open=pair(a.open?.moneyLine?.american,b.open?.moneyLine?.american);
  if(open)f.open=open;
  if((delayed&&currentCenter)||f.dkMoneylineConflict)return
  if(!odds){reject();return}
  if(currentCenter&&odds.some((value,i)=>value!==f.odds[i])){
   reject(true)
   return
  }
  // Current, two-sided prices only. Open and close values are never live quotes.
  const row=o.current,round=Number(row?.total?.american),prices=pair(row?.over?.american,row?.under?.american)
  if(prices&&[row.total,row.over,row.under].every(live)&&round>0&&round<f.rounds&&round%1===.5){
   f.total={round,prices,asof:updated,book:'DraftKings',source:url}
  }
  if([a,b].some(s=>s.current?.victoryMethod)){
   const props=['koTkoDq','submission','points'].map(key=>[a,b].map(s=>{
    const v=s.current?.victoryMethod
    return live(v)&&live(v[key])?price(v[key].american):null
   }))
   Object.assign(f,{props:props.some(r=>r.some(Boolean))?props:null,propsAsOf:updated,propsSource:url})
  }
  if(odds){
   const dkLinks=[a,b].map((s,j)=>{
    const side=s===o.homeAthleteOdds?'home':'away'
    const links=(o.links||[]).filter(l=>['bets','draftkings',side].every(k=>l.rel?.includes(k))).map(l=>directLink(l.href)).filter(Boolean)
    return links.length===1?links[0]:f.odds?.[j]===odds[j]?f.dkLinks?.[j]||null:null
   })
   Object.assign(f,{odds,book:'DraftKings',asof:updated,source:url,dkLinks});
  }
  return;
 }
}
async function pool(list,fn){
 let index=0;
 await Promise.all(Array.from({length:Math.min(4,list.length)},async()=>{while(index<list.length){const item=list[index++];await fn(item)}}));
}
export async function fetchMarkets({now=Date.now(),days=105,maxRequests=34,timeout=6400,recheck=[]}={}){
 const start=+new Date(now), updated=iso(start);
 const source='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='+ymd(start-12*3600000)+'-'+ymd(start+Math.max(7,Math.min(180,days))*DAY);
 let calls=0,failed=0;
 const limit=Math.min(44,Math.max(1,Math.floor(maxRequests)));
 async function get(url,html=false){
  if(calls>=limit)throw Error('Fetch quota reached');
  calls++;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
  try{
   const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:html?'text/html':'application/json'}});
   if(!res.ok)throw Error('ESPN '+res.status);
   const age=Math.max(0,Number(res.headers.get('age')||0))*1000,observed=Date.parse(res.headers.get('date'))
   const seen=Math.min(start-age,Number.isFinite(observed)?observed:start)
   if(!Number.isFinite(seen))throw Error('Unknown observation')
   return {data:html?await res.text():await res.json(),asof:iso(seen)};
  }finally{clearTimeout(timer)}
 }
 const {data:board,asof:calendarAsOf}=await get(source);
 if(start-Date.parse(calendarAsOf)>300000)throw Error('Delayed schedule')
 if(!Array.isArray(board.events))throw Error('UFC schedule unavailable');
 const unique=(rows,key)=>{const seen=new Set(),dupes=new Set();for(const r of rows){const id=key(r);if(seen.has(id))dupes.add(id);seen.add(id)}return rows.filter(r=>!dupes.has(key(r)))}
 const cards=unique(board.events.map(e=>upcoming(e,start)).filter(Boolean),c=>c.id).map(c=>{
  c.fights=unique(unique(c.fights,f=>f.id),f=>[f.aid,f.bid].sort().join('/'))
  return c
 }).filter(c=>c.fights.length).sort((a,b)=>a.date.localeCompare(b.date));
 const remaining=start-Date.parse(calendarAsOf)<180000?
  unique(board.events.map(e=>upcoming(e,start,true)).filter(Boolean),c=>c.id).map(c=>{
   c.fights=unique(unique(c.fights,f=>f.id),f=>[f.aid,f.bid].sort().join('/'))
   return c
  }).filter(c=>c.fights.length&&Date.parse(calendarAsOf)>=Date.parse(c.date)):[]
 if(!cards.length&&!remaining.length)throw Error('No upcoming UFC bouts in the schedule');
 const found=new Set();
 // Reserve the first requests for late bouts. A small independent recheck
 // budget can otherwise be exhausted on future cards and weigh-in pages.
 const focus=new Set(recheck.map(String))
 const reserve=remaining.reduce((s,c)=>s+c.fights.length,0)+focus.size
 await pool(cards.slice(0,Math.max(0,limit-calls-reserve)),async c=>{
  try{const r=await get(c.url,true);for(const id of fightcenter(r.data,c,r.asof,start))found.add(id)}catch{failed++}
 });
 for(const c of cards.filter(x=>Date.parse(x.date)-start<3*DAY).slice(0,2)){
  if(calls+2+reserve>limit)break
  try{await collectScales(c,get,start)}catch{c.scaleUnavailable=true}
 }
 // Prioritize all headliners, then existing lines, then unparsed cards.
 const priority=remaining.flatMap(c=>c.fights.map((f,n)=>({c,f,rank:-1,index:0,n}))).concat(cards.flatMap((c,index)=>c.fights.map((f,n)=>({c,f,rank:n===0?0:f.odds?1:!found.has(f.id)?2:3,index,n}))))
 .map(x=>focus.has(x.f.id)?{...x,rank:-2}:x)
 .sort((x,y)=>x.rank-y.rank||x.index-y.index||x.n-y.n);
 const jobs=priority.filter(x=>x.rank<3).slice(0,Math.max(0,limit-calls));
 await pool(jobs,async({c,f})=>{
  const url='https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/'+c.id+'/competitions/'+f.id+'/odds';
  try{const r=await get(url);core(r.data,f,url,r.asof,start)}catch{failed++}
 });
 let expired=0
 for(const c of [...cards,...remaining])for(const f of c.fights){
  if(f.odds&&(!(start-Date.parse(f.asof)<180000)||remaining.includes(c)&&Date.parse(f.asof)<Date.parse(c.date))){
   expired++
   Object.assign(f,{odds:null,book:null,asof:null,source:null,dkLinks:null})
  }
  if(!f.odds||!(start-Date.parse(f.propsAsOf)<180000))f.props=null
  if(!f.odds||!(start-Date.parse(f.total?.asof)<180000))f.total=null
 }
 return {updated,source,calendarAsOf,cards,remaining,requests:calls,failed,checked:found.size,expired};
}

// A published scale reading is distinct from a fighter's roster weight. Only
// accept a pair named together in a dated official UFC weigh-in report.
export function weighReport(html,card,url){
 if(!/^https:\/\/www\.ufc\.com\/news\/[a-z0-9-]*weigh[a-z0-9-]*results[a-z0-9-]*$/i.test(url))return 0
 const text=html.replace(/<\/(?:p|h[1-6]|li|div)>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&#0?39;|&rsquo;/g,"'")
 const pairs=new Map()
 for(const raw of text.split('\n')){
  const s=raw.replace(/\s+/g,' ').trim().split(':').at(-1).trim()
  const m=/^(.{2,60}?)\s*\((\d{2,3}(?:\.\d{1,2})?)\s*(?:lbs?)?\)\*?\s+vs\.?\s+(.{2,60}?)\s*\((\d{2,3}(?:\.\d{1,2})?)\s*(?:lbs?)?\)/i.exec(s)
  if(!m||![+m[2],+m[4]].every(x=>x>=90&&x<=320))continue
  const names=[normal(m[1]),normal(m[3])]
  for(const f of card.fights){
   const i=names.indexOf(normal(f.a))
   if(i<0||names[1-i]!==normal(f.b))continue
   const w=i?[+m[4],+m[2]]:[+m[2],+m[4]]
   if(pairs.has(f.id)&&String(pairs.get(f.id))!==String(w))pairs.set(f.id,null)
   else pairs.set(f.id,w)
  }
 }
 let count=0
 for(const f of card.fights)if(pairs.get(f.id)){
  f.weigh={lb:pairs.get(f.id),url}
  count++
 }
 return count
}
async function collectScales(c,get,now){
 const rss=(await get('https://www.ufc.com/rss/news',true)).data
 for(const item of rss.split('<item>').slice(1)){
  const url=item.match(/<link>(https:\/\/www\.ufc\.com\/news\/[a-z0-9-]*weigh[a-z0-9-]*results[a-z0-9-]*)<\/link>/i)?.[1]
  const published=Date.parse(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1])
  if(!url||!(published<=now&&Math.abs(Date.parse(c.date)-published)<DAY*3))continue
  const report=await get(url,true)
  if(weighReport(report.data,c,url))return
 }
}

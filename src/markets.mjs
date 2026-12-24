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
 return Math.abs(+s)>=100?+s:null;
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
function upcoming(e,now){
 if(!digits(e.id)||!Array.isArray(e.competitions)||!Number.isFinite(Date.parse(e.date))||Date.parse(e.date)<=now)return null;
 const venue=e.competitions[0]?.venue||{}, loc=venue.address||{}, name=clean(e.name);
 const first=normal(name.split(':').pop().split(/\s+vs\.?\s+/i)[0]);
 const card={id:String(e.id),name,date:iso(e.date),location:[loc.city,loc.state||loc.country].filter(Boolean).map(clean).join(', '),venue:clean(venue.fullName),
 url:'https://www.espn.com/mma/fightcenter/_/id/'+e.id+'/league/ufc',fights:[]};
 for(const c of [...e.competitions].reverse()){
  if(!digits(c.id)||c.competitors?.length!==2||c.status?.type?.state!=='pre'||/CANCEL|POSTPON|SUSPEND|DELAY/i.test(c.status?.type?.name))continue;
  const sides=[...c.competitors].sort((a,b)=>a.order-b.order);
  const fighter=s=>clean(s.athlete?.displayName||s.athlete?.fullName);
  if(sides.some(s=>!digits(s.id)||!fighter(s)||/\b(TBA|TBD|Opponent TBA)\b/i.test(fighter(s)))||sides[0].id===sides[1].id)continue;
  if(!card.fights.length&&first&&normal(fighter(sides[1])).endsWith(first)&&!normal(fighter(sides[0])).endsWith(first))sides.reverse();
  const [a,b]=sides,record=x=>clean(x.records?.find(r=>r.name==='overall')?.summary);
  card.fights.push({id:String(c.id),a:fighter(a),b:fighter(b),aid:String(a.id),bid:String(b.id),ar:record(a),br:record(b),ac:clean(a.athlete?.flag?.alt),bc:clean(b.athlete?.flag?.alt),
   division:clean(c.type?.abbreviation),rounds:Number(c.format?.regulation?.periods)||null,seg:'',astats:{},bstats:{},odds:null,open:null,book:null,asof:null,source:null});
 }
 return card.fights.length?card:null;
}
function fightcenter(html,card,updated){
 const marker="window['__espnfitt__']=";
 const i=html.indexOf(marker), end=html.indexOf('</script>',i);
 if(i<0||end<0)throw Error('No FightCenter payload');
 const pkg=JSON.parse(html.slice(i+marker.length,end).trim().replace(/;$/,'')).page?.content?.gamepackage;
 if(!Array.isArray(pkg?.cardSegs))throw Error('No fight sections');
 const found=new Set();
 for(const section of pkg.cardSegs)for(const m of section.mtchs||[]){
   const f=card.fights.find(f=>f.id===String(m.id));
   if(!f||m.status?.state!=='pre')continue;
   const sides=[m.awy,m.hme], a=sides.find(x=>String(x?.id)===f.aid),b=sides.find(x=>String(x?.id)===f.bid);
   if(!a||!b)continue;
   found.add(f.id);
   for(const [k,s] of [['astats',a],['bstats',b]])for(const field of ['age','ht','rch','stnce','wt','sigstrkacc','sigstrklpm','subavg','tdacc','tdavg']){
    if(s.stats?.[field]!==undefined) f[k][field]=field==='age'?(Number(s.stats.age)||null):clean(s.stats[field]);
   }
   f.seg=clean(section.hdr);
   if(!dk(a.bets?.provider)||!dk(b.bets?.provider))continue;
   function selection(s,type='moneyline'){
    const rows=s.bets.odds?.filter(o=>o.type===type),o=rows?.[0],v=o?.values?.[0]
    return rows?.length===1&&o?.values?.length===1&&live(s.bets)&&live(o)&&live(v)?v:null
   }
   function money(s,type){return selection(s,type)?.odds??null}
   const props=['knockout','submission','points'].map(type=>[price(money(a,type)),price(money(b,type))])
   if(props.some(row=>row.some(x=>x!=null)))f.props=props;
   const odds=pair(money(a),money(b));
   if(odds)Object.assign(f,{odds,book:'DraftKings',asof:updated,source:card.url,dkLinks:[a,b].map(x=>directLink(selection(x)?.link?.href))});
 }
 return found;
}
function core(json,f,url,updated){
 for(const o of json.items||[]){
  if(!dk(o.provider)||!live(o))continue;
  const sides=[o.homeAthleteOdds,o.awayAthleteOdds];
  const athleteID=s=>String(s?.athlete?.id||(/\/athletes\/(\d+)(?:[/?#]|$)/.exec(s?.athlete?.$ref||'')||[])[1]||'');
  const a=sides.find(x=>athleteID(x)===f.aid),b=sides.find(x=>athleteID(x)===f.bid);
  if(!a||!b)continue;
  if([a,b].some(s=>!live(s)||s.current&&!live(s.current)||s.current?.moneyLine&&!live(s.current.moneyLine))){
   Object.assign(f,{odds:null,asof:null,book:null,dkLinks:null});return
  }
  const odds=pair(a.current?.moneyLine?.american??a.moneyLine,b.current?.moneyLine?.american??b.moneyLine);
  const open=pair(a.open?.moneyLine?.american,b.open?.moneyLine?.american);
  if(open)f.open=open;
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
export async function fetchMarkets({now=Date.now(),days=105,maxRequests=34,timeout=6400}={}){
 const start=+new Date(now), updated=iso(start);
 const source='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='+ymd(start)+'-'+ymd(start+Math.max(7,Math.min(180,days))*DAY);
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
 const {data:board}=await get(source);
 if(!Array.isArray(board.events))throw Error('UFC schedule unavailable');
 const cards=board.events.map(e=>upcoming(e,start)).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
 if(!cards.length)throw Error('No upcoming UFC bouts in the schedule');
 const found=new Set();
 await pool(cards.slice(0,Math.max(0,limit-calls)),async c=>{
  try{const r=await get(c.url,true);for(const id of fightcenter(r.data,c,r.asof))found.add(id)}catch{failed++}
 });
 // Prioritize all headliners, then existing lines, then unparsed cards.
 const priority=cards.flatMap((c,index)=>c.fights.map((f,n)=>({c,f,rank:n===0?0:f.odds?1:!found.has(f.id)?2:3,index,n})))
 .sort((x,y)=>x.rank-y.rank||x.index-y.index||x.n-y.n);
 const jobs=priority.filter(x=>x.rank<3).slice(0,Math.max(0,limit-calls));
 await pool(jobs,async({c,f})=>{
  const url='https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/'+c.id+'/competitions/'+f.id+'/odds';
  try{const r=await get(url);core(r.data,f,url,r.asof)}catch{failed++}
 });
 return {updated,source,cards,requests:calls,failed,checked:found.size};
}

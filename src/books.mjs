// Additional observations for the optimizer only. No archive, opener, exchange,
// offshore line or anonymous range can become an executable sportsbook price.
const publicPage='https://www.bestfightodds.com/'
const apiPage='https://the-odds-api.com/sports-odds-data/mma-odds.html'
const approved=new Map(Object.entries({
 fanduel:'FanDuel',draftkings:'DraftKings',caesars:'Caesars',williamhill_us:'Caesars',
 betrivers:'BetRivers',betmgm:'BetMGM',fanatics:'Fanatics',hardrockbet:'Hard Rock Bet',
 thescorebet:'theScore Bet',bet365:'bet365'
}))
const price=v=>{
 const s=String(v).trim().replace('−','-')
 if(!/^[+-]?\d{3,5}$/.test(s)||Math.abs(+s)<100)return null
 return Number(s)
}
const name=s=>String(s||'').replace(/&(?:#0?39|apos|rsquo|nbsp);/gi,'').replace(/[łŁ]/g,'l').replace(/[đĐ]/g,'d')
 .normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')
const day=86400000
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']
// The event listing uses calendar dates without a year. Resolve January rollover
// explicitly. A card may span midnight in the source and ESPN time zones.
function calendarDate(raw,now){
 const m=raw?.trim().match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i)
 if(!m)return null
 const month=months.indexOf(m[1].slice(0,3).toLowerCase()),date=Number(m[2])
 if(month<0||!date)return null
 const y=new Date(now).getUTCFullYear()
 for(const year of m[3]?[+m[3]]:[y-1,y,y+1]){
  const t=Date.UTC(year,month,date)
  if(new Date(t).getUTCMonth()===month&&t>=now-2*day&&t<=now+183*day)return t
 }
 return null
}
function pairFor(board,a,b,t,now){
 if(!t||!a||!b||a===b)return
 const candidates=[]
 for(const c of board.cards||[]){
  const start=Date.parse(c.date)
  if(!Number.isFinite(start)||start<=now||Math.abs(Math.floor(t/day)-Math.floor(start/day))>1)continue
  for(const f of c.fights||[]){
   if(!f.id||!f.aid||!f.bid||f.aid===f.bid)continue
   const x=name(f.a),y=name(f.b)
   if((x===a&&y===b)||(x===b&&y===a))candidates.push({id:f.id,aid:f.aid,bid:f.bid,reverse:x!==a})
  }
 }
 return candidates.length===1?candidates[0]:null
}
function add(rows,match,book,x,y,asof,source){
 if(!book||!match||!x||!y)return
 const {id,aid,bid,reverse}=match
 rows.push({id,aid,bid,book,odds:reverse?[y,x]:[x,y],asof,source})
}
function parseGrid(html,board,now,asof){
 if(typeof html!=='string'||!html.includes('class="table-header"')||!html.includes('class="odds-table"'))throw Error('Odds grid unavailable')
 const out=[]
 for(const section of html.split('<div class="table-header">').slice(1)){
  const href=section.match(/^\s*<a href="(\/events\/ufc-[a-z0-9-]+)"/i)?.[1]
  const t=calendarDate(section.match(/class="table-header-date">([^<]{1,45})</)?.[1],now)
  if(!href||!t)continue
  // Use the real odds table, not the responsive duplicate list or prop rows.
  const table=section.split('<table class="odds-table">')[1]?.split('</table>')[0]
  if(!table)continue
  const [head,body]=table.split('<tbody>')
  if(!body)continue
  const books=new Map()
  for(const m of head.matchAll(/<th\b[^>]*\bdata-b="(\d+)"[^>]*>\s*<a\b[^>]*>([^<]{1,50})<\/a>/gi)){
   const book=approved.get(name(m[2]))
   if(book)books.set(m[1],book)
  }
  let first=null
  for(const row of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=row[1],who=cells.match(/<th\s+scope="row"([^>]*)>\s*<a href="\/fighters\/[^"]+">\s*<span class="t-b-fcc">([^<]{1,110})<\/span>/i)
   if(!who){first=null;continue}
   const id=who[1].match(/data-admin-matchup="(\d+)"/)?.[1]
   if(!id&&!first)continue
   const key=id||first.key,odds=new Map()
   // Each cell carries bookmaker, side, and matchup IDs. Require all three
   // rather than assuming every row contains the same number of columns.
   for(const q of cells.matchAll(/<td\s+class="but-sg"\s+data-li="\[(\d+),([12]),(\d+)\]"[^>]*>\s*<span\b[^>]*>([^<]{1,12})<\/span>\s*(?:<span class="ar[ud] arage-\d+">[▲▼]<\/span>\s*)?<\/td>/gi)){
    const book=books.get(q[1]),v=price(q[4])
    if(book&&v&&q[2]===(id?'1':'2')&&q[3]===key)odds.set(book,odds.has(book)?null:v)
   }
   if(id){first={key,odds,a:name(who[2])};continue}
   const match=pairFor(board,first.a,name(who[2]),t,now)
   for(const [book,x] of first.odds)add(out,match,book,x,odds.get(book),asof,'https://www.bestfightodds.com'+href)
   first=null
  }
 }
 return out
}
function parseApi(events,board,now){
 if(!Array.isArray(events))throw Error('Invalid markets')
 const out=[]
 for(const e of events){
  const start=Date.parse(e.commence_time),home=name(e.home_team),away=name(e.away_team)
  if(!(start>now)||e.sport_key!=='mma_mixed_martial_arts')continue
  const match=pairFor(board,home,away,start,now)
  if(!match)continue
  for(const b of e.bookmakers||[]){
   const book=approved.get(b.key)
   if(!book)continue
   for(const market of b.markets||[]){
    if(market.key!=='h2h'||market.outcomes?.length!==2)continue
    const stamp=Date.parse(market.last_update||b.last_update)
    if(!Number.isFinite(stamp)||stamp>now+5000||stamp<now-180000)continue
    const select=k=>price(market.outcomes.find(v=>name(v.name)===k)?.price)
    add(out,match,book,select(home),select(away),new Date(stamp).toISOString(),apiPage)
   }
  }
 }
 return out
}
async function get(url,type,timeout){
 const res=await fetch(url,{headers:{Accept:type},signal:AbortSignal.timeout(timeout),redirect:'error'})
 if(!res.ok||Number(res.headers.get('content-length'))>8000000)throw Error('Provider unavailable')
 return res
}
export async function fetchBooks(board,{apiKey='',now=Date.now(),timeout=7500}={}){
 const checked=new Date(now).toISOString()
 const sources=[['BestFightOdds',async()=>{
  const r=await get(publicPage,'text/html',timeout)
  const age=Math.max(0,Number(r.headers.get('age'))||0)*1000
  const date=Date.parse(r.headers.get('date'))
  const seen=Math.min(now-age,Number.isFinite(date)?date:now)
  if(!Number.isFinite(seen)||seen<now-180000)throw Error('Cached page too old')
  return parseGrid(await r.text(),board,now,new Date(seen).toISOString())
 }]]
 // Optional server-side integration. Neither the secret nor a request URL
 // containing it is returned, cached, logged, or sent to any other host.
 if(apiKey)sources.push(['The Odds API',async()=>{
  const url='https://api.the-odds-api.com/v4/sports/mma_mixed_martial_arts/odds?regions=us&markets=h2h&oddsFormat=american&apiKey='+encodeURIComponent(apiKey)
  const r=await get(url,'application/json',timeout)
  return parseApi(await r.json(),board,now)
 }])
 const values=await Promise.allSettled(sources.map(([,fn])=>fn()))
 const feeds=sources.map(([name],i)=>({name,ok:values[i].status==='fulfilled',n:values[i].value?.length||0}))
 // If two sources disagree about a single book, omit that market instead of
 // manufacturing a better price by cherry-picking either side.
 const byKey=new Map()
 for(const result of values)for(const q of result.value||[]){
  const key=q.id+'-'+q.aid+'-'+q.bid+'-'+q.book,prev=byKey.get(key)
  if(prev===null||prev&&String(prev.odds)!==String(q.odds))byKey.set(key,null)
  else if(!prev||q.asof<prev.asof)byKey.set(key,q)
 }
 return {checked,feeds,quotes:[...byKey.values()].filter(Boolean)}
}

// Strictly priced DraftKings winner-by-method selections. Values are observations
// from public scoreboards. No projected prices, totals or round-specific props.
const bfo='https://www.bestfightodds.com/'
const day=86400000
const norm=s=>String(s||'').replace(/&(?:#0?39|apos|rsquo|nbsp);/gi,'').replace(/[łŁ]/g,'l').replace(/[đĐ]/g,'d')
 .normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'')
const american=v=>{
 const s=String(v??'').trim().replace('−','-')
 return /^[+-]?\d{3,5}$/.test(s)&&Math.abs(Number(s))>=100?Number(s):null
}
const sourceUrl=c=>'https://www.espn.com/mma/fightcenter/_/id/'+c.id+'/league/ufc'
const entry=(f,j,method,odds,asof,source)=>({id:f.id,aid:f.aid,bid:f.bid,book:'DraftKings',j,method,odds,asof,source})
const live=x=>!!x&&!x.suspended&&!x.isSuspended&&x.available!==false&&x.active!==false&&!x.closed
const valid=f=>f.id&&f.aid&&f.bid&&f.aid!==f.bid&&norm(f.a)&&norm(f.b)&&norm(f.a)!==norm(f.b)
async function observe(url,now,timeout){
 const res=await fetch(url,{headers:{Accept:'text/html'},signal:AbortSignal.timeout(timeout),redirect:'error'})
 if(!res.ok||Number(res.headers.get('content-length'))>8000000)throw Error('Provider unavailable')
 const date=Date.parse(res.headers.get('date')),age=Number(res.headers.get('age')||0)
 const seen=Math.min(now-Math.max(0,age)*1000,Number.isFinite(date)?date:now)
 if(!Number.isFinite(seen)||seen<now-180000)throw Error('Old observation')
 return {page:await res.text(),asof:new Date(seen).toISOString()}
}
async function espn(card,now,timeout){
 const url=sourceUrl(card),{page,asof}=await observe(url,now,timeout)
 const marker="window['__espnfitt__']=",a=page.indexOf(marker),b=page.indexOf('</script>',a)
 if(a===-1||b===-1)throw Error('No FightCenter')
 const pkg=JSON.parse(page.slice(a+marker.length,b).trim().replace(/;$/,'')).page?.content?.gamepackage
 const event=pkg?.hdr?.evt
 if(!Array.isArray(pkg?.cardSegs)||String(event?.id)!==String(card.id)||event?.status!=='pre'||
    !(Date.parse(event?.dt)>now)||Math.abs(Date.parse(event.dt)-Date.parse(card.date))>12*3600000)throw Error('Event mismatch')
 const quotes=[]
 const labels=[['knockout','bykotkodq'],['submission','bysubmission'],['points','bypoints']]
 for(const m of pkg.cardSegs.flatMap(s=>s.mtchs||[])){
  if(m.status?.state!=='pre'||!(Date.parse(m.dt)>now)||Math.abs(Date.parse(m.dt)-Date.parse(card.date))>day)continue
  const f=card.fights.find(f=>String(f.id)===String(m.id))
  if(!f||!valid(f))continue
  const sides=['a','b'].map(k=>[m.awy,m.hme].find(s=>String(s?.id)===String(f[k+'id'])&&norm(s?.dspNm)===norm(f[k])))
  if(!sides.every(s=>norm(s?.bets?.provider?.name)==='draftkings'&&Array.isArray(s.bets.odds)))continue
  sides.forEach((s,j)=>labels.forEach(([key,label],method)=>{
   const markets=s.bets.odds.filter(x=>x.type===key)
   if(!markets.length)return
   const market=markets[0],v=market?.values?.[0]
   const active=markets.length===1&&market.values?.length===1&&live(s.bets)&&live(market)&&live(v)&&norm(market.displayName)===label
   // Record an explicit OFF internally to block a conflicting secondary quote.
   quotes.push(entry(f,j,method,active?american(v.odds):null,asof,url))
  }))
 }
 return quotes
}
function cardMatch(date,board,names,now){
 const m=date?.trim().match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i)
 if(!m)return null
 const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[1].slice(0,3).toLowerCase())
 if(month<0)return null
 const matches=[]
 for(const card of board.cards||[]){
  const start=Date.parse(card.date)
  if(!(start>now&&start<now+183*day))continue
  const y=new Date(start).getUTCFullYear()
  const days=(m[3]?[+m[3]]:[y-1,y,y+1]).map(year=>Date.UTC(year,month,Number(m[2])))
  if(!days.some(t=>new Date(t).getUTCMonth()===month&&Math.abs(Math.floor(t/day)-Math.floor(start/day))<=1))continue
  for(const f of card.fights||[]){
   if(!valid(f))continue
   const aligned=[norm(f.a),norm(f.b)]
   if(names[0]===aligned[0]&&names[1]===aligned[1])matches.push({f,flip:false})
   if(names[1]===aligned[0]&&names[0]===aligned[1])matches.push({f,flip:true})
  }
 }
 return matches.length===1?matches[0]:null
}
async function bestFight(board,now,timeout){
 const {page,asof}=await observe(bfo,now,timeout),quotes=[]
 if(!page.includes('class="table-header"')||!page.includes('class="odds-table"'))throw Error('Missing grid')
 for(const section of page.split('<div class="table-header">').slice(1)){
  const href=section.match(/^\s*<a href="(\/events\/ufc-[a-z0-9-]+)"/i)?.[1]
  const date=section.match(/class="table-header-date">([^<]{1,45})</)?.[1]
  if(!href||!date)continue
  const table=section.split('<table class="odds-table">')[1]?.split('</table>')[0]
  if(!table)continue
  const [head,body]=table.split('<tbody>')
  const dk=[...head.matchAll(/<th\b[^>]*\bdata-b="(\d+)"[^>]*>\s*<a\b[^>]*>DraftKings<\/a>/gi)]
  if(dk.length!==1||!body)continue
  let pair=null
  for(const row of body.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)){
   const cells=row[2],fighter=cells.match(/<th\s+scope="row"([^>]*)>\s*<a href="\/fighters\/[^"]+">\s*<span class="t-b-fcc">([^<]{1,110})<\/span>/i)
   if(fighter){
    const id=fighter[1].match(/data-admin-matchup="(\d+)"/)?.[1]
    if(id)pair={id,names:[norm(fighter[2])]}
    else if(pair?.names.length===1){
     pair.names.push(norm(fighter[2]))
     pair.match=cardMatch(date,board,pair.names,now)
    }else pair=null
    continue
   }
   if(!pair?.match||!row[1].includes('class="pr"'))continue
   const title=cells.match(/<th scope="row">([^<]{1,95}) wins by (KO\/TKO\/DQ|TKO\/KO\/DQ|submission|decision)<\/th>/i)
   // A KO/TKO-only title does not establish DQ treatment. Keep that market
   // out unless DQ is explicit, or it is priced directly by ESPN above.
   if(!title)continue
   const method=({submission:1,decision:2})[title[2].toLowerCase()]??0
   for(const q of cells.matchAll(/<td class="but-sgp" data-li="\[(\d+),1,(\d+),(\d+),([12])\]">\s*<span\b[^>]*>([^<]{1,12})<\/span>\s*(?:<span class="ar[ud] arage-\d+">[▲▼]<\/span>\s*)?<\/td>/gi)){
    if(q[1]!==dk[0][1]||q[2]!==pair.id||q[3]!==['8','9','11'][method])continue
    const side=Number(q[4])-1,who=norm(title[1])
    if(!who||!pair.names[side].endsWith(who)||pair.names[1-side].endsWith(who))continue
    quotes.push(entry(pair.match.f,pair.match.flip?1-side:side,method,american(q[5]),asof,'https://www.bestfightodds.com'+href))
   }
  }
 }
 return quotes
}
export async function fetchDKProps(board,{now=Date.now(),timeout=7200}={}){
 const cards=(board.cards||[]).filter(c=>Date.parse(c.date)>now&&/^\d{1,12}$/.test(c.id)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)).slice(0,6)
 const items=await Promise.allSettled([bestFight(board,now,timeout),...cards.map(c=>espn(c,now,timeout))])
 const byKey=new Map()
 for(const it of items)for(const q of it.value||[]){
  const k=[q.id,q.aid,q.bid,q.j,q.method].join('-'),old=byKey.get(k)
  if(!q.odds||old===null||old&&old.odds!==q.odds)byKey.set(k,null)
  else if(!old||q.asof<old.asof)byKey.set(k,q)
 }
 const quotes=[...byKey.values()].filter(Boolean)
 const feeds=['BestFightOdds','ESPN'].map((name,i)=>{
  const batch=i===0?items.slice(0,1):items.slice(1)
  return {name,ok:batch.some(x=>x.status==='fulfilled'),n:quotes.filter(q=>q.source.startsWith(bfo)===(i===0)).length,checked:batch.filter(x=>x.status==='fulfilled').length,total:batch.length}
 })
 return {checked:new Date(now).toISOString(),quotes,feeds}
}

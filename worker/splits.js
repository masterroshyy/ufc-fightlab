// Public DK Network tables only. Bets count tickets. Handle is dollars wagered.
// Neither the dashboard's own tickets nor the model contributes to these shares.
const PublicSplits=(()=>{
 const baseURL='https://dknetwork.draftkings.com/draftkings-sportsbook-betting-splits/'
 const queries={
  nfl:'tb_eg=88808',nba:'tb_eg=42648',nhl:'tb_eg=42133',cbb:'tb_eg=92483',
  cfb:'itm_content=NCAA+Football&tb_edate=n30days&tb_eg=87637&tb_emt=0',
  ufc:'itm_content=UFC&tb_edate=n7days&tb_eg=9034&tb_emt=0',
  mlb:'itm_content=MLB&tb_edate=n7days&tb_eg=84240&tb_page=1'
 }
 const iso=ms=>new Date(ms).toISOString(),ttl=120000,maxAge=1200000
 const current=(stamp,now)=>stamp<=now&&stamp>now-maxAge
 const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',
  day:'numeric',weekday:'short',hour:'numeric',hourCycle:'h23',minute:'2-digit'})
 const parts=ms=>Object.fromEntries(eastern.formatToParts(ms).map(p=>[p.type,p.value]))
 // A table has only a time of day for its update and no year for its events.
 // Round trip both Eastern offsets to reject nonexistent or repeated DST hours.
 function instant(year,month,day,hour,minute,period,weekday){
  if(!(+hour>=1&&+hour<=12&&+minute<60))return
  const h=hour%12+(period==='PM'?12:0)
  const times=[4,5].map(offset=>Date.UTC(+year,+month-1,+day,h+offset,+minute)).filter(ms=>{
   const d=parts(ms)
   return +year===+d.year&&+month===+d.month&&+day===+d.day&&h===+d.hour&&+minute===+d.minute&&(!weekday||weekday===d.weekday)
  })
  if(times.length===1)return times[0]
 }
 function updated(text,now){
  const matches=[...text.matchAll(/\bUpdated (\d{1,2}):(\d\d) (AM|PM) ET\b/g)]
  if(matches.length!==1)return
  const [,hour,minute,period]=matches[0]
  for(const d of [parts(now),parts(now-maxAge)]){
   const ms=instant(d.year,d.month,d.day,hour,minute,period)
   if(current(ms,now))return ms
  }
 }
 function startTime(day,month,date,hour,minute,period,now){
  const y=+parts(now).year
  for(const year of [y,y+1]){
   const ms=instant(year,month,date,hour,minute,period,day)
   if(ms>now&&ms<=now+32*86400000)return iso(ms)
  }
 }
 const named={nbsp:' ',thinsp:' ',middot:'·',bull:'·',minus:'-',ndash:'-',plus:'+',amp:'&',apos:"'",rsquo:"'",percnt:'%'}
 function normalize(html){
  return html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|svg|template|noscript|select)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
   .replace(/<h[1-6]\b[^>]*>/gi,'\u0001').replace(/<[^>]*>/g,' ')
   .replace(/&#(x[\da-f]+|\d+);/gi,(_,s)=>{const n=Number(/^x/i.test(s)?'0'+s:s);return n>=32&&n<=0x10ffff?String.fromCodePoint(n):' '})
   .replace(/&([a-z]+);/gi,(m,k)=>Object.hasOwn(named,k)?named[k]:m)
   .replace(/[−–]/g,'-').replace(/[•⋅]/g,'·').replace(/\s+/g,' ').replace(/([+-]) (?=\d)/g,'$1').replace(/ %/g,'%')
 }
 const marketNames={'Moneyline':'moneyline','Spread':'spread','Puck Line':'spread','Run Line':'spread','Total':'total'}
 const implied=price=>price>0?100/(100+price):-price/(100-price)
 function pair(text,market,match){
  const rows=[]
  for(let i=0;i<2;i++){
   const item=/^(.{1,92}?) ([+-][1-9]\d{2,4}) (\d{1,3})% (\d{1,3})%(?: |$)/.exec(text)
   if(!item)return
   const [,label,price,handle,bets]=item
   let selection=label,line=null
   if(market!=='moneyline'){
    const parts=(market==='spread'?/^(.+) ([+-]\d{1,3}(?:\.5)?)$/:/^(Over|Under) (\d{1,3}(?:\.5)?)$/).exec(label)
    if(!parts)return
    selection=parts[1];line=+parts[2]
    if(!line)return
   }
   if(market!=='total'&&selection!==match.home&&selection!==match.away)return
   if(+handle>100||+bets>100)return
   rows.push({...match,market,selection,line,price:+price,handle:+handle,bets:+bets})
   text=text.slice(item[0].length)
  }
  const [a,b]=rows,probability=implied(a.price)+implied(b.price)
  if(a.selection===b.selection||probability<1-1e-10||probability>1.2)return
  if(market==='spread'&&a.line!==-b.line||market==='total'&&a.line!==b.line)return
  // Whole percentages can round to a total of 99 or 101.
  if(Math.abs(a.handle+b.handle-100)>1||Math.abs(a.bets+b.bets-100)>1)return
  return {rows,rest:text}
 }
 function parse(html,league,now){
  const blocks=normalize(html).split('\u0001')
  const i=blocks.findIndex(s=>/\bUpdated \d{1,2}:\d\d (AM|PM) ET\b/.test(s))
  if(i<0)return
  const stamp=updated(blocks.join(' '),now)
  if(!stamp)return
  const games=new Map()
  for(const block of blocks.slice(i+1, i+101)){
   const header=/^(.{1,75}?) (@|vs\.?) (.{1,75}?) (Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2})\/(\d{1,2}) · (\d{1,2}):(\d\d) (AM|PM) ET Selection Odds Handle Bets /.exec(block.trim())
   if(!header)continue
   const [,first,sep,second,...clock]=header
   if(first===second||(league==='ufc')!==(sep!=='@'))continue
   const start=startTime(...clock,now)
   if(!start)continue
   const [home,away]=sep==='@'?[second,first]:[first,second]
   const key=JSON.stringify([[home,away].sort(),start])
   if(games.has(key)){games.set(key,[]);continue}
   let text=block.trim().slice(header[0].length).split(/\b(?:Line movement|Splits movement|Loading the history|Click the odds)\b/)[0].trim()
   const markets=new Map()
   while(text){
    const title=/^(Moneyline|Spread|Puck Line|Run Line|Total) /.exec(text)
    if(!title)break
    const market=marketNames[title[1]]
    if(markets.has(market)){markets.delete(market);break}
    const result=pair(text.slice(title[0].length),market,{home,away,start})
    if(!result)break
    if(league!=='ufc'||market==='moneyline')markets.set(market,result.rows)
    text=result.rest
    if(!/^(Moneyline|Spread|Puck Line|Run Line|Total) /.test(text)&&/[+-]\d{3,5} \d+% \d+%/.test(text)){
     markets.delete(market);break
    }
   }
   games.set(key,[...markets.values()].flat())
  }
  return {checked:iso(stamp),rows:[...games.values()].flat()}
 }
 async function get(b,league){
  const now=Date.now()
  if(!Object.hasOwn(queries,league))return {checked:iso(now),source:baseURL,rows:[]}
  const source=baseURL+'?'+queries[league],key='splits/v1/'+league+'.json'
  const empty={checked:iso(now),source,rows:[]}
  try{
   const item=await b?.get(key),cached=item&&await item.json()
   if(cached&&cached.saved<=now&&now-cached.saved<ttl&&cached.report?.source===source){
    const {checked,rows}=cached.report
    return current(Date.parse(checked),now)?{source,checked,rows:rows.filter(r=>Date.parse(r.start)>now)}:empty
   }
  }catch{}
  let report=empty
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5500)
  try{
   const res=await fetch(source,{signal:ctrl.signal,redirect:'error',headers:{Accept:'text/html'}})
   const at=Date.now(),age=Number(res.headers.get('age')||0)*1000,date=Date.parse(res.headers.get('date'))
   if(res.ok&&/^text\/html\b/i.test(res.headers.get('content-type')||'')&&Number(res.headers.get('content-length'))<=4000000&&
    age>=0&&age<maxAge&&(!Number.isFinite(date)||date>at-maxAge&&date<=at+60000)){
    const html=await res.text()
    const result=html.length<=4000000&&parse(html,league,Date.now())
    if(result)report={source,...result}
   }
  }catch{}finally{clearTimeout(timer)}
  try{await b?.put(key,JSON.stringify({saved:now,report}))}catch{}
  return report
 }
 return {get}
})()

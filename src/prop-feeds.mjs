// Only offers whose named book and event can be verified in the public page.
const menu={
 nfl:['passing-yards','rushing-yards','receiving-yards','receptions','passing-touchdowns'],
 nba:['points','rebounds','assists','three-pointers-made','points-rebounds-assists'],
 wnba:['points','rebounds','assists'],nhl:['shots-on-goal','points','goals','assists'],
 mlb:['strikeouts','total-bases','hits','home-runs'],
 cfb:['passing-yards','receiving-yards','rushing-yards'],cbb:['points','rebounds','assists']
}
const prefix={cfb:'ncaaf',cbb:'ncaab'}
const parseUTC=v=>Date.parse(String(v).replace(' ','T').replace(/Z$/,'')+'Z')
export function readProps(text,config,slug,origin,now){
 const data=text.match(/<script type="application\/json" class="island-props">(\{"sports":[\s\S]*?)<\/script>/)
 if(!data)return []
 const report=JSON.parse(data[1])
 const book=report.books.find(b=>b.name==='DraftKings')
 if(!book)return []
 const rows=[]
 for(const prop of report.offers||[]){
  const market=report.markets.find(m=>m.id===prop.market_id)
  const event=report.events?.events?.find(e=>e.id===prop.event_id)
  const athlete=prop.participants?.[0]
  if(!prop.active||!athlete?.name||prop.participants.length!==1||!event||market?.slug!==slug||event.sport?.toLowerCase()!==(prefix[config.id]||config.id)||!['created','scheduled'].includes(event.status)||!(parseUTC(event.scheduled)>now))continue
  const entries=[]
  for(const selection of prop.selections||[]){
   if(!selection.active||!['over','under'].includes(selection.selection))continue
   const lines=selection.books?.find(b=>b.id===book.id)?.lines?.filter(l=>l.main&&l.active&&!l.is_off)
   const line=lines?.[0],ts=parseUTC(line?.updated)
   if(lines?.length!==1||!Number.isInteger(line.cost)||Math.abs(line.cost)<100||!Number.isFinite(line.line)||!Number.isFinite(ts)||ts>now+30000||!line.link?.startsWith('https://sportsbook.draftkings.com/'))continue
   entries.push({side:selection.selection,line:line.line,price:line.cost,asof:new Date(ts).toISOString()})
  }
  if(entries.length!==2||entries[0].side===entries[1].side||entries[0].line!==entries[1].line)continue
  rows.push({name:athlete.name,team:athlete.player?.team,label:slug.replaceAll('-',' '),match:event.visitor+' @ '+event.home,start:new Date(parseUTC(event.scheduled)).toISOString(),source:origin,book:'DraftKings',event:String(event.id),entries})
 }
 return rows
}
export async function propFeed(config){
 const sport=prefix[config.id]||config.id
 const slugs=menu[config.id]||[]
 const tasks=await Promise.allSettled(slugs.map(async slug=>{
  const url='https://www.bettingpros.com/'+sport+'/odds/player-props/'+slug+'/'
  const r=await fetch(url,{signal:AbortSignal.timeout(6900),redirect:'error'})
  if(!r.ok||Number(r.headers.get('Content-Length'))>6000000)throw Error()
  return readProps(await r.text(),config,slug,url,Date.now())
 }))
 const rows=tasks.flatMap(x=>x.value||[])
 return {rows,checked:new Date().toISOString(),markets:slugs,available:tasks.filter(t=>t.value).length}
}

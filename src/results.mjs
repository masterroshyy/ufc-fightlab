// A read-only ESPN scoreboard. The browser joins only an exact fight and its two athletes.
// No ticket, stake or bankroll is sent to this provider.
export async function recentResults(now=Date.now(),detailIds=[]){
 const day=n=>new Date(n).toISOString().slice(0,10).replaceAll('-','')
 const source='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='+day(now-14*86400000)+'-'+day(now+86400000)
 const res=await fetch(source,{signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'}})
 if(!res.ok)throw Error('Feed unavailable')
 const data=await res.json(),rows=[],cards=[]
 if(!Array.isArray(data.events))throw Error('No scoreboard')
 // Additional card metadata is for the comparison ledger. Winner rows keep
 // their original signature so ticket reconciliation stays independent.
 const final=s=>s?.type?.state==='post'&&s.type.completed===true&&s.type.name==='STATUS_FINAL'
 const cancelled=s=>/^STATUS_CANCELLED$|^STATUS_CANCELED$/.test(s?.type?.name)
 for(const e of data.events){
  const fights=(e.competitions||[]).map(c=>({
   id:String(c.id),ids:(c.competitors||[]).map(x=>x.id?String(x.id):'').filter(Boolean),
   final:final(c.status),cancelled:cancelled(c.status),n:Number(c.format?.regulation?.periods)||null
  }))
  if(e.id&&Number.isFinite(Date.parse(e.date))){
   cards.push({id:String(e.id),start:e.date,fights,cancelled:cancelled(e.status),
    final:final(e.status)||!!fights.length&&fights.every(f=>f.final||f.cancelled)})
  }
  for(const c of e.competitions||[]){
   const sides=c.competitors
   if(!final(c.status)||sides?.length!==2)continue
   const won=sides.find(x=>x.winner===true),lost=sides.find(x=>x.winner===false)
   if(!won||!lost||!won.id||!lost.id||won.id===lost.id)continue
   rows.push({id:String(c.id),event:String(e.id),winner:String(won.id),loser:String(lost.id),names:[won,lost].map(x=>x.athlete?.displayName||x.athlete?.fullName||''),date:e.date})
  }
 }
 const ids=new Set(detailIds.map(String))
 const completed=cards.filter(c=>c.final&&!c.cancelled&&ids.has(c.id)&&/^\d{1,12}$/.test(c.id))
 await Promise.allSettled(completed.slice(-4).map(finishDetails))
 return {checked:new Date(now).toISOString(),rows,cards,source}
}

// Scoreboard play descriptions can list an *unofficial* winner. Only the
// completed FightCenter result, matched to the original card, fight and both
// athletes, can supplement these rows when UFCStats hasn't published yet.
async function finishDetails(card){
 const url='https://www.espn.com/mma/fightcenter/_/id/'+card.id+'/league/ufc'
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(5500),headers:{Accept:'text/html'}})
 if(!res.ok||Number(res.headers.get('content-length'))>8e6)return
 const page=await res.text(),marker="window['__espnfitt__']=",i=page.indexOf(marker),end=page.indexOf('</script>',i)
 if(i<0||end<0||page.length>8e6)return
 const pkg=JSON.parse(page.slice(i+marker.length,end).trim().replace(/;$/,'')).page?.content?.gamepackage
 const ev=pkg?.hdr?.evt
 if(String(ev?.id)!==card.id||ev.status!=='post'||!(Math.abs(Date.parse(ev.dt)-Date.parse(card.start))<=36*36e5))return
 for(const match of (pkg.cardSegs||[]).flatMap(s=>s.mtchs||[])){
  if(match.status?.state!=='post'||match.status.det!=='Final'||!match.dec?.shrtDspNm)continue
  const f=card.fights.find(f=>f.id===String(match.id)&&f.final&&!f.cancelled)
  if(!f||f.ids.length!==2||f.ids[0]===f.ids[1])continue
  const [a,b]=f.ids.map(id=>[match.awy,match.hme].find(x=>String(x?.id)===id))
  if(!a||!b)continue
  const method=String(match.dec.shrtDspNm).slice(0,55)
  const r=Number(/^R([1-5])$/.exec(match.status.rd)?.[1])||null
  const time=/^([0-5]):([0-5]\d)$/.exec(match.status.dspClk)
  const t=time&&Number(time[1])*60+Number(time[2])
  const w=/^(no contest|nc|overturned)$/i.test(method)?null:/draw/i.test(method)?0:
   a.isWin===true&&b.isWin===false?1:b.isWin===true&&a.isWin===false?-1:undefined
  if(w===undefined||r&&f.n&&r>f.n||t>300)continue
  f.result={w,method,r,t,n:f.n}
 }
}

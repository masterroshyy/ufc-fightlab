// A read-only ESPN scoreboard. The browser joins only an exact fight and its two athletes.
// No ticket, stake or bankroll is sent to this provider.
export async function recentResults(now=Date.now()){
 const day=n=>new Date(n).toISOString().slice(0,10).replaceAll('-','')
 const source='https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates='+day(now-14*86400000)+'-'+day(now+86400000)
 const res=await fetch(source,{signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'}})
 if(!res.ok)throw Error('Feed unavailable')
 const data=await res.json(),rows=[]
 if(!Array.isArray(data.events))throw Error('No scoreboard')
 for(const e of data.events)for(const c of e.competitions||[]){
  const sides=c.competitors
  if(c.status?.type?.state!=='post'||c.status.type.completed!==true||c.status.type.name!=='STATUS_FINAL'||sides?.length!==2)continue
  const won=sides.find(x=>x.winner===true),lost=sides.find(x=>x.winner===false)
  if(!won||!lost||!won.id||!lost.id||won.id===lost.id)continue
  rows.push({id:String(c.id),event:String(e.id),winner:String(won.id),loser:String(lost.id),names:[won,lost].map(x=>x.athlete?.displayName||x.athlete?.fullName||''),date:e.date})
 }
 return {checked:new Date(now).toISOString(),rows,source}
}

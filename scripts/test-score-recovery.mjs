// After build, run node scripts/test-score-recovery.mjs. No outbound requests.
// Authenticate the test client at the same simulated time as the scoreboard.
import assert from 'node:assert/strict'
const realNow=Date.now,realFetch=globalThis.fetch
let now=Date.parse('2032-12-25T21:27Z')
Date.now=()=>now
try{
 const {default:client,mockBucket}=await import('./test-client.mjs')
 const stamp=ms=>new Date(now+ms).toISOString()
 const kickoff=stamp(-3600000),next=stamp(3600000)
 const id='920000001',other='920000002'
 function event(state,options={}){
  const {code=id,start=kickoff,home='9101',away='9102',a=14,b=7,detail}=options
  const competitors=[['away',away,b],['home',home,a]].map(([homeAway,team,score])=>({
   id:team,homeAway,score,team:{id:team,displayName:'Test '+homeAway}
  }))
  return {id:code,date:start,competitions:[{competitors,odds:[{provider:{name:'DraftKings'},
   homeTeamOdds:{moneyLine:-110},awayTeamOdds:{moneyLine:-110}}],
   status:{type:{state,shortDetail:detail||({pre:'Scheduled',in:'2:10 - 2nd',post:'Final'})[state]}}}]}
 }
 let BUCKET,board,details,boardAge,summaryAge,requests
 function reset(events,header){
  BUCKET=mockBucket();board=events;details=header;boardAge=summaryAge=0;requests=[]
 }
 globalThis.fetch=async input=>{
  const url=new URL(input)
  const key=url.pathname.split('/').pop()
  const code=url.searchParams.get('event')
  requests.push([key,code])
  if(key==='scoreboard'&&board)return Response.json({events:board},{headers:{age:String(boardAge)}})
  if(key==='summary'&&details)return Response.json({header:typeof details==='function'?details(code):details},{headers:{age:String(summaryAge)}})
  throw Error('Unavailable fixture')
 }
 async function read(path='board?live=1'){
  const res=await client.fetch(new Request('https://test/api/sports/nfl/'+path),{BUCKET},{})
  assert.equal(res.status,200,path)
  return res.json()
 }
 const summaries=()=>requests.filter(([kind])=>kind==='summary').map(([,code])=>code)
 const game=(data,code=id)=>data.games.find(g=>g.id===code)
 // Confirm only the unresolved game. Preserve the future event's pregame quote.
 reset([event('pre'),event('pre',{code:other,start:next})],event('in'))
 const first=await read(),g=game(first)
 assert.equal(first.origin,'feed')
 assert.deepEqual(summaries(),[id])
 assert.deepEqual([g.state,g.a.score,g.b.score,g.odds,g.fromSummary,g.checked],['in',14,7,null,true,stamp(0)])
 assert.equal(game(first,other).odds.book,'DraftKings')
 const used=requests.length
 assert.equal((await read('game/'+id)).origin,'cache')
 now+=19000
 assert.equal((await read()).origin,'cache')
 assert.equal(requests.length,used)
 // A fresh scoreboard after the short live cache expires requires no summary.
 board=[event('in',{a:21})]
 now+=1100
 const refreshed=await read()
 assert.equal(refreshed.origin,'feed')
 assert.equal(game(refreshed).a.score,21)
 assert.deepEqual(summaries(),[id])
 // A stale in-progress observation may be replaced by a verified final.
 now+=21000;boardAge=240;details=event('post',{a:24,b:14})
 const final=await read()
 assert.deepEqual([game(final).state,game(final).a.score,game(final).odds],['post',24,null])
 assert.equal(final.history.filter(g=>g.id===id).length,1)
 assert.deepEqual(summaries(),[id,id])
 // The final in cache cannot regress to a scheduled row.
 now+=21000;board=[event('pre')];boardAge=0
 assert.equal(game(await read()).state,'post')
 assert.deepEqual(summaries(),[id,id])

 // A failed scoreboard still permits a confirmed summary for the cached matchup.
 // Unconfirmed fallback rows carry no prices, and no partial board replaces the cache.
 const soon=stamp(30000)
 reset([event('pre',{start:soon}),event('pre',{code:other,start:next})],null)
 assert.equal(game(await read()).state,'pre')
 const cached='sport-v1/nfl/board/latest.json'
 const before=await BUCKET.get(cached)
 now+=60000;board=null;details=event('in',{start:soon,a:0,b:0})
 const recovered=await read()
 assert.equal(recovered.summaryOnly,true)
 assert.equal(recovered.partial,true)
 assert.deepEqual(summaries(),[id])
 assert.deepEqual([game(recovered).state,game(recovered).a.score,game(recovered).saved],['in',0,false])
 assert.deepEqual([game(recovered,other).saved,game(recovered,other).odds],[true,null])
 assert.equal((await BUCKET.get(cached)).etag,before.etag)
 const dated=await read('board?day=20321225&live=1')
 assert.equal(game(dated).state,'in')
 assert.equal(dated.summaryOnly,true)
 // Summary failures may not invent live scores, unlock a price or populate the game cache.
 for(const [header,age=0] of [
  [event('in',{code:other})],[event('in',{home:'9102',away:'9101'})],
  [event('in',{start:next})],[event('in',{a:null})],[event('in'),180],
  [event('pre')],[event('post',{detail:'Canceled'})],[null]
 ]){
  reset([event('pre')],header);summaryAge=age
  const pending=game(await read())
  assert.deepEqual([pending.state,pending.a.score,pending.b.score,pending.odds],['pre',null,null,null])
  assert.equal(await BUCKET.get('sport-v1/nfl/game/'+id+'.json'),null)
 }
 // Cancellation on the refreshed board overrides earlier cached activity.
 reset([event('in')],event('in'))
 assert.equal(game(await read()).state,'in')
 now+=21000;board=[event('post',{detail:'Canceled'})]
 const cancelled=await read()
 assert.equal(game(cancelled),undefined)
 assert.equal(cancelled.history.some(g=>g.id===id),false)
 assert.equal(cancelled.cancelled[0].id,id)
 assert.deepEqual(summaries(),[])
 // The bounded fallback must not fan out to every game on a busy slate.
 reset(Array.from({length:7},(_,i)=>event('pre',{code:String(930000000+i)})),code=>event('in',{code}))
 const busy=await read()
 assert.equal(new Set(summaries()).size,4)
 assert.equal(summaries().length,4)
 assert.equal(busy.games.filter(g=>g.fromSummary).length,4)
 console.log('Score recovery passed live cache, stale feed, outage, identity, cancellation and request limit checks.')
}finally{
 Date.now=realNow
 globalThis.fetch=realFetch
}

// Run the real value filter and rendered actions with isolated clocks and fixtures.
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
const doc={getElementById:()=>({}),documentElement:{dataset:{}}}
const js=['app','top-plays'].map(n=>read('src/'+n+'.js','utf8')).join(';\n')
const t=Date.parse('2026-12-25T17:00:00Z'),stamp=delta=>new Date(t+delta).toISOString()
const clock=class extends Date {static now(){return t}}
const engine=Function('document','Date','setTimeout','clearTimeout',js+';return TopPlays')(doc,clock,()=>0,()=>{})
const row={event:'nfl/44',market:'Moneyline',label:'Buffalo Bills',home:'Denver Broncos',homeAbbr:'DEN',away:'Buffalo Bills',awayAbbr:'BUF',match:'Buffalo at Denver',key:'b',price:-150,start:stamp(3600000),asof:stamp(-30000),p:.68,push:0,n:12}
const state={leagueId:'nfl',league:'NFL',rows:[row]}
const candidate=extra=>engine.candidate({...row,...extra},t)
assert(Math.abs(candidate({}).needed-.6)<1e-9)
assert.equal(candidate({}).target,-185)
assert(Math.abs(candidate({push:.1}).needed-.54)<1e-9)
assert(Math.abs(candidate({push:.1}).ev-(.68*5/3+.1-1))<1e-9)
assert.equal(candidate({p:.53}).target,101)
assert.equal(candidate({p:.47}).target,128)
for(const change of [{n:1},{start:stamp(0)},{asof:stamp(-180000)},{price:93},{p:NaN},{p:.92,push:.2},{push:-.01},{asof:stamp(5)}])assert.equal(candidate(change),undefined)
const rank=(rows,mode='value',feed)=>engine.rank({...state,rows},mode,feed,t).rows
assert.equal(rank([{...row,low:.58}]).length,0)
assert.equal(rank([{...row,p:.62}]).length,0)
assert.equal(rank([{...row,inSlip:true},{...row,logged:true}]).length,0)
const candidates=[row,{...row,p:.64},...['A','B','C','D'].map((event,i)=>({...row,event,p:.65+i*.02}))]
assert.deepEqual(rank(candidates).map(x=>x.event),['D','C','nfl/44'])
const split={start:stamp(3600000),home:'DEN Broncos',away:'BUF Bills',market:'moneyline',line:null,selection:'BUF Bills',bets:71,handle:54,price:-151}
const feed={checked:stamp(-120000),rows:[split]}
assert.equal(rank([row],'public',feed)[0].backing.bets,71)
assert.equal(rank([row],'public',{...feed,rows:[split,split]}).length,0)
assert.equal(rank([row],'public',{...feed,checked:stamp(-1200000)}).length,0)
for(const change of [{bets:49},{bets:102},{market:'spread'},{start:stamp(4600000)},{home:'Denver Nuggets'},{away:'BUF Other'},{selection:'DEN Broncos'}])assert.equal(rank([row],'public',{...feed,rows:[{...split,...change}]}).length,0)
const total={...row,key:'under',market:'Total',line:44.5}
const line={...split,market:'total',selection:'Under',line:44.5}
assert.equal(rank([total],'public',{...feed,rows:[line]}).length,1)
assert.equal(rank([total],'public',{...feed,rows:[{...line,line:45}]}).length,0)
const page=engine.view({...state,leagueId:'epl',upcoming:1,priced:1,rows:[{...row,label:'A < B',reason:'Model'}]})
assert(page.includes('A &lt; B')&&page.includes('Add to slip')&&!page.includes('undefined'))
console.log('Top plays passed ranking, distinct game, push, target price, freshness, matching and display checks.')

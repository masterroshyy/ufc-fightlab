// Pure tests against public quote fixtures. No network or persistent storage.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../src/'+file+'.js',import.meta.url),'utf8')
const esc=s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const h=Function('esc','am','grid',read('money-math')+';'+read('book-history')+';return BookHistory')(esc,n=>(n>0?'+':'')+n,(cols,rows)=>JSON.stringify([cols,rows]))
const t=Date.parse('2026-12-22T04:55:00Z'),day=86400000
const iso=n=>new Date(n).toISOString()
const f={id:'m',aid:'a',bid:'b',a:'A <tag>',b:'B'}
const key='m/a/b'
const market=(now,odds=[-125,110],book='DraftKings')=>({...f,book,asof:iso(now),odds})
const merge=(old,n,quotes=[],board=market(n))=>h.merge(old,{cards:[{date:iso(n+day),fights:[board]}]},{quotes},n)
const initial=merge(null,t,[market(t,[-150,128],'FanDuel')])
assert.equal(Object.keys(initial[key]).length,2)
assert.deepEqual(initial[key].DraftKings.daily,[[t,-125,110]])
assert.deepEqual(initial[key].FanDuel.changes,[[t,-150,128]])
const copy=JSON.stringify(initial)
const one=merge(initial,t+60000)
assert.equal(JSON.stringify(initial),copy)
assert.equal(one[key].DraftKings.daily.length,1)
assert.equal(one[key].DraftKings.changes.length,1)
assert.equal(one[key].DraftKings.daily[0][0],t+60000)
const changed=merge(one,t+120000,[],market(t+120000,[-145,130]))
assert.equal(changed[key].DraftKings.changes.length,2)
assert.equal(changed[key].DraftKings.daily.length,1)
assert(h.view(f,changed).includes('Intraday observations'))
assert.deepEqual(merge(changed,t+128000,[],market(t+119000,[-150,140])),changed)
const next=merge(changed,t+5*60000,[],market(t+5*60000,[-135,120]))
assert.equal(next[key].DraftKings.daily.length,2)
assert.equal(next[key].DraftKings.changes.length,3)
const gap=merge(next,t+3*day)
const html=h.view(f,gap)
assert(html.includes('Daily last prices')&&html.includes('FanDuel')&&html.includes('BookHistory.inspect'))
assert(html.includes('&lt;tag&gt;')&&!html.includes('<tag>'))
assert(!/NaN|Infinity|undefined/.test(html))
// Two subpaths. There is no solid or dotted bridge across a missing date.
const path=html.match(/<path d="([^"]+)"/)[1]
assert.equal((path.match(/M/g)||[]).length,2)
assert.equal((path.match(/L/g)||[]).length,1)
assert.equal(h.view({...f,bid:'new'},gap),'')
assert.deepEqual(merge(gap,t+4*day,[],{...market(t+4*day),bid:'new'})[key],undefined)
assert.deepEqual(h.merge(gap,{cards:[{date:iso(t),fights:[f]}]},null,t),{})
const invalid=[market(t-300001),market(t,[100,80]),market(t,[101,102,103]),{...market(t),manual:true},{...market(t),aid:'b'},market(t,[101,102],'__proto__')]
assert.deepEqual(merge({},t,invalid,f),{})
assert.deepEqual(merge({},t,[market(t,[-135,120])]),{})
assert.deepEqual(merge(initial,t+50000,[market(t+50000,[-135,120])]),initial)
let archive={}
for(let j=0;j<205;j++)archive=merge(archive,t+j*day/3,[],market(t+j*day/3,[-125-j,110+j]))
assert.equal(archive[key].DraftKings.changes.length,160)
assert(archive[key].DraftKings.daily.length<90)
assert.deepEqual(merge(archive,t+200*day,[],f),{})
const output={},cursor={style:{}},spots=[0,50,100].map(left=>({style:{left:left+'%'}}))
const input={dataset:{ticks:JSON.stringify(gap[key].DraftKings.daily)},value:0,setAttribute(){}}
input.parentElement={querySelectorAll:()=>spots,querySelector:s=>s==='input'?input:s==='output'?output:cursor}
h.inspect(input)
assert(output.innerHTML.includes('-145'))
h.seek({parentElement:input.parentElement,getBoundingClientRect:()=>({left:10,width:200})},{clientX:202})
assert.equal(cursor.style.left,'100%')
assert(output.innerHTML.includes('-125'))
console.log('Verified ET history, source isolation, conflict handling, retention, chart gaps and price inspection.')

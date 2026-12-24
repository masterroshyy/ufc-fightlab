import assert from 'node:assert/strict'
import worker from './test-client.mjs'
const resp=path=>worker.fetch(new Request('https://test/'+path),{},{})
const read=async path=>(await resp(path)).json()
const payload=await Promise.all(['markets','history'].map(n=>read('api/'+n)))
const script=await (await resp('app.js')).text()
const parts={},get=id=>parts[id]??={innerHTML:'',showModal(){this.open=true}}
const doc={querySelector:()=>null,getElementById:get}
const tests=`
;{[board,historyDB]=payload
const quotedBouts=board.cards.flatMap(c=>c.fights).filter(f=>f.odds)
const check=html=>assert.ok(html.length>500&&!/NaN|undefined|Invalid Date|Infinity/.test(html))
assert.equal(Object.values(priceSnapshots).flat().length,37)
for(const f of quotedBouts){
 const id=[f.id,f.aid,f.bid].join('-'),{ticks,days}=DailyLine.load(f,id)
 assert.ok(priceSnapshots[id].every(s=>/^https:/.test(s[3])))
 assert.ok(days.length>=2)
 assert.ok(ticks.length>1&&days.every((p,j)=>!j||p.day>days[j-1].day))
 assert.equal(days.at(-1).t,ticks.at(-1).t)
 assert.equal(days.at(-1).p,noVig(days.at(-1).q,0))
 check(FightLines.forPrice(f))
 console.log(f.a,'vs',f.b,days.length,'days',days.map(s=>s.q[0]).join(','))
}
let html=FightLines.view()
check(html)
assert.equal((html.match(/class="dc-spark"/g)||[]).length,quotedBouts.length)
assert(html.includes('Daily line movement'))
for(let i=0;i<quotedBouts.length;i++){
 FightLines.pick(i)
 check(el('dc-main').outerHTML)
 FightLines.detail(i)
 check(el('modal').innerHTML)
 assert(el('modal').innerHTML.includes('Daily prices and sources'))
}
for(const src of ['dk','bfo']){
 FightLines.source(src)
 check(el('movement').outerHTML)
 FightLines.detail(0)
 check(el('modal').innerHTML)
 assert.ok(el('modal').innerHTML.includes('endpoints'))
}
const k='demo'
board.daily[k]=[['2026-03-08T04:59:00Z',110,-130],['2026-03-08T05:00:00Z',105,-125],['2026-03-09T04:00:00Z',105,-125],['2026-03-16T04:00:00Z',120,-145]]
board.history[k]=[['2026-03-09T03:59:59Z',100,-120],['invalid',null,0]]
const result=DailyLine.load({},k,false)
assert.equal(result.days.length,4)
assert.equal(result.days[1].q[0],100)
const x={key:k,days:result.days,names:['<a>','Jane'],event:'Event',date:'2026-04-01'}
assert.equal(DailyLine.prepare(x,'7').rows.length,1)
assert.equal(DailyLine.prepare(x,'30').rows.length,4)
const plot=DailyLine.layout(DailyLine.prepare(x,'all'),2,'line')
assert.equal(plot.lines.length,2)
assert.equal(plot.lines[0].bridges.length,1)
assert.equal(plot.lines[0].runs[0].length,3)
assert.equal(plot.lines[0].pts[1][0],100/9)
html=DailyLine.create('main',x)
assert.ok(html.includes('stroke-dasharray')&&!html.includes('<a>'))
let current=0
const hair={hidden:true,style:{},querySelectorAll:()=>[]}
const pane={setAttribute:(k,v)=>{if(k==='aria-valuenow')current=v},getBoundingClientRect:()=>({left:0,width:90})}
el('dc-main').querySelector=selector=>selector==='.dc-plot'?pane:selector==='.dc-hair'?hair:{}
DailyLine.key('main',{key:'Home',preventDefault(){}})
assert.equal(current,1)
DailyLine.key('main',{key:'ArrowRight',preventDefault(){}})
assert.equal(current,2)
DailyLine.track('main',{currentTarget:pane,clientX:89})
assert.equal(current,4)
for(const [k,v] of [['metric','novig'],['side','2'],['period','7']]){
 DailyLine.set('main',k,v)
 check(el('dc-main').innerHTML)
}
console.log("Chart checks passed.")}
`
Function('document','payload','assert',script.slice(0,script.indexOf('function trimBoard'))+tests)(doc,payload,assert)

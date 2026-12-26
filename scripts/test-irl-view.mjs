import assert from 'node:assert/strict'
import fs from 'node:fs'

const read=k=>fs.readFileSync('src/'+k+'.js','utf8')
const listeners={}
const doc={getElementById:()=>({}),addEventListener:(name,fn)=>{listeners[name]=fn}}
const helpers=read('app').split('function mapData()')[0]
const render=Function('document',[helpers,read('irl-learn'),read('irl-view'),'return IRLView.render'].join(';\n'))(doc)
const head={title:'Home <script> vs Away',label:'NBA',start:'2026-02-01T22:00:00.000Z',capturedAt:'2026-02-01T19:03:00Z',summary:'Home 100 · Away 102',settledAt:'2026-02-02T01:50:00Z'}
const report={markets:{Moneyline:{n:12,hits:8,events:4,expected:7.8,rawExpected:6}},n:12,totalEvents:4}
const rows=[
 {market:'Moneyline',pick:'Hôme',matchup:'Home vs Away',p:.7,raw:.68,status:'miss',actual:'Away'},
 {market:'Moneyline',pick:'Away',matchup:'Home vs Away',p:.3,status:'hit',actual:'Away',secondary:true},
 {market:'Spread',pick:'Home +3.5',price:-105,p:.6,status:'hit',actual:'Home -2'},
 {market:'Total',pick:'Over 202',p:.52,status:'push',push:.04,actual:'202 total'},
 {market:'Conditional',pick:'Other',p:.73,status:'void',actual:'No contest'},
 {market:'Unconfirmed',pick:'Other',p:.53,status:'pending'},
 {market:'Score projection',pick:'Margin · Home',p:null,unit:'pts',estimate:2.3,observed:-2,error:-4.3,actual:'-2 pts',status:'measured'},
 {market:'Player prop',benchmark:true,stat:'points',pick:'P · Over 20.5',price:-120,p:.55,status:'hit',actual:'22 points'},
 {market:'Player prop',benchmark:true,secondary:true,stat:'points',pick:'P · Under 20.5',price:100,p:.45,status:'miss',actual:'22 points'},
 {market:'Player prop',benchmark:true,stat:'rebounds',pick:'P · Over 12.5',price:-120,p:.51,status:'miss',actual:'10 rebounds'},
 {market:'Player prop',benchmark:true,stat:'points',pick:'<img onerror=fail>',p:.66,status:'pending',actual:'Missing'}
]
const initial=JSON.stringify(rows)
const clean=html=>assert.doesNotMatch(html,/<script|<img|undefined|NaN|Infinity|Invalid Date/)
const missing=render({...head,rows:[],capturedAt:null},null,'javascript:void(0)')
assert.match(missing,/No pre-event forecast/)
assert.doesNotMatch(missing,/Brier|javascript|Forecast saved/)
clean(missing)
const html=render({...head,rows},report,'#irl/nba')
clean(html)
assert.equal(JSON.stringify(rows),initial)
for(const content of ['Compare to IRL','2 graded','50.0%','65.0%','-15.0 pp','0.325','Base 68.0%','DK -105','Push 4.0%','Δ -4.3','67.8%','12 picks','4 events','DraftKings player props','Home &lt;script&gt;','href="#irl/nba"'])assert.ok(html.includes(content),content)
const rowCount=html=>(html.match(/scope="row"/g)||[]).length
assert.equal(rowCount(html),rows.length)
assert.equal((html.match(/data-irl-group="market"/g)||[]).length,2)
assert.equal((html.match(/data-irl-group="stat"/g)||[]).length,2)
const nodes=new Map()
const filters=['q','type','market','status','matchup'].map(irlFilter=>({dataset:{irlFilter},value:'',focus(){}}))
const panel={
 querySelectorAll:q=>q==='[data-irl-filter]'?filters:[],
 querySelector(q){
  if(!nodes.has(q))nodes.set(q,{scrollIntoView(){},focus(){}})
  return nodes.get(q)
 }
}
const fire=(dataset,type='click')=>listeners[type]({type,target:{closest:()=>({dataset,closest:()=>panel})}})
const results=()=>panel.querySelector('[data-irl-results]').innerHTML
fire({irlMode:'band'})
assert.match(panel.querySelector('[data-irl-bars]').innerHTML,/70–80%/)
fire({irlGroup:'market',irlValue:'Moneyline'})
assert.equal(rowCount(results()),1)
assert.match(results(),/Hôme/)
fire({irlGroup:'band',irlValue:'6'})
assert.equal(rowCount(results()),1)
assert.match(results(),/Home \+3.5/)
fire({irlGroup:'stat',irlValue:'points'})
assert.equal(rowCount(results()),1)
assert.match(results(),/P · Over 20.5/)
fire({irlReset:''})
assert.equal(rowCount(results()),rows.length)
filters[1].value='alternative'
fire(filters[1].dataset,'change')
assert.equal(rowCount(results()),1)
assert.match(results(),/Other outcomes/)
fire({irlReset:''})
filters[0].value='home'
fire(filters[0].dataset,'input')
assert.match(results(),/Hôme/)
filters[0].value='no such record'
fire(filters[0].dataset,'input')
assert.match(results(),/No forecasts match/)
for(const example of [[rows[10]],[rows[0]],[rows[2]],[rows[6]],rows.slice(7),[{...rows[0],p:1}]]){
 const out=render({...head,rows:example},null,'#irl')
 clean(out)
 assert.equal(rowCount(out),example.length)
}
console.log('IRL report checks passed for grading, charts, projections, benchmarks, filtering and empty states.')
const historical=Function('document','db',[helpers,'historyDB=db',read('irl-view'),'return IRLView.render'].join(';\n'))(doc,JSON.parse(fs.readFileSync('src/history.json','utf8')))
const db=JSON.parse(fs.readFileSync('src/history.json','utf8'))
const card=historical({id:'stats-'+db.events.at(-1).id,league:'ufc',title:db.events.at(-1).name,rows:[]},null,'#irl/ufc')
clean(card)
assert.match(card,/Recorded fight results/)
assert.match(card,/boutDetail\(/)
assert.match(card,/No pre-event forecast/)
assert.doesNotMatch(card,/Brier|Hit rate|How UFC forecasts adapt/)
assert.equal(rowCount(card),db.fights.filter(f=>f.e===db.events.length-1).length)
console.log('Historical card shows actual outcomes only.')

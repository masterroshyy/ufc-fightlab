// Execute the emitted pool worker and compare it to the synchronous
// reference. Exercise cancellation on navigation, input and tab changes.
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {harness,element,wait} from './engine-fixture.mjs'
import {Worker as Thread} from 'node:worker_threads'
let launched=0,finished=0
class Worker {
 constructor(url){this.code=globalThis.fetch(url).then(r=>r.text())}
 async postMessage(data){
  launched++
  const code=await this.code
  if(this.done)return
  this.thread=new Thread(`const {parentPort}=require('node:worker_threads'); const self={postMessage:data=>parentPort.postMessage(data)}; parentPort.on('message',data=>self.onmessage({data})); `+code,{eval:true})
  this.thread.on('message',data=>this.onmessage({data}))
  this.thread.on('error',e=>{throw e})
  this.thread.postMessage(data)
 }
 terminate(){finished++;this.done=true;this.thread?.terminate()}
}
const ui=harness({Worker})
ui.open()
await flush()
wait.shift().reply({slips:[]})
await flush()

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
ui.Engine.poolTrials(1000000)
const start=performance.now();ui.Engine.runPool()
const duration=performance.now()-start
assert.equal(launched,1)
assert.match(element('poolOut').innerHTML,/Running/)
assert.equal(ui.Engine.lastRun,null)
while(!ui.Engine.lastRun&&performance.now()-start<15000)await sleep(10)
assert.equal(finished,1)
const bigReply=ui.Engine.lastRun
console.log('1M trials dispatched in',duration.toFixed(1),'ms, completed in',(performance.now()-start).toFixed(1),'ms')
ui.Engine.poolTrials(1000000);ui.Engine.runPool();ui.Engine.poolTrials(1000)
assert.equal(finished,2)
ui.Engine.runPool()
const small=ui.Engine.lastRun
await sleep(500);assert.deepEqual(ui.Engine.lastRun,small)
console.log('Cancelled superseded job and kept 1k result')
const big=1000000
const n=10000

// Closing a tab cancels immediately. A queued reply must remain inert.
ui.Engine.poolTrials(big);ui.Engine.runPool()
ui.Engine.betsTab('metrics')
assert.equal(finished,3)
assert.equal(ui.Engine.pool.results,null)
await sleep(50)
ui.Engine.betsTab('place')
assert.equal(ui.Engine.pool.results,null)
ui.Engine.poolTrials(n);ui.Engine.runPool()
ui.Engine.betsTab('results')
assert.equal(finished,4)
assert.equal(ui.Engine.pool.results,null)
ui.Engine.betsTab('place')
async function failedRun(Worker,runs=n){
 const f=harness({Worker})
 f.open();await flush();f.Engine.poolTrials(runs);f.Engine.runPool();await flush()
 return f.Engine.lastRun
}
assert.deepEqual(bigReply,await failedRun(undefined,big))
const ref=await failedRun(undefined)
assert.ok(Number.isFinite(ref.pProfit))
assert.deepEqual(await failedRun(class {constructor(){throw new Error('Blocked by policy')}}),ref)
assert.deepEqual(await failedRun(class {postMessage(){queueMicrotask(()=>this.onerror({}))}terminate(){}}),ref)
let late
const f=harness({Worker:class {postMessage(){late=this}terminate(){}}})
f.open();await flush();f.Engine.poolTrials(n);f.Engine.runPool();f.leave()
late.onmessage({data:{}})
assert.equal(f.Engine.pool.results,null)
assert.equal(f.Engine.lastRun,null)
console.log('Metrics/Paper results cancellation, view change, worker construction/runtime error fallback passed')

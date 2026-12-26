// Test the actual animation embedded in the picker and signed-in dashboard.
// A recording context validates model geometry without a graphics dependency.
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'
import client,{config,mockBucket} from './test-client.mjs'

const page=await (await worker.fetch(new Request('https://test/'),{...config(),BUCKET:mockBucket()},{})).text()
const home=await (await client.fetch(new Request('https://test/'),{},{})).text()
const script=html=>html.match(/<script>(\/\/ Shared timeline[\s\S]+?)<\/script>/)?.[1]
const source=script(page)
assert.ok(source&&source===script(home))
for(const html of [page,home]){
 assert.match(html,/prefers-reduced-motion:no-preference/)
 assert.match(html,/fl-avatar\[moving\] > canvas/)
}
assert.equal(page.match(/<fl-avatar class="portrait">/g).length,3)
assert.match(page,/<fl-avatar id="selected-picture">/)
assert.match(home,/<div class="fl-aura"><img /)
assert.doesNotMatch(home,/<fl-avatar class="fl-aura">/)
const arrival=home.split('#fl-arrival{display:none}')[1].split('</style>')[0]
assert.match(arrival,/#fl-arrival\.show\{[^}]*display:block/)
for(const animation of ['fl-lap','fl-homer','fl-route','fl-wide','fl-out'])assert.ok(arrival.includes('@keyframes '+animation+'{'))
assert.doesNotMatch(arrival.slice(arrival.indexOf('@keyframes')),/filter:|stroke-dashoffset:|mask-image:/)
class Path2D{
 moveTo(x,y){if(!Number.isFinite(x+y))throw Error('Nonfinite vertex')}
 lineTo(x,y){this.moveTo(x,y)}
}
const {portraits:renderer,drawRicochet,ricochetTime}=Function('Path2D',source.slice(source.indexOf('// A closed fist'),source.indexOf(' const reduced='))+';return {portraits,drawRicochet,ricochetTime}')(Path2D)
assert.deepEqual(Object.keys(renderer),['triage','chris','zach'])
function sample(draw,phase){
 const points=[]
 let depth=0
 const noop=()=>{},gradient=()=>({addColorStop:noop})
 const add=(...args)=>{for(const v of args)points.push(Math.round(v*1000))}
 const ctx={lineTo:add,moveTo:add,arc:add,translate:add,rotate:add,scale:add,fillRect:add,ellipse:add,beginPath:noop,closePath:noop,clip:noop,stroke:noop,fill:noop,
  save(){depth++},restore(){depth--},createLinearGradient:gradient,createRadialGradient:gradient}
 draw(ctx,phase)
 assert.ok(points.length>500&&points.every(Number.isFinite))
 assert.equal(depth,0)
 return points
}
for(const [name,[draw]] of Object.entries(renderer)){
 const initial=sample(draw,0)
 assert.deepEqual(sample(draw,1),initial,name+' loop seam')
 assert.notDeepEqual(sample(draw,.25),initial,name+' motion')
 for(let i=1;i<60;i++)sample(draw,i/60)
}
// At a handoff the three meshes must draw the same geometry as the
// corresponding individual frames. Check later passes too, because each
// model loops at its own rate and can be in a completely different pose.
const hold=ricochetTime(6000).held
assert.equal(hold,5210)
for(const ms of [0,100,350,699,700,1500,5120,5300,5700,5999,6000]){
 const speed=(ricochetTime(ms+.01).held-ricochetTime(ms-.01).held)/.02
 assert.ok(Math.abs(speed-ricochetTime(ms).weight)<1e-6,'clock and pose diverged at '+ms)
}
for(const vertical of [false,true])for(const elapsed of [7100,68690,130280,191870,253460,315050]){
 for(const time of [0,6]){
  const clock=elapsed+(time===0?0:6000-hold)
  const solo=sample(ctx=>{
   for(const [i,[draw,period]] of Object.values(renderer).entries()){
    ctx.save();ctx.translate(i*580,0);ctx.rotate(0);ctx.scale(1,1)
    if(vertical)ctx.rotate(-Math.PI/2)
    ctx.translate(-256,-256)
    draw(ctx,(clock%period)/period,-1,false,vertical,vertical)
    ctx.restore()
   }
  })
  const joined=sample(ctx=>drawRicochet({...ctx,rect(){}},time,580,1160,vertical,vertical,clock))
  assert.ok(joined.length===solo.length&&joined.every((p,i)=>Math.abs(p-solo[i])<=1),
   'different poses at '+time+' seconds, clock '+clock+', vertical '+vertical)
 }
}
console.log('Ricochet geometry and speed match at both ends across six passes in each layout.')
let Avatar,resize,intersect,tick,change
const reduced={matches:true,addEventListener(_,f){change=f}}
class Observer{observe(){} unobserve(){}}
const env={Path2D,
 window:{customElements:true,IntersectionObserver:true,ResizeObserver:true,requestAnimationFrame:true,matchMedia:true},
 customElements:{get(){},define(_,ctor){Avatar=ctor}},HTMLElement:class{},
 IntersectionObserver:class extends Observer{constructor(f){super();intersect=f}},
 ResizeObserver:class extends Observer{constructor(f){super();resize=f}},
 document:{addEventListener(){},createElement(){return {setAttribute(){},getContext(){return {canvas:this,setTransform(){}}}}}},
 devicePixelRatio:2,matchMedia:()=>reduced,
 requestAnimationFrame(fn){tick=fn;return 1},cancelAnimationFrame(){tick=null}
}
Function(...Object.keys(env),source)(...Object.values(env))
const target=Object.assign(new Avatar(),{isConnected:true,appendChild(){},removeAttribute(){}})
target.connectedCallback()
resize([{target,contentRect:{width:150}}])
assert.equal(target.ctx.canvas.height,300)
intersect([{target,isIntersecting:true}]);assert.ok(!tick)
reduced.matches=false;change();assert.ok(tick)
intersect([{target,isIntersecting:false}]);assert.ok(!tick)
intersect([{target,isIntersecting:true}]);assert.ok(tick)
target.disconnectedCallback();assert.ok(!tick)
console.log('Three distinct animated meshes, matching loop endpoints, screen visibility and reduced motion passed.')

// Draw the real composited timeline with a virtual display clock. Include
// the same size and density changes as a phone rotating into landscape.
assert.match(page,/<canvas id="fl-relay"[^>]*hidden aria-hidden="true"/)
assert.match(page,/#fl-relay\{[^}]*pointer-events:none/)
assert.deepEqual(Object.values(renderer).map(v=>v[1]),[17000,20000,25000])
function exercise(){
 let Element,measure,observe,resizeGroup,paint,onReduce,visibility
 let narrow=true,overdraw=0,invalid=0,paints=0
 const noop=()=>{},gradient=()=>({addColorStop:noop})
 function canvas(layer=false){
  const surface={hidden:true,style:{},setAttribute:noop,ink:false}
  let depth=0
  function point(x,y){if(!Number.isFinite(x)||!Number.isFinite(y))invalid++}
  const ctx={canvas:surface,moveTo:point,lineTo:point,arc:point,ellipse:point,translate:point,quadraticCurveTo:point,
   fillRect:point,rect:point,beginPath:noop,fill:noop,closePath:noop,clip:noop,rotate:noop,scale:point,
   clearRect(){surface.ink=false;if(!layer)paints++},stroke(){surface.ink=true;if(layer)overdraw++},
   save(){depth++},restore(){assert.ok(depth>0);depth--},
   createLinearGradient:gradient,createRadialGradient:gradient,
   setTransform(a,b,c,d,x,y){this.transform=[a,b,c,d,x,y]}}
  surface.getContext=()=>ctx;surface.depth=()=>depth
  return surface
 }
 const cards=[],layer=canvas(true)
 const group={querySelectorAll:()=>cards,querySelector:()=>null,getBoundingClientRect:()=>({left:0,top:0})}
 layer.parentElement=group
 const preference={matches:false,addEventListener(_,cb){onReduce=cb}}
 const mock={...env,devicePixelRatio:3,matchMedia:()=>preference,
  customElements:{get(){},define(_,ctor){Element=ctor}},
  document:{hidden:false,createElement:()=>canvas(),getElementById:id=>id==='fl-relay'?layer:null,
   addEventListener(name,f){if(name==='visibilitychange')visibility=f}},
  ResizeObserver:class extends Observer{constructor(f){super();this.f=f}observe(el){if(el===group)resizeGroup=this.f;else measure=this.f}},
  IntersectionObserver:class extends Observer{constructor(f){super();observe=f}},
  requestAnimationFrame(cb){paint=cb;return 1},cancelAnimationFrame(){paint=null}}
 // Custom elements are upgraded by the browser after the group has been read.
 const names=['triage','chris','zach']
 for(const [i,name] of names.entries()){
  const card={isConnected:true,appendChild:noop,classList:{contains:()=>true},
   closest:()=>({dataset:{account:name}}),setAttribute(){this.moving=true},hasAttribute(){return this.moving},removeAttribute(){this.moving=false},
   getBoundingClientRect(){
    const width=narrow?126:228,left=narrow?1:1+254*i,top=narrow?1+144*i:1
    return {left,top,width,height:width,right:left+width,bottom:top+width}
   }}
  cards.push(card)
 }
 Function(...Object.keys(mock),source)(...Object.values(mock))
 for(const card of cards){Object.setPrototypeOf(card,Element.prototype);card.connectedCallback()}
 const size=()=>measure(cards.map(target=>({target,contentRect:target.getBoundingClientRect()})))
 const visible=flag=>observe(cards.map(target=>({target,isIntersecting:flag})))
 size();visible(true)
 assert.equal(cards[0].ctx.canvas.width,378)
 let ms=0
 function until(end){
  while(ms<=end){
   assert.ok(paint,'animation should still be scheduled')
   paint(ms)
   assert.ok(cards.every(c=>c.moving&&c.ctx.canvas.depth()===0),'card failed to draw at '+ms)
   assert.equal(layer.depth(),0);ms+=50
  }
 }
 // Ricochet moves the actual models onto one stage. The original relay
 // keeps the portraits in their cards and passes light between them.
 const opacity=canvas=>canvas.style.visibility==='hidden'?0:Number(canvas.style.opacity||1)
 function checkScene(scene){
  assert.equal(layer.hidden,scene==='solo',scene+' stage visibility at '+(ms-50))
  if(scene!=='solo')assert.ok(layer.ink&&opacity(layer)===1,scene+' stage should contain drawing')
  for(const {ctx:{canvas}} of cards){
   if(scene==='ricochet')assert.equal(opacity(canvas),0,'in-flight portrait must not be duplicated')
   else assert.ok(canvas.ink&&opacity(canvas)===1,scene+' should restore each portrait at '+(ms-50))
  }
 }
 until(7050);checkScene('solo')
 until(7100);checkScene('ricochet')
 until(7250);checkScene('ricochet')
 until(8250);checkScene('ricochet')
 assert.ok(layer.height>layer.width&&layer.getContext().transform[1]>0)
 const firstPunch=overdraw,held=paints
 until(9450)
 assert.equal(held,paints,'fully hidden portraits should skip redundant draws')
 narrow=false;resizeGroup();size();until(9910)
 assert.equal(cards[0].ctx.canvas.width,296,'bound tablet resolution after sustained 50 ms frames')
 checkScene('ricochet')
 assert.ok(overdraw>firstPunch&&layer.width>layer.height&&layer.getContext().transform[0]>0)
 const rebound=overdraw
 until(12100);checkScene('ricochet');assert.ok(overdraw>rebound)
 until(13050);checkScene('ricochet')
 until(13100);checkScene('solo')
 mock.document.hidden=true;visibility();assert.equal(paint,null)
 mock.document.hidden=false;visibility();until(43300);checkScene('solo')
 // The original starts at 43.1 s. Its first spark appears 430 ms later.
 const afterFirst=overdraw
 until(43700);checkScene('relay');assert.ok(overdraw>afterFirst)
 const beforePass=paints,pass=overdraw
 until(45200);checkScene('relay');assert.ok(overdraw>pass)
 narrow=true;resizeGroup();size();until(45800);checkScene('relay')
 assert.ok(layer.height>layer.width&&layer.getContext().transform[1]>0)
 const orbit=overdraw
 until(48100);checkScene('relay');assert.ok(overdraw>orbit)
 assert.ok(paints-beforePass<3*(48100-43700)/50-100,'inactive cards should reuse their frames')
 until(49000);checkScene('solo')
 until(79050);checkScene('solo')
 until(80300);checkScene('ricochet')
 preference.matches=true;onReduce()
 assert.ok(layer.hidden&&!paint&&cards.every(c=>!c.moving))
 preference.matches=false;onReduce();until(80700);checkScene('ricochet')
 visible(false);assert.ok(layer.hidden&&!paint)
 // The initially hidden passcode form has no data-account until selection.
 const form={dataset:{}}
 const choice=Object.assign(new Element(),{isConnected:true,appendChild:noop,
  closest:()=>form.dataset.account?form:null,classList:{contains:()=>false},
  setAttribute(){this.moving=true},hasAttribute(){return this.moving},removeAttribute(){this.moving=false}})
 choice.connectedCallback()
 for(const account of names){
  form.dataset.account=account
  measure([{target:choice,contentRect:{width:100}}])
  observe([{target:choice,isIntersecting:true}])
  paint(ms);ms+=50
  assert.ok(choice.moving&&choice.accountNode.dataset.account===account&&layer.hidden)
  observe([{target:choice,isIntersecting:false}])
  assert.ok(!paint&&!choice.moving)
 }
 assert.equal(invalid,0)
}
exercise()
console.log('Ricochet, original relay and Ricochet again, phone rotation, solo recovery, paused tabs and live Reduce Motion passed.')

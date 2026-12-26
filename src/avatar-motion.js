// Shared timeline across the picker, passcode screen and account
// control. Only paint visible portraits. Keep the original still as fallback.
;(()=>{
 if(!window.customElements||!window.IntersectionObserver||!window.ResizeObserver||
    !window.requestAnimationFrame||!window.matchMedia||customElements.get('fl-avatar'))return
 /* MODELS */
 const portraits={triage:[drawGlove,17000],chris:[drawHelmet,20000],zach:[drawBaseball,25000]}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const visible=new Set()
 let relay=makeRelay(document.getElementById?.('fl-relay'))
 let frame=0,arrival=document.getElementById?.('fl-arrival')?.finished
 let previous=null,elapsed=0,showTime=0,nextShow=7100,deadline=0
 let ricochet=true
 let samples=0,slowFrames=0,economy=false
 // When another profile has the spotlight, reuse this card's exact resting
 // frame. Each active movement is still drawn at the display cadence.
 function resting(id,t){
  if(t<.5||t>=5.1)return false
  if(id==='triage')return t>=1.62
  if(id==='chris')return t<1.19||t>=2.72
  return t<2.12||t>=4.94
 }
 arrival?.then(()=>{arrival=null;schedule()})
 function schedule(){
  if(arrival||reduced.matches||document.hidden||!visible.size){
   cancelAnimationFrame(frame);frame=0;previous=null;deadline=0
   if(reduced.matches){
    relay?.hide()
    for(const host of visible){host.parked=false;host.removeAttribute('moving')}
   }
   return
  }
  if(!frame)frame=requestAnimationFrame(paint)
 }
 // The time removed is the integral of the transition weight. All three
 // clocks enter and leave at normal speed and only pause during the rally.
 function held(t){
  if(t<0)return 0
  if(ricochet)return ricochetTime(t).held
  if(t<500)return t*t/1000
  if(t<5100)return t-250
  if(t<5800)return t-250-(t-5100)**2/1400
  return 5200
 }
 function paint(ms){
  frame=0
  if(ms<deadline-1){schedule();return}
  const compactOnly=visible.size===1&&visible.values().next().value.size<=48
  const interval=1000/(compactOnly?30:60)
  deadline=deadline>ms-interval?deadline+interval:ms+interval
  const delta=previous===null?0:Math.min(80,Math.max(0,ms-previous))
  previous=ms
  // Small screens benefit from a coarser mesh with slightly heavier wires.
  // Opt into that tier on a large screen only after sustained missed frames.
  if(!economy&&visible.size===3&&delta>0){
   if(delta>25)slowFrames++
   if(++samples===36){
    if(slowFrames>=18){
     economy=true
     for(const host of visible)fit(host)
     relay?.invalidate()
    }
    samples=slowFrames=0
   }
  }
  let t=-1,vertical=false
  if(relay&&relay.cards.every(host=>host.size&&visible.has(host))){
   const before=showTime-nextShow
   showTime+=delta
   const now=showTime-nextShow
   elapsed+=delta-(held(now)-held(before))
   if(now>=(ricochet?6000:5800)){
    nextShow+=36000
    ricochet=!ricochet
    relay.hide()
   }
   else if(now>=0&&relay.prepare(economy,ricochet)){
    t=now/1000
    vertical=relay.vertical
   }
  }else{
   elapsed+=delta
   // Leaving the selector mid-pass must never leave a ghost on the PIN form.
   if(relay){
    relay.hide()
    if(showTime>=nextShow)nextShow=showTime+7100
   }
  }
  for(const host of visible){
   if(!host.isConnected||!host.size)continue
   // The passcode form acquires its account only after a card is tapped.
   host.accountNode??=host.closest?.('[data-account]')
   const account=host.accountNode?.dataset.account
   const model=portraits[account]
   if(!model)continue
   const [draw,period]=model
   // During the rally the visible meshes are drawn once on the shared
   // surface. Keep an up-to-date fallback only when first attaching.
   if(host.portrait&&ricochet&&t>=0&&host.hasAttribute('moving'))continue
   const parked=host.portrait&&!ricochet&&resting(account,t)
   if(parked&&host.parked)continue
   host.parked=parked
   const phase=(elapsed%period)/period
   // Under prolonged load, slow ambient turns move less than a pixel in
   // two frames. Keep prioritizing the punch, assembly, pitch and relay.
   if(economy&&t<0&&ms-host.lastDraw<32){
    const sec=phase*period/1000
    if((account==='triage'&&(sec<.32||sec>5&&sec<5.72||sec>7.6&&sec<8.03||sec>11.99&&sec<12.71||sec>15.98&&sec<16.42))||
       (account==='chris'&&(sec>6.63&&sec<8||sec>11.33&&sec<11.78))||
       (account==='zach'&&sec>13.97&&sec<15.1))continue
   }
   host.lastDraw=ms
   const ctx=host.ctx
   try{
    ctx.save()
    ctx.clearRect(0,0,512,512)
    draw(ctx,phase,host.portrait&&!ricochet?t:-1,host.size<=48,vertical,economy||host.size<152)
    if(!host.hasAttribute('moving'))host.setAttribute('moving','')
   }catch{
    host.removeAttribute('moving')
    visible.delete(host)
   }finally{ctx.restore()}
  }
  if(t>=0&&relay){
   try{relay.draw(t,ricochet,economy,elapsed)}catch{relay.hide();relay=null}
  }
  schedule()
 }
 function fit(host){
  // Bound raster work as well as geometry. Keep native Retina density when
  // it is sustainable, reducing the backing store only on missed frames.
  const density=Math.min(3,Math.max(1,devicePixelRatio||1))
  const ratio=economy&&host.portrait?Math.min(density,host.size<152?1.7:1.3):density
  const px=Math.min(512,Math.max(90,Math.round(host.size*ratio)))
  const canvas=host.ctx.canvas
  if(canvas.width!==px||canvas.height!==px){
   host.parked=false
   host.lastDraw=-Infinity
   canvas.width=canvas.height=px
   host.ctx.setTransform(px/512,0,0,px/512,0,0)
  }
 }
 const bounds=new ResizeObserver(records=>{
  for(const {target:host,contentRect} of records){
   if(host.portrait)relay?.invalidate()
   if(!host.isConnected)continue
   host.size=contentRect.width
   if(!host.size)continue
   fit(host)
  }
  schedule()
 })
 const view=new IntersectionObserver(records=>{
  for(const {target:host,isIntersecting} of records){
   if(isIntersecting&&host.isConnected)visible.add(host)
   else{
    host.parked=false;visible.delete(host);host.removeAttribute('moving')
    if(host.portrait)relay?.hide()
   }
  }
  schedule()
 })
 customElements.define('fl-avatar',class extends HTMLElement{
  connectedCallback(){
   if(!this.ctx){
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-hidden','true')
    this.ctx=canvas.getContext('2d')
    if(!this.ctx)return
    this.appendChild(canvas)
   }
   this.lastDraw=-Infinity
   this.accountNode=this.closest?.('[data-account]')
   this.portrait=!!this.classList?.contains('portrait')
   bounds.observe(this);view.observe(this)
  }
  disconnectedCallback(){
   visible.delete(this);bounds.unobserve(this);view.unobserve(this);schedule()
  }
 })
 document.addEventListener('visibilitychange',schedule)
 reduced.addEventListener?.('change',schedule)
})()

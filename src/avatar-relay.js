// Cross-card choreography. One transparent canvas spans just the band of
// portraits. Local +x runs from glove to ball, even in the stacked layout.
function makeRelay(canvas){
 if(!canvas)return null
 const group=canvas.parentElement, cards=Array.from(group.querySelectorAll('fl-avatar.portrait'))
 if(cards.length!==3||group.querySelector('.profile:disabled'))return null
 const ctx=canvas.getContext('2d')
 if(!ctx)return null
 const {PI,sin,cos,min,max}=Math,tau=2*PI
 const unit=x=>min(1,max(0,x)),smooth=x=>{x=unit(x);return x*x*(3-2*x)}
 let dirty=true,vertical=false,ratio,width,height,A,B,C,spanning=false
 let anchorX,anchorY,edge
 let punch,hit,launch
 function measure(economy,ricochet){
  const base=group.getBoundingClientRect(),rects=cards.map(el=>el.getBoundingClientRect())
  const first=rects[0],last=rects[2]
  if(!first.width||!last.width)return false
  vertical=last.top-first.top>last.left-first.left
  edge=first.width
  // Keep the entire flight out of the account names. Captions are below
  // the art in the row and to its right in the column.
  // Retain the portraits' actual pixel density. A rounded canvas drawn
  // at a different CSS size otherwise nudges the wire grids at the join.
  const margin=Math.min(12,edge*.055)
  ratio=ricochet?cards[0].ctx.canvas.width/edge:
   Math.min(economy?1.5:2.5,devicePixelRatio||1,1728/(2*margin+Math.max(last.right-first.left,last.bottom-first.top)))
  const pad=Math.ceil(margin*ratio)/ratio
  const left=first.left-base.left-pad
  const top=(vertical?first.top:Math.max(...rects.map(r=>r.top)))-base.top-pad
  anchorX=first.left-base.left+edge/2
  anchorY=top+pad+first.height/2
  canvas.width=Math.ceil(((vertical?edge:last.right-first.left)+2*pad)*ratio)
  canvas.height=Math.ceil(((vertical?last.bottom-first.top:first.height)+2*pad)*ratio)
  width=canvas.width/ratio
  height=canvas.height/ratio
  Object.assign(canvas.style,{width:width+'px',height:height+'px',left:left+'px',top:top+'px'})
  // Coordinates in units of a single 512 x 512 portrait, origin at glove.
  const scale=ratio*edge/512,ox=(pad+edge*.5)*ratio,oy=(pad+first.height*.5)*ratio
  if(vertical)ctx.setTransform(0,scale,-scale,0,ox,oy)
  else ctx.setTransform(scale,0,0,scale,ox,oy)
  ctx.lineCap='round';ctx.lineJoin='round'
  const along=vertical?'top':'left'
  A=0;B=(rects[1][along]-first[along])*512/edge;C=(last[along]-first[along])*512/edge
  // Launch at the forward pad of the closed fist in either orientation.
  punch=vertical?[204,-20]:[185,-36]
  hit=vertical?[B-202,-21]:[B-214,46]
  launch=vertical?[B+158,36]:[B+204,-19]
  dirty=false
  return true
 }
 const ruby=['#ff305d','#ff889c','#fff4f0'],silver=['#98b5e5','#deeaff','#ffffff'],gold=['#ffac27','#ffdc77','#fffce4']
 function stroke(color,w,alpha){
  ctx.globalAlpha=unit(alpha);ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
 }
 function halo(x,y,r,palette,strength){
  if(strength<=0||r<=0)return
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,palette[2]);g.addColorStop(.15,palette[1]+'d0')
  g.addColorStop(.4,palette[0]+'80');g.addColorStop(1,palette[0]+'00')
  ctx.fillStyle=g;ctx.globalAlpha=unit(strength);ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 function spark(x,y,r,palette,a){
  halo(x,y,r*4,palette,a*.7)
  halo(x,y,r,palette,a)
  ctx.beginPath();ctx.moveTo(x-r*1.25,y);ctx.lineTo(x+r*1.25,y)
  stroke(palette[1],3,a*.65);stroke(palette[2],1.4,a)
 }
 function ripple(x,y,p,palette,octagon=false){
  if(p<0||p>1)return
  const r=12+199*(1-(1-p)**2),a=(1-p)**2
  halo(x,y,r+65,palette,.48*a)
  for(let i=0;i<2;i++){
   const rad=r*(1-i*.22)
   ctx.beginPath()
   if(octagon){
    for(let j=0;j<8;j++){
     const u=(j+.5)*PI/4
     ctx.lineTo(x+rad*cos(u),y+rad*sin(u))
    }
    ctx.closePath()
   }else ctx.arc(x,y,rad,0,tau)
   stroke(palette[0],9,.23*a);stroke(palette[1],2.8,.89*a)
  }
 }
 // Rounded prolate panel, revolving laces and a progressively shorter
 // nose. The final outline matches the diameter of the incoming baseball.
 function pass(x,y,angle,p){
  const k=smooth((p-.58)/.4),a=51-14*k,b=25+12*k
  const palette=k<.45?silver:gold
  halo(x,y,86,palette,.57)
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.translate(x,y);ctx.rotate(angle)
  ctx.beginPath()
  for(let i=0;i<=44;i++){
   const u=tau*i/44
   ctx.lineTo(a*cos(u),b*sin(u)*(1-.31*(1-k)*cos(u)**2))
  }
  ctx.closePath();ctx.globalAlpha=1;ctx.fillStyle='#121521';ctx.fill()
  stroke(palette[1],4.2,.99)
  ctx.clip()
  for(let i=0;i<5;i++){
   const u=tau*(1.4*p+i/5)
   if(cos(u)<0)continue
   const offset=sin(u)*b
   ctx.beginPath();ctx.moveTo(-a,0);ctx.quadraticCurveTo(0,offset*2,a,0)
   stroke(palette[1],2.7,.9)
   if(i===0||i===2){
    ctx.beginPath()
    for(let n=-2;n<=2;n++){
     const v=n*.16,dy=offset*(1-v*v)
     ctx.moveTo(a*v,dy-5);ctx.lineTo(a*v,dy+5)
    }
    stroke(palette[2],2.8,.94)
   }
  }
  ctx.restore()
 }
 function flight(start,end,p,football){
  if(p<0||p>1.32)return
  const dx=end[0]-start[0],dy=end[1]-start[1],bend=football?106:20
  const px=u=>start[0]+u*dx, py=u=>start[1]+dy*u-bend*sin(PI*u)
  const front=min(1,p),back=max(0,p-.61),alpha=1-smooth((p-1)/.32)
  const palette=football?(p<.8?silver:gold):ruby
  // Two helices around a luminous filament. Taper both at the source and
  // destination so that the wire actually lands on the facemask and ball.
  const trail=ctx.createLinearGradient(start[0],0,end[0],0)
  trail.addColorStop(0,palette[0]+'20')
  trail.addColorStop(.5,football?silver[1]:ruby[0])
  trail.addColorStop(1,football?gold[1]:silver[2])
  for(let line=-1;line<=1;line++){
   ctx.beginPath()
   for(let i=0;i<=32;i++){
    const v=i/32,u=back+(front-back)*v
    const wave=line*sin(u*15-p*9)*sin(PI*u)*(football?29:24)
    ctx.lineTo(px(u),py(u)+wave)
   }
   stroke(trail,line?8:22,alpha*(line?.12:.22))
   stroke(trail,line?2.5:6,alpha*(line?.92:1))
   if(!line)stroke(palette[2],2.25,.88*alpha)
  }
  if(p>=1)return
  const x=px(p),y=py(p)
  if(football){
   ctx.save();ctx.translate(x,y)
   const scale=.1+.9*smooth(p/.18)
   ctx.scale(scale,scale)
   pass(0,0,Math.atan2(dy-PI*bend*cos(p*PI),dx),p)
   ctx.restore()
  }else{
   spark(x,y,34,ruby,1)
   for(let i=0;i<3;i++){
    const a=1-i*.31
    ctx.beginPath();ctx.ellipse(x-i*15,y,11,43-8*i,0,-1.37,1.37)
    stroke(ruby[0],13,.23*a);stroke(ruby[2],3.2,a)
   }
  }
 }
 function orbit(t){
  const p=unit(t/1.95),grow=1-(1-unit(p*1.54))**3
  const opacity=(1-smooth((p-.55)/.45))*smooth(p/.09)
  if(opacity<=0)return
  // The far end stays at Zach, while the near end travels back through
  // the other two centres. The final orbit embraces all three portraits.
  const center=C*(1-grow*.5),rx=180+(C*.5+40)*grow,ry=122+63*grow
  const tilt=-.23+.32*smooth(p/.9)
  const ca=cos(tilt),sa=sin(tilt)
  ctx.save();ctx.translate(center,0);ctx.rotate(tilt)
  for(let i=0;i<3;i++){
   const r=rx-i*8,h=ry-i*11,alpha=opacity*(i===0?.88:.34)
   const angle=PI+tau*(p*1.12+i*.43)
   ctx.beginPath();ctx.ellipse(0,0,r,h,0,0,tau)
   stroke(gold[0],10,.15*alpha);stroke(gold[1],i===0?3.25:1.65,alpha)
   if(i===2)continue
   for(let j=0;j<6;j++){
    ctx.beginPath();ctx.ellipse(0,0,r,h,0,angle-(j+1)*.11,angle-j*.11)
    stroke(gold[2],4-j*.4,(1-j/6)*alpha)
   }
   spark(r*cos(angle),h*sin(angle),24, gold,alpha)
  }
  ctx.restore()
  const tip= center-rx*ca
  for(const x of [A,B,C]){
   const sweep=1-unit(Math.abs(x-tip)/235)
   if(sweep>0)halo(x,-rx*sa,255,gold,.37*opacity*sweep*sweep)
  }
 }
 // The same pose moves between surfaces in one paint. Only one copy of
 // each mesh is visible, even during the first and last frame.
 function placeOnStage(value){
  if(spanning===value)return
  spanning=value
  if(!value)dirty=true
  for(const card of cards)card.ctx.canvas.style.visibility=value?'hidden':''
 }
 function cardOffsets(){
  if(vertical||!cards[0].ctx.canvas.getBoundingClientRect)return null
  const box=group.getBoundingClientRect()
  return cards.map((card,i)=>{
   const r=card.ctx.canvas.getBoundingClientRect()
   if(!r.width)return null
   return {x:(r.left+r.width/2-box.left-anchorX)*512/edge-[A,B,C][i],
           y:(r.top+r.height/2-box.top-anchorY)*512/edge,s:r.width/edge}
  })
 }
 function draw(t,ricochet,economy,elapsed){
  if(ricochet){
   if(dirty)return
   const offsets=ricochetTime(t*1000).weight<1?cardOffsets():null
   ctx.clearRect(-360,-310,C+720,620)
   ctx.save()
   try{drawRicochet(ctx,t,B,C,vertical,economy||cards[0].size<152,elapsed,offsets)}
   finally{ctx.restore()}
   placeOnStage(true)
   if(canvas.hidden)canvas.hidden=false
   return
  }
  if(t<.43||t>=5.8){hide();return}
  if(dirty)return
  if(canvas.hidden)canvas.hidden=false
  ctx.clearRect(-360,-310,C+720,620)
  ctx.globalCompositeOperation='lighter'
  if(t<1.55)spark(...punch,23,ruby,smooth((t-.43)/.32)*(1-smooth((t-.75)/.47)))
  ripple(...punch,(t-.75)/.62,ruby,true)
  flight(punch,hit,(t-.75)/.8,false)
  ripple(...hit,(t-1.55)/.65,silver)
  if(t>=1.55&&t<2.12){
   const u=smooth((t-1.55)/.57)
   const x=hit[0]+(launch[0]-hit[0])*u,y=hit[1]+(launch[1]-hit[1])*u-42*sin(PI*u)
   halo(x,y,137,silver,.41)
   spark(x,y,22,silver,.82)
  }
  ripple(...launch,(t-2.12)/.61,silver)
  flight(launch,[C,0],(t-2.12)/.92,true)
  ripple(C,0,(t-3.04)/.69,gold)
  if(t>=3.85)orbit(t-3.85)
  ctx.globalAlpha=1
  ctx.globalCompositeOperation='source-over'
 }
 function hide(){
  placeOnStage(false)
  if(!canvas.hidden)canvas.hidden=true
 }
 function invalidate(){dirty=true}
 const resize=new ResizeObserver(invalidate)
 resize.observe(group)
 return {cards,draw,hide,invalidate,prepare(economy,ricochet){
  return (!dirty&&ricochet===spanning)||measure(economy,ricochet)
 },get vertical(){return vertical}}
}

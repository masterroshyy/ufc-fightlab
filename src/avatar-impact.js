// The opening exchange uses the same mesh as the guard and the relay.
// Pose the glove in wrist space, then reflect the fully posed hand for blue.
const drawGlove=(()=>{
 const {PI,cos,sin,exp,max,min}=Math,turn=2*PI
 const clamp=x=>max(0,min(1,x))
 const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
 const ramp=(t,a,b)=>ease((t-a)/(b-a))
 const pulse=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d))
 const red=['#ff2452','#ff8e99','#260712','#aa0b30'],blue=['#4279ff','#9ad4ff','#06132f','#214bd7']
 function stroke(ctx,color,width,a){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.globalAlpha=clamp(a);ctx.stroke()
 }
 function light(ctx,x,y,r,color,a){
  if(a<=0)return
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(.38,color+'70');g.addColorStop(1,color+'00')
  ctx.globalAlpha=clamp(a);ctx.fillStyle=g
  ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 function fist(ctx,mirror,x,y,size,yaw,tilt,roll,shine,force,lite,squash,amount,home){
  const [color,bright,leather,rim]=mirror?blue:red
  const tween=(a,b)=>a+(b-a)*amount
  let far=1440
  if(home){
   // Project one hand for the entire shot, including the pullback and return.
   x=tween(home.mx,x);y=tween(home.my,y);size=tween(1,size)
   yaw=tween(home.yaw,yaw);tilt=tween(home.tilt,tilt);roll=tween(home.roll,roll)
   far=tween(home.far,far);shine=tween(home.center,shine)
  }
  ctx.save()
  ctx.translate(x,y);ctx.scale((mirror?-size:size)*(1-squash),size*(1+.35*squash))
  const metal=home?ctx.createLinearGradient(tween(60-home.mx,-221),tween(-home.my,36),
   tween(433-home.mx,234),tween(185-home.my,-124)):ctx.createLinearGradient(-221,36,234,-124)
  const tint=(a,b)=>'rgb('+a.map((v,i)=>Math.round(tween(v,b[i]))).join(',')+')'
  if(home){
   metal.addColorStop(0,tint([192,22,63],[170,11,48]))
   metal.addColorStop(shine-tween(.135,.18),tint([237,33,75],[255,36,82]))
   metal.addColorStop(shine,tint([255,137,151],[255,142,153]))
   metal.addColorStop(shine+tween(.15,.145),tint([238,34,74],[255,36,82]))
   metal.addColorStop(1,tint([189,24,63],[255,142+106*force,153+92*force]))
  }else{
   metal.addColorStop(0,rim);metal.addColorStop(shine-.18,color)
   metal.addColorStop(shine,bright);metal.addColorStop(shine+.145,color)
   metal.addColorStop(1,mirror?'rgb('+Math.round(154+101*force)+','+Math.round(212+38*force)+',255)':'rgb(255,'+Math.round(142+106*force)+','+Math.round(153+92*force)+')')
  }
  const pose={mx:0,my:0,cy:cos(yaw),sy:sin(yaw),ct:cos(tilt),st:sin(tilt),
   cr:cos(roll),sr:sin(roll),far,morph:0,fold:0,lite,power:force,
   base:home?tint([32,7,16],[38,7,18]):leather,glow:home?tint([253,16,68],[255,36,82]):color}
  if(home)ctx.lineJoin='bevel'
  makeFist(ctx,metal,pose,stroke)
  ctx.restore()
 }
 // Thin rings spread through space perpendicular to the strike axis.
 const sparks=Array.from({length:50},(_,i)=>{
  const a=i*2.399963,dist=91+158*Math.abs(sin(i*5.32))
  return [cos(a)*dist*.81,sin(a)*dist,(i%7)/12,.27+.29*Math.abs(cos(3.67*i))]
 })
 function contact(ctx,x,y,t,skull,lite,amount){
  if(t<=0||t>=1.5)return
  const energy=ramp(t,0,.055)*exp(-3*t)*amount
  const accent=skull?'#ffad5a':'#cdbbff'
  ctx.save();ctx.globalCompositeOperation='lighter'
  light(ctx,x,y,170,accent,.6*energy)
  light(ctx,x,y,71,'#ffe0ce',energy)
  light(ctx,x,y,23,'#ffffff',2*energy)
  for(let j=0;j<3;j++){
   const u=(t-.065*j)/1.04
   if(u<0||u>=1)continue
   const r=16+220*(1-(1-u)**2),opacity=amount*(1-u)**2*ramp(u,0,.055)
   ctx.beginPath();ctx.ellipse(x+u*(skull?42:0),y,r*(.21+.17*u),r,-.09,0,turn)
   stroke(ctx,accent,9,.16*opacity);stroke(ctx,'#fff3de',lite?2.8:1.8,.88*opacity)
  }
  for(let i=0;i<(lite?24:sparks.length);i++){
   const [dx,dy,lag,life]=sparks[i]
   const u=(t-lag*.26)/life
   if(u<=0||u>=1)continue
   const f=u*(2-u),b=f-.13*(1-u)
   ctx.beginPath()
   ctx.moveTo(x+dx*b,y+dy*b+27*u*u);ctx.lineTo(x+dx*f,y+dy*f+27*u*u)
   stroke(ctx,i%3?accent:'#fffff3',lite?2.9:2,(1-u)*.97*amount)
  }
  ctx.restore()
 }
 function exchange(ctx,p,skull,lite,amount=1,home=null){
  const w=turn*p,t=5*p,elapsed=t-2.25
  const wind=ramp(t,1.20,1.84)*(1-ramp(t,2.25,2.78))
  // Keep moving through the last approach frame. Square the two wrists
  // before the pads meet, then let the leather compress at the same point.
  const throwIn=clamp((t-1.87)/.38)**2,retract=ramp(t,2.34,3.08)
  const extend=throwIn*(1-retract),check=pulse(t,.37,.63,.65,.99)
  const line=pulse(t,1.85,2.225,2.48,3.12)
  const compression=pulse(t,2.25,2.30,2.315,2.45)
  const recoil=pulse(t,2.25,2.61,2.66,3.55)
  const returnSwing=pulse(t,3.03,3.44,3.51,4.59)
  const impulse=elapsed>0?exp(-3.8*elapsed)*sin(13*elapsed):0
  const heat=amount*pulse(t,2.25,2.28,2.305,2.87)
  const rise=sin(w*2)*9,lean=sin(w)*6
  const x=skull?271:256,y=skull?251:241
  ctx.save();ctx.lineJoin=ctx.lineCap='round'
  light(ctx,124,254,202,'#ef1442',(.115+.05*wind)*amount)
  light(ctx,389,237,197,skull?'#adc2df':'#225bff',(.14+.04*wind)*amount)
  if(skull&&amount>.04){
   ctx.save()
   const reveal=ramp(amount,.04,.96)
   ctx.globalAlpha=reveal
   ctx.translate(369+23*recoil+6*impulse-lean*.52+54*(1-reveal),228+rise*.52-18*recoil)
   ctx.rotate(.045*sin(w)-.024+.126*recoil)
   const s=(.725-.04*recoil)*(.65+.35*reveal)
   ctx.scale(s,s)
   drawTargetSkull(ctx,-.74+.072*sin(w)+.31*recoil+.09*impulse+.35*(1-reveal),
    -.04+.038*cos(w)+.31*recoil+.115*impulse,.58*recoil+.14*impulse,heat,lite)
   ctx.restore()
  }
  for(let i=skull?0:1;i>=0;i--){
   const side=i?-1:1
   const mix=(a,b,u=extend)=>a+(b-a)*u
   const guard=117+side*3*sin(w)-18*wind+6*returnSwing+10*check
   const homeY=(skull?302:278)+side*rise+15*wind-9*check+11*recoil
   const yaw=mix(-.32-.115*cos(w+.54*i)-.16*wind,-.16,line)
   const tilt=mix(.23+.06*sin(w)-.06*wind+.08*check,.16,line)
   const roll=mix(1.11+.065*cos(w+1.3*i)-.18*wind+.15*check-.09*recoil,1.54,line)
   const k=mix(.46-.067*wind+.018*check+.012*returnSwing,skull?.575:.55)
   // Distance to the leading edge at this angle, before stage scaling.
   // Hold the pad at contact through compression and initial recoil.
   const padReach=191.4
   const squash=.042*compression*amount
   const follow=skull?20*recoil+7*impulse:0
   const px=mix(guard,x+follow-padReach*k*(1-squash))
   const py=mix(homeY,skull?308-16*recoil:275)
   const shine=.51+.22*sin(w+2*extend)+.07*heat
   fist(ctx,i,i?512-px:px,py,k,yaw,tilt,roll,shine,heat,lite,squash,amount,home)
  }
  contact(ctx,x,y,elapsed,skull,lite,amount)
  ctx.restore()
 }
 // The 17 s mix opens with Skull Strike. During a relay, blend its
 // framing back to the closed guard so the hand can launch the spark
 // from the same point even if a later pass interrupts the opening.
 return function drawGlove(ctx,phase,relay=-1,compact=false,vertical=false,lite=false,link=null){
  if(compact)return drawClosedGlove(ctx,phase,-1,true,false,true)
  const t=17*(phase%1),solo=(t-5)/12
  if(t>=5&&t<=16.42)return drawClosedGlove(ctx,solo,relay,false,vertical,lite,null,link)
  const show=link?.weight??pulse(relay,0,.5,5.1,5.8)
  const amount=(1-show)*(t<5?1-ramp(t,3.91,5):ramp(t,16.42,17))
  const skullPhase=(t<5?t:t-12)/5
  if(amount===1)return exchange(ctx,skullPhase,true,lite)
  const guard=t<3.91?(t-5*ramp(t,0,3.91))/12:solo
  drawClosedGlove(ctx,guard,relay,false,vertical,lite,{phase:skullPhase,amount,exchange},link)
 }
})()

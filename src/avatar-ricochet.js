// Ease each pose and its playhead together. The integral of smoothstep
// gives a continuous position, velocity and acceleration at both joins.
function ricochetTime(ms){
 const enter=700,exit=880,duration=6000
 const integrated=u=>u*u*u*(1-.5*u)
 const weight=u=>u*u*(3-2*u)
 const total=duration-(enter+exit)/2
 if(ms<=0)return {held:0,weight:0}
 if(ms>=duration)return {held:total,weight:0}
 if(ms<enter)return {held:enter*integrated(ms/enter),weight:weight(ms/enter)}
 if(ms<=duration-exit)return {held:ms-enter/2,weight:1}
 const u=(duration-ms)/exit
 return {held:total-exit*integrated(u),weight:weight(u)}
}
// Motion Vault · Ricochet. Local +x points from fist to baseball. The
// contacts stay fixed relative to the knuckles, while the opening arc and
// return stretch to the actual distance between profiles in either layout.
function drawRicochet(ctx,t,middle,home,vertical,lite,elapsed,offsets){
 const {PI,sin,cos,abs,min,max}=Math,TAU=2*PI
 const clamp=x=>max(0,min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)}
 const ramp=(t,a,b)=>ease((t-a)/(b-a)),pulse=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d))
 const C=['#ff315b','#c5dcff','#ffbd41']
 function line(color,width,alpha=1){
  if(width<=0||alpha<=0)return
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.globalAlpha=clamp(alpha);ctx.stroke()
 }
 function glow(x,y,r,color,alpha=1){
  if(alpha<=0||r<=0)return
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(.33,color+'7d');g.addColorStop(1,color+'00')
  ctx.fillStyle=g;ctx.globalAlpha=clamp(alpha);ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 function spark(x,y,r,color,alpha=1){
  if(r<=0||alpha<=0)return
  glow(x,y,3.5*r,color,.77*alpha)
  glow(x,y,r,'#fffdf4',alpha)
  ctx.beginPath();ctx.moveTo(x-r*1.6,y);ctx.lineTo(x+r*1.6,y)
  ctx.moveTo(x,y-r*.69);ctx.lineTo(x,y+r*.69)
  line(color,4,alpha*.8);line('#ffffff',2,alpha)
 }
 function ring(x,y,r,color,alpha=1,width=3){
  if(alpha<=0||r<=0)return
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);line(color,width,alpha)
 }
 function burst(x,y,age,color,magnitude=1){
  if(age<0||age>=.75||magnitude<=0)return
  const p=age/.75,f=1-(1-p)**3,opacity=(1-p)**2*magnitude
  glow(x,y,202*magnitude,color,opacity*.76);spark(x,y,69*(1-p),color,opacity)
  ring(x,y,(20+175*f)*magnitude,color,opacity*.25,18)
  ring(x,y,(20+175*f)*magnitude,'#fff8ee',opacity,3.5)
  ctx.beginPath()
  for(let i=0;i<(lite?16:30);i++){
   const a=2.4*i,r=magnitude*(85+125*abs(sin(3.45*i)))
   const dx=cos(a)*r,dy=sin(a)*r
   ctx.moveTo(x+dx*(f-.21*(1-p)),y+dy*(f-.21*(1-p)))
   ctx.lineTo(x+dx*f,y+dy*f)
  }
  line(color,4,opacity);line('#fffcee',1.9,opacity)
 }
 const {weight}=ricochetTime(t*1000)
 const g={x:0},h={x:middle},b={rot:0}
 const k=pulse(t,.06,1.2,3.4,5.47)
 const duck=pulse(t,.12,.71,1.01,1.63)+pulse(t,3.06,3.61,4.18,4.97)
 const thump=(when,duration=.41)=>{
  const u=(t-when)/duration
  return u>=0&&u<1?sin(PI*u)*(1-u)**2*2.65:0
 }
 const jab=thump(1.54),bank=thump(2.24),cross=thump(2.99)
 const first=pulse(t,.55,1.54,1.55,2.05),last=pulse(t,1.98,2.99,3.07,3.72)
 const punch=t<2.21?t-1.54:t-2.99
 g.action=punch<-.75||punch>.66?-1:.75+punch*(punch<0?1:.87/.66)
 g.x+=25*first+35*last-23*jab-16*cross
 g.y=39*first+18*last
 g.rot=-.14*first-.24*last+.1*(jab+cross)
 g.s=1-.08*k
 g.stretch=1-.06*(jab+cross)
 h.x+=(879-middle)*k+45*bank
 h.y=91*duck-14*k-23*bank
 h.rot=-.17*duck+.20*bank
 h.s=1-.14*k-.28*duck
 h.action=t<.69||t>5.58?-1:t-.69+.91*ramp(t,3.55,5.58)
 h.stretch=1-.1*bank
 function path(time){
  if(time<1.54){
   const u=clamp((time-.03)/1.51),p=u*u*(1.61-.61*u)
   return [home+(263-home)*p,-168*sin(PI*p)-6*p]
  }
  if(time<2.24){
   const u=(time-1.54)/.7
   return [263+354*u,-6+56*u+22*u*(u-1)]
  }
  if(time<2.99){
   const u=(time-2.24)/.75
   return [617-348*u,50-80*u+101*u*(u-1)]
  }
  const u=clamp((time-2.99)/1.76),p=1-(1-u)**2*(1+.70*u)
  return [269+(home-269)*p,-30*(1-p)-159*sin(PI*p)]
 }
 const [bx,by]=path(t)
 b.x=bx;b.y=by
 b.s=1-.61*pulse(t,.02,.64,4.23,5.43)
 b.stretch=1-.084*(jab+bank+cross)
 b.spin=2*ramp(t,0,1.54)-ramp(t,1.54,2.24)+ramp(t,2.24,2.99)-3*ramp(t,2.99,5.6)
 // Bands run along the normal of the path. The sharp vertices stay
 // pinned to the collision point as the trailing end passes through.
 const ink=t<1.54?C[2]:t<2.24?C[0]:t<2.99?C[1]:C[2]
 const light=pulse(t,.1,.6,4.15,5.15)
 if(light>0){
  glow(bx,by,158,ink,.45*light)
  for(let j=-2;j<=2;j++){
   ctx.beginPath()
   for(let i=0;i<=34;i++){
    const f=i/34,u=t-(1-f)*.61,[x,y]=path(u)
    const dy=j*(.22+.78*f)*(10+3*cos(u*13)+3*sin(u*19))
    ctx.lineTo(x,y+dy)
   }
   if(!j)line(ink,27,light*.22)
   line(ink,j?2.7:7,light*(j?.58:.95))
   if(!j)line('#fff0c8',2.4,.86*light)
  }
  for(let i=0;i<12;i++){
   const u=t-i*.036-.16,[x,y]=path(u)
   spark(x,y+sin(i*19+u*16)*32,8-i*.56,ink,light*(1-i/12))
  }
 }

 // Keep the meshes upright on mobile. Render the traveling baseball last
 // so it passes in front of the helmet, followed by the contact flares.
 function portrait(m,index,draw){
  ctx.save()
  // A hovered portrait may be raised and slightly enlarged. Match that
  // geometry exactly at each end and release it as the subject moves away.
  const offset=offsets?.[index]
  if(offset){
   m.x+=offset.x*(1-weight);m.y+=offset.y*(1-weight)
   m.s*=1+(offset.s-1)*(1-weight)
  }
  ctx.translate(m.x,m.y);ctx.rotate(m.rot);ctx.scale(m.s*m.stretch,m.s/m.stretch)
  if(vertical)ctx.rotate(-PI/2)
  ctx.translate(-256,-256);ctx.globalAlpha=1
  if(weight<1){
   const extra=48*weight
   ctx.beginPath();ctx.rect(-extra,-extra,512+2*extra,512+2*extra);ctx.clip()
  }
  draw()
  ctx.restore()
 }
 // Read the same solo phases as the cards. Blend joint angles, lighting
 // and effect strengths, never a second copy of the rendered portrait.
 const phase=id=>(elapsed%portraits[id][1])/portraits[id][1]
 const angle=TAU*t/6
 portrait(g,0,()=>drawGlove(ctx,phase('triage'),g.action,false,vertical,lite,{weight,angle}))
 portrait(h,1,()=>drawHelmet(ctx,phase('chris'),h.action,false,vertical,lite,{weight,time:20*(.027+.021*sin(angle))}))
 // Add complete revolutions to the current bearing. This preserves the
 // location and angular velocity of the stitches when the ball returns.
 const spin=b.spin+t/6-(1-weight)*(t/6-(t>3?1:0))
 portrait(b,2,()=>drawBaseball(ctx,phase('zach'),-1,false,vertical,lite,{weight,spin}))
 for(const [at,x,y,col] of [[1.54,190,-6,C[0]],[2.24,690,50,C[1]],[2.99,196,-30,C[0]],[4.75,home,0,C[2]]]){
  const age=t-at
  if(age<0||age>.75)continue
  burst(x,y,age,col,at===2.99?1.26:1)
  const u=age/.75
  for(let i=0;i<3;i++){
   const a=1-(1-clamp(u*1.8-i*.115))**2
   if(!a||a===1)continue
   ctx.beginPath();ctx.ellipse(x,y,14+a*63,33+a*153,.13,0,TAU)
   line(col,5-i,(1-a)*.83)
  }
 }
}

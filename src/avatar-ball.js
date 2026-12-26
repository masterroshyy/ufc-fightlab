// Zach's baseball. Keep the surface, raised stitches and both orbital paths
// in the same 3D space so the back of each strand passes behind the hide.
const drawBaseball=(()=>{
 const {sin,cos,sqrt,hypot,PI}=Math,tau=PI*2
 const ease=(a,b,t)=>t<=a?0:t>=b?1:((t-a)/(b-a))**2*(3-2*(t-a)/(b-a))
 const a=.67,b=1-a,h=2*sqrt(a*b)
 const seamAt=t=>[a*sin(t)+b*sin(3*t),a*cos(t)-b*cos(3*t),h*cos(2*t)]
 // Walk-Off. Sample the ripples in the gold thread once. Both detail levels
 // hit all four corners exactly, even when skipping alternate samples.
 const bases=[[0,205],[217,0],[0,-205],[-217,0],[0,205]]
 const stepsPerBag=42,steps=stepsPerBag*4,route=[]
 for(let i=0;i<=steps;i++){
  const n=Math.min(3,Math.floor(i/stepsPerBag)),f=i/stepsPerBag-n
  const [x,y]=bases[n],[X,Y]=bases[n+1],s=sin(PI*f)
  route.push([x+(X-x)*f+8*s*sin(f*tau*2),y+(Y-y)*f+7*s*cos(f*tau*2)])
 }
 let large,small,medium
 function geometry(compact,lite=false){
  const count=compact?40:lite?72:88,n=compact?10:lite?16:24,steps=compact?16:lite?24:36
  const grid=[],seam=new Float32Array((steps*6+1)*3)
  // The last two coordinates unfold the visible hemisphere into a square
  // at the chosen viewing angle. Its two axes become the baselines.
  function arc(meridian,fixed){
   const size=meridian?steps:steps*2,path=new Float32Array((size+1)*5)
   for(let i=0;i<=size;i++){
    const u=meridian?fixed:2*i/steps-1,v=meridian?2*i/steps-1:fixed
    const lon=u*PI/2,lat=v*PI/2,j=i*5
    path[j]=sin(lon)*cos(lat);path[j+1]=sin(lat);path[j+2]=cos(lon)*cos(lat)
    const across=u<=1?u:2-u
    path[j+3]=(across-v)*.5;path[j+4]=(across+v)*.5
   }
   grid.push(path)
  }
  for(let j=0;j<n*2;j++)arc(true,2*j/n-1)
  for(let j=1;j<n;j++)arc(false,2*j/n-1)
  for(let i=0;i<=steps*6;i++)seam.set(seamAt(tau*i/(steps*6)),3*i)
  // Equal distance along the seam, with a separate raised leg on each side.
  // Each leg also stores its destination along a great circle and its delay.
  const samples=768,length=new Float32Array(samples+1)
  let prev=seamAt(0),k=1
  for(let i=1;i<=samples;i++){
   const p=seamAt(tau*i/samples)
   length[i]=length[i-1]+hypot(p[0]-prev[0],p[1]-prev[1],p[2]-prev[2])
   prev=p
  }
  const points=compact?2:lite?3:4,stride=points*6
  const sides=[new Float32Array(count*stride),new Float32Array(count*stride)]
  for(let j=0;j<count;j++){
   const distance=j*length[samples]/count
   while(length[k]<distance)k++
   const t=tau*(k-1+(distance-length[k-1])/(length[k]-length[k-1]))/samples
   const p=seamAt(t),v=[a*cos(t)+3*b*cos(3*t),-a*sin(t)+3*b*sin(3*t),-2*h*sin(2*t)]
   const speed=hypot(...v),d=v.map(x=>x/speed)
   const cross=[p[1]*d[2]-p[2]*d[1],p[2]*d[0]-p[0]*d[2],p[0]*d[1]-p[1]*d[0]]
   for(let s=0;s<2;s++){
    const side=2*s-1,path=sides[s]
    for(let i=0;i<points;i++){
     const u=i/(points-1),idx=j*stride+6*i
     const along=(-.04+.081*u+.009*sin(PI*u))*(compact?1.5:1)
     const across=side*u*(compact ? .142 : .103)
     const rise=(1+.016*sin(PI*u))/hypot(1,along,across)
     for(let m=0;m<3;m++)path[idx+m]=rise*(p[m]+along*d[m]+across*cross[m])
     const q=tau*(j+u-.30)/count
     path[idx+3]=sin(q);path[idx+4]=cos(q)
     path[idx+5]=.5-.5*cos(q+side*.55)
    }
   }
  }
  return {grid,seam,sides,stride}
 }
 return function drawBaseball(ctx,phase,relay=-1,compact=false,vertical=false,lite=false,link=null){
  const {grid,seam,sides,stride}=compact?(small??=geometry(true)):lite?(medium??=geometry(false,true)):(large??=geometry(false))
  const t=25*(phase%1),show=!compact&&relay>=0
  const mix=compact?0:link?1-link.weight:show?1-ease(0,.5,relay)+ease(5.1,5.8,relay):1
  const catchIn=show?ease(2.12,2.78,relay):0
  const burst=show?ease(3.04,3.56,relay):0
  const flash=show?ease(3.04,3.16,relay)*(1-ease(3.42,4.19,relay)):0
  const scale=1-(1-37/187)*(catchIn-burst)
  const alpha=1-.935*(catchIn-(show?ease(3.04,3.18,relay):0))
  const orbit=mix*ease(1,2.78,t)*(1-ease(4.39,6.24,t))
  const flight=mix*ease(2.03,3.06,t)*(1-ease(4.15,5.29,t))
  const eclipse=mix*ease(7.36,9.04,t)*(1-ease(9.96,11.76,t))
  const lock=mix*ease(11.7,13.68,t)*(1-ease(15.36,17.67,t))
  const field=mix*ease(12.6,13.96,t)*(1-ease(15.12,16.57,t))
  const p=(t-18)/7,walk=mix*ease(.025,.18,p)*(1-ease(.85,.98,p))
  const r=(187-10*orbit-9*eclipse-74*walk)*scale
  // The extra turns finish on the original bearing, with zero end velocity.
  const spin=link?link.spin:show?2*ease(3.04,4.94,relay):0
  // Keep the first 18 seconds on the original clock. Add one complete
  // rotation in seven seconds, matching angular speed at both joins.
  const turns=compact?t/25:p<0?t/9:(7*p+2*ease(0,1,p))/9
  const angle=tau*(turns*(1-lock)+1.5*lock+spin)
  const tilt=(.035+.105*sin(angle))*(1-lock)
  const roll=(.15+.055*sin(angle*2))*(1-lock)
  const ct=cos(tilt),st=sin(tilt),cr=cos(roll),sr=sin(roll)
  const ca=cos(angle),sa=sin(angle)
  const diamondX=.84*field,diamondY=(.77+.045*cos(2*t))*field
  const lean=.24*sin((t-14.5)*1.47)
  const wireFade=(1-.80*eclipse)*(1-.36*field)
  function stroke(w,color,opacity=1){
   ctx.globalAlpha=alpha*opacity
   ctx.strokeStyle=color;ctx.lineWidth=w*scale;ctx.stroke()
  }
  function disc(x,y,size,color,opacity=1){
   ctx.beginPath();ctx.arc(x,y,size,0,tau)
   ctx.globalAlpha=alpha*opacity;ctx.fillStyle=color;ctx.fill()
  }
  // Project and clip each line at the horizon. The sphere is rotationally
  // symmetric, so a half-turn places the grid's reference meridian in front.
  function surface(path,isGrid){
   const step=isGrid?5:3,sign=isGrid?-1:1
   let px=0,py=0,pz=0
   for(let i=0;i<path.length;i+=step){
    const ex=sign*(path[i]*ca+path[i+2]*sa),ez=sign*(path[i+2]*ca-path[i]*sa)
    const ey=path[i+1]*ct-ez*st,z=path[i+1]*st+ez*ct
    let x=ex*cr-ey*sr,y=ex*sr+ey*cr
    if(isGrid&&field>0){
     x=x*(1-field)+diamondX*(path[i+3]+lean*path[i+4])
     y=y*(1-field)+diamondY*path[i+4]
    }
    x*=r;y*=r
    if(i&&(z>=0)!==(pz>=0)){
     const u=pz/(pz-z),cx=px+(x-px)*u,cy=py+(y-py)*u
     if(z>=0)ctx.moveTo(cx,cy)
     else ctx.lineTo(cx,cy)
    }
    if(z>=0){
     if(i)ctx.lineTo(x,y)
     else ctx.moveTo(x,y)
    }
    px=x;py=y;pz=z
   }
  }
  ctx.save()
  ctx.translate(256,250+6*catchIn*(1-burst))
  ctx.lineJoin=ctx.lineCap='round'
  if(walk>0){
   for(let i=0;i<3;i++){
    const size=.935+i*.065
    ctx.beginPath();ctx.moveTo(0,205*size)
    for(let j=1;j<=4;j++)ctx.lineTo(bases[j][0]*size,bases[j][1]*size)
    stroke(i===1?2.5:1.4,'#ffbe3c',walk*(i===1?.52:.2))
   }
  }
  if(eclipse>0||flash>0){
   // A moving hot limb on one side and a broad, low amber penumbra.
   const light=t*1.48-15.41,x=cos(light)*eclipse,y=sin(light)*eclipse
   const sun=ctx.createRadialGradient(29*x,29*y,r*.64,34*x,34*y,r*1.24)
   sun.addColorStop(0,'#fff8cc');sun.addColorStop(.50,'#ffd867')
   sun.addColorStop(.62,'#ffa016da');sun.addColorStop(.8,'#ff790057')
   sun.addColorStop(1,'#ff630000')
   disc(0,0,r*1.44,sun,eclipse+.92*flash)
   if(eclipse>0){
    ctx.beginPath();ctx.arc(0,0,r+2,light-1.17,light+1.17)
    stroke(12,'#ffc14a',.35*eclipse);stroke(5,'#fff8cc',eclipse)
   }
  }
  if(compact)disc(0,0,r,'#110c04')
  else{
   const body=ctx.createRadialGradient(-52*scale,-72*scale,5*scale,0,0,r)
   body.addColorStop(0,'#171007');body.addColorStop(.72,'#070605');body.addColorStop(1,'#2e1904')
   disc(0,0,r,body)
   if(eclipse)disc(0,0,r,'#030307',eclipse)
   stroke(14,'#ff9f0010');stroke(7,'#ffb51935')
  }
  ctx.beginPath()
  ctx.lineJoin='bevel'
  for(let i=0;i<grid.length;i++)surface(grid[i],true)
  if(compact)stroke(2.65,'#ffbf4485')
  else{
   const wire=ctx.createLinearGradient(0,-r,0,r)
   wire.addColorStop(0,'#ffc95d9c');wire.addColorStop(.5,'#ffb83964');wire.addColorStop(1,'#ffc2578c')
   stroke(lite?2:1.45,wire,wireFade)
  }
  ctx.beginPath();ctx.arc(0,0,r,0,tau)
  stroke(compact?6:3,'#ffca4d',1-.64*field)
  if(!compact)stroke(1.2,'#ffedb3',1-.64*field)
  ctx.lineJoin='round'
  ctx.beginPath();surface(seam,false)
  const seamLight=(1-.79*field)*(1-.62*orbit)
  if(!compact)stroke(6,'#381800',seamLight)
  stroke(compact?5:3.2,'#ffc34c',seamLight)
  if(!compact)stroke(1,'#ffeb89',seamLight)
  // Move each leg out along the sphere, then precess the two orbital planes
  // independently. The backs are occulted wherever they cross the ball.
  if(!orbit)ctx.beginPath()
  for(let s=0;s<2;s++){
   const path=sides[s],side=2*s-1
   const yaw=angle+flight*(side*1.1+.25*sin(t*2.7)-angle)
   const pitch=tilt+flight*(.19*sin(2*t+side)-tilt)
   const bank=roll+flight*(side*.71+.4*sin(2.12*t)-roll)
   const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cb=cos(bank),sb=sin(bank)
   let px=0,py=0,pz=0,shine=0,hx=0,hy=0
   const sweep=side*t*3.76,dx=sin(sweep),dy=cos(sweep)
   if(orbit)ctx.beginPath()
   for(let i=0;i<path.length;i+=6){
    const lift=orbit?ease(.32*path[i+5],.68+.32*path[i+5],orbit):0
    const u=path[i]*(1-lift)+path[i+3]*lift
    const v=path[i+1]*(1-lift)+path[i+4]*lift,w=path[i+2]*(1-lift)
    const rad=lift?(1+(.303+side*.026)*lift)/sqrt(u*u+v*v+w*w):1
    const ex=u*cy+w*sy,ez=w*cy-u*sy,ey=v*cp-ez*sp
    const x=rad*(ex*cb-ey*sb),y=rad*(ex*sb+ey*cb),z=rad*(v*sp+ez*cp)
    const depth=lift?Math.max(z,x*x+y*y-1):z
    const start=i%stride===0
    if(!start&&(depth>=0)!==(pz>=0)){
     const f=pz/(pz-depth),cx=r*(px+(x-px)*f),cy=r*(py+(y-py)*f)
     if(depth>=0)ctx.moveTo(cx,cy)
     else ctx.lineTo(cx,cy)
    }
    if(depth>=0){
     if(start)ctx.moveTo(r*x,r*y)
     else ctx.lineTo(r*x,r*y)
     if(flight>0){
      const score=dx*path[i+3]+dy*path[i+4]
      if(score>shine){shine=score;hx=r*x;hy=r*y}
     }
    }
    px=x;py=y;pz=depth
   }
   if(orbit){
    if(!lite)stroke(12+orbit,'#ff9a00',.10+.12*orbit)
    stroke(lite?9:8.1,'#ffdd72');stroke(5.35,'#c67b06')
    if(!lite)stroke(2.15,'#ffbe24')
    stroke(2.9,s?'#fff2bd':'#ffca42',orbit)
    if(shine>.978){
     const glint=flight*ease(.978,.999,shine)
     disc(hx,hy,13,'#ff9700',.27*glint);disc(hx,hy,6,'#fffcd8',glint)
    }
   }
  }
  if(!orbit){
   const lit=1-.86*field
   if(compact){
    stroke(13,'#ffce52');stroke(6,'#d48500')
   }else{
    if(!lite||eclipse)stroke(12+9*eclipse,'#ff9a00',lit*(.10+.21*eclipse))
    stroke(lite?9:8.1,'#ffdd72',lit);stroke(5.35,lite?'#ed9e11':'#c67b06',lit*(1-.9*eclipse))
    if(!lite)stroke(2.15,'#ffbe24',lit)
    if(eclipse)stroke(4.95,'#fff3bc',eclipse)
   }
  }
  if(field>0){
   // The four edge wires meet to form a floating infield. Each plate shares
   // the field projection, including its changing angle as the ball turns.
   const lit=ease(.40,.95,field)
   const w=.84*r,h=(.77+.045*cos(2*t))*r
   function fieldPoint(x,y,first){
    if(first)ctx.moveTo(w*(x+lean*y),h*y)
    else ctx.lineTo(w*(x+lean*y),h*y)
   }
   ctx.beginPath()
   fieldPoint(0,1,true);fieldPoint(1,0);fieldPoint(0,-1);fieldPoint(-1,0);ctx.closePath()
   stroke(22,'#ff8b01',.18*lit);stroke(9,'#ffb721',lit);stroke(3.5,'#fffae6',lit)
   disc(0,0,10,'#ffce4f',lit);stroke(18,'#ff9a00',.14*lit)
   for(let i=0;i<4;i++){
    const x=sin(i*PI/2),y=cos(i*PI/2)
    ctx.beginPath()
    fieldPoint(x,y+.098,true)
    if(i===0){
     fieldPoint(x+.078,y+.015);fieldPoint(x+.078,y-.086)
     fieldPoint(x-.078,y-.086);fieldPoint(x-.078,y+.015)
    }else{
     fieldPoint(x+.095,y);fieldPoint(x,y-.098);fieldPoint(x-.095,y)
    }
    ctx.closePath()
    stroke(15,'#ff9900',.55*lit)
    ctx.globalAlpha=alpha*lit;ctx.fillStyle='#fff5c7';ctx.fill()
   }
  }
  if(walk>0){
   const gold='#ffbe3c',ivory='#fff4c5',copper='#ec780e'
   const run=ease(.105,.855,p),end=steps*run,tail=end*ease(.83,.952,p)
   const reach=ease(.025,.105,p)*(1-ease(.884,.98,p))
   // The glint lifts from a real seam point and finds it again on return.
   const free=ease(.025,.16,p)*(1-ease(.84,.98,p))
   const ex=h*sa,ey=(a-b)*ct-h*ca*st
   const x0=r*(ex*cr-ey*sr)*(1-free),y0=r*(ex*sr+ey*cr)*(1-free)+67*free
   const samples=lite?18:36
   let x=x0,y=y0
   ctx.beginPath();ctx.moveTo(x,y)
   for(let j=1;j<=samples;j++){
    const q=reach*j/samples
    x=x0*(1-q)+22*sin(q*PI)*sin(q*6-2*tau*p);y=y0+(205-y0)*q
    ctx.lineTo(x,y)
   }
   stroke(6,copper,.93*walk);stroke(2.5,ivory,walk)
   const tipX=x,tipY=y
   function point(v){
    const i=Math.min(steps-1,Math.floor(v)),f=v-i,A=route[i],B=route[i+1]
    x=A[0]+(B[0]-A[0])*f;y=A[1]+(B[1]-A[1])*f
   }
   if(tail<end){
    point(tail)
    ctx.beginPath();ctx.moveTo(x,y)
    const stride=lite?2:1
    for(let j=(Math.floor(tail/stride)+1)*stride;j<end;j+=stride)ctx.lineTo(route[j][0],route[j][1])
    point(end);ctx.lineTo(x,y)
    stroke(18,copper,.24*walk);stroke(lite?8:7,gold,walk);stroke(2.8,ivory,walk)
   }
   function halo(x,y,r,o){
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,gold);g.addColorStop(.32,gold+'7f');g.addColorStop(1,gold+'00')
    disc(x,y,r,g,walk*o)
   }
   for(let i=0;i<4;i++){
    const [bx,by]=bases[i],lit=ease(i/4-.025,i/4+.012,run)
    const pulse=Math.exp(-((run-i/4)**2)*250)+(!i?Math.exp(-((run-1)**2)*250):0)
    halo(bx,by,30+10*pulse,.14+.48*lit)
    ctx.beginPath()
    ctx.moveTo(bx,by+13);ctx.lineTo(bx+13,by);ctx.lineTo(bx,by-13);ctx.lineTo(bx-13,by)
    ctx.closePath();ctx.globalAlpha=alpha*walk;ctx.fillStyle=lit>.5?ivory:'#311c0a';ctx.fill()
    stroke(3,gold,walk)
    if(pulse>.005){
     ctx.beginPath();ctx.arc(bx,by,24+11*pulse,0,tau)
     stroke(3.2,ivory,walk*pulse*.83)
    }
   }
   if(run>0&&run<1){
    for(let i=10;i>0;i--){
     point(Math.max(tail,end-steps*.004*i))
     disc(x,y,6-i*.4,ivory,walk*(1-i/11))
    }
    point(end)
   }else{x=tipX;y=tipY}
   halo(x,y,59,.55)
   ctx.beginPath();ctx.moveTo(x+16,y)
   for(let i=1;i<8;i++){
    const radius=i%2?4:16,phi=i*PI/4
    ctx.lineTo(x+radius*cos(phi),y+radius*1.35*sin(phi))
   }
   ctx.closePath();ctx.globalAlpha=alpha*walk;ctx.fillStyle=ivory;ctx.fill()
   disc(x,y,5.5,'#ffffff',walk)
  }
  ctx.restore()
 }
})()

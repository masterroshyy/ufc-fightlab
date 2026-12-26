// A closed fist in wrist coordinates. Length, width, depth and curl differ
// for each folded finger. The thumb lies across the outside of the fingers.
// Build two levels of detail and retain all vertex and projection buffers.
const makeFist=(()=>{
 const {sin,cos,PI,abs,sign,pow,atan2}=Math
 const sp=(x,p)=>sign(x)*pow(abs(x),p)
 const levels=[[],[]]
 function pad(side,x,y,z,rx,ry,rz,roll,pitch,round,curved,m,n,bands=[],detail=false){
  const c=cos(roll),s=sin(roll),ct=cos(pitch),st=sin(pitch)
  for(const [lite,models] of levels.entries()){
   const cols=lite?Math.max(10,2*Math.round(m*.32)):m,rows=lite?Math.max(7,Math.round(n*.7)):n
   const count=(cols+1)*(rows+1)
   const model={side,detail,cols,rows,x,y,z,vertices:new Float32Array(8*count),
    screen:new Float32Array(3*count),bands:bands.map(p=>Math.round(p*rows))}
   const {vertices}=model
   let k=0
   function transform(a,b,d){
    const u=b*ct+d*st
    vertices[k++]=c*a-s*u
    vertices[k++]=s*a+c*u
    vertices[k++]=d*ct-b*st
   }
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const a=PI*(2*i/cols-1),b=PI*(j/rows-.5)
    const u=sp(sin(a),curved),v=sp(sin(b),round),w=sp(cos(b),round)
    // Curve the thumb around the closed fingers and taper it at the tip.
    // Bend the normals too, so silhouettes follow the joints as the hand turns.
    const thumb=side===3&&detail,finger=side>=-1&&side<=2
    const taper=thumb?.14:finger?.055:0,bow=thumb?11:0,curl=thumb?15:finger?12:0
    const width=1-v*taper,dx=rx*u*w,dz=rz*sp(cos(a),curved)*w
    const nx=sp(sin(a),2-curved)*sp(cos(b),2-round)/(rx*width)
    const nz=sp(cos(a),2-curved)*sp(cos(b),2-round)/(rz*width)
    const ny=(sp(sin(b),2-round)+(dx*taper+2*bow*v)*nx+(dz*taper+2*curl*v)*nz)/ry
    transform(dx*width+bow*(1-v*v),ry*v,dz*width-curl*v*v)
    transform(nx,ny,nz)
    vertices[k++]=.5+.5*u
    vertices[k++]=.5+.5*v
   }
   models.push(model)
  }
 }
 // Palm faces +Z, the knuckles point along -Y, thumb and index are on -X.
 // A clockwise quarter turn puts the index at the top of a rightward punch.
 pad(6,-6,-18,-13,141,134,80,.05,.05,.63,.68,32,18)
 pad(5,1,-112,-22,155,76,91,.108,.12,.68,.61,40,18,[.22,.77])
 pad(4,-24,135,-4,114,66,64,-.015,0,.38,.7,32,16,[.20,.75,.83])
 pad(4,-15,142,45,99,45,25,-.014,0,.41,.68,32,13,[.15,.84],true)
 // Pinky through index, curling back into the palm.
 for(let i=0;i<4;i++){
  const x=[103,38,-34,-105][i],y=[-59,-78,-85,-79][i]
  const width=[32,36,38,36][i],len=[62,73,78,74][i]
  pad(i-1,x,y,56,width,len,50,.135-.064*i,-.22,.61,.8,20,16,[.56,.625])
 }
 // Thumb follows the index side of the wrist and wraps across the
 // curled index and middle fingers, behind the striking surface.
 pad(3,-116,9,55,50,93,52,-.34,.28,.72,.8,22,14,[.47])
 pad(3,-75,-41,115,36,77,35,-1.23,-.12,.72,.83,24,18,[.51,.57],true)
 // Project each surface once and clip every wire at its apparent contour.
 // The points where the camera crosses the tangent plane form its outline.
 const hull=[]
 function drawForm(ctx,model,light,pose,stroke){
  const {mx,my,sy,cy,st,ct,cr,sr,far,morph,fold,wall,height,sv,cv,corners,radius,inset,lite,power,base,glow,compact}=pose
  const {x,y,z,cols,rows,vertices,screen,bands,detail,side}=model
  const a=2*(side&7),b=(a+2)&15
  const opacity=detail?1-Math.min(1,fold/.4):1
  if(!opacity)return
  const ax=morph&&corners[a],ay=morph&&corners[a+1],dx=morph&&corners[b]-ax,dy=morph&&corners[b+1]-ay
  const X=cy*x-sy*z,Y=ct*y+st*(sy*x+cy*z),Z=ct*(sy*x+cy*z)-st*y
  const cx=mx+(cr*X-sr*Y)*1410/(far-Z),cy0=my+(sr*X+cr*Y)*1410/(far-Z)
  const nx=ct*sy*far-x,ny=-st*far-y,nz=ct*cy*far-z
  let k=0
  for(let i=0;i<vertices.length;i+=8){
   const lx=vertices[i],ly=vertices[i+1],lz=vertices[i+2]
   const sx=X+lx*cy-lz*sy,sz=lx*sy+lz*cy,py0=Y+ly*ct+sz*st
   const f=1410/(far-Z-sz*ct+ly*st)
   let px=mx+(cr*sx-sr*py0)*f,py=my+(sr*sx+cr*py0)*f
   if(morph){
    const u=vertices[i+6],v=vertices[i+7]
    const dist=radius-(1-v)*inset,dz=(1-v)*wall-height*.5
    const ex=dist*(ax+dx*u),ey=dist*(ay+dy*u),s=1380/(1380-ey*sv-dz*cv)
    px+=morph*(256+s*ex-px)
    py+=morph*(256+s*(ey*cv-dz*sv)-py)
   }
   screen[k++]=px;screen[k++]=py
   const normal=vertices[i+3]*nx+vertices[i+4]*ny+vertices[i+5]*nz
   screen[k++]=morph?normal*(1-morph)+40*morph*cos(PI*(2*((i/8)%(cols+1))/cols-1)):normal
  }
  const stride=(cols+1)*3
  let total=0
  const wires=new Path2D()
  function trace(start,n,step,path){
   let p=start
   if(screen[p+2]>=0)path.moveTo(screen[p],screen[p+1])
   for(let i=0;i<n;i++){
    const q=p+step,f=screen[p+2],g=screen[q+2]
    if((f<0)!==(g<0)){
     const r=f/(f-g)
     const xx=screen[p]+r*(screen[q]-screen[p]),yy=screen[p+1]+r*(screen[q+1]-screen[p+1])
     if(path===wires){
      const pt=hull[total]??(hull[total]={});total++
      pt.x=xx;pt.y=yy;pt.order=atan2(yy-cy0,xx-cx)
     }
     if(g<0)path.lineTo(xx,yy)
     else path.moveTo(xx,yy)
    }
    if(g>=0)path.lineTo(screen[q],screen[q+1])
    p=q
   }
  }
  for(let j=1;j<rows;j++)trace(j*stride,cols,3,wires)
  for(let i=0;i<cols;i++)trace(i*3,rows,stride,wires)
  ctx.beginPath()
  if(morph){
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const p=j*stride+i*3
    if(screen[p+2]<0)continue
    const pt=hull[total]??(hull[total]={});total++
    pt.x=screen[p];pt.y=screen[p+1]
   }
   const points=hull.slice(0,total).sort((a,b)=>a.x-b.x||a.y-b.y)
   const rim=[]
   function push(p,n){
    while(rim.length>=n+2){
     const b=rim[rim.length-1],a=rim[rim.length-2]
     if((b.x-a.x)*(p.y-a.y)>(b.y-a.y)*(p.x-a.x))break
     rim.pop()
    }
    rim.push(p)
   }
   for(const p of points)push(p,0)
   const n=rim.length-1
   for(let i=total-2;i>=0;i--)push(points[i],n)
   for(const {x,y} of rim)ctx.lineTo(x,y)
  }else{
   const points=hull.slice(0,total).sort((a,b)=>a.order-b.order)
   for(const {x,y} of points)ctx.lineTo(x,y)
  }
  ctx.closePath();ctx.fillStyle=base;ctx.globalAlpha=(1-.72*fold)*opacity;ctx.fill()
  if(!lite)stroke(ctx,glow,8,.21*opacity)
  stroke(ctx,light,(compact?7:lite?4.3:3.4)+power,opacity)
  ctx.strokeStyle=light;ctx.lineWidth=compact?3.9:lite?2.3:1.45
  ctx.globalAlpha=opacity*(.63+.2*power-.14*fold)
  ctx.stroke(wires)
  if(bands.length&&!compact){
   ctx.beginPath()
   for(const band of bands)trace(band*stride,cols,3,ctx)
   stroke(ctx,light,lite?3.8:3,opacity*(1-fold)*.96)
  }
 }
 return (ctx,light,p,stroke)=>{
  for(const model of levels[+!!p.lite])drawForm(ctx,model,light,p,stroke)
 }
})()
// A padded fingerless glove. Model in wrist space, project around the
// forearm and move along the punch axis. Cache the mesh between frames.
const drawClosedGlove=(()=>{
 const pi=Math.PI,full=2*pi,{sin,cos}=Math
 const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
 const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))*ease((d-t)/(d-c))
 const corners=new Float32Array(16)
 function stroke(ctx,color,width,alpha){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.globalAlpha=alpha;ctx.stroke()
 }
 function flare(ctx,x,y,r,opacity){
  const glow=ctx.createRadialGradient(x,y,0,x,y,r)
  glow.addColorStop(0,'#ff566d');glow.addColorStop(.32,'#e20538');glow.addColorStop(1,'#ad002000')
  ctx.beginPath();ctx.arc(x,y,r,0,full);ctx.fillStyle=glow;ctx.globalAlpha=opacity;ctx.fill()
 }
 // Each wire is drawn through a lens that follows the knuckles, then
 // pinches and twists into the orbit above the glove before contact.
 function lens(ctx,x,y,charge,power,strike,opacity=1){
  ctx.beginPath()
  for(let i=0;i<22;i++){
   const a=(i%11-5)*52
   for(let j=0;j<=24;j++){
    const b=(j-12)*26,px=256+(i<11?a:b),py=256+(i<11?b:a)
    const dx=px-x,dy=py-y,d=dx*dx+dy*dy
    const bend=(3800+5800*charge-7000*strike)/(16000+d)
    const spin=8000*charge/(7300+d)
    const vx=px-bend*dx-dy*spin,vy=py-bend*dy+dx*spin
    if(j)ctx.lineTo(vx,vy)
    else ctx.moveTo(vx,vy)
   }
  }
  stroke(ctx,'#f34c6c',1.4,opacity*(.095+.20*charge+.08*power))
 }
 function singularity(ctx,x,y,charge,t){
  const r=29*charge
  flare(ctx,x,y,4.3*r,.65*charge)
  for(let face=0;face<2;face++){
   if(face){
    ctx.beginPath();ctx.arc(x,y,r,0,full);ctx.fillStyle='#080409';ctx.globalAlpha=charge;ctx.fill()
    stroke(ctx,'#ff556b',9,charge*.4);stroke(ctx,'#fff3ea',3.3,charge)
   }
   // Far and near halves of the disk straddle the black core.
   for(let j=0;j<3;j++){
    ctx.beginPath()
    for(let i=0;i<=28;i++){
     const a=(i/28+1-face)*pi,dx=cos(a)*(2.08+.37*j)*r,dy=sin(a)*(.34+.07*j)*r
     const px=x+dx+.32*dy,py=y+dy-.32*dx
     if(i)ctx.lineTo(px,py)
     else ctx.moveTo(px,py)
    }
    stroke(ctx,j?'#ff5262':'#ffcbbe',j?1.8:3.8,charge*(1-.25*j))
   }
   const a=t*5.4+face*pi,dx=cos(a)*2.45*r,dy=sin(a)*.41*r
   ctx.beginPath();ctx.arc(x+dx+.32*dy,y+dy-.32*dx,4*charge,0,full)
   ctx.fillStyle='#fff3e6';ctx.globalAlpha=charge;ctx.fill()
  }
 }
 function shock(ctx,time,x,y,strength){
  if(time<0||time>=1)return
  const k=1-time,alpha=strength*k*k,r=18+355*(1-k*k*k)
  ctx.beginPath()
  for(let i=0;i<8;i++){
   const a=(i+.5)*pi/4
   ctx.lineTo(x+cos(a)*r,y+sin(a)*r)
  }
  ctx.closePath()
  stroke(ctx,'#ec1039',16,.22*alpha);stroke(ctx,'#ff9fa7',4,alpha)
 }
 return function drawClosedGlove(ctx,phase,relay=-1,compact=false,vertical=false,lite=false,finish=null,link=null){
  const t=finish?0:12*(phase%1),w=full*(phase%1)
  // A subpixel remnant of the skull or cage blend would switch the
  // silhouette calculation for the last frame of the relay handoff.
  const weight=1-(link?.weight??pulse(relay,0,.5,5.1,5.8))
  const solo=compact||weight<1e-6?0:weight
  // Interpolate the wrist's periodic components across the 0 / 2π boundary.
  const wave=(fn,n,offset=0)=>link?
    solo*fn(n*w+offset)+(1-solo)*fn(n*link.angle+offset):fn(n*w+offset)
  const sway=wave(sin,1)
  const jab=solo*pulse(t,1.12,1.34,1.36,1.72),cross=solo*pulse(t,1.72,1.96,1.99,2.54)
  const knockout=solo*pulse(t,9.83,10.12,10.17,10.85)
  const strike=.72*jab+.88*cross+knockout
  const load=solo*(.75*pulse(t,.75,1.07,1.1,1.33)+pulse(t,9.04,9.78,9.82,10.1))
  const turn=pulse(relay,.07,.72,.79,1.62),windup=pulse(relay,.02,.42,.49,.72)
  const hit=pulse(relay,.48,.75,.78,1.22),push=32*hit-42*windup
  const reach=jab+cross+knockout
  const mix=(a,b)=>a+(b-a)*reach
  const yaw=mix(-.34-.14*wave(sin,2),-.18-.08*cross)+.25*turn
  const tilt=mix(.23+.09*sway,.28+.09*cross+.06*knockout)-.16*turn
  const rest=.94+.083*wave(sin,2,.5)-.13*load
  const roll=mix(rest,1.55-.025*jab+.02*cross)+turn*((vertical?3.06:1.55)-rest)
  const cy=cos(yaw),sy=sin(yaw),ct=cos(tilt),st=sin(tilt),cr=cos(roll),sr=sin(roll)
  const mx=mix(246+7*sway-23*load,291+4*knockout)+(vertical?0:push)
  const my=mix(273+5*wave(cos,2)+7*load,259-3*cross)+(vertical?push:0)
  const far=1570-157*strike+115*load+125*turn+170*windup
  // Set the stage for the return from a top-down octagon to a raised
  // fighting cage. Eight major glove surfaces each become a hinged wall.
  const fold=solo*pulse(t,3.04,4.29,5.75,6.97)
  const unfold=ease((fold-.63)/.37),morph=ease(fold/.76)
  const rise=ease((t-4.17)/1.48),view=.26+.61*rise+.13*(1-unfold)
  const cv=cos(view),sv=sin(view),radius=149+56*unfold
  const height=60+84*rise,hinge=(1-unfold)*1.12
  const inset=sin(hinge)*height,wall=cos(hinge)*height
  const charge=solo*pulse(t,7.72,9.38,9.91,10.13)
  // The singularity closes on the path of the index and middle knuckles.
  const inward=ease((t-9.8)/.32)
  const fx=mx+charge*(138+50*inward),fy=my-75-charge*(100-113*inward)
  ctx.save();ctx.lineCap=ctx.lineJoin='round'
  const center=.48+.32*wave(sin,2,.55)
  const grid=link?solo:1
  if(finish?.amount&&solo){
   // Keep the lens tied to the same moving wrist as the camera pulls back.
   lens(ctx,fx,fy,0,0,0,grid*(1-finish.amount))
   finish.exchange(ctx,finish.phase,true,lite,finish.amount,{mx,my,far,yaw,tilt,roll,center})
   ctx.restore()
   return
  }
  if(!compact){
   if(grid)lens(ctx,fx,fy,charge,fold,strike,grid)
   if(strike>0)flare(ctx,mx+161,my-63,213,strike*.46)
   if(hit>0)flare(ctx,vertical?276:441,vertical?460:220,213,hit*.46)
   if(solo){
    shock(ctx,t-1.34,477,207,.67*solo)
    shock(ctx,t-1.96,484,194,.83*solo)
   }
  }
  if(fold>0){
   const angle=.14-.30*rise
   for(let i=0;i<8;i++){
    const a=(i-2.5)*pi/4+angle
    corners[i*2]=cos(a);corners[i*2+1]=sin(a)
   }
   // Floor inlays and lower rail share the wall projection.
   for(let j=0;j<4;j++){
    const r=radius*(j===0?1:j===1?.89:j===2?.34:.27)
    const z=-height*.5-(j?0:10)
    ctx.beginPath()
    for(let k=0;k<16;k+=2){
     const y=corners[k+1]*r,f=1380/(1380-y*sv-z*cv)
     ctx.lineTo(256+f*corners[k]*r,256+f*(y*cv-z*sv))
    }
    ctx.closePath()
    if(j===0){
     ctx.globalAlpha=.8*unfold;ctx.fillStyle='#2a0712';ctx.fill()
     stroke(ctx,'#ea0e3d',13,.24*unfold)
    }
    stroke(ctx,'#ff4566',j?2.5:5,unfold*(j?.58:.94))
   }
  }
  const light=ctx.createLinearGradient(60,0,433,185)
  light.addColorStop(0,'#c0163f');light.addColorStop(center-.135,'#ed214b')
  const shine=ease((strike+hit-.48)/.52)
  light.addColorStop(center,shine?'rgb(255,'+Math.round(137+104*shine)+','+Math.round(151+74*shine)+')':'#ff8997')
  light.addColorStop(center+.15,'#ee224a');light.addColorStop(1,'#bd183f')
  ctx.lineJoin='bevel'
  makeFist(ctx,light,{mx,my,sy,cy,st,ct,cr,sr,far,morph,fold,wall,height,sv,cv,corners,radius,inset,lite,power:strike+hit,base:"#200710",glow:"#fd1044",compact},stroke)
  if(charge>.005)singularity(ctx,fx,fy,charge,t)
  if(solo){
   shock(ctx,(t-10.12)/1.25,487,197,solo)
   shock(ctx,(t-10.27)/1.15,487,197,.48*solo)
  }
  ctx.restore()
 }
})()

// Lofted cranium with separate orbital rims, nose, jaw and tooth arches.
// Local +z points out of the face. The lower arch rotates at the condyle.
const drawTargetSkull=(()=>{
 const {sin,cos,PI,min,max,abs,atan2}=Math
 function spline(points,u,closed=false){
  const n=points.length,t=u*(closed?n:n-1),k=Math.floor(t),f=t-k
  const sample=i=>points[closed?(i+n)%n:min(n-1,max(0,i))]
  const a=sample(k-1),b=sample(k),c=sample(k+1),d=sample(k+2)
  return b.map((v,j)=>v+.5*f*(c[j]-a[j]+f*(2*a[j]-5*v+4*c[j]-d[j]+f*(3*(v-c[j])+d[j]-a[j]))))
 }
 // [height, half width, front, rear], in skull space
 const vault=[[-199,1,-33,-36],[-197,29,-4,-65],[-188,65,42,-109],[-168,101,88,-146],[-138,126,113,-169],[-101,141,128,-185],[-62,145,136,-189],[-35,142,140,-184],[-2,128,129,-173],[30,127,119,-153],[50,123,125,-120],[66,106,132,-61],[78,83,142,0],[92,68,148,53],[109,64,150,73]]
 const mandible=[[138,55,144,69],[152,54,138,67],[163,57,143,66],[177,52,147,64],[190,39,142,69],[197,20,130,79],[198,2,112,97]]
 const orbit=[[18,3,136],[24,-13,140],[52,-24,133],[83,-23,114],[100,-12,91],[102,12,85],[94,29,95],[69,45,116],[43,44,130],[28,29,137]]
 const nose=[[0,36,153],[10,48,149],[20,79,147],[15,88,149],[0,85,150],[-15,88,149],[-20,79,147],[-10,48,149]]
 const temple=[[116,-40,66],[132,-62,34],[137,-38,-15],[136,1,-26],[123,33,0],[112,27,43]]
 const arches=[[57,79,128],[80,66,118],[107,55,97],[123,46,68],[126,42,32],[123,38,4]]
 const ramus=[[104,44,6],[101,80,16],[93,110,32],[76,127,58],[48,153,99],[26,167,119]]
 function build(lite){
  function patch(m,n,fn){
   const xyz=new Float32Array(3*(m+1)*(n+1)),screen=new Float32Array(2*(m+1)*(n+1))
   for(let i=0;i<=n;i++)for(let j=0;j<=m;j++)xyz.set(fn(j/m,i/n),(i*(m+1)+j)*3)
   return {m,n,xyz,screen}
  }
  function curve(rail,down=false){
   const n=lite?(down?5:16):(down?9:28),m=lite?16:30
   const rows=Array.from({length:n+1},(_,i)=>spline(rail,i/n))
   return {...patch(m,n,()=>[0,0,0]),rows}
  }
  const rims=patch(lite?18:36,lite?3:5,(u,v)=>{
   const [x,y,z]=spline(orbit,u,true),b=cos(PI*v),a=sin(PI*v)
   return [x+(x-60)*(.13*b-.03),y+(y-12)*(.18*b-.05)-max(0,1-y/12)*3*v,z+6*a-4*(1-b)]
  })
  const cavity=patch(lite?18:36,2,(u,v)=>{
   const [x,y,z]=spline(orbit,u,true)
   return [x+(60-x)*(.16+.14*v),y+(12-y)*(.23+.09*v)-max(0,1-y/12)*3,z-8-7*v]
  })
  const nares=patch(22,3,(u,v)=>{
   const [x,y,z]=spline(nose,u,true)
   return [x*(1.29-.33*v),y+(y-68)*(.25-.25*v),z-2+4*sin(v*PI)]
  })
  const brow=patch(lite?7:12,4,(u,v)=>{
   const x=u*100+7,y=-22-17*sin(PI*u)+v*16-3*sin(PI*v)*sin(PI*u)
   return [x,y,140-48*u**2.8+7*sin(PI*v)-3*u]
  })
  const bridge=patch(lite?4:8,lite?5:9,(u,v)=>{
   const x=u*2-1
   return [(20-12*sin(v*PI)+v*3)*x,-25+88*v-7*(1-x*x)*v,136+21*v+6*(1-x*x)-14*x*x]
  })
  const arch=patch(lite?6:12,lite?4:6,(u,v)=>{
   const [x,y,z]=spline(arches,u),r=(v-.5)*(30+10*cos(PI*u)),h=sin(PI*v)
   return [x+9*h+r*.18,y+r,z+7*h]
  })
  const recess=patch(18,4,(u,v)=>{
   const [x,y,z]=spline(temple,u,true)
   return [x-v*8,y+(-25-y)*v*.2,z+(19-z)*v*.17]
  })
  const jawbone=patch(lite?6:11,lite?5:8,(u,v)=>{
   const [x,y,z]=spline(ramus,u),r=v-.5
   return [x+sin(PI*v)*5-r*9,y+r*(18+37*sin(PI*u/2)),z-r*54*(1-u)]
  })
  const teeth=Array.from({length:7},(_,i)=>patch(lite?3:5,lite?3:4,(u,v)=>{
   const th=(i+.5+.48*(2*u-1)*(1-.18*(2*v-1)**4))*PI/14
   const rim=sin(PI*u),ridge=(v-.5)*2
   return [64*sin(th),105+22*v+3.2*ridge*(rim-1)-6*sin(th)**2,75+74*cos(th)+3*rim+2*sin(v*PI)]
  }))
  return {dome:curve(vault),brow,chin:curve(mandible,true),rims,cavity,nares,bridge,arch,recess,jawbone,teeth}
 }
 const cache=[]
 return function drawTargetSkull(ctx,yaw=0,pitch=0,jaw=0,hit=0,lite=false){
  const {dome,brow,chin,rims,cavity,nares,bridge,arch,recess,jawbone,teeth}=cache[+!!lite]??=build(lite)
  const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch),sj=sin(jaw*.24),cj=cos(jaw*.24)
  const base='#10151f',enamel='#202631'
  const light=ctx.createLinearGradient(-175,-33,165,5)
  const heat=(r,g,b)=>Math.round(r+g*hit+b*hit*hit)
  light.addColorStop(0,hit?'rgb('+heat(163,158,-66)+','+heat(181,2,1)+','+heat(202,-105,17)+')':'#a3b5ca')
  light.addColorStop(.19,hit?'rgb('+heat(239,17,-1)+','+heat(245,5,-6)+','+heat(255,-62,14)+')':'#eff5ff')
  light.addColorStop(.55,'#aebdce');light.addColorStop(.87,'#d4dfe9');light.addColorStop(1,'#9fb0c9')
  const boost=lite?1.34:1,opacity=ctx.globalAlpha??1
  let facing=1
  ctx.save();ctx.lineJoin=ctx.lineCap='round'
  function stroke(w,k=1){
   ctx.globalAlpha=opacity*k*facing;ctx.strokeStyle=light;ctx.lineWidth=w*boost;ctx.stroke()
  }
  function fill(c){ctx.globalAlpha=opacity*facing;ctx.fillStyle=c;ctx.fill()}
  function surface(mesh,side=1,lower=false,lathe=false){
   const {xyz,screen,m}=mesh
   let theta=0,front=0,radius=0,back=0,height=0
   for(let i=0,j=0;i<xyz.length;i+=3){
    let x=side*xyz[i],y=xyz[i+1],z=xyz[i+2]
    if(lathe){
     const col=i/3%(m+1)
     if(!col){
      ;[height,radius,front,back]=mesh.rows[Math.floor(i/3/(m+1))]
      theta=atan2(-sy*(front-back)*.5,cy*radius)
     }
     const angle=theta+PI*(col/m-.5)
     y=height;x=radius*sin(angle);z=(front+back)*.5+(front-back)*.5*cos(angle)
    }
    if(lower){
     const a=y-42,b=z-6
     y=42+cj*a+sj*b;z=6+cj*b-sj*a
    }
    const h=cp*y-sp*z,d=sp*y+cp*z
    screen[j++]=cy*x+sy*d
    screen[j++]=h
   }
  }
  function mesh(part,color,outline=2.4,wire=1.16,alpha=.6,ring=false){
   const {m,n,screen:p}=part,step=2*(m+1),end=step*n
   ctx.beginPath()
   for(let i=0;i<step;i+=2)ctx.lineTo(p[i],p[i+1])
   if(!ring){
    for(let i=step*2-2;i<p.length;i+=step)ctx.lineTo(p[i],p[i+1])
    for(let i=p.length-4;i>=end;i-=2)ctx.lineTo(p[i],p[i+1])
    for(let i=end-step;i>0;i-=step)ctx.lineTo(p[i],p[i+1])
   }
   ctx.closePath()
   if(color)fill(color)
   if(outline)stroke(outline)
   if(!wire)return
   ctx.beginPath()
   for(let i=step;i<end;i+=step){
    ctx.moveTo(p[i],p[i+1])
    for(let j=i+2;j<i+step;j+=2)ctx.lineTo(p[j],p[j+1])
   }
   for(let i=2;i<step-2;i+=2){
    ctx.moveTo(p[i],p[i+1])
    for(let j=i+step;j<p.length;j+=step)ctx.lineTo(p[j],p[j+1])
   }
   stroke(wire,alpha)
   if(ring){
    ctx.beginPath()
    for(let i=end;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1])
    ctx.closePath();stroke(outline*.87)
   }
  }
  const near=sy<0?1:-1,far=-near
  const fade=(a,b)=>min(1,max(0,(abs(yaw)-a)/(b-a)))
  function bone(side){
   surface(jawbone,side,true);mesh(jawbone,base,2.25,1,.57)
  }
  facing=fade(.53,.13)
  if(facing)bone(far)
  facing=1
  surface(chin,1,true,true);mesh(chin,base)
  bone(near)
  surface(dome,1,false,true);mesh(dome,base,2.9,1.22,.64)
  facing=fade(.16,.53)*.73
  if(facing){surface(recess,near);mesh(recess,base,1.24,1.06,.54,true)}
  facing=1
  function cheek(side){
   surface(arch,side);mesh(arch,base,2.5,1.05,.68)
  }
  facing=fade(.42,.09)
  if(facing)cheek(far)
  facing=1
  cheek(near)
  function toothRow(side){
   for(let j=6;j>=0;j--){
    facing=side===near?1:min(1,max(0,6.85-abs(yaw)*4.84-j))
    if(!facing)continue
    const tooth=teeth[j]
    surface(tooth,side,true)
    const p=tooth.screen
    for(let i=0;i<p.length;i+=2){p[i]-=3*sy;p[i+1]+=19.8}
    mesh(tooth,enamel,1.5,lite?0:.88,.38)
    surface(tooth,side);mesh(tooth,enamel,1.75,lite?0:.96,.48)
   }
  }
  toothRow(far);toothRow(near)
  function orbit(side){
   surface(brow,side);mesh(brow,base,1.68,.97,.47)
   surface(rims,side);mesh(rims,base,1.7,.94,.6,true)
   surface(cavity,side);mesh(cavity,'#03050a',.75,.84,.20,true)
  }
  facing=fade(1.18,.77)
  if(facing)orbit(far)
  facing=1
  orbit(near)
  surface(bridge);mesh(bridge,base,2.1,1.03,.57)
  surface(nares);mesh(nares,'#030509',1.91,.9,.67,true)
  ctx.restore()
 }
})()

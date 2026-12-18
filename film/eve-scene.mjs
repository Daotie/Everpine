// Three.js virtual film set. One real perspective projection per output frame.
import * as T from 'three'
import {civic,house,pine,prop} from './town/models'
import {traveller} from './town/traveller'
import {starterStyles,themes} from './town/home'
import {softDot} from './town/atmosphere'
const {cos,sin,PI}=Math
const span=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a)))
const ease=(x,a,b)=>{const u=span(x,a,b);return u*u*(3-2*u)}
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(36,1,.1,90)
const add=(o,x,y,z,p=scene)=>{o.position.set(x,y,z);p.add(o);return o}
const solid=(geo,c,r=.68,m=.04)=>{const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}));obj.castShadow=obj.receiveShadow=true;return obj}
const disk=(p,r,rb,h,y,c,matte=.6,metal=.01)=>add(solid(new T.CylinderGeometry(r,rb,h,96),c,matte,metal),0,y,0,p)
const gold=0xffbc53, cream=0xffecbd
const key=add(new T.DirectionalLight(0xffdfac,2.38),5,10,7)
key.castShadow=true
Object.assign(key.shadow.camera,{left:-10,right:10,bottom:-10,top:10,near:.1,far:36})
key.shadow.mapSize.set(1536,1536)
key.shadow.bias=-.0003;key.shadow.normalBias=.021
add(new T.HemisphereLight(0xd0e6ff,0xd18d81,1.52),0,1,0)
add(new T.DirectionalLight(0x779cff,2.24),-8,5,-4)
const texture=softDot()
function halo(root,x,y,z,w=2,c=0xffaf3d,opacity=.56){
 const o=add(new T.Sprite(new T.SpriteMaterial({map:texture,color:c,depthWrite:false,blending:T.AdditiveBlending,opacity})),x,y,z,root)
 o.scale.set(w,w,1)
 return o
}
const region=add(new T.Group(),0,0,0)
const clock=add(civic(),0,.01,-3.35,region)
clock.scale.setScalar(.78)
// Replace decorative, fixed hands with a dial at the hour in the letter.
function cylinderFace(y,r,z,c){
 const d=add(solid(new T.CylinderGeometry(r,r,.02,64),c),0,y,z,clock)
 d.rotation.x=PI/2
}
cylinderFace(4.752,.92,3.21,gold)
cylinderFace(4.752,.84,3.225,cream)
for(let i=0;i<12;i++){
 const a=i*PI/6
 add(solid(new T.BoxGeometry(.044,.124,.022),0x6a351c),.71*sin(a),4.752+.71*cos(a),3.254,clock).rotation.z=-a
}
for(const [len,a] of [[.46,PI*2/3],[.58,0]]){
 add(solid(new T.BoxGeometry(.058,len,.03),0x42242b),-len/2*sin(a),4.752+len/2*cos(a),3.286,clock).rotation.z=a
}
cylinderFace(4.752,.083,3.31,gold)
halo(clock,0,10.96,.29,5)
for(const s of [-1,1]){
 const model=s===-1?starterStyles[0]:starterStyles[3]
 const h=add(house(s+2,themes[model.name],false,model.id),s*4.98,.01,-.83,region)
 h.scale.setScalar(.595);h.rotation.y=-s*.55
 const point=add(prop('lamp'),s*2.6,0,2.26,region)
 point.scale.setScalar(.83)
 halo(point,0,2.96,0,4)
 add(new T.PointLight(0xffad4d,8,4,1.7),s*2.57,2.15,2.52,region)
 const tree=add(pine(121+s,true),s*4.74,0,3.56,region)
 tree.scale.setScalar(.8+s*.051)
 halo(tree,0,4.9,0,2.3)
 for(let i=0;i<3;i++){
  const t=add(pine(195+i*16+s,false),s*(3.51+i*.94),0,-5.24+i*.52,region)
  t.scale.setScalar([1.37,1.59,1.22][i])
 }
 const bench=add(prop('bench'),s*3.1,0,5.55,region)
 bench.scale.setScalar(.82);bench.rotation.y=-s*.91
}
disk(region,8.05,8.16,.63,-.55,0x142a43,.25,.24)
disk(region,8.16,8.11,.13,-.82,gold,.24,.35)
disk(region,8.24,8.16,.15,-.29,gold,.24,.35)
disk(region,8.09,8.23,.22,-.11,0xcde6fe)
for(let i=0;i<90;i++){
 const a=i*PI/45
 const red=add(solid(new T.SphereGeometry(.067,10,6),i%3?gold:cream),8.128*sin(a),-.56,8.128*cos(a),region)
 red.material.emissive.set(0xdd7a23);red.material.emissiveIntensity=.9
}
for(let i=0;i<20;i++){
 const a=i*.88,r=i%2?7.34:6.85
 if(cos(a)<.89) add(solid(new T.SphereGeometry(.49,12,8),0xd9e8ff),r*sin(a),-.16,r*cos(a),region).scale.set(1.7,.74,.92)
}
const friends=[traveller({hair:13,coat:0,scarf:2,face:1},false),traveller({hair:10,coat:3,scarf:14,face:0},false)]
for(const f of friends)region.add(f.root)
const sparkle=halo(region,0,2.27,4.38,1.17)
const heartPoints=new T.Shape()
heartPoints.moveTo(0,-.52)
heartPoints.bezierCurveTo(-1.11,.18,-.34,.74,0,.33)
heartPoints.bezierCurveTo(.34,.74,1.11,.18,0,-.52)
const heartGeo=new T.ExtrudeGeometry(heartPoints,{depth:.07,bevelSegments:4,bevelSize:.034,bevelThickness:.034})
const love=add(solid(heartGeo,0xfd7560),0,2.31,4.45,region)
love.material.emissive.set(0xf94322);love.material.emissiveIntensity=.43
const cup=add(new T.Group(),0,0,0)
const points=[[0,-.67],[.52,-.67],[.63,-.656],[.78,-.56],[.88,-.41],[.925,-.17],[.95,.58],[.945,.61],[.889,.6],[.872,-.12],[0,-.19]]
add(solid(new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),80),0xd02d28,.23),0,0,0,cup)
const handle=add(solid(new T.TorusGeometry(.416,.103,13,64),cream,.25),.965,.005,0,cup)
handle.scale.y=1.05
for(const [y,r,d,c] of [[.61,.91,.072,cream],[-.637,.594,.031,gold],[.495,.951,.015,gold]]){
 const rim=add(solid(new T.TorusGeometry(r,d,14,84),c,.18,.07),0,y,0,cup)
 rim.rotation.x=PI/2
}
disk(cup,.882,.874,.06,.52,0x58231a,.35)
const badge=add(solid(heartGeo,0xffefd7,.35),0,-.012,.924,cup)
badge.scale.setScalar(.66)
for(let i=0;i<6;i++) {
 const a=PI*i/3
 const sweet=add(solid(new T.CylinderGeometry(.126,.13,.189,12),i%2?0xffefe3:0xffc7ba),.4*sin(a),.602,.325*cos(a),cup)
 sweet.rotation.set(.24*sin(5*a),a*2.2,.26*cos(a))
}
add(new T.PointLight(0xffdea6,5,4,1.8),-2,2,1.78,cup)
const mist=Array.from({length:36},()=>halo(cup,0,0,0,.5,0xffe6d3,.24))
function frame(k){
 const t=k/30
 const start=t<5,tea=t>9&&t<15
 region.visible=!tea;cup.visible=tea
 const size=tea?[692,692]:start?[1080,1080]:[1920,1080]
 if(renderer.domElement.width!==size[0]||renderer.domElement.height!==size[1]){
  renderer.setSize(...size);camera.aspect=size[0]/size[1];camera.updateProjectionMatrix()
 }
 if(tea){
  camera.position.set(0,1.58,5.06);camera.lookAt(0,.27,0)
  const u=ease(t,10.42,11.58)
  cup.rotation.y=-1.52+1.91*u-.12*(t-11.56)
  cup.rotation.z=.13*cos(3.21*t)
  cup.position.set(-.112,.03*sin(5*t),0)
  for(const [i,p] of mist.entries()){
   const q=(t*1.04+Math.floor(i/2)/18)%1
   p.position.set((i%2?.28:-.24)+.1*sin(q*7+t*3),.67+.94*q,.32*sin(q*3.1))
   p.material.opacity=Math.sin(q*PI)*.21
   p.scale.setScalar(.126+.41*q)
  }
 }else{
  const u=ease(t,27.21,31.89),meet=ease(t,27.51,30.48)
  const yaw=start?.85-.232*t:.25-.33*u
  const d=start?29.2-.84*t:24.41-13.53*u
  const z=start?0:1.75+2.42*u
  camera.position.set(sin(yaw)*d,start?13.5-t*1.8:11.86-9.85*u,z+cos(yaw)*d)
  camera.lookAt(0,start?2.16:3.37-1.89*u,z)
  for(const [i,f] of friends.entries()){
   const s=i?1:-1
   const walk=start?1:meet
   const delta=start?0:walk-ease(t-1/30,27.51,30.48)
   f.root.position.set(s*(.718+(1-walk)*1.68),.006,3.98+.60*walk)
   f.root.rotation.y=-s*(1.38-.97*(start?1:ease(t,30.01,30.72)))
   f.animate(1/30,delta*2.64,t+i*.31,true,start||t>30.39?'wave':'idle')
  }
  const blink=start?0:ease(t,30.31,30.94)
  love.scale.setScalar(.41*blink);love.rotation.y=.27*sin(t*4)
  love.position.y=sparkle.position.y=2.28+.07*sin(5*t)
  sparkle.material.opacity=.55*blink
 }
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL()
}
window.direct=async ids=>{
 for(const k of ids)await window.capture(k,frame(k))
 renderer.dispose()
}
import * as T from 'three'
import {scatter,type Plan,type Prop} from './plan'
import {market,type Site} from './market'
import {ground} from './ground'
import {pine,house,prop,civic,furniture} from './models'
import {initialLook,type Resident} from './home'
import {dispose,softDot,smoke} from './atmosphere'
export function district(plan:Plan,x:number,z:number,r:number,low:boolean,spots:Site[]=[]){
 const root=ground(plan,x,z,r,low)
 const batches=new Map<string,Prop[]>()
 const objects=scatter(plan,x,z,r).filter(o=>!spots.some(s=>Math.hypot(s.x-o.x,s.z-o.z)<(s.kind==='fire'?4.4:s.kind==='bakery'||s.kind==='music'?4.25:3.1)))
 const square=market(root,plan,spots,x,z,r,low)
 const groups=new Map<number,T.Group>()
 const mist:ReturnType<typeof smoke>[]=[]
 const glows:T.MeshStandardMaterial[]=[]
 // Short stepped timber runs on steep access paths and woodland trails.
 const runs:T.Matrix4[]=[]
 for(const path of plan.roads){
  if(path.kind!=='path'&&path.kind!=='trail')continue
  const pts=path.points
  if(Math.hypot(pts[0].x-x,pts[0].z-z)>r+22)continue
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
   const h1=plan.height(a.x,a.z),h2=plan.height(b.x,b.z)
   if(Math.abs(h2-h1)<.22*len)continue
   const n=Math.max(2,Math.ceil(Math.abs(h2-h1)/.16))
   for(let j=0;j<n;j++){
    const t=(j+.5)/n,u=a.x+dx*t,v=a.z+dz*t
    const m=new T.Matrix4().makeRotationY(Math.atan2(dx,dz))
    m.scale(new T.Vector3(path.width,.23,len/n-.01))
    m.setPosition(u,plan.height(u,v)-.015,v)
    runs.push(m)
   }
  }
 }
 if(runs.length){
  const stairs=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xaf8a71,roughness:.89}),runs.length)
  runs.forEach((m,i)=>stairs.setMatrixAt(i,m))
  stairs.receiveShadow=true;stairs.castShadow=!low;root.add(stairs)
 }
 const shadowMap=softDot()
 const ao=new T.MeshBasicMaterial({map:shadowMap,color:0x192139,transparent:true,opacity:.50,depthWrite:false})
 const plane=new T.PlaneGeometry()
 function shadow(g:T.Group,w:number,h:number,u=0,v=0){
  const m=new T.Mesh(plane,ao);m.position.set(u,.072,v);m.rotation.x=-Math.PI/2;m.scale.set(w,h,1);g.add(m)
 }
 const nearest=objects.filter(o=>o.kind==='lamp').sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
 for(const o of objects){
  const far=(o.x-x)**2+(o.z-z)**2>27**2
  if(far&&o.kind!=='fir'&&o.kind!=='lamp'&&low)continue
  const key=o.kind+(o.kind==='fir'?(far||low?'far':'near')+(Math.floor(o.yaw)%3):'')
  if(!batches.has(key))batches.set(key,[])
  batches.get(key)!.push(o)
 }
 const matrix=new T.Matrix4(),dummy=new T.Object3D()
 for(const [key,list] of batches){
  const kind=list[0].kind
  const model=kind==='fir'?pine(Math.floor(list[0].yaw),false,key.includes('far')):prop(kind)
  if(kind==='fir')shadow(model,4,4)
  model.updateMatrixWorld(true)
  const heights=list.map(a=>plan.height(a.x,a.z)-.04)
  model.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   const inst=new T.InstancedMesh(o.geometry,o.material,list.length)
   list.forEach((a,i)=>{
    dummy.position.set(a.x,heights[i],a.z);dummy.rotation.y=a.yaw;dummy.scale.setScalar(a.scale)
    dummy.updateMatrix()
    inst.setMatrixAt(i,matrix.multiplyMatrices(dummy.matrix,o.matrixWorld))
   })
   inst.userData.props=list;inst.name=o.name;inst.castShadow=o.castShadow&&!key.includes('far');inst.receiveShadow=o.receiveShadow
   inst.computeBoundingSphere();root.add(inst)
   if(o.name==='windows')glows.push(o.material)
  })
 }
 for(const p of nearest.slice(0,low?0:3)){
  const light=new T.PointLight(0xffb042,7,5)
  light.position.set(p.x,plan.height(p.x,p.z)+2.4,p.z);root.add(light)
 }
 function detail(g:T.Group,near:boolean){
  if(near){
   const pipe=g.getObjectByName('chimney')
   if(pipe){const puff=smoke();pipe.add(puff.root);mist.push(puff)}
  }
  g.traverse(o=>{if(o instanceof T.Mesh&&['windows','lights'].includes(o.name))glows.push(o.material)})
 }
 if(Math.hypot(x,z)<r+6){
  const hall=civic();hall.position.z=-2;hall.userData.kind='civic';shadow(hall,13,10);detail(hall,true);root.add(hall)
  for(const s of [-1,1]){
   const bench=prop('bench');bench.rotation.y=-s*.85;bench.position.set(4.5*s,0,3.8);bench.userData.target={x:4.5*s,z:3.8,kind:'bench',yaw:bench.rotation.y,scale:1};root.add(bench)
   const lamp=prop('lamp');lamp.position.set(s*3.35,0,5.1);lamp.userData.target={kind:'lamp',x:s*3.35,z:5.1,yaw:0,scale:1};root.add(lamp);detail(lamp,false)
  }
 }
 function populate(residents:Resident[]){
  for(const resident of residents){
   const i=resident.slot,p=plan.lots[i]
   if(!p||groups.has(i))continue
   const distance=Math.hypot(p.x-x,p.z-z)
   if(distance>r+6)continue
   const g=new T.Group(),far=distance>(low?23:36)
   g.position.set(p.x,plan.height(p.x,p.z),p.z);g.rotation.y=p.yaw;g.userData.slot=i
   const h=house(i,resident.look||initialLook(i),far,resident.houseType)
   h.userData.kind='house';const door=h.getObjectByName('door');if(door)door.userData.kind='door'
   const tree=pine(resident.style+i,true,far);tree.position.set(4.5,0,2);tree.userData.kind='tree'
   g.add(h,tree);shadow(g,11,9);shadow(g,5.3,4.6,4.5,2)
   if(!far){
    const box=furniture('mailbox');box.position.set(-1.72,0,4.6);box.userData.kind='mailbox';g.add(box)
    const lamp=new T.Sprite(new T.SpriteMaterial({map:shadowMap,transparent:true,color:0xff9f28,opacity:.37,blending:T.AdditiveBlending,depthWrite:false}))
    lamp.position.set(0,2.4,3.1);lamp.scale.setScalar(3.9);h.add(lamp)
   }
   detail(g,!far);groups.set(i,g);root.add(g)
  }
 }
 return {root,groups,square,objects,populate,animate(t:number,night:number,boost:number){
  mist.forEach((m,i)=>m.move(t+i*.69))
  glows.forEach((g,i)=>g.emissiveIntensity=.49+night*.84+boost*1.65+Math.cos(t*2+i)*.095)
 },dispose(){dispose(root);shadowMap.dispose();ao.dispose();plane.dispose()}}
}

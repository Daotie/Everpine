import {Cells,dist2,type Point,type Lot} from './land'
import type {Plan,Prop} from './plan'
import {walk} from './roads'

export const doorstep=(lot:Lot)=>walk(lot,lot.yaw,3.8)
export function footpath(p:Plan,bound:number,spots:ReadonlyArray<Point & {kind:string}>=[]){
 let props=new Cells<Prop>(3)
 function populate(objects:Prop[]){
  props=new Cells(3)
  for(const item of objects)props.add(item)
 }
 // The minimap and walking area are square. Network poses are rounded.
 function within({x,z}:Point,margin=0){
  return Math.abs(x)<=bound+margin&&Math.abs(z)<=bound+margin
 }
 function free({x,z}:Point){
  if(!within({x,z})||p.water(x,z)<.84)return false
  const side=Math.abs(x)
  for(const s of spots){
   if(s.kind==='hall')continue
   const dx=x-s.x,dz=z-s.z
   if(s.kind==='bakery'||s.kind==='music'){
    if(Math.abs(dx)<1.67&&dz>=-2.25&&dz<=1.03)return false
   }else if(dx*dx+dz*dz<(s.kind==='fire'?1.06:.68)**2)return false
  }
  if(side<4.96&&z>-5.91&&z<1.58 || side<2.1&&z>=1.58&&z<2.58)return false
  if((side-3.35)**2+(z-5.1)**2<.54**2||(side-4.5)**2+(z-3.8)**2<1.46**2)return false
  if(props.near(x,z,1.65,(o,d)=>d<((o.kind==='bench'?1.32:o.kind==='lamp'?.45:o.kind==='fir'?.66:.51)*o.scale)**2))return false
  return !p.houses.near(x,z,8.2,l=>{
   const dx=x-l.x,dz=z-l.z,c=Math.cos(l.yaw),s=Math.sin(l.yaw)
   const u=c*dx-s*dz,v=s*dx+c*dz
   // The centre aisle passes between the fence posts and stops one step shy of the door.
   if(Math.abs(u)>6.25||v< -4.6||v>5.34)return false
   if(v>4.77)return (u+1.72)**2+(v-4.6)**2<.75**2
   return v<3.36||Math.abs(u)>.71
  })
 }
 function clear(a:Point,b:Point){
  const n=Math.max(1,Math.ceil(Math.sqrt(dist2(a,b))/.23))
  for(let i=1;i<=n;i++)if(!free({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n}))return false
  return true
 }
 // Bounded local A*, snapped relative to the exact doorstep so the last metre
 // always fits through the gate. Prefer packed paths, even if a little longer.
 function find(start:Point,end:Point){
  if(!free(end))return []
  const stride=.55
  type Cell=Point & {u:number;v:number;cost:number;score:number;parent?:Cell}
  const frontier:Cell[]=[{...end,u:0,v:0,cost:0,score:0}]
  const best=new Map([[0,0]])
  for(let count=0;frontier.length&&count<5200;count++){
   let k=0
   for(let j=1;j<frontier.length;j++)if(frontier[j].score<frontier[k].score)k=j
   const c=frontier[k];frontier[k]=frontier[frontier.length-1];frontier.pop()
   if(c.cost!==best.get(c.u*16384+c.v))continue
   if(dist2(start,c)<1.9**2&&clear(start,c)){
    const path:Point[]=[]
    for(let node:Cell|undefined=c;node;node=node.parent)path.push({x:node.x,z:node.z})
    return path
   }
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    if(!i&&!j)continue
    const u=c.u+i,v=c.v+j,key=u*16384+v
    const step=i&&j?Math.SQRT2*stride:stride
    if((best.get(key)??Infinity)<=c.cost+step)continue
    const q={x:end.x+u*stride,z:end.z+v*stride}
    const cost=c.cost+step*(p.streets.has(q,1.05)?1:1.55)
    if((best.get(key)??Infinity)<=cost||!clear(c,q))continue
    best.set(key,cost)
    frontier.push({...q,u,v,cost,score:cost+Math.sqrt(dist2(start,q))*1.18,parent:c})
   }
  }
  return []
 }
 function nearby(pos:Point){
  let slot=-1
  p.houses.near(pos.x,pos.z,5.25,l=>{
   if(dist2(pos,doorstep(l))<=1.05**2){slot=l.index;return true}
  })
  return slot
 }
 return {populate,free,clear,find,nearby,within}
}

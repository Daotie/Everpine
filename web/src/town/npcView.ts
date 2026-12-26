import {Group,Material} from 'three'
import {dist2,type Point} from './land'
import {label,type Site} from './market'
import {traveller} from './traveller'
import {elevation} from './neighbours'
import {residents,timetable,type NpcEncounter,type NpcVisit} from './npc'
import type {Plan} from './plan'

export function townsfolk(plan:Plan,spots:Site[],low:boolean,onStreet?:(list:NpcEncounter[])=>void){
 const root=new Group()
 const sample=timetable(plan,spots)
 function spawn(id:number){
  const character=residents[id]
  const avatar=traveller(character.look,false)
  const badge=label(character.name)
  badge.scale.set(2.42,.64,1);badge.position.y=2.42
  badge.renderOrder=1
  avatar.root.add(badge)
  avatar.root.userData.npc=id
  root.add(avatar.root)
  return {...avatar,badge}
 }
 const avatars=new Map<number,ReturnType<typeof spawn>>()
 const original=new WeakMap<Material,{opacity:number,transparent:boolean}>()
 function fade(group:Group,alpha:number){
  if((group.userData.opacity??1)===1&&alpha===1)return
  group.userData.opacity=alpha
  group.traverse(object=>{
   if(!('material' in object))return
   const m=object.material
   if(!(m instanceof Material))return
   let base=original.get(m)
   if(!base){base={opacity:m.opacity,transparent:m.transparent};original.set(m,base)}
   const transparent=alpha<1||base.transparent
   if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true}
   m.opacity=alpha*base.opacity
  })
 }
 let current:ReturnType<typeof sample>=[]
 let offset=Date.now()-performance.now(),lastList=-Infinity
 let visits:NpcVisit[]=[]
 function sync(snapshot:{now:number,visits:NpcVisit[]}){
  if(!Number.isFinite(snapshot.now)||!Array.isArray(snapshot.visits))return
  offset=snapshot.now-performance.now()
  visits=snapshot.visits.filter(v=>v&&Number.isInteger(v.id)&&residents[v.id]&&
   Number.isInteger(v.slot)&&plan.lots[v.slot]&&Number.isFinite(v.at))
 }
 function draw(now:number,dt:number,clock:number,motion:boolean,focus:Point,feet:Point){
  current=sample(offset+now,visits)
  const present=current.filter(n=>(n.opacity??1)>.25)
  let made=false
  const shown:Point[]=[]
  for(const npc of current){
   let puppet=avatars.get(npc.id)
   const range=low?24:36
   if(npc.opacity===0||dist2(focus,npc)>range*range){
    if(puppet)puppet.root.visible=false
    continue
   }
   if(!puppet){
    if(made)continue
    avatars.set(npc.id,puppet=spawn(npc.id))
    made=true
   }
   const {position,rotation}=puppet.root
   const d=Math.hypot(npc.x-position.x,npc.z-position.z)
   const jump=!puppet.root.visible||d>1.5||!motion
   // If two paths cross, stack labels just for the crossing.
   const stacked=shown.some(p=>dist2(p,npc)<2.5**2)
   puppet.badge.position.y=stacked?3.22:2.42
   shown.push(npc)
   puppet.root.visible=true
   position.set(npc.x,elevation(plan,npc.x,npc.z,npc.action),npc.z)
   const turn=npc.yaw-rotation.y
   rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(jump?1:1-Math.exp(-dt*11))
   puppet.animate(dt,jump?0:d,clock,motion,npc.action)
   fade(puppet.root,npc.opacity??1)
  }
  if(onStreet&&now-lastList>=1000){
   lastList=now
   onStreet(present.filter(npc=>dist2(npc,feet)<=36**2||dist2(npc,focus)<(low?24:36)**2))
  }
  return made
 }
 function read(id:number){return current.find(n=>n.id===id&&(n.opacity??1)>.25)}
 return {root,draw,sync,read}
}

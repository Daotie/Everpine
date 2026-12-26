import {Group} from 'three'
import {dispose} from './atmosphere'
import {traveller} from './traveller'
import {sameLook,type Activity,type Neighbour} from './wardrobe'
import type {Plan} from './plan'

export function elevation(plan:Plan,x:number,z:number,action:Activity){
 return action==='skate'?-.32:action==='sit'?plan.height(x,z):plan.height(x,z)+.094
}

export function neighbours(plan:Plan,low:boolean){
 const root=new Group()
 type Puppet={avatar:ReturnType<typeof traveller>;peer:Neighbour;stale:boolean}
 const actors=new Map<number,Puppet>()
 let queued:Neighbour[]=[]
 function update(rows:Neighbour[],x:number,z:number){
  // Nearest first. Avoid allocating an entire crowd in one animation frame.
  const score=(r:Neighbour)=>(r.x-x)**2+(r.z-z)**2
  const close=rows.filter(r=>score(r)<45**2).sort((a,b)=>score(a)-score(b)).slice(0,low?5:12)
  let changed=false
  for(const [id,p] of actors){
   const peer=close.find(r=>r.slot===id)
   if(peer&&peer.id===p.peer.id&&sameLook(p.peer.look,peer.look)){
    const prev=p.peer
    if(prev.x!==peer.x||prev.z!==peer.z||prev.yaw!==peer.yaw||prev.action!==peer.action)changed=true
    p.peer=peer
   }else{dispose(p.avatar.root);actors.delete(id);changed=true}
  }
  queued=close.filter(peer=>!actors.has(peer.slot))
  return changed||queued.length>0
 }
 function animate(dt:number,time:number,motion:boolean){
  const peer=queued.shift()
  if(peer){
   const avatar=traveller(peer.look,false)
   avatar.root.userData.peerId=peer.id
   root.add(avatar.root)
   actors.set(peer.slot,{avatar,peer,stale:true})
  }
  for(const p of actors.values()){
   const {avatar,peer:{x,z,yaw,action}}=p
   const {position,rotation}=avatar.root
   const d=Math.hypot(position.x-x,position.z-z)
   const jump=p.stale||d>8||!motion||action==='sit'
   const k=jump?1:1-Math.exp(-dt*3.1)
   p.stale=false
   position.x+=(x-position.x)*k;position.z+=(z-position.z)*k
   position.y=elevation(plan,position.x,position.z,action)
   rotation.y+=Math.atan2(Math.sin(yaw-rotation.y),Math.cos(yaw-rotation.y))*k
   avatar.animate(dt,!jump&&d>.08?d*k:0,time,motion,action)
  }
  return queued.length>0
 }
 return {root,update,animate}
}

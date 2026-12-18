import * as T from 'three'
import {dispose} from './atmosphere'
import {Carving,brass,ivory,star} from './carving'
import {traveller} from './traveller'
import {outfit,type Outfit} from './wardrobe'
import type {Item} from './home'

import {seats,type Seat} from './seats'

function sit(group:T.Group,seat:Seat,look?:Outfit){
 const avatar=traveller(outfit(look),false)
 const scale=.8
 avatar.root.name='seated-traveller'
 avatar.root.scale.setScalar(scale)
 // The sit pose lifts the coat by .149 and the hem is .44 above its origin.
 avatar.root.position.set(seat.x??0,seat.height-.589*scale,seat.z)
 avatar.root.rotation.y=seat.yaw??0
 group.add(avatar.root)
 avatar.animate(0,0,0,false,'sit')
 return avatar
}

function toggleLamp(group:T.Group){
 const off=group.userData.off=!group.userData.off
 group.traverse(o=>{
  if(o instanceof T.PointLight)o.intensity=off?0:3
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&o.material.emissive.getHex()){
   // Preserve the GLB's original diffuse and emission for the next switch.
   const m=o.material
   m.userData.original??={color:m.color.clone(),power:m.emissiveIntensity}
   m.color.copy(m.userData.original.color).multiplyScalar(off?.26:1)
   m.emissiveIntensity=off?0:m.userData.original.power
  }
 })
}

function serve(group:T.Group){
 const cup=new Carving()
 cup.pot(0,.15,0,.135,.18,.3,ivory)
 cup.pot(0,.298,0,.157,.157,.01,0x552c26)
 cup.oval(.04,.31,.02,.055,.04,.05,ivory)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/8,b=a+Math.PI/8
  cup.rod([.15+.12*Math.sin(a),.16+.1*Math.cos(a),0],[.15+.12*Math.sin(b),.16+.1*Math.cos(b),0],.022,ivory)
 }
 const mug=new T.Group()
 mug.position.set(.35,.984,.47)
 cup.finish(mug,'hot-cocoa')
 group.add(mug)
}

// One short-lived effect at a time. Never modify a layout or the shared model cache.
function reaction(group:T.Group,kind:string){
 const effect=new T.Group(),b=new Carving()
 group.add(effect)
 const pet=kind==='bear'||kind==='fox',steam=kind==='cocoa'||kind==='table'
 if(kind==='table'&&!group.getObjectByName('hot-cocoa'))serve(group)
 if(steam){
  effect.position.set(.34,1.3,kind==='table'?.47:.18)
  for(let i=0;i<5;i++)b.oval(.065*Math.sin(i*1.6),i*.126,0,.055,.072,.052,ivory)
 }else if(pet){
  effect.position.y=1.48
  b.prism([[-.24,0],[.24,0],[0,-.24]],0,.08,0xff5573)
  for(const s of [-1,1])b.oval(.116*s,.03,0,.136,.136,.061,0xff5573)
 }else if(kind==='plant'){
  effect.position.y=1.44
  for(let i=-1;i<=1;i++)b.oval(i*.23,i===0?.19:0,.04,.079,.13,.079,0x62c5ff)
 }else{
  effect.position.y=kind==='telescope'?2.16:1.13
  for(let i=-1;i<=1;i++)star(b,i*.35,i===0?.2:0,0,i===0?.21:.12,brass)
 }
 b.finish(effect,'reaction',.46)
 const base=effect.position.y
 function reset(){
  group.position.y=0
  group.rotation.z=0
  dispose(effect)
 }
 return {reset,animate(progress:number,angle:number){
  const wave=Math.sin(progress*Math.PI)
  effect.scale.setScalar(Math.min(1,2.4*wave))
  effect.rotation.y=angle-group.rotation.y
  effect.position.y=base+(kind==='plant'?-.85:.65)*progress
  if(pet||kind==='gift'){
   group.position.y=.23*Math.abs(Math.sin(progress*Math.PI*2))*wave
   group.rotation.z=.16*Math.sin(progress*Math.PI*4)*wave
  }
 }}
}

export function roomUse(things:Map<string,T.Group>){
 let avatar:ReturnType<typeof traveller>|undefined
 let effect:ReturnType<typeof reaction>|undefined
 let start:number|undefined
 function stand(){
  if(avatar)dispose(avatar.root)
  avatar=undefined
 }
 function use(item?:Item,look?:Outfit){
  if(!item){stand();return}
  const group=things.get(item.id)
  if(!group)return
  const kind=item.kind
  if(seats[kind]){
   stand()
   avatar=sit(group,seats[kind],look)
  }else if(kind==='lamp'||kind==='lantern')toggleLamp(group)
  else if(kind==='screen')group.scale.x=group.scale.x===1?.37:1
  else{
   effect?.reset()
   effect=reaction(group,kind)
   start=undefined
  }
 }
 function animate(angle:number,t:number,motion:boolean){
  avatar?.animate(0,0,t,motion,'sit')
  if(!effect)return
  start??=t
  const progress=(t-start)/1.65
  if(!motion||progress>=1){effect.reset();effect=undefined}
  else effect.animate(progress,angle)
 }
 return {use,animate}
}

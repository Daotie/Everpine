import * as T from 'three'
import {Carving, marker, brass, trim, iron, ivory} from './carving'
import {carveHead} from './travellerHead'
import {carveCoat,carveScarf,paint} from './travellerKnit'
import {softDot,dispose} from './atmosphere'
import {outfit,type Activity} from './wardrobe'
import {winterProp} from './winterProp'

/** One joint per boot and mitten, plus a swaying scarf and a knitted cap. */
export function traveller(look=outfit(),local=true){
 const root=new T.Group(),body=marker(root,'coat',0,0,0)
 const {coat,thread}=paint(look)
 const b=new Carving(),scarf=new Carving()
 carveCoat(b,look.coat,coat)
 carveHead(b,look,coat)
 carveScarf(b,scarf,look.scarf,thread)
 b.box(0,.734,-.328,.449,.447,.215,0x994937,.085)
 b.box(0,.84,-.445,.455,.154,.064,0xc67344,.044)
 b.box(0,.786,-.491,.088,.096,.033,brass,.012)
 b.finish(body,'parka')
 const tail=marker(body,'scarf',-.21,1,-.28)
 scarf.finish(tail,'knit')
 const limbs=[-1,1].map(s=>{
  const hip=marker(body,'hip',.164*s,.528,0), shoulder=marker(body,'shoulder',.275*s,.894,0)
  const leg=new Carving(),arm=new Carving()
  leg.pot(0,-.172,0,.106,.12,.348,iron)
  leg.oval(0,-.39,.039,.135,.116,.186,trim,10)
  leg.pot(0,-.311,0,.126,.126,.063,0xc77a41)
  leg.finish(hip,'boot')
  arm.rod([0,0,0],[s*.142,-.32,.048],.113,coat,10)
  arm.oval(s*.138,-.308,.054,.121,.078,.115,ivory)
  arm.oval(s*.154,-.389,.074,.114,.117,.11,thread)
  arm.finish(shoulder,'mitten')
  return {s,hip,shoulder}
 })
 const shadow=new T.Mesh(new T.PlaneGeometry(1.7,1.3),new T.MeshBasicMaterial({map:softDot(),color:0x1e2d4e,opacity:.67,transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;root.add(shadow)
 const halo=new T.Mesh(new T.RingGeometry(.62,.67,40),new T.MeshBasicMaterial({color:0xffbb4e,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide}))
 halo.rotation.x=-Math.PI/2;halo.position.y=.046;root.add(halo)
 halo.visible=local
 let phase=0,pace=0,last:Activity='idle',elapsed=0
 let prop:ReturnType<typeof winterProp>
 function animate(dt:number,distance:number,time:number,motion:boolean,action:Activity='idle'){
  if(action!==last){
   if(prop)dispose(prop.root)
   // The fire belongs to the woodland clearing, shared by every visitor.
   prop=action==='warm'?undefined:winterProp(root,action,local)
   elapsed=0;last=action
  }
  elapsed+=dt
  prop?.animate(motion?elapsed:6)
  if(!motion){pace=0;phase=0}
  else{
   phase+=Math.min(.2,distance)*5.3
   pace+=((distance>0?1:0)-pace)*Math.min(1,dt*19)
  }
  const stride=Math.sin(phase)*pace
  const beat=motion?Math.sin(time*6):0,lean=motion?Math.sin(time*3):0
  const dance=action==='dance',sit=action==='sit',play=action==='piano',warm=action==='warm',snow=action==='snow',ice=action==='skate'
  body.position.y=sit?.149:dance?.19*Math.max(0,beat):ice?0:.057*Math.abs(stride)+(1-pace)*.012*Math.sin(time*2.35)
  body.rotation.z=ice?.16:dance?.2*lean:.047*stride
  body.rotation.x=snow?.16+beat*.12:warm?.12:ice?.13:0
  body.rotation.y=dance?.36*beat:0
  halo.visible=local&&!sit
  tail.rotation.x=.39+.66*pace+Math.sin(phase)*.18*pace
  for(const {s,hip,shoulder} of limbs){
   hip.rotation.x=sit?-1.31+s*.09*lean:ice?.41+s*beat*.44:s*stride*.69
   shoulder.rotation.x=play?-1.21+s*beat*.21:snow?-1+beat*.4:warm?-1.24+.12*lean:-s*stride*.57
   shoulder.rotation.z=action==='wave'&&s>0?1.98+.43*beat:ice?s*.94:dance?s*(1.55+.53*beat):play||warm?-s*.38:0
  }
  halo.scale.setScalar(1+Math.sin(time*3)*.07)
 }
 return {root,animate}
}

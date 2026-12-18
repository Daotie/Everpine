import * as T from 'three'
import {dispose} from './atmosphere'
import {traveller} from './traveller'
import type {Outfit} from './wardrobe'

// Render on the existing context so a distant map view or a roof can never
// obscure the clothes. Neither the map camera nor the shared pose changes.
export function outfitPreview(look:Outfit){
 const stage=new T.Scene(),camera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,18)
 const key=new T.DirectionalLight(0xffedcd,2.4)
 key.position.set(2,4,5)
 const plinth=new T.Mesh(new T.CylinderGeometry(.85,.76,.14,48),new T.MeshStandardMaterial({color:0xe1eeff}))
 plinth.position.y=-.07
 let figure=traveller(look,false)
 stage.add(key,new T.HemisphereLight(0xfafaff,0x92768b,1.6),figure.root,plinth)
 camera.position.set(0,2.3,6)
 camera.lookAt(0,1,0)
 const previous=new T.Vector4()
 return {
  dress(next:Outfit){
   dispose(figure.root)
   figure=traveller(next,false)
   stage.add(figure.root)
  },
  draw(renderer:T.WebGLRenderer,w:number,h:number,dt:number,t:number,motion:boolean){
   const side=w>=761||(w>=541&&h<=560)
   const available=side?w-Math.min(380,w*.47)-24:w
   const top=side?h:h-Math.min(450,Math.max(230,h*.42))-16
   const size=Math.max(1,Math.min(available,top,460))
   figure.root.rotation.y=motion?Math.sin(t*.85)*.26:.12
   figure.animate(dt,0,t,motion)
   renderer.getViewport(previous)
   const clear=renderer.autoClear
   try{
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.setViewport((available-size)/2,h-(top+size)/2,size,size)
    renderer.render(stage,camera)
   }finally{
    renderer.setViewport(previous)
    renderer.autoClear=clear
   }
  },
  dispose:()=>dispose(stage)
 }
}

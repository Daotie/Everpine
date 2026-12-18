import * as T from 'three'
import {rand,mix,smooth} from './land'
import {softDot} from './atmosphere'

// Local time affects the scenery only. Gift release always uses the API clock.
export function forecast(seed:number,ms:number,phase:'auto'|'day'|'night'){
 const slot=ms/720000,i=Math.floor(slot)
 const density=mix(rand(seed,i,31),rand(seed,i+1,31),smooth(slot-i))
 const wind=2.3*mix(rand(seed,i,32),rand(seed,i+1,32),smooth(slot-i))-1.15
 const date=new Date(ms+8*3600000),hour=date.getUTCHours()+date.getUTCMinutes()/60
 const eve=date.getUTCMonth()===11&&((date.getUTCDate()===24&&hour>=17)||(date.getUTCDate()===25&&hour<6))
 const night=phase==='night'?1:phase==='day'?0:smooth((Math.abs(hour-12)-4.5)/2.8)
 const dawn=phase==='auto'?smooth(1-Math.abs(hour-7.15)/2.15):0
 const aurora=night*(eve?1:.22+.78*smooth(1-density))
 return {wind,night,aurora,dawn,density,eve:eve&&night>0}
}

// A folded ribbon along the far bank. Its world-space waves, depth testing and
// transparent lower rim leave cottages and the player's silhouette unobstructed.
export function winterSky(seed:number,low:boolean){
 const root=new T.Group(),n=low?42:88
 const geo=new T.PlaneGeometry(1,1,n,4)
 const positions=geo.getAttribute('position'),colors=new Float32Array(positions.count*4)
 const tint=new T.Color(),violet=new T.Color(0xa982ff)
 for(let row=0;row<5;row++)for(let j=0;j<=n;j++){
   const idx=row*(n+1)+j
   tint.setHex(0x56ffcf).lerp(violet,.14*(4-row)+.34*Math.sin(j/n*7)**2)
   colors.set([tint.r,tint.g,tint.b,[0,.28,.62,.9,0][row]*Math.sin(j/n*Math.PI)**2],idx*4)
 }
 geo.setAttribute('color',new T.BufferAttribute(colors,4))
 const veil=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
   depthWrite:false,fog:false,blending:T.AdditiveBlending,forceSinglePass:true}))
 veil.frustumCulled=false
 root.add(veil)
 const sparks=new Float32Array((low?44:108)*3)
 for(let i=0;i<sparks.length;i+=3){
   const a=rand(seed,i,67)*Math.PI*2,r=2+rand(seed,i,33)*7
   sparks.set([Math.cos(a)*r,1+rand(seed,i,34)*7,Math.sin(a)*r],i)
 }
 const glitter=new T.BufferGeometry()
 glitter.setAttribute('position',new T.BufferAttribute(sparks,3))
 const stars=new T.Points(glitter,new T.PointsMaterial({color:0xffcf76,size:low?5:8,map:softDot(),
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,sizeAttenuation:false}))
 root.add(stars)
 let time=-1
 function update(data:ReturnType<typeof forecast>,t:number,focus:T.Vector3,span:number,angle:number,overview:boolean){
   stars.visible=data.eve
   if(stars.visible){stars.rotation.y=t*.066;stars.position.y=.38*Math.sin(t*.79);stars.material.opacity=.8+.17*Math.sin(t*2)}
   veil.visible=data.aurora>.025&&!overview
   if(!veil.visible)return
   veil.rotation.y=angle
   veil.position.copy(focus)
   veil.scale.setScalar(Math.max(13,span))
   veil.material.opacity=data.aurora*.32
   if(time!==-1&&t-time<(low?.095:.045))return
   time=t
   for(let j=0;j<=n;j++){
     const x=j/n-.5,a=x*14+t*.19+seed%41,b=x*27-t*.22
     const edge=.04*Math.sin(a)+.019*Math.cos(b)
     for(let row=0;row<5;row++){
       const h=1-row/4
       positions.setXYZ(row*(n+1)+j,x*3.35,.17+edge+h*(.18+.04*Math.sin(b)),-.36+.07*Math.sin(a)+.05*Math.cos(b)+h*.05)
     }
   }
   positions.needsUpdate=true
 }
 return {root,update}
}

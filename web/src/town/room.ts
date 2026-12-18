import * as T from 'three'
import {furniture} from './models'
import {dispose} from './atmosphere'
import {palette,size,dragSet,dyes,type Design,type Item} from './home'
import {Carving,brass,ivory,snow,spruce,trim} from './carving'
import {roomUse} from './roomUse'
import type {Outfit} from './wardrobe'

// Each placement owns a copy of the GLB geometry. Preserve highlights and emissive details.
function refinish(group:T.Group,it:Item){
 if(!it.tint&&!it.finish)return
 const dye=it.tint?new T.Color(dyes[it.tint]):undefined
 group.traverse(o=>{
  if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial)||o.material.emissive.getHex())return
  const mat=o.material
  if(it.finish){
   mat.roughness=[.83,1,.21,.33][it.finish]
   mat.metalness=it.finish===3?.6:.02
  }
  if(!dye)return
  const colors=o.geometry.getAttribute('color')
  if(!colors){mat.color.lerp(dye,.77);return}
  const shade=new T.Color(),paint=new T.Color()
  for(let i=0;i<colors.count;i++){
   shade.fromBufferAttribute(colors,i)
   const y=.2126*shade.r+.7152*shade.g+.0722*shade.b
   shade.lerp(paint.copy(dye).multiplyScalar(Math.min(1,Math.sqrt(y)*1.62)),.87-Math.pow(y,3)*.65)
   colors.setXYZ(i,shade.r,shade.g,shade.b)
  }
  colors.needsUpdate=true
 })
}
export function position(mesh:T.Object3D,it:Item){
 const [w,d]=size(it)
 mesh.position.set(it.x+w/2-5,0,it.z+d/2-4)
 mesh.rotation.y=-it.r*Math.PI/2
}
export function makeRoom(data:Design,editing:boolean,chosen:string,fire:boolean){
 const root=new T.Group(),walls:T.Group[]=[],things=new Map<string,T.Group>()
 const {look}=data
 const tone=(k:'paper'|'floor'|'light')=>palette[k][look[k]+1]
 const wood='#613937', cream='#ffedcd'
 const zone=data.activeZone??'ground',depth=zone==='balcony'?4:8
 const batches=new Map<T.Group,Carving>()
 function plank(parent:T.Group,c:string,x:number,y:number,z:number,w:number,h:number,d:number){
  if(!batches.has(parent))batches.set(parent,new Carving())
  batches.get(parent)!.box(x,y,z,w,h,d,new T.Color(c).getHex())
 }
 plank(root,wood,0,-.27,0,10.48,.46,depth+.48)
 plank(root,'#dbad73',0,-.18,0,10.5,.05,depth+.5)
 const c=new T.Color(tone('floor'))
 if(zone==='yard')c.lerp(new T.Color(0xe4f3fc),.73)
 for(let i=0;i<depth*2;i++){
  const w=i%2?2:3
  for(let x=0;x<10;){
   const len=Math.min(10-x,x===0?w:3.5)
   plank(root,'#'+c.clone().multiplyScalar(1-.042*((i+x)%4)).getHexString(),x+len/2-5,-.05,i*.5-depth/2+.25,len-.016,.1,.486)
   x+=len
  }
 }
 for(let i=0;i<4;i++){
  const g=new T.Group(),w=i%2?depth:10
  g.rotation.y=i*Math.PI/2;g.translateZ(i%2?-5.11:-depth/2-.11)
  const paper=tone('paper')
  walls.push(g);root.add(g)
  const b=new Carving()
  batches.set(g,b)
  const paint=new T.Color(paper).getHex()
  if(zone==='yard'||zone==='balcony'){
   const balcony=zone==='balcony'
   for(const y of [.22,.88])b.box(0,y,0,w,.115,.15,trim,.03)
   b.box(0,.973,0,w,.09,.19,snow,.04)
   for(let x=-w/2+.25;x<w/2;x+=.5){
    if(balcony){
     b.turn(x,0,0,[[.07,.2],[.05,.34],[.11,.48],[.055,.65],[.07,.86]],paint)
    }else{
     b.arch(x,0,.09,.33,.79,.11,paint)
     b.oval(x,.79,.08,.19,.085,.1,snow)
    }
   }
   for(const x of [-w/2,w/2]){
    b.box(x,.65,0,.26,1.3,.26,trim,.04)
    b.pot(x,1.31,0,.22,.11,.21,brass)
    b.oval(x,1.43,0,.128,.108,.128,snow)
   }
   if(!balcony)for(let k=0;k<6;k++){
    const x=(k%2?1:-1)*(w/2-.36-.39*Math.floor(k/2)),h=.3+.1*Math.sin(k*21)
    b.oval(x,h*.35,-.19,.41,h,.37,spruce)
    b.oval(x,h*1.14,-.19,.36,h*.51,.32,snow)
   }
   continue
  }
  plank(g,paper,0,1.67,0,w+.22,3.38,.2)
  if(zone==='cellar'){
   for(let row=0;row<8;row++)for(let col=0;col<w+(row%2);col++){
    const edge=row%2&&(col===0||col===w)
    const x=col-w/2+(row%2?0:.5)+(edge?(col===0?.25:-.25):0)
    b.box(x,.21+.414*row,.12,edge?.47:.97,.384,.11,new T.Color(paper).multiplyScalar(.42+.092*((row+col)%4)).getHex(),.045)
   }
   for(const x of [-w/2+.32,w/2-.32]){
    b.box(x,1.67,.22,.45,3.34,.36,trim,.05)
    for(let n=0;n<6;n++)b.box(x,.25+.54*n,.26,.54,.48,.36,0x89767a,.05)
   }
   b.arch(0,1.78,.19,1.88,1.33,.16,trim)
   b.arch(0,1.91,.29,1.57,1.055,.08,0xffcb76)
   for(const x of [-.54,-.27,0,.27,.54])b.box(x,2.38,.35,.055,.95,.055,trim)
   continue
  }
  plank(g,wood,0,.4,.12,w,.8,.1)
  for(const y of [.12,.8,3.33])plank(g,'#cb9059',0,y,.12,w+.2,.095,.15)
  for(let x=-w/2;x<=w/2;x+=.5)plank(g,'#945746',x,.43,.192,.035,.65,.032)
  for(const x of [-w/2+.1,w/2-.1])plank(g,wood,x,1.63,.13,.22,3.38,.19)
  for(const x of (i%2?[0]:[-2.8,2.8])){
   plank(g,wood,x,2,.13,1.82,1.76,.14)
   for(const a of [-.38,.38])for(const b of [-.37,.37])plank(g,'#add5e3',x+a,2+b,.225,.69,.66,.05)
   plank(g,cream,x,1.12,.25,2,.12,.4)
   for(const s of [-1,1])plank(g,look.paper>=4?palette.door[look.paper+1]:'#ac4349',x+s*.82,2,.24,.25,1.65,.15)
  }
  if(zone==='attic'){
   b.prism([[-w/2,3.32],[w/2,3.32],[0,4.81]],0,.19,paint)
   for(const s of [-1,1]){
    b.rod([0,4.82,.13],[s*w/2,3.34,.13],.13,trim)
    b.rod([0,3.35,.14],[s*w/4,4.05,.14],.09,trim)
   }
   b.box(0,4.03,.12,.19,1.51,.21,trim)
  }else if(zone==='upper'){
   for(const x of (i%2?[0]:[-2.8,2.8])){
    b.box(x,1.01,.36,1.91,.27,.44,trim,.04)
    for(let j=-3;j<=3;j++){
     b.oval(x+j*.24,1.21,.41,.19,.19,.17,spruce)
     b.oval(x+j*.24,1.34,.5,.078,.075,.08,j%2?ivory:0xbe4f5c)
    }
    b.box(x,2.92,.29,2.12,.17,.48,brass,.05)
   }
  }
 }
 for(const [g,b] of batches)b.finish(g,'architecture')
 batches.clear()
 const grid=new T.GridHelper(10,10,0xffe6a8,0xffe6a8)
 if(editing){
  const pos=grid.geometry.getAttribute('position')
  for(let i=0;i<pos.count;i++)pos.setZ(i,T.MathUtils.clamp(pos.getZ(i),-depth/2,depth/2))
  grid.position.y=.008;grid.material.opacity=.55;grid.material.transparent=true;root.add(grid)
 } else {grid.geometry.dispose();grid.material.dispose()}
 const light=new T.PointLight(tone('light'),28,12,1.8);light.position.set(1,4,2);root.add(light)
 const embers:T.PointLight[]=[]
 let dynamicLights=0
 function attach(it:Item){
  const group=furniture(it.kind)
  refinish(group,it)
  group.userData.item=it.id
  position(group,it);root.add(group);things.set(it.id,group)
  if(it.kind==='fireplace'){
   if(dynamicLights++<3){
    const glow=new T.PointLight(0xff6d22,fire?5:0,4)
    glow.position.set(0,.64,.87);group.add(glow);embers.push(glow)
   }
   const flames=group.getObjectByName('fire')||group.getObjectByName('flame')
   if(flames)flames.visible=fire
  }
  if((it.kind==='lamp'||it.kind==='lantern')&&dynamicLights++<3){
   const l=new T.PointLight(tone('light'),3,3);l.position.y=it.kind==='lamp'?1.6:.65
   group.add(l)
  }
 }
 for(const it of data.items)attach(it)
 const interactions=roomUse(things)
 function use(id:string,look?:Outfit){
  if(editing)return
  const item=data.items.find(i=>i.id===id)
  if(!id||item)interactions.use(item,look)
 }
 const mark=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:0xffdd77,transparent:true,opacity:.57,depthWrite:false}))
 mark.rotation.x=-Math.PI/2;root.add(mark)
 // Each placed GLB owns its materials. Cache and restore the original emission
 // so changing the selection never dims an existing lantern or fireplace.
 const glow=new Map<T.MeshStandardMaterial,{color:T.Color;power:number}>()
 let active:T.Group[]=[] ,dragging=false
 const accent=new T.Color()
 function highlight(it?:Item,ok=true,moving=false){
  const group=editing&&it?things.get(it.id):undefined
  const selected=it&&group?dragSet(it,data.items):[]
  const moved=selected.map(i=>things.get(i.id)!)
  if(active.length!==moved.length||active.some((o,i)=>o!==moved[i])){
   for(const old of active)old.position.y=0
   for(const [mat,saved] of glow){mat.emissive.copy(saved.color);mat.emissiveIntensity=saved.power}
   glow.clear();active=moved
   for(const mesh of active)mesh.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
     if(mat instanceof T.MeshStandardMaterial)glow.set(mat,{color:mat.emissive.clone(),power:mat.emissiveIntensity})
    }
   })
  }
  for(const item of selected)position(things.get(item.id)!,item)
  dragging=moving
  mark.visible=!!group
  if(!it||!group)return
  position(mark,it);mark.rotation.set(-Math.PI/2,0,0);mark.position.y=.022
  const [w,d]=size(it);mark.scale.set(w,d,1);mark.material.color.setHex(ok?0xffdc83:0xff544b)
 }
 function restoreSelection(){
  for(const i of data.items)position(things.get(i.id)!,i)
  highlight(data.items.find(i=>i.id===chosen))
 }
 restoreSelection()
 function sync(next:Design,edit:boolean,id:string,burning:boolean){
  if(edit!==editing||next.activeZone!==data.activeZone||next.look.paper!==look.paper||next.look.floor!==look.floor||next.look.light!==look.light)return false
  // Keep the sitter and local switches in place when tending the fireplace.
  if(burning!==fire){
   fire=burning
   for(const it of data.items)if(it.kind==='fireplace'){
    const group=things.get(it.id)!
    const flames=group.getObjectByName('fire')||group.getObjectByName('flame')
    if(flames)flames.visible=fire
   }
  }
  const byId=new Map(next.items.map(it=>[it.id,it]))
  const remove=data.items.filter(it=>{
   const n=byId.get(it.id)
   return n?.kind!==it.kind||it.tint!==n.tint||it.finish!==n.finish
  })
  if(remove.some(it=>it.kind==='lamp'||it.kind==='lantern'||it.kind==='fireplace'))return false
  for(const it of remove){dispose(things.get(it.id)!);things.delete(it.id)}
  for(const it of next.items){
   const mesh=things.get(it.id)
   if(mesh)position(mesh,it)
   else attach(it)
  }
  data=next
  chosen=id;restoreSelection()
  return true
 }
 return {root,things,highlight,restoreSelection,sync,use,animate(angle:number,t:number,motion=true){
  interactions.animate(angle,t,motion)
  walls.forEach((g,i)=>g.visible=Math.cos(angle-i*Math.PI/2)>.02)
  for(const l of embers)l.intensity=fire?5+.75*Math.sin(t*7)+.33*Math.sin(t*15):0
  if(active.length){
   const pulse=motion?.5+.5*Math.sin(t*(dragging?5.8:3.9)):.64
   const strength=dragging?.24+.44*pulse:.10+.27*pulse
   mark.material.opacity=.32+.42*pulse
   accent.copy(mark.material.color).multiplyScalar(strength)
   for(const [mat,saved] of glow){
    mat.emissive.copy(saved.color).multiplyScalar(saved.power).add(accent)
    mat.emissiveIntensity=1
   }
   for(const mesh of active)mesh.position.y=dragging?.13:0
  }
 }}
}

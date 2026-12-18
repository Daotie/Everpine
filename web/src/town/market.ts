import {Group,PointLight,Sprite,SpriteMaterial,CanvasTexture,SRGBColorSpace} from 'three'
import {Carving,TAU,star,brass,glow,iron,ivory,red,snow,spruce,stone,trim,wood} from './carving'
import type {Plan,Point} from './plan'
import {rand} from './land'
import {winterProp} from './winterProp'
import type {Prop} from './plan'
export {campSeatPosition as activitySeat} from './presence'
import type {Place,Site} from './venues'
export type {Station,Place,Site} from './venues'
import {places} from './places'
export {places}
export function label(text:string){
 const canvas=document.createElement('canvas');canvas.width=360;canvas.height=94
 const ctx=canvas.getContext('2d')!
 ctx.fillStyle='#153445eb';ctx.strokeStyle='#ffde9f';ctx.lineWidth=4
 ctx.beginPath();ctx.roundRect?ctx.roundRect(4,4,352,86,42):ctx.rect(4,4,352,86);ctx.fill();ctx.stroke()
 ctx.fillStyle='#ffeac7';ctx.font='bold 46px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.fillText(text,180,47,318)
 const tex=new CanvasTexture(canvas);tex.colorSpace=SRGBColorSpace
 const sprite=new Sprite(new SpriteMaterial({map:tex,transparent:true,depthWrite:false}))
 sprite.scale.set(3.35,.88,1);return sprite
}
function shop(root:Group,bakery:boolean){
 const b=new Carving(),l=new Carving(),color=bakery?0xa64c38:0x296f72
 const face=bakery?0xf9cd89:0x8db7aa
 b.box(0,.03,-.67,2.88,.58,2.59,stone,.09)
 b.box(0,1.43,-1.7,2.56,2.42,.27,color,.05)
 for(const s of [-1,1]){
  b.box(s*1.25,1.46,-.63,.18,2.44,2.16,wood)
  b.box(s*1.255,1.42,-.57,.22,1.57,1.81,face)
  b.box(s*1.27,1.41,.4,.19,2.64,.18,trim,.04)
  b.box(s*1.27,2.34,.4,.25,.19,.25,brass)
  // Side casements make the stalls readable even from the rear approach.
  l.box(s*1.37,1.56,-.63,.036,.88,1.09,glow)
  for(const z of [-1.22,-.63,-.04])b.box(s*1.4,1.56,z,.077,1.08,.063,trim)
  for(const y of [1.06,1.59,2.06])b.box(s*1.4,y,-.63,.09,.078,1.28,wood)
  b.box(s*1.425,1.13,-.63,.16,.052,1.32,snow)
  b.rod([s*1.27,1.89,.51],[s*.76,2.47,.51],.054,wood)
  const pitch=bakery?.59:.37
  b.at(s*.77,2.68+.77*Math.tan(pitch),-.59,0,()=>{
   b.box(0,0,0,1.62/Math.cos(pitch),.22,2.96,color,.05)
   b.box(0,.17,0,1.68/Math.cos(pitch),.16,3.01,snow,.08)
   for(let j=0;j<4;j++)b.oval(.43-j*.36,.16,1.47,.26,.118,.145,snow)
  },-s*pitch)
 }
 b.prism([[-1.42,2.54],[1.42,2.54],[0,bakery?3.62:3.21]],-.54,2.45,color)
 b.box(0,2.56,.7,2.95,.16,.17,ivory,.03)
 b.box(0,.65,.26,2.51,.85,.39,color,.05)
 b.box(0,1.066,.3,2.85,.13,.72,wood,.06)
 for(let i=-4;i<=4;i++){
  const x=i*.268
  b.box(x,.66,.48,.228,.61,.039,i%2?color:face,.02)
  const y=2.39+x*x*.105
  if(i>-4)b.rod([x-.268,2.39+(x-.268)**2*.105,.67],[x,y,.67],.018,iron)
  b.rod([x,y,.67],[x,y-.13,.67],.018,iron)
  l.oval(x,y-.15,.67,.053,.08,.056,glow)
 }
 if(bakery){
  b.box(-.79,3.32,-1.1,.38,1.57,.38,red)
  b.box(-.79,4.11,-1.1,.53,.18,.52,snow,.065)
  b.arch(0,.63,-.96,1.57,1.49,.95,stone)
  l.arch(0,.89,-.46,1.17,.98,.08,glow)
  for(let i=-1;i<=1;i++){
   b.oval(i*.75,1.25,.36,.33,.158,.205,0xd58432)
   for(const dx of [-.135,0,.135])b.rod([i*.75+dx-.034,1.402,.355],[i*.75+dx+.032,1.34,.518],.023,ivory)
  }
  b.oval(0,3.02,.72,.56,.25,.09,0xf5c579)
  for(let i=-1;i<=1;i++)b.rod([i*.22,3.17,.81],[i*.22-.1,2.91,.81],.033,wood)
 }else{
  for(let i=0;i<9;i++){
   const x=(i-4)*.23,h=.68+.45*Math.cos(i*.72)
   b.pot(x,1.15+h/2,-.26,.085,.085,h,brass)
   b.pot(x,1.18+h,-.26,.126,.126,.068,ivory)
   b.box(x,1.145,.4,.206,.063,.361,ivory)
   if(i%4!==2)b.box(x+.103,1.19,.334,.091,.077,.242,iron)
  }
  for(const s of [-1,1]){
   b.oval(.28*s,2.726,.79,.124,.091,.054,brass)
   b.box(.28*s+.092,2.863,.79,.051,.32,.053,brass)
  }
  b.box(.092,3.021,.79,.61,.076,.065,brass)
 }
 b.finish(root,'stall');l.finish(root,'windows',.82)
}
function trail(root:Group,kind:Place){
 const b=new Carving()
 b.pot(0,.83,0,.134,.078,1.89,wood)
 b.box(0,1.45,0,1.52,.48,.14,spruce,.05);b.box(0,1.74,0,1.62,.12,.19,snow,.05)
 star(b,0,1.46,.1,.215)
 if(kind==='ridge'){
  for(let i=0;i<3;i++)b.at(.7,0,.43,i*TAU/3,()=>b.rod([0,0,.43],[0,1.16,0],.052,trim))
  b.rod([.16,1.04,.49],[1.31,1.6,.41],.148,brass)
  b.rod([1.25,1.57,.41],[1.43,1.65,.4],.191,iron)
  b.rod([1.43,1.65,.4],[1.45,1.66,.399],.159,0x6badc3)
  b.rod([.13,1.025,.49],[-.05,.94,.5],.083,iron)
  b.oval(.71,1.16,.43,.168,.143,.156,trim)
  for(let i=0;i<4;i++)b.oval(-.52+i*.11,1.39+.05*Math.sin(i*2),.08,.027,.027,.018,ivory,5)
 }else if(kind==='lake'){
  for(const s of [-1,1])b.rod([.5,.03,s*.28],[.96,1.99,s*.33],.042,wood)
  b.pot(-.53,.245,.47,.252,.34,.49,0x597895)
  b.pot(-.53,.48,.47,.355,.355,.08,ivory)
  b.pot(-.53,.525,.47,.283,.279,.016,0x629fba)
  b.rod([.96,1.99,.33],[1.19,.67,.42],.011,stone)
  b.oval(1.19,.67,.42,.065,.114,.065,red)
  b.pot(1.19,.67,.42,.068,.068,.051,ivory)
  for(const side of [-1,1])b.rod([-.53+side*.31,.43,.47],[-.53,.82,.47],.021,iron)
 }else{
  for(let i=0;i<6;i++)b.rod([.44,.14+Math.floor(i/2)*.22,-.4+i%2*.25],[1.57,.14+Math.floor(i/2)*.22,-.4+i%2*.25],.14,wood)
  b.oval(.99,.74,-.3,.59,.14,.35,snow)
  for(const s of [-1,1])b.box(1+s*.33,.365,-.29,.061,.67,.53,trim)
  b.pot(-.53,.19,.22,.393,.35,.47,wood)
  b.pot(-.53,.435,.22,.33,.32,.045,0xd6a377)
  b.rod([-.65,.51,.22],[-.43,1.08,.23],.04,trim)
  b.box(-.65,.57,.22,.32,.181,.07,iron,.033)
 }
 b.finish(root,'outpost')
}
function clearing(root:Group,p:Plan,s:Site,low:boolean){
 const b=new Carving()
 const y=(x:number,z:number)=>p.height(s.x+x,s.z+z)-root.position.y
 // One baked surface for the charcoal bed, melted snow, kindling and all six seats.
 b.turn(0,0,0,[[0,-.08],[.9,-.08],[.86,.037],[.56,.056],[0,.06]],0x59413d,18,
   (a,r,h)=>{
    const radius=r*(1+.07*Math.sin(a*5))
    const x=Math.sin(a)*radius,z=Math.cos(a)*radius
    return [x,y(x,z)+h,z]
   })
 for(let i=0;i<6;i++){
  const a=i*TAU/6,x=Math.sin(a)*1.7,z=Math.cos(a)*1.7
  b.at(x,y(x,z),z,a,()=>{
   b.pot(0,.155,0,.346,.295,.58,wood,12)
   b.pot(0,.47,0,.326,.332,.083,0xc79962,12)
   b.pot(0,.515,0,.212,.211,.018,0xa36b44,12)
   b.pot(0,.527,0,.17,.17,.009,0xe5b47a,10)
   if(!low)for(let k=0;k<6;k++)b.at(0,0,0,k*TAU/6,()=>b.rod([0,.021,.34],[.035,.388,.303],.024,0x663d2e,4))
  })
 }
 for(let i=0;i<14;i++){
  const a=i*TAU/14+.09,r=2.87+.28*rand(p.key,i,42)
  const x=r*Math.sin(a),z=r*Math.cos(a)
  b.at(x,y(x,z),z,a,()=>{
   const size=.13+rand(p.key,i,85)*.095
   if(i%4===0){
    b.rod([-.37,.07,0],[.26,.072,.16],.045,wood)
    b.rod([-.11,.078,.061],[.12,.076,-.15],.026,trim)
   }else{
    b.oval(0,.03,0,size*1.36,size*.68,size,stone,6)
    b.oval(0,.035+size*.49,0,size*1.29,size*.32,size*.93,snow,6)
   }
  })
 }
 b.finish(root,'seats')
 if(low)return
 const sparks=new Carving()
 for(let i=0;i<7;i++){
  const a=i*2.39,h=(i%3)*.153
  sparks.oval(Math.sin(a)*.217,h,Math.cos(a)*.18,.015,.037,.015,glow,4)
 }
 const motes=sparks.finish(root,'sparks',1.45)!
 return (t:number)=>{
  const u=(t*.87)%1
  motes.position.set(.13*u,.58+u*.88,.06*u)
  motes.rotation.y=t*1.67
  motes.scale.setScalar(Math.sin(Math.PI*u))
 }
}
export function market(root:Group,p:Plan,spots:Site[],x:number,z:number,r:number,low:boolean){
 let fire:ReturnType<typeof winterProp>
 let sparks:ReturnType<typeof clearing>
 const badges:Sprite[]=[]
 for(const s of spots){
  if(s.kind==='hall'||Math.hypot(s.x-x,s.z-z)>r+4)continue
  const g=new Group();g.position.set(s.x,p.height(s.x,s.z),s.z);g.userData.site=s;root.add(g)
  const building=s.kind==='bakery'||s.kind==='music'
  if(building)shop(g,s.kind==='bakery')
  else if(s.kind==='fire'){
   const anchor=new Group();anchor.position.set(0,.12,-1.04);g.add(anchor)
   fire=winterProp(anchor,'warm',!low)
   sparks=clearing(g,p,s,low)
  }else trail(g,s.kind)
  const badge=label(places[s.kind]);badge.position.set(0,building?4.65:s.kind==='fire'?2.43:2.56,0)
  g.add(badge);badges.push(badge)
 }
 const pulse=new PointLight(0xffcb71,0,5);root.add(pulse)
 let flash=-10
 return {
  glow(pt:Point,t:number){pulse.position.set(pt.x,p.height(pt.x,pt.z)+1.4,pt.z);flash=t},
  update(t:number,overview:boolean){
   fire?.animate(t)
   sparks?.(t)
   for(const badge of badges)badge.scale.setScalar(overview?1.48:1).multiply({x:3.35,y:.88,z:1})
   pulse.intensity=8*Math.max(0,1-(t-flash)/1.8)
  }
 }
}
export type HitTarget=Prop|Site

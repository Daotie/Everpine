import {Group, OrthographicCamera, Sprite, SpriteMaterial} from 'three'
import {Carving,brass,ivory,iron,spruce,red,star,marker,TAU} from './carving'
import {softDot} from './atmosphere'
import {traveller} from './traveller'
import {outfit} from './wardrobe'

export type BakeryView={
 ovens:{recipe:number,elapsed:number}[]
 orders:{id:number,seat?:number}[]
 readyAt:number
 burnAt:number
 plate:number
 topping:number
 drink:boolean
 paused:boolean
 brewing?:number
 cups?:number
 tools?:readonly boolean[]
}
const walnut=0x6a3631,coffee=0x452a29,butter=0xffd992
const {cos,sin,PI}=Math

function bread(b:Carving,i:number){
 if(i===1){
  for(let n=-3;n<=3;n++){
   const k=1-Math.abs(n)*.17
   b.at(.158*n,.145*k,.048*n*n-.18,-n*.31,()=>{
    b.oval(0,0,0,.165,.21*k,.32*k,Math.abs(n)%2?0xd67828:0xf09436,12)
    b.oval(0,.159*k,.025,.13,.057*k,.145*k,0xffc777)
   },-n*.1)
  }
 }else{
  const rye=i===2
  b.oval(0,.17,0,.54,.27,rye?.31:.44,rye?0x935034:0xe89335,16)
  for(let j=-1;j<=1;j++){
   b.at(j*.206,.42-.052*Math.abs(j),0,-.57,()=>{
    b.oval(0,0,0,.052,.04,.176,rye?0xdbac72:butter)
   },-j*.52)
  }
  if(!rye)for(let j=0;j<7;j++)b.oval(.37*cos(j),.345,.28*sin(j),.032,.018,.016,ivory)
 }
}

export type Carry={x:number,y:number,kind:string,index:number,progress:number}
const sauces=[0xf5274c,0xffa618,0xfff8de]
const teal=0x24746c

// Keep the room behind the visitors, and the bench in front of their coats.
// Static details are merged so widening the window doesn't add draw calls.
function bakeryRoom(root:Group){
 const b=new Carving(),light=new Carving()
 b.box(0,3,-7,30,5,.3,walnut)
 for(let i=-3;i<=3;i++){
  const x=i*4.25
  b.arch(x,.78,-6.8,4.14,4.5,.15,coffee)
  b.arch(x,.81,-6.68,3.98,4.37,.14,0x243f61)
  for(let n=0;n<17;n++){
   b.oval(x+1.8*sin(n*16),1.2+3.1*Math.abs(cos(n*31+x)), -6.5,.027,.027,.022,ivory,5)
  }
  b.oval(x,.99,-6.45,2.1,.48,.1,0x9abccc)
  for(let s=-2;s<=2;s++){
   const px=x+s*.76,h=.62+.28*cos(s*3+x)+.082*sin(x+s*4.43)
   for(let j=0;j<3;j++){
    const y=1.35+j*h*.64
    b.pot(px,y,-6.1,.6-.09*j,0,h*1.52,0x17394b,7)
    b.pot(px,y+.136,-6.1,.52-.09*j,0,h*1.27,0xc0e2ef,7)
   }
  }
  b.box(x,2.7,-5.51,.1,3.89,.12,coffee)
  b.box(x,3.2,-5.5,4.08,.12,.12,coffee)
  b.box(x,1.15,-5.4,4.04,.21,.18,0xecf5ee,.07)
  b.box(x+2.125,2.7,-5.25,.25,4.5,.3,walnut,.05)
 }
 for(let i=-29;i<=29;i++){
  const y=4.88-.28*cos(i*.66),x=i*.46
  b.oval(x,y,-4.88,.45,.22,.21,i%2?teal:spruce)
  b.oval(x,y-.16,-4.68,.083,.086,.084,i%2?red:brass)
  if(i%3===0){
   b.rod([x,y-.15,-4.63],[x,y-.48,-4.63],.019,brass)
   star(light,x,y-.54,-4.63,.163)
  }
 }
 for(const s of [-1,1]){
  const x=s*2.7
  b.rod([x,5,-4],[x,3.97,-4],.039,coffee)
  b.pot(x,4.01,-4,.16,.12,.24,brass,12)
  b.pot(x,3.77,-4,.47,.16,.32,spruce,16)
  b.pot(x,3.62,-4,.48,.48,.05,brass,16)
  light.oval(x,3.59,-4,.24,.14,.245,0xffde9d)
 }
 b.box(0,-2.14,.3,30,6.1,.13,coffee)
 for(let j=0;j<10;j++){
  const y=.58-j*.61
  b.box(0,y,.4,30,.601,.06,j%2?0xb96b3a:0xc57949)
  b.box(0,y+.282,.44,30,.025,.02,0xd78e50)
  for(let i=-5;i<=5;i++){
   const x=i*2.3+sin(i+5*j)
   b.oval(x,y+.22*sin(j*i+3),.447,.53+.3*cos(i-j),.011,.008,0xa8542a,6)
  }
 }
 for(const y of [.91,-2.25]){
  b.box(0,y,.49,30,.14,.13,walnut)
  b.box(0,y+.043,.56,30,.023,.02,brass)
 }
 b.finish(root,'pine & maple')
 light.finish(root,'festoon',.75)
}

function basket(b:Carving,recipe:number){
 b.turn(0,-.38,0,[[0,0],[.5,0],[.66,.35],[.6,.38],[.48,.166],[0,.166]],0x9e4b21,20)
 for(let i=0;i<3;i++){
  const r=.54+.05*i
  b.turn(0,-.31+.105*i,0,[[r,0],[r+.03,.07]],0xd58a3d,20)
 }
 for(let i=-4;i<=4;i++){
  const a=i*.34
  b.rod([.52*sin(a),-.33,.52*cos(a)],[.66*sin(a),-.02,.66*cos(a)],.027,butter)
 }
 b.turn(0,0,0,[[.6,-.06],[.69,-.04],[.68,.01],[.62,.038],[.57,-.04],[0,-.04]],ivory,22,
  (a,r,h,k)=>[r*cos(a),h+(k>=2&&k<4?.029*sin(a*8):0),r*sin(a)])
 b.at(0,.046,.006,recipe===1?.06:-.19,()=>bread(b,recipe),0,.1)
}
function jar(b:Carving,i:number){
 const paint=sauces[i]
 b.turn(0,-.5,0,[[0,0],[.414,0],[.52,.1],[.52,.59],[.43,.67],[.42,.84],[0,.84]],paint,18)
 b.pot(0,-.178,0,.535,.536,.305,i===2?teal:ivory,18)
 b.pot(0,.34,0,.474,.474,.1,brass,18)
 b.pot(0,.396,0,.41,.41,.06,coffee,18)
 b.oval(0,.424,0,.385,.066,.385,paint,16)
 b.rod([.05,.44,-.056],[.412,.945,-.22],.05,coffee)
 b.rod([.224,.69,-.134],[.45,1.006,-.25],.085,brass)
 if(i===0){
  b.oval(0,-.18,.545,.153,.15,.049,paint)
  b.oval(0,-.054,.565,.11,.047,.03,spruce)
 }else if(i===1)b.pot(0,-.18,.541,.145,.145,.221,paint,6)
 else star(b,0,-.175,.552,.168,ivory)
}
function bin(b:Carving){
 b.pot(0,-.035,0,.426,.567,.88,iron,14)
 b.pot(0,.404,0,.602,.602,.125,teal,14)
 b.pot(0,.468,0,.506,.506,.018,coffee,14)
 for(let i=-1;i<=1;i++)b.box(i*.117,-.049,.498,.045,.268,.044,ivory,.015)
 b.box(0,.164,.52,.414,.048,.047,ivory)
 b.box(0,.218,.526,.131,.055,.036,ivory)
}

function milkPot(root:Group){
 const pot=marker(root,'copper',0,0,0)
 const b=new Carving()
 b.at(-3.21,-.988,-.73,0,()=>{
  b.pot(3.21,.43,.73,.81,.76,.22,spruce,18)
  b.pot(3.21,.55,.73,.75,.75,.06,brass,18)
  b.turn(3.21,.58,.73,[[0,0],[.59,0],[.69,.13],[.67,.66],[.57,.82],[0,.84]],0xbb563b,20)
  b.pot(3.21,1.395,.73,.63,.61,.09,brass,20)
  b.oval(3.21,1.46,.73,.58,.17,.58,0xb74e31,20)
  b.pot(3.21,1.67,.73,.095,.15,.13,coffee)
  b.box(3.21,1,1.406,.24,.47,.06,brass,.08)
  b.box(3.21,1,1.445,.164,.39,.036,coffee,.06)
  b.rod([2.64,1.164,.75],[2.31,1.164,.75],.102,brass)
  for(let j=0;j<6;j++){
   const p=(a:number):[number,number,number]=>[3.77+.425*sin(a),1.02+.332*cos(a),.73]
   b.rod(p(PI*j/6),p(PI*(j+1)/6),.065,coffee)
  }
 })
 b.finish(pot,'kettle')
 // Brass expansion band, second counter and two enamel cup symbols.
 const band=new Carving()
 band.pot(0,.239,0,.718,.712,.14,teal,20)
 for(const h of [.172,.306])band.pot(0,h,0,.724,.724,.036,brass,20)
 for(const x of [-.35,.35]){
  band.at(x,-.034,.63,x*.7,()=>{
   band.box(0,0,.018,.253,.251,.04,spruce,.053)
   band.box(-.015,.009,.05,.101,.117,.037,ivory,.01)
   band.rod([.022,.028,.064],[.063,.028,.064],.023,ivory)
  })
 }
 const twin=band.finish(pot,'double kettle')!
 const level=new Carving(),stream=new Carving(),shaft=new Carving(),lever=new Carving()
 shaft.rod([0,0,0],[-1,0,0],.07,brass)
 lever.rod([0,.063,0],[0,-.154,0],.082,brass)
 lever.rod([.16,0,0],[.09,.24,0],.039,iron)
 lever.oval(.09,.255,0,.117,.091,.092,red)
 const pipe=shaft.finish(pot,'pipe')!,tap=lever.finish(pot,'tap')!
 level.box(0,0,.75,.095,.33,.03,butter,.034)
 stream.pot(0,-.5,0,.046,.039,1,coffee)
 const gauge=level.finish(pot,'gauge',.3)!,pour=stream.finish(pot,'pour')!
 const boil=steam(pot,0,.74,0)
 return {pot,resize(width:number,scale:number,cup:number){
  pot.scale.setScalar(scale)
  pot.position.set(.35*width,-.34,2.7)
  const reach=width*.19/scale
  const gap=.57-cup*.27
  const height=.176
  pipe.position.set(-.83,height,.02)
  pipe.scale.x=reach-.83
  tap.position.set(-reach,height,.02)
  pour.position.set(-reach,height-.125,.02)
  pour.scale.y=height-.1+gap/scale
 },update(s:BakeryView,t:number){
  twin.visible=!!s.tools?.[2]
  const progress=s.brewing?1-s.brewing/3:(s.cups??0)/(twin.visible?2:1)
  boil(t,!!s.brewing)
  gauge.visible=progress>0
  gauge.scale.y=progress
  gauge.position.y=-.145*(1-progress)
  pour.visible=!!s.brewing&&s.brewing<.85
  tap.rotation.z=pour.visible?.39:0
 }}
}
function oven(root:Group,n:number){
 const group=marker(root,'oven'+n,0,0,0)
 const b=new Carving()
 b.box(0,.44,0,1.99,.86,1.33,spruce,.122)
 b.box(0,.44,.668,1.86,.75,.04,brass,.094)
 b.box(0,.44,.7,1.78,.68,.06,iron,.076)
 b.box(-.19,.44,.754,1.29,.556,.08,coffee,.07)
 for(const y of [.29,.594]){
  b.rod([.669,y,.727],[.669,y,.865],.103,brass,14)
  b.rod([.669,y,.858],[.669,y,.883],.072,walnut)
 }
 b.box(-.19,.18,.851,1.3,.04,.27,brass,.018)
 b.finish(group,'enamel')
 const lining=new Carving()
 lining.box(-.19,.176,.936,1.31,.086,.2,0xf17837,.035)
 for(const x of [-.8,.42])lining.box(x,.193,.986,.087,.134,.143,brass,.025)
 for(let j=0;j<5;j++)lining.box(-.59+j*.2,.182,1.04,.117,.044,.014,ivory,.008)
 const liner=lining.finish(group,'insulated rack',.24)!
 const lamp=new Carving()
 lamp.box(-.19,.44,.801,1.225,.5,.022,0x672c1a,.08)
 const glow=lamp.finish(group,'heat',.2)!
 const rack=marker(group,'dough',-.19,.236,.918)
 rack.rotation.x=.18
 const loaves=[0,1,2].map(i=>{
  const dough=new Carving()
  bread(dough,i)
  return dough.finish(rack,'loaf')!
 })
 return {group,update(o:BakeryView['ovens'][number],s:BakeryView,t:number){
  group.visible=!!o
  if(!o)return
  liner.visible=!!s.tools?.[1]
  const ready=o.elapsed>=s.readyAt,over=o.elapsed>=s.burnAt
  const rise=Math.min(1,o.elapsed/s.readyAt)
  glow.material.emissive.set(ready&&!over?0x379b59:0x9c4016)
  glow.material.emissiveIntensity=o.recipe<0?0:over?.04:ready?.81+.15*sin(t*5):.41
  rack.scale.set(.74+rise*.12,.43+rise*.52,.49)
  rack.position.z=.918+(ready&&!over?.096:0)
  rack.position.y=.274+(ready&&!over?.018:0)
  for(let i=0;i<loaves.length;i++){
   loaves[i].visible=i===o.recipe
   loaves[i].material.color.setScalar(over?.16:1)
  }
 }}
}

function steam(root:Group,x:number,y:number,z:number){
 const vapor=marker(root,'steam',x,y,z)
 for(let i=0;i<3;i++){
  const cloud=new Carving()
  cloud.oval(0,0,0,.066,.102,.056,ivory)
  const puff=cloud.finish(vapor,'puff')!
  puff.material.transparent=true
  puff.material.depthWrite=false
  puff.material.opacity=.52
 }
 return (t:number,on:boolean)=>{
  vapor.visible=on
  if(!on)return
  vapor.children.forEach((p,i)=>{
   const u=(t*.84+i/3)%1
   p.position.set(.085*sin(u*TAU+i),.63*u,0)
   p.scale.setScalar(Math.sin(PI*u))
  })
 }
}

function mug(root:Group){
 const cup=marker(root,'cocoa',0,0,0)
 const c=new Carving()
 c.pot(0,.264,0,.268,.368,.52,red,18)
 c.turn(0,.54,0,[[.371,-.03],[.371,.03],[.328,.03],[.32,-.03],[0,-.03]],ivory,18)
 const drink=new Carving()
 drink.pot(0,.572,0,.329,.328,.016,coffee,18)
 drink.oval(-.1,.606,0,.12,.088,.12,ivory)
 drink.oval(.068,.623,.1,.118,.088,.11,ivory)
 star(c,0,.265,.334,.14,ivory)
 for(let j=0;j<6;j++){
  const handle=(a:number):[number,number,number]=>[.306+.173*sin(a),.284+.153*cos(a),0]
  c.rod(handle(PI*j/6),handle(PI*(j+1)/6),.05,red)
 }
 c.finish(cup,'mug')
 const froth=drink.finish(cup,'marshmallows')!
 const hot=steam(cup,0,.614,0)
 return {cup,update(t:number,full:boolean){
  froth.visible=full
  hot(t,full)
 }}
}

function serving(root:Group){
 const tray=marker(root,'plate',0,0,0)
 const porcelain=new Carving()
 porcelain.turn(0,0,0,[[0,0],[.76,0],[1,.155],[.91,.158],[.7,.067],[0,.067]],ivory,40,
  (a,r,h)=>[1.19*r*cos(a),h,.86*r*sin(a)])
 porcelain.turn(0,0,0,[[.943,.16],[.92,.16]],teal,40,
  (a,r,h)=>[1.19*r*cos(a),h,.86*r*sin(a)])
 porcelain.finish(tray,'china')
 // A matching copper carrier lives under the serving plate. The insulated
 // racks stay in the ovens, where they actually extend the pickup window.
 const base=new Carving()
 base.box(0,-.093,0,2.38,.13,1.72,walnut,.065)
 base.box(0,-.012,0,2.41,.054,1.76,brass,.024)
 base.box(0,.023,0,2.33,.034,1.663,teal,.016)
 for(const x of [-1.25,1.25]){
  base.box(x,.129,0,.145,.16,.88,brass,.07)
  base.box(x,.157,0,.165,.141,.624,walnut,.041)
 }
 const carrier=base.finish(tray,'insulated tray')!
 const food=marker(tray,'food',0,.19,0)
 food.scale.setScalar(1.34)
 const loaves=[0,1,2].map(i=>{
  const b=new Carving()
  bread(b,i)
  return b.finish(food,'bread')!
 })
 const toppings=sauces.map((paint,i)=>{
  const b=new Carving()
  for(let j=-4;j<=4;j++){
   const x=j*.079,y=.457-.008*j*j
   b.oval(x,y+.014*sin(j),.075*sin(j*1.41),.091,.066,.094,paint)
  }
  if(i===0)b.oval(-.09,.536,.06,.105,.093,.1,0xce2335)
  return b.finish(food,'topping')!
 })
 const tools=sauces.map(paint=>{
  const b=new Carving()
  b.box(.07,.01,0,.53,.2,.08,0xebeff2,.093)
  b.box(.53,.01,0,.472,.145,.116,coffee,.057)
  b.box(.356,.01,0,.064,.172,.12,brass)
  b.oval(-.02,.04,.063,.175,.094,.084,paint)
  return b.finish(root,'spreader')!
 })
 const held=loaves.map(m=>{const copy=m.clone();root.add(copy);return copy})
 let lastPlate=-1,placed=0
 function update(s:BakeryView,t:number,reduced:boolean,width:number,d?:Carry){
  const scale=Math.min(1.92,width*.12)
  const size=Math.min(1.78,width*.18)
  carrier.visible=!!s.tools?.[1]
  const lifting=d?.kind==='plate'
  tray.scale.setScalar(scale*(lifting?.82:1))
  tray.rotation.x=.71
  tray.position.set(lifting?(d.x-.5)*width:-width*.04,lifting?(.5-d.y)*10:-.99,lifting?10:3.3)
  if(s.plate!==lastPlate){lastPlate=s.plate;placed=s.paused||reduced?t-1:t}
  const u=reduced?1:Math.min(1,(t-placed)/.26)
  food.position.set(s.drink?-.29:0,.183+.166*sin(PI*u),0)
  food.scale.setScalar((s.drink?1.12:1.35)*(.85+.15*u))
  for(let i=0;i<3;i++){
   loaves[i].visible=i===s.plate
   const topping=toppings[i],swipe=d?.kind==='jam'&&d.progress>0
   topping.visible=s.plate>=0&&i===(swipe?d.index:s.topping)
   if(topping.visible){
    const p=swipe?Math.min(1,d.progress):1
    topping.scale.x=p
    topping.position.set((p-1)*.32,s.plate===1?-.083:0,.02)
   }
   const tool=tools[i],piece=held[i]
   tool.visible=d?.kind==='jam'&&d.index===i
   piece.visible=(d?.kind==='dough'||d?.kind==='oven')&&d.index===i
   if(!d)continue
   if(tool.visible){
    tool.position.set((d.x-.5)*width,(.5-d.y)*10,11)
    tool.rotation.z=.63
    tool.scale.setScalar(size)
   }
   if(piece.visible){
    piece.position.set((d.x-.5)*width,(.5-d.y)*10-.13*size,11)
    piece.rotation.set(.53,.12,.1)
    piece.scale.setScalar(size)
   }
  }
 }
 return {tray,update}
}

export function bakeryModels(){
 const root=new Group()
 const camera=new OrthographicCamera(-8,8,5,-5,.1,60)
 camera.position.z=30
 bakeryRoom(root)
 const halo=new SpriteMaterial({map:softDot(),color:0xffbb5c,depthWrite:false,opacity:.32})
 for(const x of [-2.7,2.7]){
  const lamp=new Sprite(halo)
  lamp.position.set(x,3.55,-3.45)
  lamp.scale.set(2.14,2.02,1)
  root.add(lamp)
 }
 const shade=new SpriteMaterial({map:halo.map,color:0x471214,depthWrite:false,opacity:.73})
 function shadow(){
  const s=new Sprite(shade)
  root.add(s)
  return s
 }
 const stations=Array.from({length:7},(_,i)=>{
  const b=new Carving()
  if(i<3)basket(b,i)
  else if(i<6)jar(b,i-3)
  else bin(b)
  return {prop:b.finish(root,i<3?'basket':i<6?'preserves':'bin')!,shade:shadow()}
 })
 const backing=new Carving()
 backing.box(0,0,0,1.93,1,.87,spruce,.07)
 backing.box(0,0,.468,1.77,.87,.081,iron,.041)
 for(let i=-1;i<=1;i++)backing.box(0,i*.22,.524,1.39,.057,.032,coffee,.021)
 const cabinet=backing.finish(root,'oven stand')!
 const ovens=[oven(root,0),oven(root,1)]
 const kettle=milkPot(root),dish=serving(root),drink=mug(root),poured=mug(root)
 const ovenShade=shadow(),kettleShade=shadow(),trayShade=shadow(),cupShade=shadow()
 const people=[0,1,2].map(i=>{
  const actor=traveller(outfit({hair:[8,14,10][i],coat:[0,7,3][i],face:[0,1,3][i],scarf:[3,2,1][i]}),false)
  root.add(actor.root)
  return {actor,id:0,arrival:0,x:0}
 })
 let width=16
 // Each service station has a fixed screen anchor and a uniform local scale.
 // The camera grows horizontally, keeping handles and work areas aligned on phones.
 function resize(aspect:number){
  width=10*aspect
  camera.left=-width/2
  camera.right=width/2
  camera.updateProjectionMatrix()
  const scale=Math.min(width*.097,1.29)
  stations.forEach(({prop,shade},i)=>{
   const x=((i+.5)/7-.5)*width
   prop.position.set(x,-3.39,3)
   prop.rotation.x=i<3?.55:.35
   prop.scale.setScalar(scale)
   shade.position.set(x,-3.39-.35*scale,.82)
   shade.scale.set(scale*1.85,scale*.79,1)
  })
  const pot=Math.min(width*.104,1.46)
  kettle.pot.rotation.x=.24
  kettleShade.position.set(.35*width,-.34-.65*pot,.82)
  kettleShade.scale.set(2.18*pot,.91*pot,1)
  const plate=Math.min(1.92,width*.12)
  trayShade.position.set(-width*.04,-1.16,.85)
  trayShade.scale.set(plate*3.13,plate*1.82,1)
  const cup=Math.min(1.45,width*.135)
  kettle.resize(width,pot,cup)
  cupShade.position.set(width*.16,-.92-.296*cup,.82)
  cupShade.scale.set(1.44*cup,.67*cup,1)
  return camera
 }
 function update(s:BakeryView,t:number,dt:number,reduced:boolean,d?:Carry){
  const pair=s.ovens.length===2
  const size=Math.min(width*.133,pair?1.57:2.08)
  cabinet.visible=pair
  cabinet.position.set(-width*.34,-.6,2.96)
  cabinet.scale.set(size,1.4,size)
  ovens.forEach((oven,i)=>{
   const {group}=oven
   group.scale.setScalar(size)
   group.position.set(-width*.34,(pair?.1-i*1.4:-.6)-size*.29,2.96+i*.32)
   group.rotation.x=pair?.084:.224
   oven.update(s.ovens[i],s,t)
  })
  ovenShade.position.set(-width*.34,(pair?-1.3:-.6)-size*.416,.82)
  ovenShade.scale.set(size*2.88,size*.77,1)
  kettle.update(s,t)
  dish.update(s,t,reduced,width,d)
  const sizeCup=Math.min(1.45,width*.135)
  const fill=d?.kind==='cup'
  cupShade.visible=!s.drink&&!fill
  const cup=drink.cup,side=poured.cup
  cup.visible=!s.drink||fill
  cup.scale.setScalar(sizeCup)
  cup.rotation.x=.4
  cup.position.set(fill?(d.x-.5)*width:.16*width,(fill?(.5-d.y)*10:-.91)-.247*sizeCup,fill?10:3.5)
  drink.update(t,!!s.cups||!!fill||!!s.brewing&&s.brewing<.5)
  const sideScale=dish.tray.scale.x
  side.visible=s.drink&&!fill
  side.position.copy(dish.tray.position)
  side.position.x+=.658*sideScale
  side.position.y+=.072*sideScale
  side.position.z+=.62*sideScale
  side.rotation.x=.45
  side.scale.setScalar(sideScale*.81)
  poured.update(t,side.visible)
  for(const p of people){
   if(!s.orders.some(o=>o.id===p.id))p.id=0
   p.actor.root.visible=!!p.id
  }
  s.orders.forEach((order,i)=>{
   const next=people[(order.id-1)%people.length]
   const free=people.find(p=>p.id===order.id)??(!next?.id?next:people.find(p=>!p.id))
   if(!free)return
   const target=(order.seat===undefined?i-(s.orders.length-1)/2:order.seat-1)*.28
   if(!free.id){
    free.id=order.id
    free.arrival=s.paused||reduced?t-1:t
    free.actor.root.visible=true
    free.x=target
   }
   const u=reduced||s.paused?1:Math.min(1,(t-free.arrival)/.46)
   const dx=(target-free.x)*(reduced||s.paused?1:Math.min(1,dt*10))
   free.x+=dx
   const scale=Math.min(width*.219,2.12)
   free.actor.root.scale.setScalar(scale)
   free.actor.root.position.set(free.x*width,2.17-1.34*scale-.55*(1-u),-1.9)
   free.actor.root.rotation.y=-free.x*.63
   free.actor.animate(dt,Math.abs(dx)+(u<1?dt:0),t+order.id,!reduced,u<1?'wave':'idle')
  })
 }
 return {root,update,resize}
}

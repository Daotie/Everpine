import * as T from 'three'
import {activitySeat,type Station,type Place,type HitTarget,type Site} from './market'
import {district} from './blocks'
import {dispose,flurry} from './atmosphere'
import {makeRoom} from './room'
import {fits,type Item,type Home,type Resident} from './home'
import {outfitPreview} from './outfitPreview'
import {type Plan} from './plan'
import {forecast,winterSky} from './weather'
import {localOff,lowPower,reduced} from '../scene'
import {traveller} from './traveller'
import {townsfolk} from './npcView'
import type {NpcEncounter,NpcVisit} from './npc'
import {neighbours,elevation as standingHeight} from './neighbours'
import {outfit,iceCircuit,sameLook,type Outfit,type Neighbour,type Activity} from './wardrobe'
import {footpath,doorstep} from './footpath'
import {steerBlend} from './thumbstick'
import {walk,finishStreets} from './roads'
import type {Point} from './land'

type Pick={kind:string;target?:HitTarget;slot?:number;item?:string;npc?:number;peerId?:string}
type Options={
 getResidents:(slots:number[])=>Promise<Resident[]>
 pick:(hit:Pick)=>void
 move:(it:Item)=>void
 notice:(msg:string)=>void
 fail:()=>void
 near:(slot:number)=>void
 interact:()=>void
 controls:()=>boolean
 resting?:()=>boolean
 walking:(slot:number)=>void
 overview:(active:boolean)=>void
 nameTags?:Map<string,HTMLElement>
 onNpc?:(npc:NpcEncounter)=>void
 onStreet?:(list:NpcEncounter[])=>void
 onDepart?:()=>void
 onAction?:(a:Activity)=>void
 look?:Outfit
}
type Finger={x:number;y:number}
const clamp=T.MathUtils.clamp
export function world(canvas:HTMLCanvasElement,map:HTMLCanvasElement,p:Plan,hooks:Options,spots:Site[]){
 // Map, terrain, pathfinding and scenery use the same local street geometry.
 p={...p,...finishStreets(p,p.roads,spots)}
 const low=lowPower.value||Math.min(innerWidth,innerHeight)<620||reduced.value
 const renderer=new T.WebGLRenderer({canvas,antialias:!low,alpha:false,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,420)
 const sun=new T.DirectionalLight(0xffe6c6,2.1),sky=new T.HemisphereLight(0xfffaff,0x94869f,1.58)
 renderer.shadowMap.enabled=!low
 renderer.shadowMap.type=T.PCFSoftShadowMap
 sun.castShadow=!low;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.038
 Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:130})
 sun.shadow.camera.updateProjectionMatrix()
 const fog=scene.fog=new T.Fog(0xc9dcec,37,96)
 scene.background=fog.color
 const snow=flurry(low),weather=winterSky(p.key,low)
 const iceBlue=new T.Color(0x93b5ff),indigo=new T.Color(0x243861),sunrise=new T.Color(0xffcfaa)
 const sunDirection=new T.Vector3(-28,39,22)
 scene.add(sun,sun.target,sky,camera,snow.obj,weather.root)
 let area:ReturnType<typeof district>|undefined, room:ReturnType<typeof makeRoom>|undefined
 let panel:Home|undefined,editing=false,selected=-1,phase:'auto'|'day'|'night'='auto'
 let stopped=false,frame=0,last=0,boost=0,clock=0,ratio=Math.min(devicePixelRatio,low?1.25:1.75),dirty=true
 let ox=Infinity,oz=Infinity,oldRadius=0,loadId=0
 let w=1,h=1,span=1,frames=0,sample=0,fps=0,lastMap=-100
 const cos=Math.cos,sin=Math.sin
 const bound=p.lots.reduce((r,l)=>Math.max(r,Math.hypot(l.x,l.z)+12),Math.max(34,...spots.map(s=>Math.hypot(s.x,s.z)+5)))
 const paths=footpath(p,bound,spots),peers=neighbours(p,low)
 const station=(kind:Station)=>spots.find(s=>s.kind===kind)!
 const siteCodes={fire:station('fire').id!,bakery:station('bakery').id!,music:station('music').id!}
 let look=outfit(hooks.look),actor=traveller(look),action:Activity='idle',actionTime=0
 let returnPoint:Point|undefined
 let arrived:(()=>void)|undefined
 let social=false
 function seat(activity:Station,index:number){
  const pt=activitySeat(activity,index,station(activity))
  if(!social){cancelWalk();returnPoint={...feet}}
  social=true
  feet.x=pt.x;feet.z=pt.z;turn=pt.yaw
  action=activity==='fire'?'sit':activity==='music'?'dance':'wave';hooks.onAction?.(action)
  aim(pt.x,pt.z);targetWidth=clamp(w/h*9,8,18)
 }
 function depart(){
  if(!social)return
  social=false;hooks.onDepart?.()
 }
 function destination(target:HitTarget,done:()=>void){
  if(room)return
  changeView(false);cancelWalk();selected=-1;velocity.set(0,0)
  const yaw='yaw' in target?target.yaw:Math.atan2(feet.x-target.x,feet.z-target.z)
  const fixed=target.kind==='music'||target.kind==='bakery'
  const dist=fixed?1.64:target.kind==='fire'?2.25:target.kind==='hall'?0:1.55
  const candidates=Array.from({length:16},(_,i)=>walk(target,(fixed?0:yaw)+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8,dist)).filter(paths.free)
  let end=candidates[0]
  if(!end){hooks.notice('这里暂时无法落脚，试试另一处吧');return}
  if(tween()&&distance(end)<31)route=paths.find(feet,end)
  const finish=()=>{
   turn=Math.atan2(target.x-feet.x,target.z-feet.z)
   aim(feet.x,feet.z);targetWidth=clamp(w/h*10,8,21)
   if(target.kind==='bench'){
    returnPoint={...feet};action='sit';turn=target.yaw
    feet.x=target.x+.13*sin(turn);feet.z=target.z+.13*cos(turn)
    hooks.onAction?.(action)
   }
   area?.square.glow(target,clock);done()
  }
  if(route.length){arrived=finish;dirty=true}
  else{
   if(tween())canvas.animate?.([{opacity:.32},{opacity:1}],{duration:480})
   Object.assign(feet,end);aim(end.x,end.z);focus.copy(desired);finish()
  }
 }
 function travel(place:Place,done:()=>void){
  const s=spots.find(s=>s.kind===place)
  if(s)destination(s,done)
  else hooks.notice('这里暂时没有合适的营地')
 }
 const feet={x:0,z:5},stick=new T.Vector2(),smoothed=new T.Vector2(),keys=new Set<string>()
 let route:Point[]=[],goal=-1,near=-1,overview=false,turn=.25,walking=false
 const locals=townsfolk(p,spots,low,hooks.onStreet)
 scene.add(actor.root,peers.root,locals.root)
 let portrait:ReturnType<typeof outfitPreview>|undefined
 function previewOutfit(show:boolean){
  portrait?.dispose()
  portrait=show?outfitPreview(look):undefined
  dirty=true
 }
 function dress(next:Outfit){
  if(room||sameLook(look,next))return
  look=outfit(next)
  portrait?.dress(look)
  const updated=traveller(look)
  updated.root.position.copy(actor.root.position)
  updated.root.rotation.copy(actor.root.rotation)
  dispose(actor.root);actor=updated;scene.add(actor.root);dirty=true
 }
 function stopActivity(){
  depart()
  if(action==='idle')return
  if(returnPoint){
   Object.assign(feet,returnPoint);returnPoint=undefined
   if(!overview)aim(feet.x,feet.z)
  }
  action='idle';hooks.onAction?.(action);dirty=true
  if(!room&&!overview)targetWidth=level()
 }
 function stage(next:Activity){
  if(room)return
  if(next==='warm'){
   travel('fire',()=>{
    action='warm';actionTime=0;dirty=true
    hooks.onAction?.(action)
   })
   return
  }
  cancelWalk()
  if(next==='idle')return
  changeView(false)
  selected=-1;velocity.set(0,0)
  action=next;actionTime=0
  if(action==='sit'||action==='skate'){
   returnPoint={...feet}
   if(action==='sit'){
    const side=feet.x<0?-1:1
    turn=-side*.85
    feet.x=4.5*side+.13*sin(turn);feet.z=3.8+.13*cos(turn)
   }else{
    const start=iceCircuit(p.lake,0)
    feet.x=start.x;feet.z=start.z;turn=start.yaw
   }
  }else if(['snow','piano'].includes(action)){
   // Allow space for both hands and the prop, including near a fence or bank.
   const yaw=Array.from({length:8},(_,i)=>targetAngle+Math.PI*.5+i*Math.PI/4).find(a=>
    [-.7,0,.7].every(side=>paths.clear(feet,{x:feet.x+1.6*sin(a)+side*cos(a),z:feet.z+1.6*cos(a)-side*sin(a)})))
   if(yaw===undefined){stopActivity();hooks.notice('这里有点挤，走到开阔的雪地上再试试');return}
   turn=yaw
  }else turn=targetAngle
  targetWidth=action==='skate'?level():clamp(w/h*8,7,17)
  aim(feet.x,feet.z)
  hooks.onAction?.(action)
 }
 function sampleAvatar(){
  if(room||stopped||document.hidden)return null
  return {x:feet.x,z:feet.z,yaw:turn,look,action}
 }
 function showPeers(rows:Neighbour[]){
  if(peers.update(room?[]:rows,feet.x,feet.z))dirty=true
 }
 const distance=(pt:Point)=>Math.hypot(pt.x-feet.x,pt.z-feet.z)
 function halt(){
  keys.clear();stick.set(0,0);smoothed.set(0,0)
 }
 function cancelWalk(){
  arrived=undefined;stopActivity()
  arrived=undefined;route=[];goal=-1;hooks.walking(-1);halt()
 }
 function joystick(x:number,y:number){
  stick.set(x,y).clampLength(0,1);dirty=true
  if(!x&&!y)smoothed.set(0,0)
  else if(route.length){arrived=undefined;route=[];goal=-1;hooks.walking(-1)}
 }
 function manual(x:number,z:number){
  const next={x:feet.x+x,z:feet.z+z}
  if(paths.clear(feet,next))Object.assign(feet,next)
  else if(paths.clear(feet,{x:next.x,z:feet.z}))feet.x=next.x
  else if(paths.clear(feet,{x:feet.x,z:next.z}))feet.z=next.z
 }
 function locomotion(dt:number,motion:boolean){
  const pressed=(k:string)=>Number(keys.has(k))
  smoothed.lerp(stick,steerBlend(smoothed.x,smoothed.y,stick.x,stick.y,dt))
  const x=smoothed.x+pressed('d')-pressed('a')+pressed('arrowright')-pressed('arrowleft')
  const z=smoothed.y+pressed('s')-pressed('w')+pressed('arrowdown')-pressed('arrowup')
  const previous={...feet},speed=Math.hypot(x,z)
  const moving=speed>.001
  if((route.length||moving)&&!hooks.controls())halt()
  else if(moving){
   stopActivity()
   if(route.length){arrived=undefined;route=[];goal=-1;hooks.walking(-1)}
   velocity.set(0,0);selected=-1
   const step=(overview?Math.max(10,targetWidth*.55):stick.lengthSq()?6.8:5.1)*Math.min(.1,dt)/Math.max(1,speed)
   const dx=(x*cos(angle)+z*sin(angle))*step,dz=(z*cos(angle)-x*sin(angle))*step
   if(overview)aim(desired.x+dx,desired.z+dz)
   else manual(dx,dz)
  }else if(route.length){
   let left=Math.min(dt,.22)*6.8
   while(route.length&&left>0){
    const point=route[0],d=distance(point)
    if(d<=left){
     Object.assign(feet,point);route.shift();left-=d
    }else{
     feet.x+=(point.x-feet.x)*left/d;feet.z+=(point.z-feet.z)*left/d;left=0
    }
   }
   if(!route.length){
    const lot=p.lots[goal]
    if(lot){turn=lot.yaw+Math.PI;locate(goal)}
    goal=-1;hooks.walking(-1)
    const ready=arrived;arrived=undefined;ready?.()
   }
  }
  if(action==='skate'&&motion){
   actionTime+=dt
   const pos=iceCircuit(p.lake,actionTime)
   feet.x=pos.x;feet.z=pos.z;turn=pos.yaw
  }
  const travel=distance(previous)
  if(travel>0&&(route.length||moving))turn=Math.atan2(feet.x-previous.x,feet.z-previous.z)
  const yaw=actor.root.rotation.y
  actor.root.rotation.y+=Math.atan2(sin(turn-yaw),cos(turn-yaw))*(motion?1-Math.exp(-dt*13):1)
  actor.root.position.set(feet.x,standingHeight(p,feet.x,feet.z,action),feet.z)
  actor.animate(dt,travel,clock,motion,action)
  if(peers.animate(dt,clock,motion))dirty=true
  if(action==='skate')aim(feet.x,feet.z)
  if(!overview&&(travel>0||route.length||moving))aim(feet.x,feet.z)
  const next=action==='idle'?paths.nearby(feet):-1
  if(near!==next){near=next;hooks.near(next)}
  walking=travel>0
 }
 const mini=map.getContext('2d')!,mapRange=bound+2
 const atlas=document.createElement('canvas')
 atlas.width=map.width;atlas.height=map.height
 let painted=false
 const pointer=new T.Vector2(),ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0)
 const focus=new T.Vector3(),desired=new T.Vector3(),velocity=new T.Vector2()
 let angle=.55,targetAngle=.55,targetWidth=40,width=40,elevation=.63
 const level=()=>room?Math.max(14.8,(editing?16.9:14)*w/h):overview?clamp(w/h*58,33,96):clamp(w/h*16,13,31)
 let walkingView={scale:1,yaw:.55}
 const debug=import.meta.env.DEV&&new URLSearchParams(location.search).has('terrainDebug')
 const scope=new AbortController(),opt={signal:scope.signal}
 const tween=()=>!reduced.value&&!localOff.motion
 function aim(x:number,z:number){
  const limit=room?5:bound
  dirty=true
  desired.x=clamp(x,-limit,limit);desired.z=clamp(z,-limit,limit)
  desired.y=room?(editing?-.55:.8):p.height(desired.x,desired.z)+1
 }
 function changeView(next=!overview){
  if(room||next===overview)return
  cancelWalk()
  if(next)walkingView={scale:targetWidth/level(),yaw:targetAngle}
  overview=next
  selected=-1;velocity.set(0,0)
  targetWidth=next?level():clamp(level()*walkingView.scale,11,Math.max(31,w/h*103))
  const yaw=next?0:walkingView.yaw
  targetAngle+=Math.atan2(sin(yaw-targetAngle),cos(yaw-targetAngle))
  aim(feet.x,feet.z)
  hooks.overview(next)
  if(!next&&near>=0)hooks.near(near)
 }
 function reset(){
  cancelWalk()
  if(!room)changeView(true)
  aim(0,0)
  targetAngle=room?.48:0
  selected=-1;targetWidth=level();velocity.set(0,0)
 }
 function resize(){
  dirty=true
  const before=level(),rotated=(w>h)!==(canvas.clientWidth>canvas.clientHeight)
  w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight)
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false)
  if(room||overview)targetWidth=level()
  else if(action!=='idle'&&action!=='skate')targetWidth=clamp(w/h*8,7,17)
  else targetWidth=clamp(level()*targetWidth/before,11,Math.min(142,Math.max(31,w/h*103)))
  if(rotated)width=targetWidth
 }
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize()
 aim(feet.x,feet.z);targetWidth=level()
 width=targetWidth;angle=targetAngle;focus.copy(desired)
 function refresh(force=false){
  if(room||stopped)return
  const radius=Math.min(113,Math.ceil(Math.max(28,Math.hypot(width*.56,span*.81)+9)/10)*10)
  if(!force&&Math.hypot(ox-focus.x,oz-focus.z)<Math.min(12,radius*.26)&&radius<=oldRadius&&radius>oldRadius-22)return
  ox=Math.round(focus.x);oz=Math.round(focus.z);oldRadius=radius
  const id=++loadId
  const lots=p.lots.filter(l=>Math.hypot(l.x-ox,l.z-oz)<radius+6)
   .sort((a,b)=>Math.hypot(a.x-ox,a.z-oz)-Math.hypot(b.x-ox,b.z-oz))
  const next=district(p,ox,oz,radius,low,spots)
  paths.populate(next.objects)
  area?.dispose();area=next;scene.add(next.root)
  hooks.getResidents(lots.map(l=>l.index)).then(rows=>{
   if(id!==loadId||stopped)return
   next.populate(rows);dirty=true
  }).catch(()=>{if(!stopped&&id===loadId)hooks.notice('住宅暂时没加载好，请回到广场再试')})
 }
 function locate(i:number){
  const l=p.lots[i];if(!l||room)return
  selected=i;aim(l.x,l.z);velocity.set(0,0)
  targetAngle+=Math.atan2(sin(l.yaw+.48-targetAngle),cos(l.yaw+.48-targetAngle))
  targetWidth=Math.max(16,Math.min(w/h*18,31))
 }
 function approach(i:number){
  const lot=p.lots[i]
  if(!lot||room)return
  changeView(false)
  cancelWalk()
  if(near===i){locate(i);return}
  const door=doorstep(lot)
  // Long trips transfer to the street outside the selected home, never indoors.
  route=distance(door)<32?paths.find(feet,door):[]
  if(!route.length){
   const arrival=walk(lot,lot.yaw,8.35)
   Object.assign(feet,arrival)
   route=[door]
   if(near!==-1){near=-1;hooks.near(-1)}
   if(tween()&&canvas.animate)canvas.animate([{opacity:.32},{opacity:1}],{duration:480,easing:'ease-out'})
   aim(feet.x,feet.z);focus.copy(desired)
  }
  selected=goal=i;hooks.walking(i);dirty=true
  velocity.set(0,0)
  targetWidth=clamp(targetWidth,16,24)
  targetAngle+=Math.atan2(sin(lot.yaw+.48-targetAngle),cos(lot.yaw+.48-targetAngle))
 }
 // Stop beside a neighbour. Sitters, skaters and rounded presence coordinates
 // need not be valid targets on foot. Only use walkable public ground.
 function meet(target:Point,done?:()=>void){
  if(room||!paths.within(target,1))return false
  changeView(false);cancelWalk();velocity.set(0,0);selected=-1
  // For a shared performance stand side by side, so a badge or a piano
  // never obscures the player's face. Companions approach from behind.
  const heading=Math.atan2(feet.x-target.x,feet.z-target.z)
  const yaw=done?targetAngle+(sin(heading-targetAngle)<0?-1:1)*Math.PI/2:heading
  const finish=()=>{
   turn=Math.atan2(target.x-feet.x,target.z-feet.z)
   aim(feet.x,feet.z);targetWidth=level();done?.()
  }
  if(distance(target)<2&&distance(target)>.95&&(!done||Math.abs(cos(heading-targetAngle))<.35)){finish();return true}
  for(const radius of [done?2.08:1.65,2.4,3.8,5.5,7.5,9.5]){
   for(let i=0;i<16;i++){
    const end=walk(target,yaw+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8,radius)
    if(!paths.free(end)||paths.nearby(end)>=0)continue
    if(distance(end)<32&&tween()){
     route=paths.find(feet,end)
     if(route.length){arrived=finish;dirty=true;return true}
    }
    // Same long-trip transfer as the house and venue shortcuts. Never enter a room.
    if(tween())canvas.animate?.([{opacity:.32},{opacity:1}],{duration:480})
    Object.assign(feet,end);finish();focus.copy(desired)
    return true
   }
  }
  return false
 }
 // Keep names out of the photo canvas. Place a bounded number of keyboard
 // targets above the interpolated avatars, without reading DOM layout per frame.
 const point=new T.Vector3()
 function placeNames(){
  const tags=hooks.nameTags
  if(!tags?.size)return
  const placed:Point[]=[]
  for(const [id,tag] of tags){
   const person=peers.root.children.find(n=>n.userData.peerId===id)
   if(!person||overview||width>48){tag.style.visibility='hidden';continue}
   point.copy(person.position)
   point.y+=2.2
   point.project(camera)
   const x=Math.round((1+point.x)*w/2)
   let z=Math.round((1-point.y)*h/2)-19
   const base=z
   while(z>base-100&&placed.some(p=>Math.abs(p.x-x)<112&&Math.abs(p.z-z)<34))z-=34
   if(z<=base-100||z<60||z>h-50||x<35||x>w-35){tag.style.visibility='hidden';continue}
   placed.push({x,z})
   tag.style.translate='calc('+x+'px - 50%) calc('+z+'px - 50%)'
   tag.style.visibility='visible'
  }
 }
 function drawMap(){
  const c=atlas.getContext('2d')!,k=map.width/(2*mapRange)
  if(!painted){
  c.setTransform(k,0,0,k,map.width/2,map.height/2)
  c.clearRect(-mapRange,-mapRange,2*mapRange,2*mapRange)
  c.fillStyle='#709bc5';c.beginPath();c.ellipse(p.lake.x,p.lake.z,8,6,0,0,Math.PI*2);c.fill()
  c.fillStyle='#f9c679';c.fillRect(-2,-4,4,4)
  c.lineCap='round'
  for(const road of p.roads){
   c.beginPath();for(const pt of road.points)c.lineTo(pt.x,pt.z)
   c.strokeStyle=road.kind==='path'?'#adc8d955':'#c3dce598';c.lineWidth=Math.max(1/k,road.width*.57);c.stroke()
  }
  for(const l of p.lots){
   c.fillStyle='#fff4d8';const sz=Math.max(5/k,2.6)
   c.fillRect(l.x-sz/2,l.z-sz/2,sz,sz)
  }
  for(const s of spots){c.fillStyle=s.kind==='fire'?'#ff8147':'#9de9ca';c.beginPath();c.arc(s.x,s.z,4/k,0,Math.PI*2);c.fill()}
  painted=true
  }
  mini.clearRect(0,0,map.width,map.height)
  mini.drawImage(atlas,0,0)
  mini.save();mini.setTransform(k,0,0,k,map.width/2,map.height/2)
  for(const {position} of peers.root.children){
   mini.beginPath();mini.arc(position.x,position.z,6/k,0,Math.PI*2)
   mini.fillStyle='#56e3f7';mini.fill();mini.strokeStyle='#17465a';mini.lineWidth=2/k;mini.stroke()
  }
  const lot=p.lots[selected]
  if(lot){mini.fillStyle='#ffbf57';mini.beginPath();mini.arc(lot.x,lot.z,8/k,0,Math.PI*2);mini.fill()}
  mini.beginPath();mini.arc(feet.x,feet.z,9/k,0,Math.PI*2)
  mini.fillStyle='#d73d49';mini.fill();mini.lineWidth=3/k;mini.strokeStyle='#ffefcf';mini.stroke()
  mini.translate(focus.x,focus.z);mini.rotate(-angle);mini.strokeStyle='#ffdc8d';mini.lineWidth=2/k
  const depth=span/sin(elevation)
  mini.strokeRect(-width/2,-depth/2,width,depth);mini.fillStyle='#ffdc8d';mini.beginPath()
  mini.moveTo(0,-8/k);mini.lineTo(-6/k,5/k);mini.lineTo(6/k,5/k);mini.fill();mini.restore()
 }
 map.addEventListener('click',e=>{
  if(room||!hooks.controls())return
  changeView(true)
  const rect=map.getBoundingClientRect()
  aim(((e.clientX-rect.left)/rect.width-.5)*mapRange*2,((e.clientY-rect.top)/rect.height-.5)*mapRange*2)
  velocity.set(0,0)
 },opt)
 function draw(now:number){
  try{renderFrame(now)}catch{
   stopped=true
   cancelAnimationFrame(frame)
   hooks.fail()
  }
 }
 function renderFrame(now:number){
  if(stopped)return
  frame=requestAnimationFrame(draw)
  // The foreground game has its own canvas. Keep the town's last frame and resume without a time jump.
  if(document.hidden||hooks.resting?.()){last=now;return}
  if(now-last<(low?31:15))return
  const dt=Math.min(.3,(now-last)*.001);last=now
  const motion=tween(),k=motion?1-Math.exp(-dt*8):1
  const pitch=room?.76:overview?1.31:.63
  if(!motion&&!dirty&&!walking&&!route.length&&!keys.size&&!stick.lengthSq()&&focus.equals(desired)&&angle===targetAngle&&width===targetWidth&&pitch===elevation&&boost<=0&&velocity.lengthSq()<.0001&&now-lastMap<(room?30000:1000))return
  dirty=false
  if(motion)clock+=dt
  if(!room)locomotion(dt,motion)
  if(!touches.size&&velocity.lengthSq()>.0001){
   aim(desired.x+velocity.x*dt,desired.z+velocity.y*dt);velocity.multiplyScalar(Math.exp(-dt*7))
  }
  focus.lerp(desired,k);angle+=(targetAngle-angle)*k;width+=(targetWidth-width)*k
  span=Math.min(room?42:118,width*h/w)
  const half=width*.5
  camera.left=-half;camera.right=half;camera.top=width*h/w*.5;camera.bottom=-camera.top
  camera.updateProjectionMatrix()
  elevation+=(pitch-elevation)*k
  camera.position.set(sin(angle)*cos(elevation),sin(elevation),cos(angle)*cos(elevation)).multiplyScalar(131).add(focus)
  camera.lookAt(focus);camera.updateMatrixWorld()
  const front=forecast(p.key,Date.now(),phase)
  const night=room?.16:front.night,dawn=room?0:front.dawn
  weather.root.visible=!room&&!localOff.lights
  if(weather.root.visible)weather.update(front,clock,focus,span,angle,overview)
  sun.position.copy(focus).add(sunDirection)
  sun.color.setHex(0xffe6c6).lerp(sunrise,dawn)
  sun.target.position.copy(focus);sun.intensity=room?1.1:2.05-night*1.45
  sky.intensity=room?1.63:1.5-night*.59
  sky.color.setHex(0xe4eeff).lerp(iceBlue,night)
  fog.color.setHex(room?0x233d55:0xd9e7f2).lerp(indigo,night).lerp(sunrise,dawn*.46)
  fog.near=131+Math.max(9,span*.26)*(1-1.2*dawn);fog.far=131+Math.max(29,span*.85)*(1-.36*dawn)
  boost=Math.max(0,boost-dt*.42)
  if(room){room.animate(angle,clock,motion);lastMap=now}
  else{
   refresh()
   if(locals.draw(now,dt,clock,motion,focus,feet))dirty=true
   placeNames()
   area?.square.update(clock,overview)
   area?.animate(clock,night,boost+(front.eve&&!localOff.lights?.25+.15*Math.sin(clock):0))
   if(!motion||now-lastMap>125){drawMap();lastMap=now}
  }
  snow.obj.visible=!room&&motion&&!localOff.snow
  if(snow.obj.visible){snow.obj.position.copy(focus);snow.update(clock,dt,front.density,front.wind)}
  renderer.render(scene,camera)
  portrait?.draw(renderer,w,h,dt,clock,motion)
  if(!canvas.dataset.firstFrame){
   canvas.dataset.firstFrame=String(Math.round(performance.now()-Number(canvas.dataset.begin||0)))
   sample=now
  }
  frames++
  if(now-sample>2200){
   fps=Math.round(frames*1000/(now-sample));sample=now;frames=0
   if(motion&&fps<19&&ratio>.81){ratio=Math.max(.78,ratio*.82);resize()}
   if(debug)canvas.dataset.stats=JSON.stringify({seed:p.seed,fps,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,...renderer.info.memory})
  }
 }
 function hit(e:PointerEvent){
  const box=canvas.getBoundingClientRect()
  pointer.set(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height)
  ray.setFromCamera(pointer,camera)
  return ray.ray.intersectPlane(floor,new T.Vector3())!
 }
 function pick(e:PointerEvent):Pick{
  hit(e)
  const target=room?.root||area?.root
  if(!target)return {kind:''}
  const targets=room?[target]:[target,locals.root,peers.root]
  for(const h of ray.intersectObjects(targets,true)){
   let o:T.Object3D|null=h.object
   const info:Pick={kind:''}
   while(o){
    if(!o.visible){info.kind='';break}
    const pt=o.userData.target||o.userData.site||(h.instanceId!=null?o.userData.props?.[h.instanceId]:undefined)
    if(pt)return {kind:pt.kind,target:pt}
    if(o.name==='frozen-brook')return {kind:'lake',target:spots.find(s=>s.kind==='lake')}
    if(o.userData.peerId)return {kind:'peer',peerId:o.userData.peerId}
    if(o.userData.npc!=null)return {kind:'npc',npc:o.userData.npc}
    if(o.userData.item){info.item=o.userData.item;info.kind='item'}
    info.kind ||= o.userData.kind||''
    if(o.userData.slot!=null)info.slot=o.userData.slot
    o=o.parent
   }
   if(info.kind)return info
  }
  return {kind:''}
 }
 const touches=new Map<number,Finger>()
 let start:Finger={x:0,y:0},moved=false,down:Pick={kind:''},lastTouch=0
 let drag:{it:Item;from:T.Vector3;next:Item}|undefined
 function cancelDrag(){
  if(!drag||!room)return
  room.restoreSelection();drag=undefined;dirty=true
 }
 function zoom(scale:number){
  targetWidth=clamp(targetWidth*scale,room?7:11,room?Math.max(level(),26):Math.min(142,Math.max(28,w/h*103)))
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault(),opt)
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-150,150)*.0019))},{...opt,passive:false})
 canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,start={x:e.clientX,y:e.clientY});lastTouch=e.timeStamp
  moved=touches.size>1;velocity.set(0,0);cancelDrag()
  if(moved)return
  down=pick(e)
  const it=editing&&panel?.items.find(i=>i.id===down.item)
  if(it&&room){
   drag={it:{...it},from:hit(e),next:{...it}}
   room.highlight(it,true,true);dirty=true
  }
 },opt)
 canvas.addEventListener('pointermove',e=>{
  const prev=touches.get(e.pointerId);if(!prev)return
  const x=e.clientX,y=e.clientY,dx=x-prev.x,dy=y-prev.y
  touches.set(e.pointerId,{x,y})
  if(Math.hypot(x-start.x,y-start.y)>5)moved=true
  if(!moved)return
  if(touches.size>1){
   const other=[...touches.entries()].find(([i])=>i!==e.pointerId)![1]
   const sx=prev.x-other.x,sy=prev.y-other.y,tx=x-other.x,ty=y-other.y
   const d=Math.hypot(sx,sy),d2=Math.hypot(tx,ty)
   if(d>8&&d2>8){zoom(d/d2);targetAngle+=Math.atan2(sx*ty-sy*tx,sx*tx+sy*ty)}
  }else if(drag&&room&&panel){
   const diff=hit(e).sub(drag.from),it=drag.next
   it.x=drag.it.x+Math.round(diff.x);it.z=drag.it.z+Math.round(diff.z)
   room.highlight(it,fits(it,panel.items),true);dirty=true
  }else if(e.buttons===2||e.shiftKey||(!overview&&!room))targetAngle+=dx*.009
  else{
   const u=width/w,v=dy/sin(elevation)
   const a=-(dx*cos(angle)+v*sin(angle))*u,b=(dx*sin(angle)-v*cos(angle))*u
   aim(desired.x+a,desired.z+b)
   if(tween())velocity.set(a,b).multiplyScalar(580/Math.max(16,e.timeStamp-lastTouch)).clampLength(0,52)
  }
  lastTouch=e.timeStamp
 },opt)
 function release(e:PointerEvent){
  if(!touches.delete(e.pointerId))return
  if(e.type!=='pointerup'){cancelDrag();velocity.set(0,0);return}
  if(drag&&moved&&panel){
   const {next}=drag
   if(fits(next,panel.items)){
    const same=next.x===drag.it.x&&next.z===drag.it.z
    cancelDrag()
    if(same)hooks.pick(down)
    else hooks.move(next)
   }
   else {cancelDrag();hooks.notice('这里放不下，换个位置试试')}
  }else if(!moved){
   cancelDrag()
   if(down.npc!==undefined&&!room){
    const npc=locals.read(down.npc)
    if(npc&&hooks.controls())hooks.onNpc?.(npc)
   }else hooks.pick(down)
  }
  if(e.timeStamp-lastTouch>100)velocity.set(0,0)
 }
 // Picking is handled on pointerup. A synthesized touch click can otherwise
 // land on the newly opened sheet and immediately choose an option.
 canvas.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{...opt,passive:false})
 canvas.addEventListener('pointerup',release,opt);canvas.addEventListener('pointercancel',release,opt)
 canvas.addEventListener('lostpointercapture',release,opt)
 canvas.addEventListener('keydown',e=>{
  const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),dz=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
  if(room&&(dx||dz)){e.preventDefault();aim(desired.x+3*dx,desired.z+3*dz)}
  if(e.key==='Home'&&(room||hooks.controls()))reset()
  if(e.key==='+'||e.key==='-')zoom(e.key==='+'?.82:1.22)
  if(e.key==='q'||(e.key==='e'&&(room||near<0)))targetAngle+=e.key==='q'?-.5:.5
 },opt)
 window.addEventListener('keydown',e=>{
  if(room||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!hooks.controls()||
    (e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]')))return
  const key=e.key.toLowerCase()
  if(key==='m'){
   e.preventDefault()
   if(!e.repeat&&!touches.size)changeView()
   return
  }
  if(!overview&&key==='e'&&near>=0&&!route.length&&!e.repeat){
   e.preventDefault();hooks.interact();return
  }
  if(['w','a','s','d','arrowright','arrowleft','arrowup','arrowdown'].includes(key)){e.preventDefault();keys.add(key);dirty=true}
 },opt)
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()),opt)
 function interrupt(){
  halt();velocity.set(0,0);cancelDrag()
  touches.clear();moved=true;dirty=true
 }
 window.addEventListener('blur',interrupt,opt)
 window.addEventListener('pagehide',interrupt,opt)
 window.addEventListener('resize',interrupt,opt)
 document.addEventListener('visibilitychange',interrupt,opt)
 canvas.addEventListener('webglcontextlost',hooks.fail,opt)
 frame=requestAnimationFrame(draw)
 return {reset,locate,approach,changeView,joystick,cancelWalk,atDoor:(i:number)=>!overview&&near===i&&!route.length,zoom,rotate:(delta:number)=>targetAngle+=delta,light:()=>boost=1,setTime:(v:typeof phase)=>{phase=v;dirty=true},
  inside(data:Home,edit:boolean,chosen:string,fire:boolean){
   if(area)area.root.visible=false
   actor.root.visible=false;peers.root.visible=false;locals.root.visible=false;showPeers([])
   cancelDrag()
   const entering=!room,change=editing!==edit
   panel=data;editing=edit;dirty=true
   if(room?.sync(data,edit,chosen,fire))return
   if(room)dispose(room.root)
   room=makeRoom(data,edit,chosen,fire);scene.add(room.root)
   if(entering){reset();focus.copy(desired);angle=targetAngle+.29;width=targetWidth*1.45}
   else if(change){aim(0,0);targetWidth=level()}
  },
  leave(slot:number){
   if(room)dispose(room.root)
   room=undefined;panel=undefined;editing=false;drag=undefined;dirty=true
   if(area)area.root.visible=true
   actor.root.visible=true;peers.root.visible=true;locals.root.visible=true
   locate(slot);focus.copy(desired);width=11;refresh(true)
  },
  street(snapshot:{now:number,visits:NpcVisit[]}){locals.sync(snapshot);dirty=true},
  siteCodes,seat,travel,destination,meet,useFurniture(id:string,look?:Outfit){room?.use(id,look);dirty=true},
  flash(place:Place){const pt=spots.find(s=>s.kind===place);if(pt){area?.square.glow(pt,clock);dirty=true}},
  dress,previewOutfit,stage,sample:sampleAvatar,showPeers,pauseInput:interrupt,
  photo(){
   // No other player's avatar in saved or shared images.
   const visible=peers.root.visible
   try{peers.root.visible=false;renderer.render(scene,camera);return canvas.toDataURL('image/jpeg',.91)}
   finally{peers.root.visible=visible;dirty=true}
  },
  dispose(){stopped=true;scope.abort();observer.disconnect();cancelAnimationFrame(frame);portrait?.dispose();area?.dispose();dispose(scene);sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss()}
 }
}

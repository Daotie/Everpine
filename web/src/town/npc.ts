import {dist2,rand,mix,smooth,type Point} from './land'
import {bearing,walk} from './roads'
import {doorstep,footpath} from './footpath'
import type {Activity} from './wardrobe'
import type {Plan} from './plan'
import type {Site} from './venues'

export type NpcEncounter=Point & {
 id:number;name:string;action:Activity;slot?:number;event:string
}
export type NpcVisit={id:number;slot:number;at:number}
type Position=NpcEncounter & {yaw:number;opacity?:number}
export const residents=[
 {name:'松果',look:{hair:12,coat:3,scarf:2,face:1}},
 {name:'栗子',look:{hair:11,coat:2,scarf:5,face:3}},
 {name:'小铃',look:{hair:10,coat:15,scarf:18,face:6}},
]
export const npcNames=residents.map(r=>r.name)
const events=[
 {action:'snow',event:'堆雪人'},
 {action:'dance',event:'雪地舞会'},
 {action:'piano',event:'街头演奏'},
 {action:'wave',event:'路边招呼'},
] as const

// Precompute cumulative distance. The server clock can seek to the current
// position even after a tab has been suspended, without replaying old steps.
function track(points:Point[]){
 const lengths=[0]
 for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.sqrt(dist2(points[i-1],points[i])))
 const length=lengths[lengths.length-1]
 function sample(distance:number,back:boolean){
  let i=1
  while(i<points.length-1&&lengths[i]<distance)i++
  const from=points[i-1],to=points[i]
  const u=Math.max(0,Math.min(1,(distance-lengths[i-1])/(lengths[i]-lengths[i-1]||1)))
  return {x:mix(from.x,to.x,u),z:mix(from.z,to.z,u),yaw:bearing(from,to)+(back?Math.PI:0)}
 }
 return {length,sample,points}
}
const key=(pt:Point)=>pt.x+','+pt.z

// Each road starts exactly at an earlier road vertex. Trace back one short
// delivery leg without building a navigation graph for the entire village.
function deliveries(plan:Plan,paths:ReturnType<typeof footpath>){
 const cache=new Map<number,ReturnType<typeof track>>()
 function build(slot:number){
  const lot=plan.lots[slot]
  if(!lot)return
  let address=-1,branch=-1
  for(const [i,road] of plan.roads.entries()){
   if(road.kind==='path'&&++address===slot){branch=i;break}
  }
  if(branch<0)return
  const door=doorstep(lot),gate=plan.roads[branch].points[0]
  const points=[door,gate]
  let length=Math.sqrt(dist2(door,gate)),tip=key(gate)
  for(let i=branch-1;i>=0&&length<46;i--){
   const road=plan.roads[i]
   if(road.kind==='path'||dist2(road.points[0],points[points.length-1])>55**2)continue
   const j=road.points.findIndex(pt=>key(pt)===tip)
   if(j<1)continue
   for(let k=j-1;k>=0&&length<46;k--){
    const next=road.points[k]
    if(!paths.clear(points[points.length-1],next))return track(points.reverse())
    length+=Math.sqrt(dist2(points[points.length-1],next))
    points.push(next)
   }
   tip=key(road.points[0])
  }
  return track(points.reverse())
 }
 return (slot:number)=>{
  if(cache.has(slot))return cache.get(slot)
  const path=build(slot)
  if(path){
   if(cache.size>=8)cache.delete(cache.keys().next().value!)
   cache.set(slot,path)
  }
  return path
 }
}

// Start each outing on a different side of the clock tower. Shared streets
// and fixed seeds keep turns independent of camera position and frame rate.
export function timetable(plan:Plan,spots:Site[]){
 const paths=footpath(plan,Infinity,spots)
 const delivery=deliveries(plan,paths)
 const starts=[{x:-2.2,z:3.85},{x:2.2,z:3.85},{x:0,z:7.8}]
 const stops=[{x:-2.3,z:7.8},{x:2.55,z:7.65},{x:0,z:3.25}]
 const streets:Point[][]=[]
 for(const road of plan.roads){
  if(road.kind==='path'||dist2(road.points[0],{x:0,z:5})>.01)continue
  const pts:Point[]=[]
  for(const pt of road.points){
   if(pts.length&&!paths.clear(pts[pts.length-1],pt))break
   pts.push(pt)
   if(pts.length>17)break
  }
  if(pts.length>5)streets.push(pts)
  if(streets.length===4)break
 }
 const outings=starts.map((start,id)=>{
  const choices=[track([start,stops[id]])]
  for(const street of streets){
   // Spread event stops along a shared road, keeping the plaza passage clear.
   const end=street.length-3*id
   if(end<8||Math.hypot(street[end-1].x,street[end-1].z-5)<5)continue
   const lane=street.slice(2,end)
   const first=paths.clear(start,lane[0])?[start]:[start,street[0],street[1]]
   if(!paths.clear(first[0],first[1]??lane[0]))continue
   choices.push(track([...first,...lane]))
  }
  return choices
 })
 // A stop has a fixed facing for each route. Do collision checks once,
 // so an idle street performance does not re-run pathfinding every frame.
 const directions=new Map<ReturnType<typeof track>,number>()
 for(const routes of outings)for(const path of routes){
  const pose=path.sample(path.length,false)
  for(let i=0;i<8;i++){
   const yaw=.55+i*Math.PI/4
   if([-.72,0,.72].every(side=>paths.clear(pose,walk(walk(pose,yaw,1.56),yaw+Math.PI/2,side)))){
    directions.set(path,yaw)
    break
   }
  }
 }
 function outing(id:number,now:number):Position{
  const {name}=residents[id]
  const time=now/1000+id*12,cycle=Math.floor(time/36),t=time-cycle*36
  const choices=outings[id],path=choices[Math.floor(rand(plan.key,cycle,41+id)*choices.length)]
  const seconds=Math.min(13,path.length/1.48)
  const pose=path.sample(path.length*Math.min(1,t/seconds,(36-t)/seconds),t>=36-seconds)
  if(t>seconds&&t<36-seconds){
   const which=Math.floor(rand(plan.key,cycle,88+id)*events.length)
   const event=events[which]
   if(event.action==='piano'||event.action==='snow'){
    const yaw=directions.get(path)
    return yaw===undefined?{id,name,...pose,...events[1]}:{id,name,...pose,yaw,...event}
   }
   return {id,name,...pose,...event}
  }
  return {id,name,...pose,event:'沿街散步',action:'idle'}
 }
 // Join the normal walk to the delivery road at each end. The visitor
 // may be on a different outing by the time the return journey finishes.
 // Outlying districts have a short fade through a hidden interval, never
 // a straight line through buildings or a sprint across the entire map.
 const legs=new Map<string,ReturnType<typeof track>|null>()
 function connect(v:NpcVisit,trip:ReturnType<typeof track>,back:boolean){
  const key=[v.id,v.slot,v.at,back].join(':')
  if(legs.has(key))return legs.get(key)
  const from=outing(v.id,v.at+(back?34000:-24000))
  const origin=trip.points[0]
  let leg:ReturnType<typeof track>|null=null
  if(dist2(from,origin)<22**2&&dist2(origin,{x:0,z:5})<8**2){
   const middle=paths.clear(from,origin)?[origin]:paths.find(from,origin)
   if(middle.length){
    const path=track([from,...middle,...trip.points.slice(1)])
    if(path.length<=62)leg=path
   }
  }
  if(legs.size>=12)legs.delete(legs.keys().next().value!)
  legs.set(key,leg)
  return leg
 }
 function row(id:number,now:number,visits:readonly NpcVisit[]):Position{
  const visit=visits.find(v=>v.id===id&&now-v.at>=-26000&&now-v.at<=36000)
  if(!visit)return outing(id,now)
  const trip=delivery(visit.slot)
  if(!trip)return outing(id,now)
  const t=(now-visit.at)/1000
  const back=t>=10,greeting=t>=0&&!back
  const joined=connect(visit,trip,back)
  const offset=back?t-10:-t
  const opacity=joined?1:smooth((Math.abs(offset-24)-.65)/1.2)
  if(offset>=24)return {...outing(id,now),opacity}
  const path=joined??trip
  const pose=path.sample(path.length*(1-Math.max(0,offset)/24),back)
  const {name}=residents[id]
  return {name,id,...pose,opacity,action:greeting?'wave':'idle',slot:greeting?visit.slot:undefined,
   event:greeting?'门前问候':back?'散步回来':'去串门',
  }
 }
 return (now:number,visits:readonly NpcVisit[]=[])=>residents.map((_,id)=>row(id,now,visits))
}

import {createPlan,type Plan,type Point} from './plan'
import {rand,dist2} from './land'
import {campSeatPosition,stationPoint,type CampActivity} from './presence'
import {footpath} from './footpath'
export type Station=CampActivity
export type Place=Station|'ridge'|'forest'|'lake'|'hall'
export type Site=Point & {kind:Place,id?:number}
const tau=2*Math.PI

// Reserve space against the same future streets on a sparsely populated map.
// The lookahead is read-only. Never append speculative homes to the real plan.
export function sites(plan:Plan){
 let p=plan
 if(p.lots.length<96){
  try{p=createPlan(plan.seed,96)}catch{/* a legacy village can still use its surveyed lots */}
 }
 const list:Site[]=[{kind:'hall',x:0,z:3.3}]
 const paths=footpath(p,72,list)
 const real=p===plan?paths:footpath(plan,72,list)
 const clear=(q:Point)=>paths.free(q)&&(paths===real||real.free(q))
 const grade=(pt:Point,r:number)=>{
  const y=p.height(pt.x,pt.z)
  let rise=0
  for(let i=0;i<8;i++){
   const x=pt.x+r*Math.sin(i*tau/8),z=pt.z+r*Math.cos(i*tau/8)
   if(p.water(x,z)<1.15)return Infinity
   rise=Math.max(rise,Math.abs(y-p.height(x,z)))
  }
  return rise
 }
 const dist=(pt:Point)=>Math.hypot(pt.x,pt.z)
 function available(pt:Point,clear:number,separation:number){
  return !p.houses.has(pt,clear+6.9)&&!p.streets.has(pt,clear+1.94)&&
   !list.some(s=>dist2(pt,s)<separation**2)&&p.water(pt.x,pt.z)>clear+1.2
 }
 for(const kind of ['fire','bakery','music'] as const){
  const fire=kind==='fire'
  let best=-Infinity,choice:Site|undefined
  for(let pass=0;pass<3&&!choice;pass++)for(let id=0;id<576;id++){
   const pt=stationPoint(kind,id),{x,z}=pt
   const footprint=fire?3.5:2.55
   if(!available(pt,footprint-pass*.45,fire?12:8.1))continue
   if(!fire&&(Math.abs(x)<6.85&&z<1&&z> -9.45||p.houses.has({x,z:z+2.6},8.1)))continue
   const rise=grade(pt,fire?2.45:2.15)
   if(!Number.isFinite(rise)||rise>(pass===0?.34:pass===1?.68:1.55))continue
   const road=p.streets.has(pt,7.6)
   const distance=dist(pt)
   const score=fire?p.forest(x,z)*8-rise*9-Math.abs(distance-24)*.16-(road?1.6:0)
    : (road?2:0)+(p.streets.has({x,z:z+4},3.7)?2:0)-rise*13-distance*.29+(kind==='music'?x:-x)*.04
   const rank=score+rand(p.key,id,kind==='fire'?91:kind==='bakery'?92:93)*.45
   if(rank<=best||!clear({x,z:z+(fire?2.25:1.64)}))continue
   let usable=true
   for(let seat=0;seat<6;seat++)if(!clear(campSeatPosition(kind,seat,pt))){usable=false;break}
   if(usable){best=rank;choice={...pt,kind,id}}
  }
  if(!choice)throw Error('暂时没有合适的活动场地')
  list.push(choice)
 }
 for(const kind of ['lake','forest','ridge'] as const){
  let best=-Infinity,choice:Site|undefined
  for(let pass=0;pass<2&&!choice;pass++)for(let i=0;i<640;i++){
   const a=rand(p.key,i,171)*tau
   const r=kind==='lake'?7+rand(p.key,i,160)*(pass?13:7):18+rand(p.key,i,kind==='ridge'?135:126)*(pass?30:17)
   const origin=kind==='lake'?p.lake:{x:0,z:0}
   const x=origin.x+Math.sin(a)*r,z=origin.z+Math.cos(a)*r,pt={x,z}
   if(dist(pt)<11||!available(pt,pass?1.25:1.9,pass?6:8))continue
   const rise=grade(pt,1.35)
   if(!Number.isFinite(rise)||rise>(pass?.85:.46))continue
   const score=(kind==='lake'?-p.water(x,z)-dist(pt)*.10:kind==='forest'?p.forest(x,z)*7:p.height(x,z)-p.forest(x,z)) - rise*3
   if(score>best&&clear(pt)&&clear({x,z:z+1.55})){best=score;choice={kind,x,z}}
  }
  if(choice)list.push(choice)
 }
 return list
}

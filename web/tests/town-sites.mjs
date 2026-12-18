import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,extendPlan,restorePlan,scatter}=await import('../src/town/plan.ts')
const {footpath}=await import('../src/town/footpath.ts')
const {campSeatPosition,stationPoint}=await import('../src/town/presence.ts')
const {sites}=await import('../src/town/venues.ts')
const seeds=['v-0000000001','v2-spruce','v2-river','frost',...Array.from({length:64},(_,i)=>(i%2?'v2-':'v-')+i)]
let runs=0,ms=0,changes=0,errors=0
for(const [i,seed] of seeds.entries()){
 const plan=createPlan(seed,1)
 let previous
 for(const n of i<4?[1,2,5,10,30,100,500,1000]:[1,100]){
  extendPlan(plan,n)
  try{
   const start=performance.now(),spots=sites(plan)
   ms+=performance.now()-start;runs++
   const ctx=seed+'/'+n
   if(n===2)assert.deepEqual(spots,previous,ctx)
   if(previous&&JSON.stringify(spots)!==JSON.stringify(previous))changes++
   previous=spots
   if(i<4)assert.deepEqual(spots,sites(restorePlan({seed,lots:plan.lots,roads:plan.roads},true)),ctx)
   assert.equal(new Set(spots.map(s=>s.kind)).size,7,ctx)
   const paths=footpath(plan,500,spots)
   paths.populate(scatter(plan,0,0,64).filter(o=>!spots.some(s=>Math.hypot(s.x-o.x,s.z-o.z)<(s.kind==='fire'?4.4:s.kind==='bakery'||s.kind==='music'?4.25:3.1))))
   for(const s of spots){
    const tag=ctx+' '+JSON.stringify(s)
    if(s.kind==='hall')continue
    for(const t of spots)if(s!==t)assert(Math.hypot(s.x-t.x,s.z-t.z)>=5.99,tag+' overlaps')
    if(s.kind==='fire'){
     assert(Math.hypot(s.x,s.z)>=17.99,tag)
     assert(!plan.houses.has(s,9.49)&&!plan.streets.has(s,4.52)&&plan.water(s.x,s.z)>3.79,tag+' no clearing')
    }
    if(s.id!==undefined){
     assert.deepEqual(stationPoint(s.kind,s.id),{x:s.x,z:s.z})
     for(let seat=0;seat<6;seat++)assert(paths.free(campSeatPosition(s.kind,seat,s)),tag+' seat '+seat)
    }
    const end={x:s.x,z:s.z+(s.kind==='fire'?2.25:s.id!==undefined?1.64:1.55)}
    assert(paths.free(end),tag+' entrance')
    if(i<4&&n===5)assert(paths.find({x:0,z:5},end).length>0,tag+' footpath')
   }
  }catch(e){console.error(seed,n,e.message.slice(0,200));errors++}
 }
}
console.log({runs,ms:Math.round(ms),changes,errors})
assert.equal(errors,0)

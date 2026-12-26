import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,scatter}=await import('../src/town/plan.ts')
const {footpath,doorstep}=await import('../src/town/footpath.ts')
const {walk}=await import('../src/town/roads.ts')
const spawn={x:0,z:5}
for(const seed of ['river','frost','spruce','v-0000000001','v2-river','v2-frost','v2-spruce']){
 const town=createPlan(seed,100)
 const routes=footpath(town,500)
 routes.populate(scatter(town,0,0,60))
 assert.equal(routes.nearby(spawn),-1)
 assert(routes.free(spawn))
 assert(!routes.free(town.lake))
 assert(!routes.free({x:0,z:-2}))
 assert(!routes.free({x:3.35,z:5.1}))
 assert(!routes.free({x:501,z:0}))
 // Companions near a corner can stand outside the inscribed circle.
 const corner={x:499,z:-499}
 assert(routes.free(corner)&&routes.within(corner,1))
 assert(routes.within({x:-500.1,z:500},1))
 assert(!routes.within({x:502,z:0},1))
 assert(!routes.within({x:NaN,z:0},1))
 let tested=0
 for(const lot of town.lots){
  const destination=doorstep(lot), gate=walk(lot,lot.yaw,8.35)
  assert(!routes.free(lot))
  assert.equal(routes.nearby(gate),-1)
  assert.equal(routes.nearby(destination),lot.index)
  assert(routes.clear(gate,destination))
  if(Math.hypot(destination.x,destination.z-5)>32)continue
  let prev=spawn
  const path=routes.find(spawn,destination)
  assert(path.length)
  for(const waypoint of path){
   assert(routes.clear(prev,waypoint))
   prev=waypoint
  }
  assert.equal(routes.nearby(prev),lot.index)
  tested++
 }
 assert(tested>0)
 console.log(seed,town.lots.length,'approaches,',tested,'local walking routes')
}

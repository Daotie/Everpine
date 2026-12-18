// Run from web with Node >= 22.15, node --experimental-strip-types tests/town-plan.mjs
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,extendPlan,restorePlan,scatter}=await import('../src/town/plan.ts')
const {dist2}=await import('../src/town/land.ts')

function inspect(p) {
  const keys=new Set(['0,5'])
  const key=({x,z})=>x+','+z
  const homes=new Set()
  let maxTurn=0,grade=0,loops=0,bad=0
  for(const {points,kind} of p.roads){
    assert.ok(keys.has(key(points[0])), 'all routes originate on the reachable graph')
    if(keys.has(key(points.at(-1))))loops++
    if(kind==='path'){
      const door=points.at(-1)
      const found=p.houses.near(door.x,door.z,3,(l)=>{
        const ideal={x:l.x+Math.sin(l.yaw)*2.4,z:l.z+Math.cos(l.yaw)*2.4}
        assert.ok(dist2(ideal,door)<.00001)
        homes.add(l.index);return true
      })
      assert.ok(found)
    }
    for(const [i,q] of points.entries()){
      keys.add(key(q))
      assert.ok(p.water(q.x,q.z)>1.9)
      if(kind!=='path')assert.equal(p.houses.has(q,9.24),false)
      if(i){
        const prev=points[i-1]
        grade=Math.max(grade,Math.abs(p.height(q.x,q.z)-p.height(prev.x,prev.z))/Math.sqrt(dist2(q,prev)))
      }
      if(i>=2){
        const a=points[i-2],b=points[i-1]
        const angle=Math.acos(Math.min(1,((b.x-a.x)*(q.x-b.x)+(b.z-a.z)*(q.z-b.z))/Math.sqrt(dist2(a,b)*dist2(b,q))))
        maxTurn=Math.max(maxTurn,angle*180/Math.PI)
      }
    }
  }
  for(const l of p.lots){
    assert.ok(homes.has(l.index))
    if(p.houses.near(l.x,l.z,16.9,q=>q.index!==l.index))bad++
    assert.ok(Math.abs(p.height(l.x,l.z)-p.height(l.x+2,l.z+1))<.00001)
  }
  assert.equal(bad,0)
  assert.ok(maxTurn<16.27)
  assert.ok(grade<.75)
  return {loops,maxTurn:+maxTurn.toFixed(2),grade:+grade.toFixed(2),props:scatter(p,0,0,58).length}
}
const seen=new Set()
for(const seed of ['river','frost','spruce']){
  let plan=createPlan(seed,0)
  for(const count of [1,5,10,30,100,500,1000]){
    const before=JSON.stringify(plan.lots), roads=JSON.stringify(plan.roads)
    const n=plan.lots.length,r=plan.roads.length
    const t=performance.now()
    extendPlan(plan,count)
    const ms=Math.round(performance.now()-t)
    assert.equal(JSON.stringify(plan.lots.slice(0,n)),before)
    assert.equal(JSON.stringify(plan.roads.slice(0,r)),roads)
    assert.equal(plan.lots.length,count)
    console.log({seed,count,ms,...inspect(plan)})
    if(count===30)plan=restorePlan(structuredClone({seed,lots:plan.lots,roads:plan.roads}))
  }
  const fresh=createPlan(seed,1000)
  assert.deepEqual(plan.lots,fresh.lots)
  assert.deepEqual(plan.roads,fresh.roads)
  seen.add(JSON.stringify(plan.lots[0]))
}
assert.equal(seen.size,3)

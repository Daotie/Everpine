// Run in web with node --experimental-strip-types tests/alpine-plan.mjs.
import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,extendPlan,restorePlan}=await import('../src/town/plan.ts')
const locked={
  'v-0000000001':'6b524b9ce198eca94c99b158c1a8326c84fa2bf826855c3ab70a06053f7c6133',
  'v-snowvalley':'9b26d82492cb6916533690d87eaa30b377702301ce536477143dc25a8a3e9e30',
  river:'ddc5b6f8e3237198bd4217d3a6d7490ed998bb54a7b72d927914e3279355e36e'
}
for(const [seed,digest] of Object.entries(locked)){
  const {lots,roads}=createPlan(seed,50)
  assert.equal(createHash('sha256').update(JSON.stringify({lots,roads})).digest('hex'),digest,seed)
}
let worst=8, total=0, worstSeed=''
const masks=new Set()
for(let n=0;n<64;n++){
  const seed='v2-'+createHash('sha256').update('snow'+n).digest('hex').slice(0,16)
  const p=createPlan(seed,30)
  const dirs=p.sectors.filter(Boolean).length
  assert.equal(p.sectors.reduce((a,b)=>a+b),30)
  if(dirs<worst){worst=dirs;worstSeed=seed}
  total+=dirs
  masks.add([p.height(37,18),p.height(-29,21),p.height(0,45)].map(n=>n.toFixed(2)).join(','))
  const saved=structuredClone({seed,lots:p.lots,roads:p.roads})
  const replay=extendPlan(restorePlan(saved),60)
  extendPlan(p,60)
  assert.deepEqual(replay.lots,p.lots,seed)
  assert.deepEqual(replay.roads,p.roads,seed)
}
console.log('3 legacy towns unchanged. 64 new towns surveyed.',{worst,worstSeed,mean:total/64,elevations:masks.size})
assert.ok(worst>=4 && total>=64*6)
assert.equal(masks.size,64)

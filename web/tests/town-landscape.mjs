// Run from web with Node >=22.15. All plots use deterministic synthetic seeds.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,scatter,restorePlan}=await import('../src/town/plan.ts')
const {dist2}=await import('../src/town/land.ts')
const {finishStreets,bearing}=await import('../src/town/roads.ts')
const {sites}=await import('../src/town/venues.ts')
const key=p=>p.x+','+p.z
let total=0,steep=0,bent=0,maxBank=0,maxTurn=0,maxDrive=0,props=0
for(let i=0;i<16;i++){
  const p=createPlan((i%2?'v2-':'v-')+i,100)
  const snapshot=structuredClone({seed:p.seed,lots:p.lots,roads:p.roads})
  const places=sites(p)
  const rendered={...p,...finishStreets(p,p.roads,places)}
  assert.deepEqual(p.roads,snapshot.roads)
  const cached=restorePlan(snapshot,true)
  assert.deepEqual(finishStreets(cached,cached.roads,places).roads,rendered.roads)
  const reachable=new Set(['0,5'])
  for(const [index,road] of rendered.roads.entries()){
    const {points,kind}=road
    assert.ok(reachable.has(key(points[0])),p.seed+' detached road')
    let worst=0,changed=false
    for(const [j,b] of points.entries()){
      reachable.add(key(b))
      const shift=dist2(p.roads[index].points[j],b)
      if(shift>0)changed=true
      assert(shift<=.76**2+1e-8)
      if(kind!=='path')assert(!p.houses.has(b,9.15))
      assert(p.water(b.x,b.z)>1.9)
      if(!j)continue
      const a=points[j-1]
      const slope=Math.abs(p.height(a.x,a.z)-p.height(b.x,b.z))/Math.sqrt(dist2(a,b))
      worst=Math.max(worst,slope)
      if(j>=2)maxTurn=Math.max(maxTurn,Math.acos(Math.cos(bearing(points[j-2],a)-bearing(a,b)))*180/Math.PI)
    }
    if(changed)bent++
    if(worst>.3)steep++
    if(kind==='path')maxDrive=Math.max(maxDrive,worst)
    total++
  }
  for(const lot of p.lots){
    const c=Math.cos(lot.yaw),s=Math.sin(lot.yaw)
    const tree=p.height(lot.x+4.5*c+2*s,lot.z-4.5*s+2*c)
    assert(Math.abs(tree-p.height(lot.x,lot.z))<1e-6,p.seed+' unlevel garden')
  }
  const objects=scatter(rendered,0,0,75)
  assert.deepEqual(objects,scatter(rendered,0,0,75))
  for(const obj of objects){
    assert(!p.houses.has(obj,8.35))
    if(obj.kind==='fir')assert(!rendered.streets.has(obj,3.8))
    props++
  }
  for(let x=p.lake.x-12;x<=p.lake.x+12;x+=.25)for(let z=p.lake.z-11;z<p.lake.z+11;z+=.25){
    if((p.water(x,z)<1.6)!==(p.water(x+.25,z)<1.6)){
      maxBank=Math.max(maxBank,Math.abs(p.height(x,z)-p.height(x+.25,z)))
    }
  }
}
console.log({total,steep,bent,maxBank,maxTurn,maxDrive,props})
assert(bent>120)
assert(maxBank<.1)
assert(maxDrive<.33)
assert(maxTurn<16.27)
assert(steep<20)

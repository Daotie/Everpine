import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,scatter}=await import('../src/town/plan.ts')
const {sites}=await import('../src/town/venues.ts')
const {footpath,doorstep}=await import('../src/town/footpath.ts')
const {finishStreets}=await import('../src/town/roads.ts')
const {dist2}=await import('../src/town/land.ts')
const {timetable,npcNames,residents}=await import('../src/town/npc.ts')
assert.deepEqual(npcNames,['松果','栗子','小铃'])
assert(residents.every(npc=>Object.keys(npc).sort().join(',')==='look,name'))
const at=1797613200000
let homes=0,poses=0,joined=0,transfers=0
for(const [seed,size] of [['river',0],['v2-snow',1],['spruce',10],['v2-spruce',100],['v2-2b2d86ea690af9e6',193],['river',100]]){
 const plan=createPlan(seed,size),shops=sites(plan)
 Object.assign(plan,finishStreets(plan,plan.roads,shops))
 const town=timetable(plan,shops),peer=timetable(plan,shops),paths=footpath(plan,Infinity,shops)
 const events=new Set()
 paths.populate(scatter(plan,0,0,64))
 for(let i=0;i<1800;i++){
  const t=at+i*250
  const rows=town(t)
  assert.equal(rows.length,3)
  if(i%35===0)assert.deepEqual(rows,peer(t))
  for(const row of rows){
   assert.equal(row.name,npcNames[row.id])
   assert(paths.free(row),JSON.stringify({seed,row}))
   events.add(row.action);poses++
  }
 }
 for(const action of ['dance','wave','piano','snow','idle'])assert(events.has(action))
 for(const lot of plan.lots){
  const id=lot.index%3
  const visits=[{id,slot:lot.index,at}]
  const door=doorstep(lot)
  for(const delta of [-1000,0,5000,9999,10000,11500]){
   const row=town(at+delta,visits)[id]
   assert.equal(row.slot,delta>=0&&delta<10000?lot.index:undefined)
   if(row.slot!=null){
    assert(dist2(row,door)<.00001)
    assert.equal(row.action,'wave')
    assert.equal(paths.nearby(row),lot.index)
   }
  }
  for(const switchAt of [at-24000,at+34000]){
   const a=town(switchAt-1,visits)[id],b=town(switchAt+1,visits)[id]
   if(dist2(a,b)<.01)joined++
   else{
    assert.equal(a.opacity,0)
    assert.equal(b.opacity,0)
    for(const delta of [-600,600])assert.equal(town(switchAt+delta,visits)[id].opacity,0)
    for(const delta of [-1200,1200]){
     const fade=town(switchAt+delta,visits)[id].opacity
     assert(fade>0&&fade<1)
    }
    transfers++
   }
  }
  let prev
  for(let delta=-22000;delta<32000;delta+=400){
   const row=town(at+delta,visits)[id]
   assert(paths.free(row),JSON.stringify({seed,delta,row}))
   if(prev)assert(dist2(prev,row)<2)
   prev=row;poses++
  }
  assert.deepEqual(town(at,visits),peer(at,visits))
  homes++
 }
 assert.deepEqual(town(at,[{id:0,slot:9999,at}]),town(at))
 console.log(seed,size,[...events])
}
assert(joined>0&&transfers>0)
console.log(homes,'doorsteps and',poses,'positions tested,',joined,'connected legs,',transfers,'faded transfers')

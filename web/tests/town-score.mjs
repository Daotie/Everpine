import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan,extendPlan,restorePlan,scatter}=await import('../src/town/plan.ts')
const key=({x,z})=>x.toFixed(7)+','+z.toFixed(7)
const round=x=>Number(x.toFixed(3))
const snapshot=({seed,lots,roads})=>JSON.stringify({seed,lots,roads})
function stable(p,old){
  for(const name of ['lots','roads'])assert.ok(JSON.stringify(p[name].slice(0,old[name].length))===JSON.stringify(old[name]),name+' moved')
}
function inspect(p){
  const graph=new Map(),doors=new Set(),homes=new Set()
  let grade=0,turn=0,steep=0,total=0,acute=0,junctions=0,edges=0
  for(const {points,kind,width} of p.roads){
    assert.ok(points.length>=2 && width>0)
    if(kind==='path'){
      const door=key(points.at(-1))
      assert.ok(!doors.has(door),'duplicate door')
      doors.add(door)
    }
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z)
      assert.ok(d>.00001 && Number.isFinite(d))
      for(const [u,v] of [[a,b],[b,a]]){
        if(!graph.has(key(u)))graph.set(key(u),new Map())
        const neighbours=graph.get(key(u))
        assert.ok(!neighbours.has(key(v)),'duplicate road')
        neighbours.set(key(v),Math.atan2(v.z-u.z,v.x-u.x))
      }
      edges++
      let y=p.height(a.x,a.z)
      for(const t of [0,.5,1]){
        const q={x:a.x+x*t,z:a.z+z*t}
        for(const offset of [-width/2,0,width/2]){
          assert.ok(p.water(q.x+offset*z/d,q.z-offset*x/d)>0,'wet road')
        }
        assert.ok(!p.houses.has(q,kind==='path'?2.39:9.2),'road clearance')
        if(!t)continue
        const h=p.height(q.x,q.z),g=Math.abs(h-y)*2/d
        assert.ok(Number.isFinite(g))
        grade=Math.max(grade,g)
        if(g>.25)steep+=d/2
        total+=d/2
        y=h
      }
      if(i>1){
        const c=points[i-2]
        turn=Math.max(turn,Math.abs(Math.atan2(x*(a.z-c.z)-z*(a.x-c.x),x*(a.x-c.x)+z*(a.z-c.z)))*180/Math.PI)
      }
    }
  }
  const reached=new Set([key({x:0,z:5})])
  for(const vertex of reached)for(const v of graph.get(vertex).keys())reached.add(v)
  assert.equal(reached.size,graph.size,'disconnected')
  for(const values of graph.values()){
    if(values.size<3)continue
    junctions++
    const angles=[...values.values()].sort((a,b)=>a-b)
    if(angles.some((a,i)=>(angles[i+1]??angles[0]+2*Math.PI)-a<Math.PI/6))acute++
  }
  for(const [i,l] of p.lots.entries()){
    assert.equal(l.index,i)
    assert.ok(!homes.has(key(l)),'overlap')
    homes.add(key(l))
    assert.ok(!p.houses.near(l.x,l.z,16.9,q=>q.index!==i),'overlap')
    assert.ok(doors.delete(key({x:l.x+2.4*Math.sin(l.yaw),z:l.z+2.4*Math.cos(l.yaw)})),'missing door')
    assert.ok(p.water(l.x,l.z)>9)
  }
  assert.equal(doors.size,0)
  assert.ok(turn<16.27)
  const score=100-50*steep/total-30*acute/Math.max(1,junctions)-20*Math.max(0,turn-10)/6.27
  return {score:round(score),grade:round(grade),steepPct:round(100*steep/total),turn:round(turn),acute,junctions,cycles:edges-graph.size+1}
}
const test=createPlan('river',5)
const corrupt=structuredClone(test.lots)
corrupt[1]={...corrupt[0],index:1}
assert.throws(()=>inspect({...test,lots:corrupt}),/overlap/)
assert.throws(()=>stable(test,{lots:corrupt}),/moved/)
assert.throws(()=>inspect({...test,roads:[...test.roads,test.roads[0]]}),/duplicate/)
assert.throws(()=>inspect({...test,roads:[...test.roads,{kind:'lane',width:2,points:[{x:501,z:0},{x:502,z:0}]}]}),/disconnected/)
const results=[],layouts=new Set()
const seeds=process.argv.length>2?process.argv.slice(2):['river','frost','spruce']
for(const seed of seeds){
  let p=createPlan(seed,0)
  for(const count of [1,5,10,30,100,500,1000]){
    const old=JSON.parse(snapshot(p))
    let start=performance.now()
    extendPlan(p,count)
    const growMs=round(performance.now()-start)
    assert.equal(p.lots.length,count)
    stable(p,old)
    const data=snapshot(p)
    start=performance.now()
    try { p=restorePlan(JSON.parse(data)) } catch(e) { console.error({seed,count,duplicate:p.roads.map(r=>r.expandedFrom).filter((v,i,a)=>v!==undefined && a.indexOf(v)!==i)}); throw e }
    const restoreMs=round(performance.now()-start)
    assert.ok(snapshot(p)===data)
    start=performance.now()
    const props=scatter(p,0,0,58).length
    const scatterMs=round(performance.now()-start)
    results.push({seed,count,...inspect(p),growMs,restoreMs,scatterMs,props,KiB:Math.round(Buffer.byteLength(data)/1024)})
    if(count===30)layouts.add(JSON.stringify(p.lots))
  }
  const start=performance.now()
  const fresh=createPlan(seed,1000)
  console.log(seed,'fresh 1000 ms',round(performance.now()-start))
  assert.ok(snapshot(p)===snapshot(fresh),'restore drift')
}
assert.equal(layouts.size,seeds.length)
console.table(results)

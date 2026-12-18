import Delaunator from 'delaunator'
import {dist2,at,mix,type Point,type Road,type Lot,Cells,type terrain,rand} from './land'

export type Ground = ReturnType<typeof terrain> & { houses:Cells<Lot>; streets:Cells<Point> }
export type Origin=Point & {yaw:number; side:boolean; serial:number}
const len=(a:Point,b:Point)=>Math.sqrt(dist2(a,b))
export const bearing=(a:Point,b:Point)=>Math.atan2(b.x-a.x,b.z-a.z)
export const walk=(p:Point,yaw:number,n:number)=>at(p,Math.sin(yaw)*n,Math.cos(yaw)*n)
export function samples(a:Point,b:Point,step:number){
  const n=Math.max(1,Math.ceil(len(a,b)/step)), out:Point[]=[]
  for(let i=1;i<=n;i++) out.push({x:mix(a.x,b.x,i/n),z:mix(a.z,b.z,i/n)})
  return out
}
function clear(g:Ground,p:Point,start:Point,end?:Point) {
  if(g.water(p.x,p.z)<2.2 || g.houses.has(p,9.3) || p.x*p.x+p.z*p.z<4*4) return false
  if(dist2(p,start)<25 || end && dist2(p,end)<25) return true
  return !g.streets.has(p,3.8)
}
// A small constrained triangulation per frontier keeps work bounded even for remote districts.
// Existing links are immutable. Delete edges entering ice, foundations and occupied corridors.
export function network(g:Ground,o:Origin,pass:number) {
  const anchors:Point[]=[o]
  const angle=g.alpine&&o.serial<0?.69:o.side?1.15:1.55
  const key=g.key^Math.imul(pass+1,25897)
  for(let i=0;i<9;i++){
    const a=o.yaw+angle*((i+rand(key,o.serial,i))/4.5-1)
    const p=walk(o,a,22+rand(key,o.serial,i+10)*(g.alpine&&o.serial<0?10:20))
    if(!g.streets.has(p,8) && !g.houses.has(p,10) && g.water(p.x,p.z)>4) anchors.push(p)
  }
  if(anchors.length===1)return []
  const tri=Delaunator.from(anchors,p=>p.x,p=>p.z).triangles
  const edges:{a:number;b:number;score:number}[]=[]
  const seen=new Set<number>()
  function add(a:number,b:number) {
    if(a>b) [a,b]=[b,a]
    if(seen.has(a*16+b))return
    seen.add(a*16+b)
    const from=anchors[a],to=anchors[b]
    let score=0
    const probes=samples(from,to,4)
    for (const p of probes){
      if(g.houses.has(p,7.8) || g.water(p.x,p.z)<0 || (dist2(o,p)>25 && g.streets.has(p,3.3)))return
      score+=Math.min(4,g.cost(p.x,p.z))
    }
    score*=len(from,to)/probes.length
    if(a===0)score*=1+.45*(1-Math.cos(bearing(o,to)-o.yaw))
    edges.push({a,b,score})
  }
  for (let i=0;i<tri.length;i++)add(tri[i],tri[i%3===2?i-2:i+1])
  if(!tri.length) for(let j=1;j<anchors.length;j++)add(0,j)
  // Kruskal. Test the lowest-cost expansion from the spanning forest first.
  const parent=anchors.map((_,i)=>i), next:Point[]=[], alternatives:Point[]=[]
  function root(i:number){while(i!==parent[i])i=parent[i];return i}
  for(const {a,b} of edges.sort((a,b)=>a.score-b.score)){
    const i=root(a),j=root(b)
    if(i!==j){parent[j]=i; if(!a)next.push(anchors[b])}
    else if(!a)alternatives.push(anchors[b])
  }
  return [...next,...alternatives]
}
// Local cost-field A*. A forward fan bounds turning, a second-order penalty discourages zigzags.
// The longitudinal coordinate is monotonic. An obstacle that cannot be skirted rejects this spur.
export function route(g:Ground,start:Point,end:Point,loop=false):Point[]|null {
  const d=len(start,end),n=Math.ceil(d/4),yaw=bearing(start,end)
  const sx=Math.sin(yaw),sz=Math.cos(yaw)
  const cache=new Map<number,number>()
  type State={u:number;v:number; dv:number;p:Point;g:number;f:number;prev?:State}
  const queue:State[]=[{u:0,v:0,dv:0,p:start,g:0,f:d}]
  const best=new Map<number,number>()
  while(queue.length){
    let idx=0
    for(let i=1;i<queue.length;i++)if(queue[i].f<queue[idx].f)idx=i
    const now=queue[idx]
    queue[idx]=queue[queue.length-1];queue.pop()
    if(now.u===n) {
      const corners:Point[]=[]
      for(let s:State|undefined=now;s;s=s.prev)corners.unshift(s.p)
      return smoothRoad(g,corners,loop)
    }
    const u=now.u+1
    for(const dv of [0,1,-1]){
      const v=now.v+dv
      if(Math.abs(v)>Math.min(3,n-u) || Math.abs(dv-now.dv)>1) continue
      const p=u===n?end:at(start,sx*d*u/n+sz*v*2,sz*d*u/n-sx*v*2)
      const k=u*10+v
      let c=cache.get(k)
      if(c===undefined){
        c=clear(g,p,start,loop?end:undefined)?g.cost(p.x,p.z):Infinity
        cache.set(k,c)
      }
      if(!Number.isFinite(c))continue
      const cost=now.g+len(now.p,p)*c+Math.abs(dv-now.dv)*1.6
      const id=k*4+dv
      if(cost>=(best.get(id)??Infinity))continue
      best.set(id,cost)
      queue.push({u,v,dv,p,g:cost,f:cost+len(p,end),prev:now})
    }
  }
  return null
}
function smoothRoad(g:Ground,corners:Point[],loop:boolean){
  const last=corners.length-1,start=corners[0],end=corners[last]
  const p=corners.map((a,i)=>i===0||i===last?a:{
    x:(corners[i-1].x+a.x*2+corners[i+1].x)/4,
    z:(corners[i-1].z+a.z*2+corners[i+1].z)/4
  })
  const out=[start]
  for(let i=0;i<last;i++){
    const a=p[Math.max(i-1,0)],b=p[i],c=p[i+1],d=p[Math.min(i+2,last)]
    const n=Math.ceil(len(b,c)/1.15)
    for(let j=1;j<=n;j++){
      const t=j/n
      const cat=(k:'x'|'z')=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*b[k]-a[k]-3*c[k]+d[k])))
      const q=j===n?c:{x:cat('x'),z:cat('z')}
      if(!clear(g,q,start,loop?end:undefined))return null
      const v=out[out.length-1]
      if(out.length>=2 && Math.cos(bearing(out[out.length-2],v)-bearing(v,q))<.96)return null
      if(Math.abs(g.base(q.x,q.z)-g.base(v.x,v.z))>.42*len(v,q))return null
      out.push(q)
    }
  }
  return out
}
export function frontage(road:Road,g:Ground,serial:number) {
  const pts=road.points
  const proposals:{lot:Lot;gate:Point;score:number}[]=[]
  for(let i=3;i<pts.length;i+=3) {
    const gate=pts[i],normal=bearing(pts[i-2],pts[Math.min(pts.length-1,i+2)])
    for(const sign of [-1,1]){
      const r=rand(g.key,serial*41+i,sign)
      const yaw=normal+Math.PI*.5*sign+.22*(r-.5)
      const center=walk(gate,yaw,9.7+r*1.6)
      const lot={...center,index:0,yaw:yaw+Math.PI}
      if(lot.x**2+lot.z**2<16.75**2 || g.houses.has(lot,16.9) || g.streets.has(lot,9.3) ||
        g.water(lot.x,lot.z)<9 || pts.some(p=>dist2(p,lot)<9.3**2)) continue
      let rise=0,wet=false
      const y=g.base(lot.x,lot.z)
      for(let k=0;k<8;k++){
        const edge=walk(lot,k*Math.PI/4,8.5)
        if(g.water(edge.x,edge.z)<2.35){wet=true;break}
        rise=Math.max(rise,Math.abs(y-g.base(edge.x,edge.z)))
      }
      if(wet || rise>1.82) continue
      const grade=Math.abs(y-g.base(gate.x,gate.z))
      if(grade>.92)continue
      const score=100-rise*7-grade*8-12*g.forest(lot.x,lot.z)-Math.hypot(lot.x,lot.z)*.045+r*4
      proposals.push({lot,gate,score})
    }
  }
  return proposals.sort((a,b)=>b.score-a.score)
}
/**
 * Follow the surveyed centreline with a gentle bend between fixed junctions.
 * Never write these points back to the planner or to the persisted snapshot.
 * This keeps new frontages out of the seed-dependent expansion sequence.
 */
export function finishStreets(g:Ground,roads:Road[],places:Point[]=[]){
  const anchors=new Set<string>()
  const key=(p:Point)=>p.x+','+p.z
  for(const r of roads){
    anchors.add(key(r.points[0]))
    anchors.add(key(r.points[r.points.length-1]))
  }
  const streets=new Cells<Point>(5)
  const curves=roads.map((r,i)=>{
    const pts=r.points.slice()
    if(r.kind==='main'||r.kind==='lane'){
      let start=0
      for(let end=1;end<pts.length;end++){
        if(!anchors.has(key(pts[end])))continue
        const a=pts[start],b=pts[end],d=len(a,b)
        if(d>10){
          const sign=rand(g.key,i,start+218)<.5?-1:1
          // The derivative vanishes at both ends. Bends are skipped on steeper
          // ground, and narrow lanes can meander more than a main road.
          const amplitude=sign*Math.min(r.kind==='main'?.58:.76,d*.037)
          const dx=(b.z-a.z)/d,dz=(a.x-b.x)/d
          const arc=[a]
          for(let j=start+1;j<end;j++){
            const offset=amplitude*Math.sin(Math.PI*(j-start)/(end-start))**2
            const pt=at(pts[j],dx*offset,dz*offset)
            if(g.water(pt.x,pt.z)<2.2||g.houses.has(pt,9.16)
              ||places.some(site=>dist2(pt,site)<4.6**2))break
            arc.push(pt)
          }
          if(arc.length===end-start){
            arc.push(b)
            let accepted=true
            for(let j=1;j<arc.length;j++){
              const u=arc[j-1],v=arc[j]
              if((j>1&&Math.cos(bearing(arc[j-2],u)-bearing(u,v))<.96)
                ||Math.abs(g.height(u.x,u.z)-g.height(v.x,v.z))>.32*len(u,v)){
                accepted=false;break
              }
            }
            if(accepted)pts.splice(start,arc.length,...arc)
          }
        }
        start=end
      }
    }
    for(const pt of pts)streets.add(pt)
    return {...r,points:pts}
  })
  return {roads:curves,streets}
}

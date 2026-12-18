/** Coordinates are metres on Three's XZ plane, local +Z faces the street. */
export type Point = { x:number; z:number }
export type Road = { points:Point[]; width:number; kind:'main'|'lane'|'path'|'trail'; expandedFrom?:number }
export type Lot = Point & {index:number; yaw:number}
export const dist2=(a:Point,b:Point)=>(a.x-b.x)**2+(a.z-b.z)**2
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const at=(p:Point,x:number,z:number)=>({x:p.x+x,z:p.z+z})
export function smooth(t:number) {
  t=Math.min(1,Math.max(0,t))
  return t*t*(3-2*t)
}
export function hash(s:string) {
  let n=2166136261
  for(let i=0;i<s.length;i++) n=Math.imul(n^s.charCodeAt(i),16777619)
  return n>>>0
}
export function rand(seed:number,x:number,z:number) {
  let n=seed^Math.imul(x,0xdeadbeef)^Math.imul(z,0x41c6ce57)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
/** Spatial hash. No ordering assumptions about users or array pagination. */
export class Cells<T extends Point> {
  size:number
  cells=new Map<number,T[]>()
  constructor(size=12){ this.size=size }
  add(p:T) {
    const k=Math.floor(p.x/this.size)*1048576+Math.floor(p.z/this.size)
    let cell=this.cells.get(k)
    if(!cell) this.cells.set(k,cell=[])
    cell.push(p)
  }
  near(x:number,z:number,r:number,visit:(p:T,d2:number)=>boolean|void) {
    const s=this.size, maxZ=Math.floor((z+r)/s), maxX=Math.floor((x+r)/s)
    for(let i=Math.floor((x-r)/s);i<=maxX;i++)
      for(let j=Math.floor((z-r)/s);j<=maxZ;j++) {
        const bucket=this.cells.get(i*1048576+j)
        if(!bucket) continue
        for(const p of bucket) {
          const d=(p.x-x)**2+(p.z-z)**2
          if(d<=r*r && visit(p,d)) return true
        }
      }
    return false
  }
  has(p:Point,r:number){ return this.near(p.x,p.z,r,()=>true) }
}
export function terrain(seed:string,lots:Cells<Lot>){
  const key=hash(seed)
  // The slug pins the generator, including after an IndexedDB eviction.
  const alpine=seed.startsWith('v2-')
  const side=rand(key,1,1)<.5?-1:1
  const lake=alpine?{x:side*(17+rand(key,3,1)*11),z:-9-rand(key,5,3)*12}
    :{x:side*(15+rand(key,3,1)*5), z:-10-rand(key,5,3)*5}
  const rx=7+rand(key,1,4)*2, rz=5+rand(key,1,9)*2
  const relief=.82+rand(key,2,2)*.55
  const phase=rand(key,3,3)*5
  const ridgeX=Math.cos(phase),ridgeZ=Math.sin(phase)
  const folding=1.5+rand(key,37,8)*2.1,period=16+rand(key,29,25)*14
  const creekAngle=alpine?.12+rand(key,5,44)*.12:.22
  const meander=alpine?.12+rand(key,4,43)*.13:.21
  function noise(x:number,z:number,f:number) {
    x/=f; z/=f
    const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b)
    return mix(mix(rand(key,a,b),rand(key,a+1,b),u),mix(rand(key,a,b+1),rand(key,a+1,b+1),u),v)
  }
  function water(x:number,z:number){
    const u=(x-lake.x)*side,v=z-lake.z
    const bank=(Math.sqrt((u/rx)**2+(v/rz)**2)-1)*rz
    const creek=Math.max(-u, u-50,Math.abs(v+creekAngle*u+3*Math.sin(u*meander)+Math.sin(.38*u))-1.25)
    return Math.min(bank,creek)+(noise(x,z,4)-.5)*1.25
  }
  const forest=(x:number,z:number)=>noise(x+83,z-156,26)*.72+.28*noise(x,z,11)
  const origin=noise(0,0,65)
  const hill=(x:number,z:number)=> {
    const n=(noise(x,z,65)-origin)*6+(noise(x,z,24)-.5)*1.8+(noise(x,z,11)-.5)*.45
    const d=Math.sqrt(x*x+z*z)
    if(!alpine)return (.5+n*relief)*smooth((d-9)/24)
    // Broad folds form snow ridges separated by lower saddles. Keep the
    // centre level. The cost field deliberately favours the valley floor.
    const along=x*ridgeX+z*ridgeZ,across=z*ridgeX-x*ridgeZ
    const ridge=Math.sin(across/period+.56*Math.sin(along/29)+phase)
    return (.6+n*relief*.79+folding*ridge*smooth((d-13)/50))*smooth((d-9)/26)
  }
  function base(x:number,z:number) {
    const d=water(x,z)
    const v=hill(x,z)
    const bank=Math.max(0,.35-v)*(1-smooth((d-1)/15))
    // Keep the entire civic footprint level, even when the headwater lies very close.
    return v+bank*smooth((Math.sqrt(x*x+z*z)-7.2)/5.5)
  }
  // Survey costs are part of the persisted plot layout. Grade only the
  // finished surface, so clearing the cache cannot change a house address.
  function bankHeight(x:number,z:number,d:number) {
    if(d<1.6) return -.95+1.3*smooth((d+1.2)/2.8)
    const y=base(x,z)
    // Cap the height difference by distance to shore. Unlike a constant
    // blend width this also works where a tall ridge meets the creek.
    const rise=.185*(d-1.6),delta=y-.35
    if(Math.abs(delta)<.8*rise)return y
    const excess=Math.abs(delta)-.8*rise
    return .35+Math.sign(delta)*(.8*rise+.2*rise*excess/(excess+.2*rise+1e-8))
  }
  const padHeights=new WeakMap<Lot,number>()
  function height(x:number,z:number) {
    const d=water(x,z)
    let y=bankHeight(x,z,d)
    if(d<=1.6) return y
    lots.near(x,z,10.5,(p,d2)=>{
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
      const u=Math.abs(c*(x-p.x)-s*(z-p.z)),v=s*(x-p.x)+c*(z-p.z)
      const edge=Math.max((u-6.25)/2.2,(Math.abs(v)-5.3)/2.7,(Math.sqrt(d2)-8.1)/2.4)
      let deck=padHeights.get(p)
      if(deck===undefined){
        const gx=p.x+10.5*s,gz=p.z+10.5*c
        const street=bankHeight(gx,gz,water(gx,gz))
        const natural=bankHeight(p.x,p.z,water(p.x,p.z))
        deck=Math.max(street-.92,Math.min(street+.92,natural))
        padHeights.set(p,deck)
      }
      // Ease the front walk over its full length. Leave the footprint and
      // the garden tree on a single level pad, and taper before the street.
      const drive=(1-smooth((u-.82)/1.52))*smooth((v-3.4)/1.4)
      const original=smooth(edge)
      const ramp=smooth((v-4.35)/5.15)
      const fade=mix(original,ramp,drive)
      y=mix(y,deck,(1-fade)*smooth((d-1.6)/.75))
    })
    return y
  }
  function cost(x:number,z:number) {
    const d=water(x,z)
    if(d<2.1) return Infinity
    const slope=Math.hypot(base(x-2,z)-base(x+2,z),base(x,z-2)-base(x,z+2))*.25
    return slope>.46?Infinity:1+slope*slope*19+Math.max(0,forest(x,z)-.63)*7+Math.max(0,5-d)*.37
  }
  return {key,phase,noise,water,forest,height,cost,lake,base,alpine}
}

import {terrain,Cells,rand,dist2,type Point,type Lot,type Road} from './land'
import {frontage,network,walk,route,bearing,samples,type Ground,type Origin} from './roads'
export type {Point,Lot,Road} from './land'

export type Snapshot = {seed:string; lots:Lot[]; roads:Road[]}
export type Plan = Snapshot & Ground & {
  proposals:ReturnType<typeof frontage>
  frontier:Origin[]
  sectors:number[]
  rejected:number
  junctions:Cells<Point>
}
export type Prop = Point & {yaw:number;kind:'fir'|'lamp'|'bench'|'rock'|'shrub';scale:number}

function insert(p:Plan,r:Road,serial:number) {
  const pts=r.points,last=pts.length-1
  for(const pt of pts)p.streets.add(pt)
  if(r.kind==='path'||r.kind==='trail'){
    if(p.alpine&&r.kind==='path')p.sectors[sector(pts[last])]++
    if(p.alpine&&r.kind==='trail'&&serial===1){
      p.frontier.push({...pts[last],yaw:Math.PI+(rand(p.key,7,9)-.5)*.8,side:false,serial:-4})
    }
    return
  }
  const tip=pts[last], yaw=bearing(pts[last-3],tip)
  p.junctions.add(tip)
  // Rebuild state in road order. Pending side streets are materialized only on demand.
  p.frontier.push({...tip,yaw,side:false,serial:serial*4})
  const mid=Math.round(last*(.38+rand(p.key,serial,7)*.23))
  for(const sign of [-1,1]) {
    const a=bearing(pts[mid-2],pts[mid+2])+sign*Math.PI*.51
    p.frontier.push({...pts[mid],yaw:a,side:true,serial:serial*4+(sign+3)/2})
  }
  p.proposals.push(...frontage(r,p,serial))
}
function removeOccupied(p:Plan) {
  p.proposals=p.proposals.filter(c=>!p.houses.has(c.lot,16.9) && !p.streets.has(c.lot,9.3))
}
export function restorePlan(snapshot:Snapshot,renderOnly=false):Plan {
  const houses=new Cells<Lot>(17)
  const p:Plan={...snapshot,...terrain(snapshot.seed,houses),houses,streets:new Cells(5),
    junctions:new Cells(22),proposals:[],frontier:[],sectors:Array(8).fill(0),rejected:0}
  if(renderOnly){
    for(const lot of p.lots)houses.add(lot)
    for(const road of p.roads)for(const pt of road.points)p.streets.add(pt)
    return p
  }
  const angle=rand(p.key,0,-1)*.92-.46
  const exits=p.alpine?[angle*.59,1.53+angle*.37,-1.53+angle*.49]:[angle,angle+1.68,angle-1.68]
  for(const [serial,yaw] of exits.entries())
    p.frontier.push({x:0,z:5,yaw,side:false,serial:-1-serial})
  let lot=0
  for(const [i,r] of p.roads.entries()){
    if(r.kind==='path')houses.add(p.lots[lot++])
    if(r.expandedFrom!==undefined){
      sortFrontier(p)
      const source=p.frontier.findIndex(o=>o.serial===r.expandedFrom)
      if(source<0) throw Error('道路生成版本已更新')
      p.frontier.length=source
    }
    insert(p,r,i+1)
  }
  removeOccupied(p)
  return p
}
function add(p:Plan,r:Road) {
  p.roads.push(r)
  insert(p,r,p.roads.length)
}
const sector=(pt:Point)=>(Math.round(Math.atan2(pt.x,pt.z)*4/Math.PI)+8)%8
function sortFrontier(p:Plan){
  if(p.alpine){
    // Accumulate street frontage in eight directions, including adjoining
    // sectors, so landlocked valleys can continue growing through saddles.
    // Compute once per candidate. Replaying a snapshot uses only roads so far.
    const ranks=new Map<number,number>()
    for(const o of p.frontier){
      const tip=walk(o,o.yaw,19),i=sector(tip)
      const demand=p.sectors[i]+.36*(p.sectors[(i+7)%8]+p.sectors[(i+1)%8])
      ranks.set(o.serial,Math.hypot(o.x,o.z)+.24*Math.hypot(tip.x,tip.z)
        +Math.sqrt(demand)*7.5+rand(p.key,o.serial,50)*13+(o.side?6:0)-(o.serial<0?26:0))
    }
    p.frontier.sort((a,b)=>ranks.get(b.serial)!-ranks.get(a.serial)!)
    return
  }
  const rank=(o:Origin)=>Math.hypot(o.x,o.z)+rand(p.key,o.serial,50)*25+(o.side?12:0)
  p.frontier.sort((a,b)=>rank(b)-rank(a))
}
function extendStreet(p:Plan){
  sortFrontier(p)
  while(p.frontier.length){
    const o=p.frontier.pop()!
    if(p.houses.has(o,9.3)) continue
    for(let pass=0;pass<2;pass++){
      for(const end of network(p,o,pass)){
        const start={x:o.x,z:o.z}
        const points=route(p,start,end)
        if(!points){p.rejected++;continue}
        const main=!o.side && (Math.hypot(o.x,o.z)<42 || rand(p.key,o.serial,9)<.19)
        const road:Road={points,width:main?3.8:2.85,kind:main?'main':'lane',expandedFrom:o.serial}
        if(!frontage(road,p,p.roads.length+1).length){p.rejected++;continue}
        add(p,road)
        // Where two developed streets approach one another, add a short return lane.
        if(rand(p.key,p.roads.length,96)<.53){
          const targets:Point[]=[]
          p.junctions.near(end.x,end.z,32,(q,d)=>{
            if(d>15**2 && dist2(q,start)>19**2 && Math.cos(bearing(start,end)-bearing(end,q))>-.36)targets.push(q)
          })
          for(const q of targets.sort((a,b)=>dist2(end,a)-dist2(end,b))){
            const link=route(p,end,q,true)
            if(!link)continue
            // A return road must leave at least one usable frontage. Otherwise
            // the next expansion would consume the same frontier origin twice.
            if(!p.proposals.some(({lot})=>link.every(pt=>dist2(pt,lot)>9.3**2)))continue
            add(p,{points:link,width:2.85,kind:'lane'})
            removeOccupied(p)
            break
          }
        }
        if(p.proposals.length)return true
      }
    }
  }
  return false
}
function riverside(p:Plan) {
  const start={x:0,z:5}
  if(p.alpine){
    // Reach the rear district along the dry side of the hall. A smooth
    // promenade keeps the pathfinding graph connected to the square.
    const side=p.lake.x>0?-1:1,points=[start]
    for(let i=1;i<=20;i++){
      const a=i*Math.PI/40
      points.push({x:side*7.7*Math.sin(a),z:5-9.8*(1-Math.cos(a))})
    }
    add(p,{kind:'trail',width:2.1,points})
    return
  }
  const end={x:p.lake.x*.56,z:p.lake.z*.21}
  const pts=route(p,start,end)
  if(pts) add(p,{kind:'trail',width:1.55,points:pts})
}
export function extendPlan(p:Plan,count:number) {
  if(!Number.isSafeInteger(count)||count<0||count>100000) throw Error('地块数量超出范围')
  while(p.lots.length<count){
    if(!p.proposals.length && !extendStreet(p))throw Error('无法在安全坡度范围内扩建街区：'+p.lots.length)
    p.proposals.sort((a,b)=>a.score-b.score)
    const {lot,gate}=p.proposals.pop()!
    lot.index=p.lots.length
    p.lots.push(lot);p.houses.add(lot)
    const door=walk(lot,lot.yaw,2.4)
    add(p,{kind:'path',width:1.4,points:[gate,...samples(gate,door,1)]})
    removeOccupied(p)
  }
  return p
}
export function createPlan(seed:string,count:number):Plan {
  const p=restorePlan({seed,roads:[],lots:[]})
  riverside(p)
  return extendPlan(p,count)
}

/** A continuous, chunk-independent Poisson thinning with a stable random priority per candidate. */
export function scatter(p:Plan,cx:number,cz:number,radius:number):Prop[]{
  const items:Prop[]=[],fixed=new Cells<Prop>(5),s=3.35
  const inRange=(pt:Point)=>(pt.x-cx)**2+(pt.z-cz)**2<radius*radius
  const free=(pt:Point,d:number)=>pt.x**2+pt.z**2>8.5**2&&!p.houses.has(pt,8.35)&&p.water(pt.x,pt.z)>.85&&!fixed.has(pt,d)
  for(const [i,r] of p.roads.entries()){
    if(r.kind==='path')continue
    const points=r.points
    // Keep street furniture anchored when a camera move brings a different section into view.
    if(Math.hypot(points[0].x-cx,points[0].z-cz)>radius+55) continue
    let gap=3+rand(p.key,i,44)*5
    for(let j=2;j<points.length-2;j++){
      const pt=points[j],a=bearing(points[j-2],points[j+2])
      gap-=Math.sqrt(dist2(pt,points[j-1]))*(1+4*Math.abs(Math.sin(a-bearing(points[j-1],pt))))
      if(gap>0)continue
      const t=rand(p.key,i,j),yaw=a+(t<.5?-1:1)*Math.PI/2
      const pos=walk(pt,yaw,r.width*.5+.92)
      if(!free(pos,5.9)||p.streets.has(pos,r.width*.5+.68))continue
      const kind=t>.83?'bench':'lamp'
      // Keep all four bench legs grounded, including across cambers.
      if(kind==='bench'){
        const h=p.height(pos.x,pos.z)
        const unstable=[-1,1].some(sign=>{
          const foot=walk(pos,a,sign*.87)
          return Math.abs(p.height(foot.x,foot.z)-h)>.058 || p.streets.has(foot,r.width*.5+.44)
        })
        if(unstable)continue
      }
      const prop:Prop={...pos,yaw:yaw+Math.PI,kind,scale:1}
      if(inRange(pos)) items.push(prop)
      fixed.add(prop)
      gap=(r.kind==='main'?10:13)+rand(p.key,i,j+400)*5
    }
  }
  const candidate=(i:number,j:number)=>({
    x:s*(i+rand(p.key,i,j)), z:s*(j+rand(p.key^91,i,j)),rank:rand(p.key^208,i,j)})
  for(let i=Math.floor((cx-radius)/s);i<=(cx+radius)/s;i++)for(let j=Math.floor((cz-radius)/s);j<=(cz+radius)/s;j++){
    const pt=candidate(i,j)
    if(!inRange(pt)||!free(pt,2.65)||p.streets.has(pt,3.8))continue
    const f=p.forest(pt.x,pt.z)
    if(pt.rank>.1+f*1.05)continue
    let crowded=false
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
      const q=candidate(u,v)
      if(q.rank<pt.rank&&dist2(pt,q)<3.15**2)crowded=true
    }
    if(crowded)continue
    const r=rand(p.key^81,i,j)
    const kind=r<.16?'rock':r<.61-.37*f?'shrub':'fir'
    items.push({x:pt.x,z:pt.z,yaw:pt.rank*6.28,scale:.58+.55*rand(p.key^5,i,j),kind})
  }
  return items
}

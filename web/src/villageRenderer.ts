import type { CollectiveTreeItem } from './collectiveLayout'
import { drawRealTreeUnit } from './collectiveRenderer'

type Point = { x:number; y:number }
export type Member = CollectiveTreeItem & { memberId?: string|null; role:string; canVisit:boolean; mine?:boolean }
type ObjectAt = Point & (
  {kind:'lamp'} | {kind:'building'; sprite:number; size:number} | {kind:'tree'; tree:Member}
  | {kind:'pine'; size:number}
)
type Block = Point & {id:number; objects:ObjectAt[]; bend:number; drift:number; roads:(Point & {bend:number})[]}
const W=600,H=443,TAU=Math.PI*2
const plots=[[0,87],[-121,64],[121,64],[-195,133],[195,133],[-65,171],[65,171],[0,-9]]

function randomFor(seed:string,id:number) {
  let n=id^0x811c9dc5
  for(const char of seed)n=Math.imul(n^char.charCodeAt(0),0x01000193)
  return ()=>{
    n=(n+0x9e3779b9)|0
    let x=Math.imul(n^(n>>>16),0x21f0aaad)
    x=Math.imul(x^(x>>>15),0x735a2d97)
    return ((x^(x>>>15))>>>0)/4294967296
  }
}

// A permanent slot resolves in constant time, including members found on distant pages.
// Split each terrace among six approaches so that consecutive arrivals spread out.
export function districtCentre(id:number,seed=''):Point {
  if(!id)return {x:0,y:0}
  const r=Math.ceil((Math.sqrt(12*id+9)-3)/6)
  const offset=id-1-3*r*(r-1)
  const rotation=Math.floor(randomFor(seed,r)()*6)
  const side=(rotation+5*offset)%6, along=Math.floor(offset/6)
  const corners=[[1,0],[.5,1],[-.5,1],[-1,0],[-.5,-1],[.5,-1],[1,0]]
  const a=corners[side],b=corners[side+1]
  const u=a[0]*(r-along)+b[0]*along,v=a[1]*(r-along)+b[1]*along
  const rand=randomFor(seed,id+9137)
  return {x:u*W+(rand()-.5)*66+28*Math.sin(v),y:v*H+(rand()-.5)*45}
}

export function buildVillage(trees:Member[],seed='') {
  const blocks=new Map<number,Block>()
  const bySlot=new Map<number,Point & {tree:Member}>()
  let minX=0,maxX=0,minY=0,maxY=0
  function district(id:number) {
    const existing=blocks.get(id)
    if(existing)return existing
    const {x,y}=districtCentre(id,seed)
    const rand=randomFor(seed,id+319)
    const bend=(rand()-.5)*35,drift=rand()*TAU
    const style=[0,2,3],variant=Math.floor(rand()*3)
    const block:Block={id,x,y,bend,drift,roads:[],objects:[
      {kind:'building',x,y:y-58,sprite:id===0?1:style[(variant+2)%3],size:id===0?158:116},
      {kind:'lamp',x:x-91,y:y+4+bend*.5},{kind:'lamp',x:x+91,y:y+4-bend*.5},
    ]}
    for(const dir of [-1,1]){
      const dx=dir*(163+rand()*19)
      block.objects.push({kind:'building',x:x+dx,y:y-27+dir*bend,sprite:style[(variant+(dir>0?1:0))%3],size:124+rand()*14},
        {kind:'lamp',x:x+dir*(126+rand()*9),y:y+144+rand()*16})
      for(let j=0;j<7;j++){
        const back=j<4
        block.objects.push({kind:'pine',x:x+dir*(back?69+j*57+rand()*22:227+rand()*40),
          y:y+(back?-86-rand()*28:30+(j-4)*86+rand()*20),size:back?46+rand()*39:34+rand()*32})
      }
    }
    minX=Math.min(minX,x)
    minY=Math.min(minY,y)
    maxX=Math.max(maxX,x)
    maxY=Math.max(maxY,y)
    blocks.set(id,block)
    return block
  }
  district(0)
  for(const tree of trees){
    const block=district(Math.floor(tree.slot/plots.length))
    const [dx,dy]=plots[tree.slot%plots.length]
    const rand=randomFor(seed,tree.slot+5971)
    const spot={tree,x:block.x+dx+(rand()-.5)*21,y:block.y+dy+(rand()-.5)*13}
    bySlot.set(tree.slot,spot)
    block.objects.push({kind:'tree',...spot})
  }
  // Connect loaded neighbours only. Never allocate missing blocks between member pages.
  const cells=new Map<string,Block[]>()
  for(const b of [...blocks.values()].sort((a,b)=>a.id-b.id)){
    const col=Math.floor(b.x/W),row=Math.floor(b.y/H),near:Block[]=[]
    for(let i=col-2;i<=col+2;i++)for(let j=row-2;j<=row+2;j++){
      for(const other of cells.get(i+','+j)??[]){
        if(Math.hypot((b.x-other.x)/W,(b.y-other.y)/H)<1.36)near.push(other)
      }
    }
    const dist=(a:Block)=>Math.hypot(a.x-b.x,a.y-b.y)
    b.roads=near.sort((a,c)=>dist(a)-dist(c)).slice(0,b.drift<2?2:1).map(({x,y,bend})=>({x,y,bend}))
    const key=col+','+row
    cells.set(key,[...cells.get(key)??[],b])
  }
  return {blocks,bySlot,minX:minX-260,maxX:maxX+260,minY:minY-138,maxY:maxY+202}
}

type Town = ReturnType<typeof buildVillage>
type Context = CanvasRenderingContext2D
type DrawObject = {
  building:(ctx:Context,sprite:number,x:number,y:number,size:number)=>void
  lamp:(ctx:Context,x:number,y:number)=>void
  halo:(ctx:Context,x:number,y:number,rx:number,ry:number,color:string)=>void
  redraw:()=>void
}
function terrain(ctx:Context,b:Block,night:string) {
  ctx.save()
  ctx.translate(b.x,b.y)
  const ice=ctx.createRadialGradient(0,20,20,0,20,360)
  ice.addColorStop(0,'#e1e9fa8c')
  ice.addColorStop(.71,'#a2bbda75')
  ice.addColorStop(1,night+'00')
  ctx.fillStyle=ice
  ctx.fillRect(-360,-340,720,720)
  // Layer snowdrifts behind each row of houses, leaving sky between the peaks.
  for(let i=0;i<3;i++){
    const y=-78+18*i
    ctx.beginPath()
    ctx.moveTo(-332,y)
    ctx.bezierCurveTo(-207,y-116+b.bend,-117,y+16,27,y-49)
    ctx.bezierCurveTo(160,y-99-b.bend,260,y-43,338,y)
    ctx.quadraticCurveTo(0,y+77,-332,y)
    ctx.fillStyle=['#7b9abb66','#d3e2f499','#acc6e2ba'][i]
    ctx.fill()
  }
  ctx.beginPath()
  for(let i=0;i<51;i++){
    const x=(i*181+b.drift*64)%W-W/2,y=(i*113)%H-H/2
    ctx.moveTo(x,y)
    ctx.lineTo(x+2+i%6,y-.5)
  }
  ctx.lineWidth=1.3
  ctx.strokeStyle='#e7f4ff72'
  ctx.stroke()
  ctx.restore()
}

function streets(ctx:Context,blocks:Block[]) {
  // Stroke every road in a single path per layer so the snow shoulders end at junctions.
  ctx.save()
  ctx.lineCap=ctx.lineJoin='round'
  ctx.beginPath()
  for(const b of blocks){
    const {x,y,bend}=b
    ctx.moveTo(x-212,y+44+bend)
    ctx.bezierCurveTo(x-121,y+8+bend,x-84,y+49,x,y+22)
    ctx.bezierCurveTo(x+105,y-13,x+130,y+30-bend,x+210,y+36-bend)
    for(const obj of b.objects){
      if(obj.kind!=='building')continue
      const dir=Math.sign(obj.x-x)
      ctx.moveTo(obj.x,obj.y)
      ctx.quadraticCurveTo(obj.x+dir*11,y-4+dir*bend,x+dir*135,y+(dir?25-dir*bend*.6:22))
    }
    ctx.moveTo(x-161,y+30+bend*.7)
    ctx.bezierCurveTo(x-190,y+165-bend,x+140,y+144+bend,x+161,y+26-bend*.8)
    for(const next of b.roads){
      const dir=Math.sign(next.x-x)
      const dx=next.x-x,dy=next.y-y
      if(Math.abs(dy)<90){
        ctx.moveTo(x+dir*170,y+33-dir*bend)
        ctx.bezierCurveTo(x+dir*285,y+21+bend,next.x-dir*290,next.y+82,next.x-dir*176,next.y+33+dir*next.bend)
      }else{
        // A diagonal lane leaves the lower block beside the chapel and enters the upper lane.
        const lower=dy<0?b:next,upper=dy<0?next:b
        const side=Math.sign(dx)*Math.sign(-dy)
        ctx.moveTo(lower.x+side*185,lower.y+36-side*lower.bend)
        ctx.bezierCurveTo(lower.x+side*331,lower.y-16,lower.x+side*181,upper.y+199,upper.x-side*96,upper.y+98)
      }
    }
  }
  for(const [color,width] of [['#5776a491',25],['#e3efffc4',22],['#8296b2',17],['#98a9be',14]] as const) {
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.stroke()
  }
  ctx.strokeStyle='#d2e1f37f'
  ctx.lineWidth=10
  ctx.lineCap='butt'
  ctx.setLineDash([6,3,4,2])
  ctx.stroke()
  ctx.restore()
}

function fir(ctx:Context,x:number,y:number,size:number,t:number) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.fillStyle='#49658b59'
  ctx.beginPath()
  ctx.ellipse(.03,.01,.32,.073,0,0,TAU)
  ctx.fill()
  ctx.rotate(Math.sin(t+x)*.012)
  ctx.fillStyle='#4a4b57'
  ctx.fillRect(-.037,-.3,.074,.31)
  for(let i=0;i<3;i++){
    const w=.305-.059*i,base=-.085-i*.255
    for(const snow of [false,true]){
      const foot=base-(snow ? .060 : 0)
      ctx.fillStyle=snow?'#e1edf9':i===2?'#376075':'#284e65'
      ctx.beginPath()
      ctx.moveTo(0,base-.412)
      ctx.quadraticCurveTo(w*.37,base-.153,w,foot)
      ctx.quadraticCurveTo(w*.59,foot+.025,w*.29,foot-.045)
      ctx.quadraticCurveTo(0,foot+.055,-w*.49,foot-.016)
      ctx.quadraticCurveTo(-w*.86,foot+.027,-w,foot)
      ctx.quadraticCurveTo(-w*.39,base-.18,0,base-.412)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function drawVillage(ctx:Context,town:Town,view:{
  x:number;y:number;z:number;w:number;h:number;time:number;wave:number;active?:number;still:boolean;night:string
},draw:DrawObject) {
  const {x,y,z,w,h,active,time,still,wave}=view
  const halfW=w/(2*z),halfH=h/(2*z)
  const blocks=[...town.blocks.values()].filter(b=>Math.abs(x+b.x)<halfW+W+60 && Math.abs(y+b.y)<halfH+H+60)
  for(const block of blocks)terrain(ctx,block,view.night)
  streets(ctx,blocks)
  const t0=still?0:time*.001
  const objects=blocks.flatMap(b=>b.objects).filter(o=>Math.abs(x+o.x)<halfW+95 && y+o.y>-halfH-30 && y+o.y<halfH+170)
  objects.sort((a,b)=>a.y-b.y)
  for(const obj of objects){
    const {x:px,y:py}=obj
    if(obj.kind==='pine'){
      if(z>.52||obj.size>54)fir(ctx,px,py,obj.size,t0*1.35)
      continue
    }
    if(obj.kind==='building') {
      draw.building(ctx,obj.sprite,px,py,obj.size)
      if(!still && obj.sprite!==1){
        for(let i=0;i<4;i++){
          const p=(time/4700+i*.25+Math.abs(px)/251)%1
          ctx.fillStyle='rgba(240,246,255,'+(.3*(1-p))+')'
          ctx.beginPath()
          const side=obj.sprite===3?1:-1
          ctx.arc(px+side*obj.size*.29+p*18+Math.sin(p*8)*3,py-obj.size*.81-p*45,3+6*p,0,Math.PI*2)
          ctx.fill()
        }
      }
      continue
    }
    if(obj.kind==='lamp'){
      draw.lamp(ctx,px,py)
      if(!still)draw.halo(ctx,px,py-49,19+3*Math.sin(t0*2+px),21,'#ffe9b068')
      continue
    }
    const t=obj.tree
    const selected=t.slot===active
    const size=t.slot===0?108:82
    const cy=py-size*.49
    const light=wave*(still ? 1 : .68+.32*Math.cos(time*.005-t.slot*.45))
    draw.halo(ctx,px,py,size*.54,10,'#203853c8')
    if(selected||light>.02)draw.halo(ctx,px,cy,size*.73,size*.73,selected?'#ffe39acf':'#ffd1708c')
    if(selected){
      const pulse=still ? .5 : (t0*.66)%1
      ctx.save()
      ctx.globalAlpha=1-pulse
      ctx.strokeStyle='#fff1bc'
      ctx.lineWidth=1.7
      ctx.beginPath()
      ctx.ellipse(px,py,size*(.31+.25*pulse),5+pulse*8,0,0,TAU)
      ctx.stroke()
      ctx.restore()
    }
    drawRealTreeUnit(ctx,px,cy,t,size,light,draw.redraw)
    if(!still&&(light>.02||selected)){
      for(let i=0;i<6;i++){
        const p=(t0*.47+i/6)%1
        const dx=Math.cos(i*2.4+t0*.55)*size*.37
        const dy=py-p*size
        const r=Math.sin(p*Math.PI)*2.1
        ctx.fillStyle='#fff3c9'
        ctx.beginPath()
        ctx.moveTo(px+dx,dy-2*r)
        ctx.lineTo(px+dx+r,dy)
        ctx.lineTo(px+dx,dy+2*r)
        ctx.lineTo(px+dx-r,dy)
        ctx.fill()
      }
    }
    if(selected || (z>.92 && t.mine)){
      const label=Array.from(t.nickname || '匿名朋友').slice(0,8).join('')
      ctx.font='600 12px system-ui,sans-serif'
      ctx.textAlign='center'
      const width=Math.min(96,ctx.measureText(label).width+18)
      ctx.fillStyle=selected?'#ffe3a7':'#0e213dc9'
      ctx.beginPath()
      ctx.roundRect(px-width/2,py-7,width,21,10)
      ctx.fill()
      ctx.fillStyle=selected?'#2e2118':'#fff7e6'
      ctx.fillText(label,px,py+7,width-12)
    }
  }
}

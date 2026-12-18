import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  MeshPhysicalMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Color,
  EquirectangularReflectionMapping
} from 'three'
import {rand,dist2,Cells,type Point} from './land'
import type {Plan,Road} from './plan'

type Brush=CanvasRenderingContext2D
const widths={main:'#b99e8d',lane:'#bcaaa3',trail:'#c8b7b0',path:'#c3a69b'}
function makeCanvas(n:number){
  const c=document.createElement('canvas')
  c.width=n;c.height=n
  return c.getContext('2d',{alpha:false})!
}
function tex(c:Brush,color=true){
  const map=new CanvasTexture(c.canvas)
  if(color)map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}
const brushes=new WeakMap<Plan,Map<string,HTMLCanvasElement>>()
function pebble(p:Plan,kind:Road['kind']){
  let tiles=brushes.get(p)
  if(!tiles)brushes.set(p,tiles=new Map())
  const cached=tiles.get(kind)
  if(cached)return cached
  const seed=p.key
  const c=makeCanvas(256), rows=kind==='trail'?20:kind==='main'?12:15
  c.fillStyle=widths[kind]
  c.fillRect(0,0,256,256)
  const stone=kind==='main'||kind==='path'
  for(let i=0;i<rows;i++){
    const size=256/rows,cols=stone?9:rows
    for(let j=0;j<=cols;j++){
      const n=i*100+j%cols,t=rand(seed,n,18),s=rand(seed,n,34)
      const x=(j-(i%2?.5:0))*256/cols, y=i*size
      c.fillStyle=t>.74?'#f4f3f342':t>.35?'#fff5ee23':'#674f5b1d'
      c.beginPath()
      if(stone)c.roundRect(x+1,y+1,256/cols-1.6,size-1.7,2+s*4)
      else c.ellipse(x+s*7,y+t*10,3+t*4,2+s*2,t*3,0,6.284)
      c.fill()
      if(stone){
        c.lineWidth=.85;c.strokeStyle='#7260713a'
        c.stroke()
        c.fillStyle='#fffbef40';c.fillRect(x+4,y+1,256/cols-8,1.3)
      }
    }
  }
  for(let i=0;i<2300;i++){
    c.fillStyle=i%2?'#ffffff49':'#60455a2f'
    c.fillRect(rand(seed,i,15)*256,rand(seed,i,16)*256,i%3+1,1.4)
  }
  tiles.set(kind,c.canvas)
  return c.canvas
}
function polyline(c:Brush,path:Point[]){
  c.beginPath();c.moveTo(path[0].x,path[0].z)
  for(const p of path)c.lineTo(p.x,p.z)
}
function snow(c:Brush,seed:number){
  const pattern=makeCanvas(256)
  pattern.fillStyle='#e6edfa';pattern.fillRect(0,0,256,256)
  for(let i=0;i<1000;i++){
    pattern.fillStyle=i%3?'#ffffff99':'#96a9cd29'
    pattern.fillRect(rand(seed,i,44)*256,rand(seed,i,45)*256,1+i%3,.9+i%2)
  }
  const paint=c.createPattern(pattern.canvas,'repeat')!
  paint.setTransform(new DOMMatrix().scale(.043))
  return paint
}
// All streets are composited onto a single receiving mesh. One draw call, shared depth,
// no coplanar faces or overlapping shoulder strips, even at three- and four-way junctions.
function surface(p:Plan,roads:Road[],x:number,z:number,span:number,low:boolean) {
  const size=low?(span<=84?768:1024):(span<=84?1536:2048)
  const c=makeCanvas(size),scale=size/span
  c.scale(scale,scale);c.translate(-x,-z)
  c.lineCap=c.lineJoin='round'
  const frost=snow(c,p.key)
  c.fillStyle=frost;c.fillRect(x,z,span,span)
  const types=['trail','path','lane','main'] as const
  const paint=new Map(types.map(type=>{
    const ptr=c.createPattern(pebble(p,type),'repeat')!
    ptr.setTransform(new DOMMatrix().rotate(17).scale(.018))
    return [type,ptr] as const
  }))
  const square=dist2({x:x+span*.5,z:z+span*.5},{x:0,z:0})<(span+10)**2
  for(const [expand,color] of [[1.14,'#f9fcff'],[.56,'#acb8ca'],[.32,'#dfd2c9'],[0,null]] as const) {
    for(const type of types){
      const fill=color??paint.get(type)!
      if(type==='main'&&square){
        c.beginPath();c.ellipse(0,0,8.35+expand*.5,8+expand*.5,.12,0,6.284)
        c.fillStyle=fill;c.fill()
      }
      c.strokeStyle=fill
      for(const road of roads)if(road.kind===type){
        polyline(c,road.points)
        c.lineWidth=road.width+expand;c.stroke()
      }
    }
  }
  // Keep the square and junction centres clear of shoulder snow from intersecting roads.
  const junctions=new Cells<Point>(4)
  for(const road of roads){
    junctions.add(road.points[0])
    junctions.add(road.points[road.points.length-1])
  }
  for(const road of roads){
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i]
      if(a.x*a.x+a.z*a.z<9.5**2 || junctions.has(a,2.65))continue
      const theta=Math.atan2(b.z-a.z,b.x-a.x)
      for(const side of [-1,1]){
        const v=rand(p.key,Math.round(a.x*12),Math.round(a.z*31)+side)
        const d=side*(road.width*.5+.35)
        c.beginPath()
        c.ellipse(a.x-Math.sin(theta)*d,a.z+Math.cos(theta)*d,.3+v*.45,.08+v*.28,theta,0,6.284)
        c.fillStyle=frost;c.fill()
      }
    }
  }
  p.houses.near(x+span*.5,z+span*.5,span*.74+10,l=>{
    const g=c.createRadialGradient(l.x,l.z,.3,l.x,l.z,5.6)
    g.addColorStop(0,'#2c395f9e');g.addColorStop(.58,'#41497943');g.addColorStop(1,'#69749800')
    c.fillStyle=g;c.fillRect(l.x-6,l.z-6,12,12)
  })
  if(import.meta.env.DEV && new URLSearchParams(location.search).has('terrainDebug')){
    console.debug('冬日地形', {seed:p.seed,lots:p.lots.length,roads:p.roads.length,rejected:p.rejected})
    for(let i=0;i<64;i++)for(let j=0;j<64;j++){
      const step=span/64,u=x+i*step,v=z+j*step,price=p.cost(u,v)
      c.fillStyle=Number.isFinite(price)?'rgba(220,70,25,'+Math.min(.6,(price-1)*.32)+')':'rgba(35,21,62,.6)'
      c.fillRect(u,v,step,step)
    }
    c.strokeStyle='#1687ae';c.fillStyle='#aa1752';c.lineWidth=.19
    for(const road of roads){
      polyline(c,road.points);c.stroke()
      c.beginPath();c.arc(road.points[0].x,road.points[0].z,.46,0,Math.PI*2);c.fill()
    }
    c.strokeStyle='#1f816d'
    p.houses.near(x+span*.5,z+span*.5,span*.74+10,l=>{
      c.save();c.translate(l.x,l.z);c.rotate(-l.yaw)
      c.strokeRect(-6.5,-5.5,13,11)
      c.beginPath();c.arc(0,0,8.45,0,Math.PI*2);c.stroke()
      c.restore()
    })
  }
  return tex(c)
}
function crystal(){
  const c=makeCanvas(256)
  c.fillStyle='#accce0';c.fillRect(0,0,256,256)
  for(let i=0;i<80;i++){
    const x=rand(69,i,0)*256,y=rand(11,i,0)*256
    c.fillStyle=i%3?'#ffffff3c':'#54697923'
    c.beginPath();c.ellipse(x,y,3+i%20,1+i%7,i*.05,0,6.284);c.fill()
    if(i%9===0){
      c.strokeStyle='#ffffff7e';c.lineWidth=.8
      c.beginPath();c.moveTo(x,y);c.lineTo(x-3,y+13);c.lineTo(x-18,y+28);c.stroke()
    }
  }
  const map=tex(c)
  map.wrapS=map.wrapT=RepeatWrapping;map.repeat.set(6,3)
  return map
}
function winterSky(){
  const c=makeCanvas(256)
  const sky=c.createLinearGradient(0,0,0,256)
  for(const [i,s] of ['#7898cf','#d5edff','#ffd9ab','#f4f7ff','#334f75'].entries())sky.addColorStop(i/4,s)
  c.fillStyle=sky;c.fillRect(0,0,256,256)
  for(let i=0;i<156;i++){
    c.fillStyle='#394e6d91';const x=i*1.67
    c.beginPath();c.moveTo(x,135);c.lineTo(x+2,112+rand(i,0,1)*18);c.lineTo(x+4,135);c.fill()
  }
  const texture=tex(c);texture.mapping=EquirectangularReflectionMapping
  return texture
}

export function ground(p:Plan,cx:number,cz:number,radius:number,low:boolean):Group {
  const root=new Group()
  root.name='winter-ground'
  const r=Math.max(16,Math.ceil(radius)+2)
  const span=2*r, x0=cx-r,z0=cz-r
  const n=Math.min(low?104:192,Math.ceil(span/(low?1.05:.63)))
  const positions:number[]=[],uv:number[]=[],indices:number[]=[],colors:number[]=[]
  const color=new Color(),shallows=new Color(0x71b4ca)
  let wet=false
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=x0+i*span/n,z=z0+j*span/n
    const h=p.height(x,z),d=p.water(x,z)
    if(d<1)wet=true
    const drift=p.noise(x,z,8)*.075+p.noise(x+14,z,3)*.035
    const shade=Math.min(1,Math.max(0,.3+drift*4+h*.04))
    color.setRGB(.82+.18*shade,.87+shade*.13,1)
    if(d<.67)color.lerp(shallows,Math.min(1,.67-d))
    colors.push(color.r,color.g,color.b)
    positions.push(x,h,z);uv.push(i/n,1-j/n)
    if(i<n&&j<n){
      const a=j*(n+1)+i,b=a+n+1
      indices.push(a,b,a+1,b,b+1,a+1)
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  const roads=p.roads.filter(road=>Math.abs(road.points[0].x-cx)<r+49&&Math.abs(road.points[0].z-cz)<r+49)
  const material=new MeshStandardMaterial({map:surface(p,roads,x0,z0,span,low),vertexColors:true,roughness:.92})
  const mesh=new Mesh(g,material)
  mesh.name='snow-and-streets';mesh.receiveShadow=true;root.add(mesh)
  if(wet){
    // Crop the ice to the watershed. Intersect the actual shoreline so no water appears in valleys.
    const a= Math.max(-r+cx,p.lake.x-(p.lake.x<0?52:11))
    const b= Math.min(r+cx,p.lake.x+(p.lake.x<0?11:52))
    const c= Math.max(-r+cz,p.lake.z-20)
    const d= Math.min(r+cz,p.lake.z+10)
    if(b>a&&d>c){
      const facets=crystal()
      const ice=low?new MeshStandardMaterial({color:0xb8e0f2,roughness:.36,metalness:.1,map:facets,vertexColors:true}):new MeshPhysicalMaterial({
        color:0xb8e0f2,roughness:.29,metalness:.12,clearcoat:low?0:.42,
        envMap:low?null:winterSky(),envMapIntensity:.43,map:facets,bumpMap:facets,bumpScale:.19,
        vertexColors:true
      })
      // Discard triangles outside the catchment (the wide rectangular plane may span lower ground).
      const sheet=new PlaneGeometry(b-a,d-c,Math.ceil(b-a),Math.ceil(d-c))
      const idx=sheet.index!,pos=sheet.getAttribute('position'),tris:number[]=[]
      const tints:number[]=[]
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i)+(a+b)*.5,z=-pos.getY(i)+(c+d)*.5
        const shore=Math.max(0,Math.min(1,1+p.water(x,z)/3.7))
        const highlight=Math.pow(shore,3)
        tints.push(.48+.65*shore+highlight,.7+.4*shore+highlight*.45,.82+.25*shore+highlight*.27)
      }
      sheet.setAttribute('color',new Float32BufferAttribute(tints,3))
      for(let i=0;i<idx.count;i+=3){
        const id=idx.getX(i)
        if(p.water(pos.getX(id)+(a+b)*.5,-pos.getY(id)+(c+d)*.5)<2)
          tris.push(id,idx.getX(i+1),idx.getX(i+2))
      }
      sheet.setIndex(tris)
      const water=new Mesh(sheet,ice)
      water.name='frozen-brook';water.rotation.x=-Math.PI*.5;water.position.set((a+b)*.5,-.35,(c+d)*.5)
      water.receiveShadow=true;root.add(water)
    }
  }
  return root
}

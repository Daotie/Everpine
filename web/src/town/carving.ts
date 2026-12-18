import { BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three'

// All measurements are in metres. Bake object-space paint into one indexed mesh
// per movable part. Small props can be instanced without a material per colour.
export const wood=0x875338, trim=0x573549, brass=0xefaf48, ivory=0xffeed7, snow=0xfffaff,
  iron=0x273b4d, spruce=0x18534c, red=0xb73d41, glow=0xffcd6d, stone=0x716678
export const TAU=Math.PI*2
export type Point=[number,number,number]
type Pair=[number,number]
const paints=new Map<number,Color>()
const up=new Vector3(0,1,0)
const local=new Vector3()
export function tint(hex:number,k:number){
  return new Color(hex).multiplyScalar(k).getHex()
}
export class Carving {
  private p:number[]=[]
  private c:number[]=[]
  private i:number[]=[]
  private mat=new Matrix4()
  private point(x:number,y:number,z:number,hex:number,shade=1){
    local.set(x,y,z).applyMatrix4(this.mat)
    const n=this.p.length/3
    this.p.push(local.x,local.y,local.z)
    let paint=paints.get(hex)
    if(!paint){paint=new Color(hex); paints.set(hex,paint)}
    this.c.push(paint.r*shade,paint.g*shade,paint.b*shade)
    return n
  }
  at(x:number,y:number,z:number,yaw:number,draw:()=>void,roll=0,pitch=0){
    const was=this.mat
    this.mat=was.clone().multiply(new Matrix4().makeRotationY(yaw).setPosition(x,y,z))
    if(roll)this.mat.multiply(new Matrix4().makeRotationZ(roll))
    if(pitch)this.mat.multiply(new Matrix4().makeRotationX(pitch))
    draw()
    this.mat=was
  }
  // Polygon follows the perimeter counterclockwise when viewed from +Z.
  prism(profile:Pair[],z:number,d:number,paint:number){
    const n=profile.length
    const a=this.p.length/3
    for(const dir of [1,-1]){
      const b=this.p.length/3
      for(const [x,y] of profile)this.point(x,y,z+dir*d/2,paint)
      for(let j=1;j<n-1;j++){
        this.i.push(b,b+j+(dir<0?1:0),b+j+(dir<0?0:1))
      }
    }
    for(let j=0;j<n;j++){
      const b=this.p.length/3
      const k=(j+1)%n
      const [x,y]=profile[j], [u,v]=profile[k]
      const shade=y===v&&x<u?.68:.92
      this.point(x,y,z+d/2,paint,shade);this.point(x,y,z-d/2,paint,shade)
      this.point(u,v,z-d/2,paint,shade);this.point(u,v,z+d/2,paint,shade)
      this.i.push(b,b+1,b+2,b,b+2,b+3)
    }
    return a
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,paint:number,b=0){
    const l=x-w/2,r=x+w/2,t=y+h/2,u=y-h/2
    b=Math.min(w*.49,h*.49,b)
    this.prism(b?[[l+b,u],[r-b,u],[r,u+b],[r,t-b],[r-b,t],[l+b,t],[l,t-b],[l,u+b]]:
      [[l,u],[r,u],[r,t],[l,t]],z,d,paint)
  }
  arch(x:number,bottom:number,z:number,w:number,h:number,d:number,paint:number){
    const profile:Pair[]=[[x-w/2,bottom],[x+w/2,bottom]]
    const cap=Math.min(w/2,h*.46)
    for(let j=0;j<=10;j++){
      const a=j*Math.PI/10
      profile.push([x+w/2*Math.cos(a),bottom+h-cap+cap*Math.sin(a)])
    }
    this.prism(profile,z,d,paint)
  }
  // Parametric surfaces of revolution with a callback for irregular snow,
  // knit cushions, needles and other non-circular profiles. Layers run upward.
  turn(x:number,y:number,z:number,profile:Pair[],paint:number,n=10,
    deform?:(a:number,r:number,h:number,k:number)=>Point){
    const b=this.p.length/3
    for(let k=0;k<profile.length;k++){
      const [r,h]=profile[k]
      for(let j=0;j<n;j++){
        const a=j*TAU/n
        const [u,v,w]=deform?deform(a,r,h,k):[r*Math.cos(a),h,r*Math.sin(a)]
        this.point(x+u,y+v,z+w,paint,k===0?.68:1)
      }
    }
    for(let k=0;k<profile.length-1;k++)for(let j=0;j<n;j++){
      const l=b+k*n+j,r=b+k*n+(j+1)%n
      if(profile[k][0])this.i.push(l,l+n,r)
      if(profile[k+1][0])this.i.push(r,l+n,r+n)
    }
  }
  pot(x:number,y:number,z:number,base:number,top:number,h:number,paint:number,n=10){
    this.turn(x,y,z,[[0,-h/2],[base,-h/2],[top,h/2],[0,h/2]],paint,n)
  }
  oval(x:number,y:number,z:number,w:number,h:number,d:number,paint:number,n=8){
    this.turn(x,y,z,[[0,-1],[.78,-.63],[1,0],[.78,.63],[0,1]],paint,n,
      (a,r,t)=>[w*r*Math.cos(a),h*t,d*r*Math.sin(a)])
  }
  rod(start:Point,end:Point,r:number,paint:number,n=6){
    const a=new Vector3(...start),dir=new Vector3(...end).sub(a)
    const len=dir.length()
    if(len<.00001)return
    const mid=a.addScaledVector(dir,.5)
    const was=this.mat
    this.mat=was.clone().multiply(new Matrix4().makeRotationFromQuaternion(
      new Quaternion().setFromUnitVectors(up,dir.normalize())).setPosition(mid))
    this.pot(0,0,0,r,r,len,paint,n)
    this.mat=was
  }
  finish(parent:Group,name:string,light=0){
    if(!this.i.length)return
    const geo=new BufferGeometry()
    geo.setIndex(this.i)
    geo.setAttribute('position',new Float32BufferAttribute(this.p,3))
    geo.setAttribute('color',new Float32BufferAttribute(this.c,3))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    const mat=new MeshStandardMaterial({vertexColors:true,roughness:.83,metalness:.015,
      emissive:light?0xff932d:0,emissiveIntensity:light})
    const part=new Mesh(geo,mat)
    part.name=name
    part.castShadow=!light
    part.receiveShadow=!light
    parent.add(part)
    return part
  }
}

export function marker(parent:Group,name:string,x:number,y:number,z:number){
  const node=new Group()
  node.name=name
  node.position.set(x,y,z)
  parent.add(node)
  return node
}

export function star(b:Carving,x:number,y:number,z:number,r:number,paint=brass){
  for(let j=0;j<5;j++)b.at(x,y,z,0,()=>{
    b.prism([[-r*.29,r*.22],[r*.29,r*.22],[0,r]],0,r*.28,paint)
  },j*TAU/5)
  b.oval(x,y,z,r*.42,r*.42,r*.2,paint)
}

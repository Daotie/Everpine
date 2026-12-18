import * as T from 'three'
export function dispose(root:T.Object3D){
 root.removeFromParent()
 const resources=new Set<{dispose():void}>()
 root.traverse(o=>{
  if(o instanceof T.InstancedMesh)resources.add(o)
  if('geometry' in o && o.geometry instanceof T.BufferGeometry)resources.add(o.geometry)
  if('material' in o)for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m)continue
   resources.add(m)
   for(const v of Object.values(m))if(v instanceof T.Texture)resources.add(v)
  }
 })
 for(const r of resources)r.dispose()
}
export function softDot(){
 const c=document.createElement('canvas');c.width=c.height=64
 const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,1,32,32,32)
 for(const [t,o] of [[0,1],[.28,.72],[.6,.24],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+o+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64)
 const map=new T.CanvasTexture(c);map.generateMipmaps=false;map.minFilter=T.LinearFilter
 return map
}
export function flurry(low:boolean){
 const n=low?480:1450,p=new Float32Array(3*n),a=new T.BufferAttribute(p,3)
 for(let i=0;i<n;i++){p[i*3]=Math.random()*70-35;p[i*3+1]=Math.random()*22;p[i*3+2]=Math.random()*70-35}
 const g=new T.BufferGeometry();g.setAttribute('position',a)
 const obj=new T.Points(g,new T.PointsMaterial({map:softDot(),size:4,sizeAttenuation:false,transparent:true,opacity:.84,depthWrite:false}))
 obj.frustumCulled=false
 return {obj,update(t:number,dt:number,density:number,wind:number){
  const count=Math.floor(n*(.08+.92*density))
  g.setDrawRange(0,count)
  obj.material.opacity=.56+.34*density
  for(let i=0;i<count;i++){
   p[3*i]+=(wind+Math.sin(i+t)*.62)*dt
   if(p[3*i]<-35)p[3*i]+=70
   if(p[3*i]>35)p[3*i]-=70
   p[i*3+1]-=(1+i%7*.19)*dt
   if(p[i*3+1]<-1)p[i*3+1]+=23
  }
  a.needsUpdate=true
 }}
}
export function smoke(){
 const map=softDot(),clouds:T.Sprite[]=[]
 const root=new T.Group()
 for(let n=0;n<4;n++){
  const sp=new T.Sprite(new T.SpriteMaterial({map,color:0xffeede,opacity:.35,transparent:true,depthWrite:false}))
  root.add(sp);clouds.push(sp)
 }
 return {root,move(t:number){
  clouds.forEach((sp,i)=>{
   const p=(t*.21+i/4)%1
   sp.position.set(p*p*1.6,p*3,Math.sin(t+p)*.28);sp.scale.setScalar(.68+p*1.75);sp.material.opacity=(1-p)*.49
  })
 }}
}

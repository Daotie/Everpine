import {registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
registerHooks({resolve(id,ctx,next){return next(ctx.parentURL?.endsWith('.ts')&&id.startsWith('./')?id+'.ts':id,ctx)}})
const {createPlan}=await import('../src/town/plan.ts')
const {iceCircuit,actions,outfit,choices,faceStyles,swatches}=await import('../src/town/wardrobe.ts')
const {traveller}=await import('../src/town/traveller.ts')
const {outfitPreview}=await import('../src/town/outfitPreview.ts')
const {neighbours}=await import('../src/town/neighbours.ts')
const {dispose}=await import('../src/town/atmosphere.ts')
assert.deepEqual(outfit({hair:'a',coat:-1,scarf:1.5,face:20}),outfit())
assert.deepEqual(outfit({hair:null,coat:Infinity,scarf:NaN,face:'5'}),outfit())
for(const palette of Object.values(swatches)){
 assert.equal(new Set(palette).size,20)
 assert(palette.every(s=>/^#[\da-f]{6}$/i.test(s)))
}
assert.deepEqual(faceStyles.map(f=>f.name),choices.face.slice(1))
assert.equal(new Set(faceStyles.map(f=>f.icon)).size,20)
for(let i=0;i<80;i++){
 const plan=createPlan((i%2?'v2-':'v-')+i,1)
 for(let frame=0;frame<128;frame++){
  const {x,z}=iceCircuit(plan.lake,frame*.05)
  assert(plan.water(x,z)<-1)
  assert(plan.height(x,z)<-.35)
 }
}
global.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})}
const preview=outfitPreview(outfit())
let viewport
const renderer={autoClear:true,getViewport:v=>v.set(0,0,10,10),setViewport(...v){viewport=v[0]?.isVector4?v[0].toArray():v},
 clearDepth(){},render(stage,camera){
  assert.equal(this.autoClear,false)
  assert(camera.isOrthographicCamera)
  assert.equal(stage.children.length,4)
 }}
for(const [w,h] of [[360,740],[740,360],[1180,770],[390,844]]){
 preview.dress(outfit({coat:2}))
 let portrait
 preview.draw({...renderer,render(stage,camera){renderer.render.call(this,stage,camera);portrait=viewport}},w,h,.1,1,true)
 const [x,y,a,b]=portrait
 assert(a===b&&a>190&&x>=0&&y>=0&&x+a<=w&&y+b<=h)
 assert(w<h?y>h*.42:x+a<w-Math.min(380,w*.47))
 assert.deepEqual(viewport,[0,0,10,10])
}
assert.throws(()=>preview.draw({...renderer,render(){throw Error('interrupted')}},360,740,0,1,false),/interrupted/)
assert.deepEqual(viewport,[0,0,10,10])
preview.dispose()
let maxTriangles=0
for(const [key,labels] of Object.entries(choices)){
 assert.equal(labels.length,21)
 assert.equal(new Set(labels.slice(1)).size,20)
 const variants=new Set()
 for(let i=0;i<20;i++){
  const look=outfit({[key]:i})
  assert.equal(look[key],i)
  const avatar=traveller(look,false)
  const hash=createHash('sha256')
  let triangles=0,meshes=0
  avatar.root.traverse(node=>{
   if(!node.isMesh)return
   meshes++
   const g=node.geometry
   for(const attr of Object.values(g.attributes)){
    assert(attr.array.every(Number.isFinite))
    hash.update(attr.array)
   }
   triangles+=g.index.count/3
  })
  assert.equal(meshes,8)
  maxTriangles=Math.max(maxTriangles,triangles)
  variants.add(hash.digest('hex'))
  dispose(avatar.root)
 }
 assert.equal(variants.size,20,key)
}
for(let i=0;i<20;i++){
 const avatar=traveller(outfit({hair:i,coat:19-i,scarf:i,face:19-i}))
 const initialChildren=avatar.root.children.length
 for(const action of [...Object.keys(actions),'idle']){
  for(const motion of [true,false]){
   for(let frame=0;frame<15;frame++)avatar.animate(.22,.06,frame*.22,motion,action)
   avatar.root.updateMatrixWorld(true)
   if(action==='warm')assert.equal(avatar.root.children.length,initialChildren,'one shared campfire only')
   avatar.root.traverse(node=>assert(node.matrixWorld.elements.every(Number.isFinite)))
  }
 }
 assert.equal(avatar.root.children.length,initialChildren)
 dispose(avatar.root)
}
const peers=neighbours(createPlan('v2-village',1),true)
const crowd=Array.from({length:15},(_,slot)=>({slot,x:slot,z:0,yaw:0,look:outfit(),action:'wave'}))
peers.update(crowd,0,0)
for(let i=0;i<12;i++)peers.animate(.2,i,true)
assert.equal(peers.root.children.length,5)
peers.update([{...crowd[0],x:4}],0,0)
peers.animate(.21,0,true)
assert.equal(peers.root.children.length,1)
assert(peers.root.children[0].position.x>0&&peers.root.children[0].position.x<4)
const oldPeer=peers.root.children[0]
peers.update([{...crowd[0],look:outfit({hair:19,coat:19,scarf:19,face:19})}],0,0)
peers.animate(.21,0,true)
assert.equal(peers.root.children.length,1)
assert.notEqual(peers.root.children[0],oldPeer)
assert.equal(oldPeer.parent,null)
peers.update([],0,0)
assert.equal(peers.root.children.length,0)
console.log('80 lake circuits, 80 distinct options, 20 animated outfits, peer interpolation/redress/disposal OK. Max triangles in single-option sweep:',maxTriangles)

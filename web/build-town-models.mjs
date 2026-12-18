// Run from web with node build-town-models.mjs to update and check the asset pack.
import { build } from 'esbuild'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Scene, Box3, Vector3 } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import assert from 'node:assert/strict'
import {catalogue,palette,sets} from './src/town/home.ts'

// Bundle the TS model definitions in memory for Node without compiling the app.
const source=await build({entryPoints:['src/town/models.ts'],write:false,bundle:true,platform:'node',format:'esm',
  plugins:[{name:'reuse-three',setup(builder){
    builder.onResolve({filter:/^three(\/.*)?$/},({path})=>({path:import.meta.resolve(path),external:true}))
  }}]})
const { furniture,house,pine,prop,civic }=await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'))
const dims=Object.fromEntries(Object.entries(catalogue).map(([key,[,w,d]])=>[key,[w,d]]))
assert.deepEqual(Object.values(sets).flat().sort(),Object.keys(dims).sort())
for(const swatches of Object.values(palette))assert.equal(swatches.length,9)
function check(node,w,d){
  const box=new Box3().setFromObject(node)
  const {min,max}=box
  const size=box.getSize(new Vector3())
  assert(size.x>0&&size.y>0&&size.z>0)
  assert(min.x>=-w/2-.001&&max.x<=w/2+.001&&min.z>=-d/2-.001&&max.z<=d/2+.001,node.name+JSON.stringify(box))
  let triangles=0,draws=0
  node.traverse(obj=>{
    if(!obj.isMesh)return
    const g=obj.geometry
    for(const attr of ['position','normal','color'])assert(g.getAttribute(attr).array.every(Number.isFinite))
    triangles+=g.index.count/3
    draws++
  })
  assert(triangles>0)
  return {triangles,draws}
}
const pack=new Scene()
for(const [kind,[w,d]] of Object.entries(dims)){
  const obj=furniture(kind)
  check(obj,w,d)
  pack.add(obj)
}
for(let n=0;n<8;n++){
  const look={wall:n,roof:n,door:n,garden:n,light:n,paper:n,floor:n}
  const detail=house(n,look,false), far=house(n,look,true)
  const full=check(detail,13,11),lite=check(far,13,11)
  assert(full.draws<=4&&lite.triangles<full.triangles*.45)
  for(const name of ['roof','chimney','door','windows'])assert(far.getObjectByName(name)&&detail.getObjectByName(name))
  console.log('house',n,full,lite)
}
for(const decorated of [true,false]){
  console.log('fir',decorated,check(pine(42,decorated,false),4,4),check(pine(42,decorated,true),4,4))
}
for(const kind of ['rock','shrub','lamp','bench'])check(prop(kind),4,4)
console.log('hall',check(civic(),16,16))
// Node does not provide FileReader. GLTFExporter only needs Blob -> ArrayBuffer.
globalThis.FileReader=class{
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer()
    this.onloadend()
  }
}
const binary=await new GLTFExporter().parseAsync(pack,{binary:true})
const {scene}=await new GLTFLoader().parseAsync(binary,'')
assert.equal(scene.children.length,Object.keys(dims).length)
for(const [kind,[w,d]] of Object.entries(dims)){
  const obj=scene.getObjectByName(kind)
  assert(obj?.children.length,kind)
  if(kind==='fireplace')assert(obj.getObjectByName('fire'))
  check(obj,w,d)
}
await writeFile(resolve('src/town/hearth-v1.glb'),new Uint8Array(binary))
console.log('Furniture GLB verified',scene.children.length,binary.byteLength)

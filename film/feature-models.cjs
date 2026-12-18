'use strict'
// Render the actual web components and Three.js models in an offline Edge document.
const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
const web=path.resolve('../web'), tmp='../.runtime/film/'
const {chromium}=require('../web/node_modules/playwright')
const {parse,compileScript}=require('../web/node_modules/@vue/compiler-sfc')
const {buildSync}=require('../web/node_modules/esbuild')
const component=fs.readFileSync(web+'/src/GiftWrap.vue','utf8')
const script=compileScript(parse(component,{filename:'GiftWrap.vue'}).descriptor,{id:'film',inlineTemplate:true})
const source=script.content+`
import {createApp,h} from 'vue'
import * as T from 'three'
import {house,furniture} from './town/models'
import {traveller} from './town/traveller'
import {dispose} from './town/atmosphere'
import {choices} from './town/wardrobe'
import {starterStyles,themes,catalogue} from './town/home'
import {WRAP_PRESETS,CONTAINER_LABELS,RIBBON_LABELS,ANIMATION_LABELS} from './wrapping'
`
const code=buildSync({stdin:{contents:source.replace('export default','const Gift = ')+`
window.collect=async()=>{
 const div=document.createElement('div')
 document.body.appendChild(div)
 const canvas=document.createElement('canvas'), g=canvas.getContext('2d')
 canvas.width=660;canvas.height=468
 const items=WRAP_PRESETS.map(w=>[w.id,{}])
 for(const [k,labels] of Object.entries({container:CONTAINER_LABELS,ribbon:RIBBON_LABELS,animation:ANIMATION_LABELS})){
  for(const key of Object.keys(labels))items.push([(WRAP_PRESETS.find(w=>w[k]===key)||WRAP_PRESETS[0]).id,{[k]:key}])
 }
 for(const [i,[wrapId,custom]] of items.entries()){
  const app=createApp({render:()=>h(Gift,{wrapId,custom})})
  app.mount(div)
  const svg=div.querySelector('svg')
  svg.setAttribute('width','660');svg.setAttribute('height','468')
  const im=new Image()
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await im.decode()
  g.clearRect(0,0,660,468);g.drawImage(im,0,0)
  await capture('gift'+i,canvas.toDataURL())
  app.unmount()
 }
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setSize(520,520)
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.01,200)
 const direct=new T.DirectionalLight(0xffedcd,2.4)
 direct.position.set(3,5,4)
 scene.add(direct,new T.HemisphereLight(0xfafaff,0x92768b,1.8))
 async function render(name,root,yaw=.4,tilt=.34) {
  scene.add(root)
  const box=new T.Box3().setFromObject(root), center=box.getCenter(new T.Vector3())
  camera.position.copy(center).add(new T.Vector3(Math.sin(yaw),tilt,Math.cos(yaw)).multiplyScalar(44))
  camera.lookAt(center);camera.updateMatrixWorld()
  const b=new T.Box3()
  root.traverse(o=>{if(!o.isMesh)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   b.union(o.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,o.matrixWorld)))
  })
  const r=Math.max(b.max.x-b.min.x,b.max.y-b.min.y)*.53
  camera.left=(b.min.x+b.max.x)/2-r;camera.right=camera.left+2*r
  camera.top=(b.min.y+b.max.y)/2+r;camera.bottom=camera.top-2*r
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  await capture(name,renderer.domElement.toDataURL())
  dispose(root)
 }
 for(const [i,h] of starterStyles.entries())await render('house'+i,house(i,themes[h.name],false,h.id),.38,.36)
 for(const kind of Object.keys(catalogue))await render(kind,furniture(kind))
 for(let i=0;i<20;i++){
  const p=traveller({hair:i,coat:i,scarf:i,face:i},false)
  p.animate(.016,0,1.4,true)
  await render('look'+i,p.root,.22,.11)
 }
 renderer.dispose()
}`,resolveDir:web+'/src',loader:'ts'},bundle:true,format:'iife',platform:'browser',define:{'process.env.NODE_ENV':'"production"', 'import.meta.url':'"https://offline.invalid/"'},write:false}).outputFiles[0].text
async function main(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 try{
  const page=await browser.newPage({offline:true})
  await page.route('**/*',route=>route.abort())
  await page.exposeFunction('capture',(name,url)=>{
   if(!/^[a-zA-Z0-9]+$/.test(name))throw Error('invalid model')
   fs.writeFileSync(tmp+name+'.png',Buffer.from(url.split(',')[1],'base64'))
   console.log(name)
  })
  await page.addScriptTag({content:code})
  await page.evaluate(()=>window.collect())
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})

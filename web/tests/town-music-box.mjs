import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import {stepCount,tunes,scoreKey,readScore,copyScore} from '../src/town/musicBox.ts'
for(const song of tunes){
 const copy=copyScore(song)
 assert.deepEqual(readScore(JSON.stringify(song)),copy)
 copy.notes[0].pitch=7
 assert.notEqual(song.notes[0].pitch,7)
}
assert.equal(stepCount(800,120),3)
assert.equal(stepCount(12000,120),8)
assert.equal(stepCount(1,120),1)
for(const raw of ['{','null','{}',...[
 {bpm:1,notes:tunes[0].notes},{bpm:120,notes:[{pitch:8,steps:1}]},
 {bpm:80,notes:Array(33).fill({pitch:1,steps:2})},{bpm:80,notes:[{pitch:1,steps:-1}]}
].map(x=>JSON.stringify(x))])assert.equal(readScore(raw),undefined)
assert.notEqual(scoreKey('test',0,1),scoreKey('test',null,1))
console.log('Score parser, identity separation, presets and beat rounding OK')
if(process.argv.includes('--no-browser'))process.exit(0)
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="mount" class="t-game"></div>
<script type="module">
import {createApp,h,ref} from 'vue'
import MusicBox from '/src/town/TownMusicBox.vue'
import '/src/town/game.css'
const who=ref(0)
window.identity=n=>who.value=n
const app=createApp(()=>h('div',{class:'t-scrim'},h('aside',{class:'t-sheet',role:'dialog'},[h('header',{},h('button',{},'关闭')),h(MusicBox,{slug:'test',slot:who.value})])))
app.mount('#mount')
window.unmount=()=>app.unmount()
</script>`
const server=await createServer({
 root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,publicDir:false,
 cacheDir:'node_modules/.vite-town-music-box',server:{host:'127.0.0.1',port:0,hmr:false},
 optimizeDeps:{include:['vue','lucide-vue-next'],noDiscovery:true},
 plugins:[vue(),{name:'score-test',configureServer(vite){
  vite.middlewares.use(async(req,res,next)=>{
   if(req.url!=='/score.html')return next()
   try{res.setHeader('content-type','text/html');res.end(await vite.transformIndexHtml(req.url,html))}
   catch(error){next(error)}
  })
 }}]
})
let browser
try{
 await server.listen()
 browser=await chromium.launch({channel:'msedge'})
 for(const [width,height] of [[320,568],[844,390],[1280,720]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<900,isMobile:width<900})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
   window.starts=0
   const start=OscillatorNode.prototype.start
   OscillatorNode.prototype.start=function(...args){window.starts++;return start.apply(this,args)}
  })
  await page.goto(server.resolvedUrls.local[0]+'score.html')
  const btn=name=>page.getByRole('button',{name,exact:true})
  const hit=name=>width<900?btn(name).tap():btn(name).click()
  const notes=page.locator('.mb-strip button')
  const fit=async()=>assert(await page.locator('.t-sheet').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await hit('录谱')
  const state=page.locator('.mb-hint span[role="status"]')
  assert.equal(await state.innerText(),'正在录谱')
  await hit('哆')
  await hit('咪')
  await hit('嗦')
  assert.equal(await state.innerText(),'正在录谱')
  await hit('停录')
  assert.equal(await state.innerText(),'已停止')
  assert.equal(await notes.count(),3)
  await notes.first().click()
  assert(await page.getByText(/点左右箭头调整间隔/).isVisible())
  await hit('拉')
  await fit()
  await hit('完成')
  await hit('保存')
  await hit('小鹿踏雪')
  assert.equal(await notes.count(),tunes[0].notes.length)
  await hit('载入')
  assert.equal(await notes.count(),3)
  assert((await notes.first().getAttribute('aria-label')).includes('拉'))
  await page.evaluate(()=>window.identity(1))
  assert.equal(await notes.count(),0)
  await page.evaluate(()=>window.identity(0))
  assert.equal(await notes.count(),3)
  await hit('删除已存曲谱')
  await hit('取消')
  await hit('删除已存曲谱')
  await hit('确认')
  assert(await btn('载入').isDisabled())
  await page.evaluate(()=>{
   window.originalSet=Storage.prototype.setItem
   Storage.prototype.setItem=()=>{throw new DOMException('Storage full','QuotaExceededError')}
  })
  await hit('小鹿踏雪')
  const warning=page.getByRole('alert')
  assert.match(await warning.innerText(),/草稿未保存/)
  await hit('撤销或重做')
  assert.match(await warning.innerText(),/草稿未保存/)
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet})
  await hit('窗边的星光')
  assert.equal(await warning.count(),0)
  await fit()
  const baseline=await page.evaluate(()=>window.starts)
  await hit('回放')
  await page.waitForFunction(n=>window.starts>n,baseline)
  await page.waitForTimeout(1400)
  assert.equal(await state.innerText(),'正在回放')
  assert((await page.evaluate(()=>window.starts))>=baseline+8)
  const before=await page.evaluate(()=>{window.unmount();return window.starts})
  await page.waitForTimeout(1200)
  assert.equal(await page.evaluate(()=>window.starts),before)
  assert.deepEqual(errors,[])
  await page.close()
  console.log(width,height,'record, edit, save, load, delete, identity, playback and unmount OK')
 }
} finally {await browser?.close();await server.close()}

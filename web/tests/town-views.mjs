// From web/, run node tests/town-views.mjs. Uses only synthetic residents and local Vite.
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const server = await createServer({
  configFile:false,plugins:[vue()],cacheDir:'node_modules/.vite-town-views',
  server:{host:'127.0.0.1',port:5892,hmr:false},
})
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
  <div id="app"></div><script type="module">
  import { createApp } from 'vue'
  import TownGame from '/src/town/TownGame.vue'
  import { initialLook } from '/src/town/home.ts'
  const trees=Array.from({length:6},(_,slot)=>({slot,style:slot,mine:!slot,look:initialLook(slot)}))
  const detail={trees,village:{slug:'v2-snow-walk',name:'白桦湾',memberCount:trees.length,visibility:'public'},mySlot:0}
  createApp(TownGame,{detail,identity:null,identities:[],invite:'',boost:0,busy:false}).mount('#app')
  </script>`
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  const errors=[]
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1180,height:770},
      isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
    const html=await server.transformIndexHtml('/__views.html',fixture)
    await page.route('**/__views',route=>route.fulfill({contentType:'text/html;charset=utf-8',body:html}))
    await page.route('**/api/**',route=>route.fulfill({json:{trees:[]}}))
    page.on('response',res=>{if(res.status()>=400)console.warn(res.status(),res.url().slice(0,120))})
    await page.goto(server.resolvedUrls.local[0]+'__views',{waitUntil:'commit',timeout:60000})
    await page.locator('.t-switch').waitFor({timeout:90000})
    const btn=name=>page.getByRole('button',{name,exact:true})
    const map=()=>page.locator('.t-mini').evaluate(m=>m.toDataURL())
    const repaint=async()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
    await repaint()
    console.log('first frame (ms)',await page.locator('.t-world').getAttribute('data-first-frame'))
    await page.screenshot({path:'../.runtime/v3/landscape-'+(mobile?'mobile':'desktop')+'.png'})
    const before=await map()
    assert(await btn('展开鸟瞰地图').isVisible())
    if(mobile)await btn('展开鸟瞰地图').tap()
    else await page.keyboard.press('m')
    await btn('返回人物视角').waitFor()
    await repaint()
    const bird=await map()
    assert(before!==bird,'overview should change camera frame')
    if(mobile){
      await page.mouse.move(110,390);await page.mouse.down()
      await page.mouse.move(190,450,{steps:5});await page.mouse.up()
    }else{
      await page.keyboard.down('ArrowRight');await repaint();await page.keyboard.up('ArrowRight')
    }
    await repaint()
    assert((await map())!==bird,'map navigation should move the camera')
    if(mobile)await btn('返回人物视角').tap()
    else await page.keyboard.press('M')
    await repaint()
    assert((await map())===before,'panning the map must leave the traveller in place')
    await btn('找朋友').click()
    await page.getByPlaceholder('搜索居民昵称').fill('m')
    await page.keyboard.press('m')
    assert(await btn('展开鸟瞰地图').isVisible())
    await page.close()
    console.log(mobile?'touch':'desktop','view toggle, map pan, restored position, typing guard OK')
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}

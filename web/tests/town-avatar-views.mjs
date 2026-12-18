// Isolated 3D client exercise with a synthetic peer, never a production endpoint.
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {chromium} from '@playwright/test'
const server=await createServer({configFile:false,plugins:[vue()],cacheDir:'node_modules/.vite-town-avatar',
 server:{host:'127.0.0.1',port:5897,hmr:false}})
const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
  <div id="app"></div><script type="module">
  import {createApp} from 'vue'
  import TownGame from '/src/town/TownGame.vue'
  import {initialLook} from '/src/town/home.ts'
  const trees=Array.from({length:3},(_,slot)=>({slot,style:slot,mine:!slot,look:initialLook(slot)}))
  const detail={trees,village:{slug:'v2-avatar',name:'白桦湾',memberCount:trees.length,visibility:'public'},mySlot:0}
  createApp(TownGame,{detail,identity:{tree:'test',token:'fixture'},identities:[],invite:'',boost:0,busy:false}).mount('#app')
  </script>`
let browser
try{
 await server.listen()
 browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:360,height:740}:{width:1180,height:770},
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
  page.setDefaultTimeout(45000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  const html=await server.transformIndexHtml('/__avatar.html',fixture),requests=[]
  await page.route('**/__avatar',route=>route.fulfill({contentType:'text/html;charset=utf-8',body:html}))
  await page.route('**/api/**',route=>{
   if(!route.request().url().endsWith('/presence'))return route.fulfill({json:{trees:[]}})
   const data=route.request().postDataJSON()
   requests.push(data)
   return route.fulfill({json:{peers:[{...data.pose,x:2,z:5,action:'wave',slot:1,id:'other',name:'松鼠'}]}})
  })
  await page.goto(server.resolvedUrls.local[0]+'__avatar',{waitUntil:'commit'})
  await page.locator('.t-switch').waitFor({timeout:90000})
  const btn=name=>page.getByRole('button',{name,exact:true})
  const press=name=>mobile?btn(name).tap():btn(name).click()
  if(!mobile){
   const dial=page.getByRole('dialog',{name:'表情轮盘'})
   const savedFace=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ep.outfit.v2-avatar.0')).face)
   await page.locator('.t-world').focus()
   await page.keyboard.press('Tab')
   await dial.waitFor()
   await page.keyboard.press('ArrowDown')
   await page.keyboard.press('Enter')
   await dial.waitFor({state:'detached'})
   assert.equal(await savedFace(),2)
   await page.keyboard.down('Tab')
   await dial.waitFor()
   await page.mouse.move(480,385)
   await page.keyboard.up('Tab')
   await dial.waitFor({state:'detached'})
   assert.equal(await savedFace(),3)
   await page.keyboard.press('Tab')
   await dial.waitFor()
   await page.keyboard.press('Escape')
   assert.equal(await savedFace(),3)
   await page.locator('.t-world').focus()
   await page.keyboard.press('Tab')
   await dial.waitFor()
   await page.keyboard.press('PageUp')
   await page.keyboard.press('ArrowLeft')
   await page.keyboard.press('Enter')
   assert.equal(await savedFace(),19)
   await press('找朋友')
   await page.keyboard.press('Tab')
   assert.equal(await dial.count(),0)
   await page.keyboard.press('Escape')
   console.log('Tab, arrow keys, Enter, hold and release, Esc and search focus OK')
  }
  await press('展开鸟瞰地图')
  await page.keyboard.press('ArrowRight')
  await press('人物与同屏')
  const focused=async name=>assert(await btn(name).evaluate(el=>el===document.activeElement))
  await focused('关闭')
  await page.keyboard.press('Shift+Tab')
  await focused('小镇成员')
  await page.keyboard.press('Tab')
  await focused('关闭')
  await page.keyboard.press('Escape')
  if(!mobile)await focused('人物与同屏')
  await press('返回人物视角')
  await press('人物与同屏')
  assert.equal(await btn('隐身').getAttribute('aria-pressed'),'true')
  assert.equal(requests.length,0)
  await press('上一个发型')
  await page.getByText('滑雪镜',{exact:true}).waitFor()
  await press('仅好友')
  await page.getByText('松鼠 · 招手').waitFor()
  assert.equal(requests[0].mode,'friends')
  assert.equal(requests[0].pose.look.hair,19)
  await press('隐身')
  await press('滑冰')
  await press('结束滑冰')
  assert.equal(requests.at(-1).mode,'hidden')
  await press('人物与同屏')
  await press('弹琴')
  await press('哆')
  await press('结束弹琴')
  await press('人物与同屏')
  await press('坐长椅')
  await press('结束坐长椅')
  assert.deepEqual(errors,[])
  await page.close()
  console.log(mobile?'touch':'desktop','outfits, explicit opt-in, mock peer, skating, piano and bench OK')
 }
}finally{
 await browser?.close()
 await server.close()
}

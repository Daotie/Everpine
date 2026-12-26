import {build,preview} from 'vite'
import {mkdir,writeFile,realpath} from 'node:fs/promises'
import {resolve} from 'node:path'
import vue from '@vitejs/plugin-vue'
import assert from 'node:assert/strict'
import {chromium,expect} from '@playwright/test'

const fixture=`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
 <div id="app"></div><script type="module">
 import {createApp} from 'vue'
 import TownGame from '/src/town/TownGame.vue'
 import {initialLook} from '/src/town/home.ts'
 const trees=Array.from({length:3},(_,slot)=>({slot,style:slot,mine:!slot,look:initialLook(slot)}))
 const detail={trees,village:{slug:'v2-avatar',name:'白桦湾',memberCount:trees.length,visibility:'public'},mySlot:0}
 createApp(TownGame,{detail,identity:{tree:'test',token:'fixture'},identities:[],invite:'',boost:0,busy:false}).mount('#app')
 </script>`
const web=await realpath('.')
const root=resolve(web,'node_modules','.vite-town-npc-preview')
await mkdir(root,{recursive:true})
let browser,server
try{
 const index=resolve(root,'index.html')
 await writeFile(index,fixture)
 await build({configFile:false,plugins:[vue()],root,resolve:{alias:{'/src':resolve(web,'src')}},
  build:{minify:false,chunkSizeWarningLimit:4000}})
 server=await preview({configFile:false,root,preview:{host:'127.0.0.1',port:5898}})
 browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1180,height:770},
   isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'})
  page.setDefaultTimeout(20000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  const requests=[]
  await page.route('**/api/**',route=>{
   const url=route.request().url()
   requests.push(url)
   const now=1797612089750
   return route.fulfill({json:url.endsWith('/street')?{now,visits:[]}:{trees:[]}})
  })
  page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(0,350))})
  page.on('response',response=>{if(!response.ok())console.log('HTTP',response.status(),response.url())})
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'commit'})
  page.on('requestfailed',r=>console.log('failed',r.url(),r.failure()))
  const press=async locator=>mobile?locator.tap():locator.click()
  await page.locator('[data-first-frame]').waitFor({timeout:50000})
  await page.waitForTimeout(2200)
  const capture=name=>page.screenshot({path:'../.runtime/npc-'+name+'-'+(mobile?'mobile':'desktop')+'.png'})
  await capture('square')
  await press(page.getByRole('button',{name:'小镇生活'}))
  await press(page.getByRole('button',{name:/沿街见闻/}))
  await page.locator('.t-local').first().waitFor()
  assert.equal(await page.locator('.t-local').count(),3)
  const active=page.locator('.t-local').filter({hasText:'松果'})
  await press(active)
  await expect(page.locator('.t-sheet')).not.toContainText(/我在沿街送信|我在收集小镇的声音|面包香|NPC/)
  await expect(page.getByText('松果 · NPC',{exact:true})).toHaveCount(0)
  await expect(page.getByText(/嗨！从这条街|面包香|脚印|NPC。点街上的人物/)).toHaveCount(0)
  await expect(page.locator('.t-sheet')).toContainText('松果')
  await expect(page.getByRole('heading',{name:'松果',exact:true})).toBeVisible()
  await expect(page.locator('.t-encounter-event')).toHaveText('街头演奏')
  await expect(page.locator('.t-sheet')).toContainText('先走近听完三声旋律，再按顺序回奏。')
  const greet=page.getByRole('button',{name:'走近听旋律'})
  await greet.waitFor()
  assert.match(await greet.evaluate(button=>getComputedStyle(button).backgroundImage),/linear-gradient/)
  await capture('encounter')
  await press(greet)
  await expect(page.getByRole('button',{name:'听旋律'})).toBeVisible({timeout:12000})
  await expect(page.locator('.t-piano-status')).toContainText('准备好后点「听旋律」')
  await press(page.getByRole('button',{name:'听旋律'}))
  await expect(page.locator('.t-piano-status')).toContainText('听松果弹完三声',{timeout:3000})
  await expect(page.locator('.t-piano-status')).toContainText('轮到你了',{timeout:6000})
  await page.locator('.t-sheet').focus()
  await page.keyboard.press('8')
  await expect(page.locator('.t-piano-status')).toContainText('没合上')
  await press(page.getByRole('button',{name:'重听旋律'}))
  await expect(page.locator('.t-piano-status')).toContainText('轮到你了',{timeout:6000})
  for(const [index,key] of ['哆','咪','拉'].entries()){
   await press(page.getByRole('button',{name:key,exact:true}))
   if(index<2)await expect(page.locator('.t-piano-status')).toContainText(`${index+1} / 3`,{timeout:2500})
  }
  await expect(page.locator('.t-piano-status')).toContainText('合奏完成',{timeout:6000})
  await page.getByRole('button',{name:'返回小镇'}).waitFor()
  await capture('piano-complete')
  await press(page.getByRole('button',{name:'返回小镇'}))
  assert(requests.some(url=>url.endsWith('/street')))
  assert(!requests.some(url=>url.endsWith('/presence')||url.endsWith('/visit')))
  console.log(mobile?'touch':'desktop','NPC activity, piano retry and completion passed')
  await page.close()
 }
 assert.deepEqual(errors,[])
} finally {
 await browser?.close()
 await server?.close()
}

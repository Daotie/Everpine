import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<main class="t-game"><div class="t-scrim"><aside class="t-sheet"><header><h2>冬日手帐</h2></header><div id="app"></div></aside></div></main>
<script type="module">
import {createApp,h,reactive} from 'vue'
import Journal from '/src/town/TownJournal.vue'
import {entries,recordArrival} from '/src/town/journal.ts'
import '/src/town/game.css'
window.props=reactive({slug:'v-a',slot:0,prizes:['焦糖雪团']})
window.all=entries
window.visit=recordArrival
createApp(()=>h(Journal,{...props,onGo:(place,game)=>window.go=[place,game||null],onClose:()=>window.closedJournal=true})).mount('#app')
</script>`
const server=await createServer({
 root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,publicDir:false,
 cacheDir:'node_modules/.vite-town-journal',server:{host:'127.0.0.1',port:0,hmr:false},
 optimizeDeps:{include:['vue','lucide-vue-next'],noDiscovery:true},
 plugins:[vue(),{name:'test-journal',configureServer(vite){
 vite.middlewares.use(async(req,res,next)=>{
  if(req.url!=='/journal.html')return next()
  try{res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml(req.url,html))}
  catch(e){next(e)}
 })
 }}]
})
let browser
try{
 await server.listen()
 browser=await chromium.launch({channel:'msedge'})
 const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true})
 page.setDefaultTimeout(15000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const tap=name=>page.getByRole('button',{name,exact:true}).tap()
 const noOverflow=async()=>assert(await page.locator('.t-sheet').evaluate(el=>el.offsetWidth>=el.scrollWidth&&[...el.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1)))
 await page.goto(server.resolvedUrls.local[0]+'journal.html')
 await page.locator('.winter-journal').waitFor()
 await noOverflow()
 await tap('收藏松枝篝火')
 await tap('加入路线松枝篝火')
 await tap('加入路线麦香面包店')
 await tap('收藏')
 assert.equal(await page.locator('article').count(),1)
 await tap('路线')
 await noOverflow()
 await tap('上移麦香面包店')
 await tap('下一站 · 麦香面包店')
 assert.deepEqual(await page.evaluate(()=>window.go),['bakery',null])
 await page.reload()
 await tap('下一站 · 麦香面包店')
 await page.evaluate(()=>visit('v-a',0,'bakery'))
 await page.reload()
 await tap('下一站 · 松枝篝火')
 await page.evaluate(()=>visit('v-a',0,'fire'))
 await page.reload()
 await tap('路线')
 await tap('再走一遍')
 await page.reload()
 await tap('下一站 · 麦香面包店')
 await page.evaluate(()=>{props.slot=1})
 assert.equal(await page.locator('.departure').count(),0)
 await page.evaluate(()=>{props.slot=0;props.slug='v-b'})
 assert.equal(await page.locator('.departure').count(),0)
 await page.evaluate(()=>{visit('v-a',0,'bakery');props.slug='v-a'})
 await tap('下一站 · 松枝篝火')
 await tap('收藏')
 await page.locator('.line .stop').tap()
 await page.locator('button.task').filter({hasText:'烤棉花糖'}).tap()
 assert.deepEqual(await page.evaluate(()=>window.go),['fire','toast'])
 const party=page.locator('button.task').filter({hasText:'联机'})
 assert(await party.isDisabled())
 await page.getByText('加入小镇后',{exact:false}).waitFor()
 await noOverflow()
 await page.evaluate(()=>props.canCoop=true)
 await party.tap()
 assert.deepEqual(await page.evaluate(()=>window.go),['fire',null])
 await noOverflow()
 await page.evaluate(()=>{props.canCoop=false;props.prizes=all.filter(e=>e.game&&e.game!=='fish').map(e=>e.prize)})
 await tap('随机去收集')
 assert.deepEqual(await page.evaluate(()=>window.go),['lake','fish'])
 await page.evaluate(()=>props.prizes=all.filter(e=>e.game).map(e=>e.prize))
 await page.getByText('只剩联机纪念品了。',{exact:false}).waitFor()
 await tap('随机重玩')
 assert(await page.evaluate(()=>!!window.go[1]))
 await page.evaluate(()=>props.canCoop=true)
 await tap('随机去收集')
 assert.equal(await page.evaluate(()=>window.go[1]),null)
 await page.evaluate(()=>props.prizes=all.filter(e=>e.game!=='fish').map(e=>e.prize))
 await tap('待收集')
 assert.equal(await page.locator('article').count(),1)
 await tap('随机去收集')
 assert.deepEqual(await page.evaluate(()=>window.go),['lake','fish'])
 await page.evaluate(()=>props.prizes=all.map(e=>e.prize))
 await tap('随机重玩')
 await page.setViewportSize({width:844,height:390})
 await tap('地点')
 await noOverflow()
 await page.evaluate(()=>Storage.prototype.setItem=()=>{throw new Error('full')})
 await tap('加入路线观星营地')
 await page.getByText('本次修改只保留到页面关闭。').waitFor()
 await tap('合上手帐')
 assert.equal(await page.evaluate(()=>window.closedJournal),true)
 assert.deepEqual(errors,[])
 console.log('Town journal OK: route order, actual arrivals, replay, favorites, filters, solo and co-op links, storage isolation/fallback, 320x568 and 844x390')
}finally{
 await browser?.close()
 await server.close()
}

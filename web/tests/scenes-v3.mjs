// Isolated browser audit. A local Vite server supplies only static application modules.
// No API calls leave Playwright. Never load a persisted browser profile.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'
import sharp from 'sharp'

const origin='http://127.0.0.1:5328'
const output=resolve(import.meta.dirname,'../../docs/scenes-v3')
mkdirSync(output,{recursive:true})
const report=[], errors=[], montage=[]
let count=0
function collective(n) {
  const trees = Array.from({length:n}, (_,slot)=>({
    slot, share:slot.toString(16).padStart(32,'0'), fingerprint:slot.toString(16).padStart(64,'0'),
    nickname:'冬枝'+(slot+1), year:2026, greeting:null, style:slot%20, scene:slot%3, lights:slot%4,
    topper:slot%8, foreground:slot%4, growth:'count', growthStage:slot%5, wishCount:slot%100,
    ornaments:[slot%50,(slot+7)%50], accepting:true, joinedAt:1765800000+slot, updatedAt:'2026-12-15 12:00:00.000000'
  }))
  const [index,key,name,capacity,previousCapacity,nextStageName,outlineRows,tagline] =
    n < 15 ? [0,'sprout','初生',15,0,'萌芽',5,'第一批冬枝点亮寒夜轮廓'] :
    n < 45 ? [1,'budding','萌芽',45,15,'成长',9,'点点微光汇成林间初景'] :
    n < 120 ? [2,'growing','成长',120,45,'繁盛',15,'层层常青次第舒展'] :
    [5,'starlight','星海',null,1000,null,Math.max(48,Math.ceil((Math.sqrt(8*n+1)-1)/2)+4),'无尽星海，持续生长']
  return {trees, years:[2026], cursor:'audit', serverTime:1797364800,
    stats:{totalTrees:n,participants:n,totalPublicWishes:trees.reduce((s,t)=>s+t.wishCount,0)},
    stage:{index,key,name,capacity,previousCapacity,nextStageName,outlineRows,tagline,
      outlineSlots:outlineRows*(outlineRows+1)/2, progress:capacity ? (n-previousCapacity)/(capacity-previousCapacity) : 1,
      neededForNext:capacity ? capacity-n : 0}}
}

const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'})
  page.setDefaultTimeout(18000)
  page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  page.on('response', r=>{if(r.status()>=400)console.error(r.status(),r.url())})
  await page.route('**/*',route=>{
    const req=route.request()
    const {origin:host,pathname}=new URL(req.url())
    if(host!==origin||req.method()!=='GET')return route.abort()
    if(!pathname.startsWith('/api/'))return route.continue()
    const village={slug:'v-aabbccddee',name:'初雪街',theme:'alpine',year:2026,memberCount:count,visibility:'public'}
    const fixed={
      '/api/villages':{villages:[village]},
      '/api/ceremony':{enabled:true,ceremonyAt:Date.UTC(2026,11,24,12)/1000,serverTime:Date.UTC(2026,11,16,6)/1000,recommendedPollSec:20},
      '/api/villages/v-aabbccddee':{village,callerRole:'visitor',pendingMembers:[],trees:collective(count).trees.map(t=>({...t,canVisit:true,role:'member'}))},
      '/api/collective':collective(count)
    }
    return route.fulfill({json:fixed[pathname]||{}})
  })
  const shot=async label=>{
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
    assert.equal(overflow,0,'horizontal overflow '+label)
    const bytes=await page.screenshot({type:'jpeg',quality:86,path:resolve(output,label+'.jpg')})
    const input=await sharp(bytes).resize(320,218,{fit:'contain',background:'#0f1b30'}).png().toBuffer()
    montage.push({input,left:montage.length%4*320,top:Math.floor(montage.length/4)*218})
    console.log(label)
  }
  if(process.argv[2]==='motion'){
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.setViewportSize({width:768,height:1024})
    // Compress only the polling interval. The animation uses real requestAnimationFrame time.
    await page.addInitScript(()=>{
      const interval=window.setInterval
      window.setInterval=(cb,ms,...a)=>interval(cb,ms===20000?1400:ms,...a)
    })
    count=1
    await page.goto(origin+'/collective')
    await page.locator('.hud-stage strong').waitFor()
    await page.waitForTimeout(360)
    count=2
    await page.waitForFunction(()=>document.querySelector('.hud-stage strong')?.textContent==='2')
    await shot('768-flight')
    await page.waitForTimeout(1450)
    await shot('768-settled')
    await page.getByTitle('节日统一点亮').click()
    await page.waitForTimeout(1180)
    await shot('768-light')
    count=0
    await page.waitForFunction(()=>document.querySelector('.hud-stage strong')?.textContent==='0')
    await page.getByTitle('搜索树木').click()
    await page.locator('.search-empty').waitFor()
    count=17
    await page.goto(origin+'/v/v-aabbccddee')
    const canvas=page.locator('.v-canvas')
    await canvas.waitFor()
    await page.waitForTimeout(450)
    const rect=await canvas.boundingBox()
    await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2+42)
    await page.locator('.v-tree-pop').waitFor()
    await page.getByRole('button',{name:'关闭',exact:true}).click()
    await page.getByRole('button',{name:'集体点亮',exact:true}).click()
    await page.waitForTimeout(680)
    await shot('768-town-lights')
    await page.getByRole('button',{name:'邀请链接与二维码'}).click()
    const img=page.locator('.qr-img')
    await img.waitFor()
    const {data,width,height}=PNG.sync.read(Buffer.from((await img.getAttribute('src')).split(',')[1],'base64'))
    assert.equal(jsQR(new Uint8ClampedArray(data),width,height)?.data,origin+'/v/v-aabbccddee')
    await page.getByRole('button',{name:'关闭',exact:true}).click()
    await page.getByRole('button',{name:'全部小镇'}).click()
    await page.locator('.v-invite input').fill(origin+'/v/v-aabbccddee')
    await page.getByRole('button',{name:'打开邀请',exact:true}).click()
    await page.locator('.v-canvas').waitFor()
  }
  if(process.argv[2]!=='motion')for(const [width,height] of [[1366,820],[360,740]]) {
    await page.setViewportSize({width,height})
    if(process.argv[2]!=='village')for(count of [0,1,15,50,100,1000,10000]){
      await page.goto(origin+'/collective')
      await page.locator('.hud-stage strong').waitFor()
      await page.waitForTimeout(480)
      assert.equal(await page.locator('.hud-stage strong').textContent(),String(count))
      await shot(width+'-collective-'+count)
      const metrics=await page.evaluate(async () => {
        const {buildCollectiveLayout}=await import('/src/collectiveLayout.ts')
        const {renderCollectiveCanvas}=await import('/src/collectiveRenderer.ts')
        const snap=await (await fetch('/api/collective')).json()
        const {grid,bounds}=buildCollectiveLayout(snap.trees,snap.stage.outlineRows)
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.canvas.width=innerWidth
        ctx.canvas.height=innerHeight
        const zoom=Math.min(1.65,innerWidth*.85/bounds.width,(innerHeight-180)/bounds.height)
        let coldCommandMs
        const durations=[]
        let counts
        for(let i=0;i<12;i++){
          const start=performance.now()
          counts=renderCollectiveCanvas(ctx,grid,bounds,{width:innerWidth,height:innerHeight,dpr:1,zoom,panX:i%5,panY:-bounds.centerY*zoom,time:start,selectedSlot:null,hoveredSlot:null,mySlots:new Set(),arrivals:new Map(),lightWaveStart:null,reducedMotion:false},()=>{})
          if(i===0)coldCommandMs=+(performance.now()-start).toFixed(2)
          else durations.push(performance.now()-start)
        }
        durations.sort((a,b)=>a-b)
        return {...counts,coldCommandMs,medianCommandMs:+durations[5].toFixed(2),maxCommandMs:+durations.at(-1).toFixed(2)}
      })
      assert.equal(metrics.drawnTrees,count)
      report.push({width,count,...metrics})
      if(count===15){
        await page.getByLabel('收起共生信息').click()
        await page.getByLabel('展开共生信息').click()
        await page.getByLabel('年度归档').selectOption({label:'2026 年'})
        await page.locator('.hud-stage strong').waitFor()
        await page.getByTitle('分享共生海报').click()
        const image=page.locator('.col-poster-preview img')
        await image.waitFor()
        const {data,width:w,height:h}=PNG.sync.read(Buffer.from((await image.getAttribute('src')).split(',')[1],'base64'))
        assert.equal(jsQR(new Uint8ClampedArray(data),w,h)?.data,origin+'/collective?year=2026')
        await page.getByLabel('关闭海报').click()
      }
      if(count===10000){
        await page.getByTitle('搜索树木').click()
        await page.locator('.search-head input').fill('冬枝10000')
        await page.locator('.search-list button').first().click()
        await page.locator('.collective-card').waitFor()
        await page.waitForTimeout(380)
        await shot(width+'-focused')
        await page.getByLabel('关闭卡片').click()
        await page.mouse.click(width/2,height/2-(width<720?76:0))
        await page.locator('.collective-card').waitFor()
        await page.mouse.move(width/2,120)
        await page.mouse.down()
        await page.mouse.move(width/2-72,196,{steps:10})
        await page.mouse.up()
        await page.mouse.wheel(0,-90)
        await page.getByLabel('全景适配',{exact:true}).click()
      }
    }
    if(process.argv[2]!=='collective'){
      count=55
      await page.goto(origin+'/village')
      await page.getByText('初雪街',{exact:true}).first().waitFor()
      const tabTop=await page.getByRole('button',{name:'我的小镇'}).evaluate(el=>el.getBoundingClientRect().top)
      assert(tabTop>145)
      await shot(width+'-directory')
      for(count of [1,15,100]){
        await page.goto(origin+'/v/v-aabbccddee')
        await page.locator('.v-canvas').waitFor()
        await page.waitForTimeout(440)
        await shot(width+'-town-'+count)
        await page.getByLabel('放大广场').click()
        await page.getByLabel('返回广场中心').click()
        await page.getByRole('button',{name:/成员列表/}).click()
        await page.getByRole('button',{name:'定位',exact:true}).last().click()
        await page.locator('.v-tree-pop').waitFor()
        assert.match(await page.locator('.v-tree-pop').textContent(),new RegExp('冬枝'+count+'的树'))
        if(count===100)await shot(width+'-town-focus')
      }
    }
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  if(report.length)writeFileSync(resolve(output,'commands.json'),JSON.stringify({report,errors},null,2))
  if(montage.length)await sharp({create:{width:1280,height:Math.ceil(montage.length/4)*218,channels:3,background:'#0f1b30'}}).composite(montage).jpeg().toFile(resolve(output,process.argv[2]==='motion'?'motion.jpg':'contact.jpg'))
}

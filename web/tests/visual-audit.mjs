// Run with node web/tests/visual-audit.mjs before|after while the local preview is running.
import { chromium } from '@playwright/test'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const run = process.argv[2]
if (!['before', 'after'].includes(run)) throw Error('Specify before or after')
const dir = resolve(import.meta.dirname, '../../.runtime/audit', run)
mkdirSync(dir, {recursive:true})
const origin = 'http://127.0.0.1:8787'
const stats = [], errors = [], tiles = []
let count = 0, collectiveLoaded = false, current = ''
function collective(n) {
  const trees = Array.from({length:n}, (_,slot)=>({
    slot, share:slot.toString(16).padStart(32,'0'), fingerprint:slot.toString(16).padStart(64,'0'),
    nickname:'冬枝'+(slot+1), greeting:null, style:slot%20, scene:slot%3, lights:slot%4,
    topper:slot%8, foreground:slot%4, growth:'count', growthStage:slot%5, wishCount:slot%100,
    ornaments:[slot%50,(slot+7)%50], accepting:true, joinedAt:1765800000+slot, updatedAt:'2026-12-15 12:00:00.000000'
  }))
  const [index,key,name,capacity,previousCapacity,nextStageName,outlineRows,tagline] =
    n < 15 ? [0,'sprout','初生',15,0,'萌芽',5,'第一批冬枝点亮寒夜轮廓'] :
    n === 100 ? [2,'growing','成长',120,45,'繁盛',15,'层层常青次第舒展'] :
    [5,'starlight','星海',null,1000,null,Math.max(48,Math.ceil((Math.sqrt(8*n+1)-1)/2)+4),'无尽星海，持续生长']
  return {trees, cursor:'audit', serverTime:1797364800,
    stats:{totalTrees:n,participants:n,totalPublicWishes:trees.reduce((s,t)=>s+t.wishCount,0)},
    stage:{index,key,name,capacity,previousCapacity,nextStageName,outlineRows,tagline,
      outlineSlots:outlineRows*(outlineRows+1)/2, progress:capacity ? (n-previousCapacity)/(capacity-previousCapacity) : 1,
      neededForNext:capacity ? capacity-n : 0}}
}
const browser = await chromium.launch({channel:'msedge',headless:true})
try {
  const page = await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',locale:'zh-CN'})
  page.setDefaultTimeout(15000)
  page.on('pageerror', e=>errors.push([current,e.message]))
  await page.route('**/*', async route=>{
    const req = route.request()
    const {origin:host,pathname} = new URL(req.url())
    if(host !== origin || req.method() !== 'GET') return route.abort()
    if(!pathname.startsWith('/api/')) return route.continue()
    const key = pathname.slice(5)
    if(key === 'collective') {
      collectiveLoaded = true
      return route.fulfill({json:collective(count)})
    }
    const fixtures = {'site-status':{announcement:''},ceremony:{},villages:{villages:[]},changelog:{releases:[]},status:{
      overall:'operational',checkedAt:1797364800,services:['web','api','database','storage','mail'].map(key=>({key,status:'operational'}))
    }}
    if(!Object.hasOwn(fixtures,key)) errors.push([current,'Unhandled mock '+key])
    return route.fulfill({json:fixtures[key] || {}})
  })
  const button = name => page.getByRole('button',{name,exact:true}).first().click()
  async function shot(label, path='', clicks=[]) {
    const {width,height} = page.viewportSize()
    current = width+'-'+label
    try {
      if(path !== null) {
        collectiveLoaded = false
        const response = await page.goto(origin+'/'+path,{timeout:30000})
        if(!response.ok()) throw Error('HTTP '+response.status())
        await page.waitForSelector('button')
      }
      for(const click of clicks) await click()
      await page.waitForTimeout(400)
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all([...document.images].filter(im=>im.getBoundingClientRect().width).map(im=>im.decode().catch(()=>{})))
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      })
      if(path === 'collective' && !collectiveLoaded) throw Error('Missing mock request')
      const layout = await page.evaluate(()=>({
        overflow:document.documentElement.scrollWidth-innerWidth, contentHeight:document.documentElement.scrollHeight,
        panels:[...document.querySelectorAll('.mini-panel,[role=dialog]')].filter(el=>el.clientHeight).map(el=>({height:el.clientHeight,content:el.scrollHeight,scroll:getComputedStyle(el).overflowY}))
      }))
      const bytes = await page.screenshot({path:resolve(dir,current+'.jpg'),type:'jpeg',quality:90,animations:'disabled'})
      const left = tiles.length/2%4*300, top = Math.floor(tiles.length/8)*232
      const input = await sharp(bytes).resize(296,204,{fit:'contain',background:'#0b1222'}).png().toBuffer()
      const caption = Buffer.from('<svg width="296" height="26"><text x="8" y="18" font-family="Arial" font-size="15" fill="white">'+current+'</text></svg>')
      tiles.push({input,left,top},{input:caption,left,top:top+204})
      stats.push({current,width,height,...layout})
      console.log(current)
    } catch(e) { errors.push([current,e.message]); console.error(current,e.message.slice(0,140)) }
  }
  for(const [width,height] of [[390,844],[430,932],[768,1024],[1920,1080],[1440,900],[360,740]]) {
    await page.setViewportSize({width,height})
    await shot('home')
    if(width !== 1440 && width !== 360) continue
    for(count of [0,1,100,1000,10000]) await shot('collective-'+count,'collective')
    for(const path of ['village','memories','capsules','status','privacy']) await shot(path,path)
    await shot('music','',[()=>page.getByTitle('音乐播放器',{exact:true}).click()])
    if (run==='after') await shot('spaces','',[()=>page.getByTitle('冬枝空间',{exact:true}).click()])
    await shot('scene','',[()=>page.getByTitle('场景动效',{exact:true}).click()])
    if(run==='after') await shot('growth',null,[async()=>{
      const slider=page.getByRole('slider',{name:'生长预览'})
      await slider.fill('12')
      await page.keyboard.press('Escape')
      await page.waitForFunction(()=>Number(document.querySelector('.pine')?.style.getPropertyValue('--growth'))<.8)
    }])
    await shot('preview','',[()=>button('下一棵树')])
    await shot('page2',null,[()=>button('下一页祝福')])
    await shot('compose','',[()=>button('试挂祝福')])
    await shot('editor','',[()=>button('种下我的树')])
    await shot('details',null,[()=>button('下一步')])
  }
} finally {
  await browser.close()
  writeFileSync(resolve(dir,'report.json'),JSON.stringify({stats,errors},null,2))
  if(tiles.length) await sharp({create:{width:1200,height:232*Math.ceil(tiles.length/8),channels:3,background:'#111d35'}})
    .composite(tiles).jpeg({quality:90}).toFile(resolve(dir,'contact.jpg'))
}
if(errors.length) process.exitCode = 1

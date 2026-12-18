// Run with node web/tests/ritual-review.mjs against the local production build.
// All API responses are in memory. Never save a payload, browser state, key or body.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'

const origin='http://127.0.0.1:8791'
const output=resolve(import.meta.dirname,'../../docs/v3-polish')
const sample='愿第一场雪如约而至。'
const browser=await chromium.launch({channel:'msedge',headless:true})
const failures=[]
let script
mkdirSync(output,{recursive:true})

async function story(page,opening,width) {
  const ritual=page.locator('dialog.ritual[open]')
  await ritual.waitFor({state:'attached'})
  const total=await ritual.evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--duration')))
  assert(total>=3000 && total<=6000,'ritual duration')
  const labels=opening?['拆开包装','取出信件','展开信纸']:['折叠信纸','放入包装','盖上火漆']
  const order=[3,12,25,34,46,49,51,53,66,77,85,94]
  const points=opening?order.reverse().map(p=>100-p):order
  const phases=new Set(), shots=[]
  let before=0
  for (const point of points) {
    const elapsed=Math.round(point*total/100)
    await page.clock.runFor(elapsed-before)
    before=elapsed
    const state=await ritual.evaluate((el,{elapsed,total})=>{
      const animations=el.getAnimations({subtree:true})
      for(const anim of animations){
        anim.pause()
        anim.currentTime=Math.min(anim.effect.getTiming().duration,elapsed)
      }
      const moving=animations.filter(a=>Math.abs(a.effect.getTiming().duration-total)<1)
      const frame=el.getBoundingClientRect()
      const box=el.querySelector('.sequence').getBoundingClientRect()
      return {
        label:el.querySelector('p')?.textContent,
        text:el.innerText, premature:!!document.querySelector('#cap-reader'),
        inside:frame.x>=0 && frame.y>=0 && frame.right<=innerWidth && frame.bottom<=innerHeight,
        names:moving.map(a=>a.animationName?.replace(/-(?:v-)?[a-f0-9]{8}$/,'')),
        direction:moving.find(a=>a.animationName?.startsWith('insert'))?.effect.getTiming().direction,
        clip:{x:Math.floor(box.x),y:Math.floor(box.y),width:Math.ceil(box.width),height:Math.ceil(frame.bottom-box.y)}
      }
    },{elapsed,total})
    assert(state.inside,'ritual outside viewport')
    assert(!state.text.includes(sample) && !state.premature,'private text before reveal')
    for (const key of ['bottom-turn','top-turn','insert','stamp'])assert(state.names.includes(key),'missing '+key)
    assert.equal(state.direction,opening?'reverse':'normal')
    phases.add(state.label)
    const raw=await page.screenshot({clip:state.clip,animations:'allow'})
    const input=await sharp(raw).resize(288,380,{fit:'contain',background:'#0a1e37'}).png().toBuffer()
    shots.push({input,top:Math.floor(shots.length/6)*384,left:(shots.length%6)*292})
  }
  assert.deepEqual([...phases],labels)
  await page.clock.runFor(total-before+50)
  await ritual.waitFor({state:'detached'})
  const name='ritual-'+width+(opening?'-open':'-seal')
  await sharp({create:{width:1748,height:764,channels:3,background:'#071329'}}).composite(shots)
    .jpeg({quality:92,chromaSubsampling:'4:4:4'}).toFile(resolve(output,name+'.jpg'))
  console.log(name,total+'ms',shots.length,'frames',labels.join(' / '))
}

async function review(width,height) {
  const context=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Singapore',
    viewport:{width,height},reducedMotion:'no-preference',serviceWorkers:'block'})
  try {
    const page=await context.newPage()
    page.setDefaultTimeout(10000)
    page.on('pageerror',()=>failures.push('pageerror'))
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'hardwareConcurrency',{value:8})
      Object.defineProperty(navigator,'deviceMemory',{value:8})
    })
    let box
    const id='00000000-0000-4000-8000-000000000001'
    await context.route('**/*',async r=>{
      const req=r.request(),{origin:host,pathname}=new URL(req.url())
      if(host===origin){
        if(!pathname.startsWith('/api/') && req.method()==='GET')return r.continue()
        if(pathname==='/api/site-status')return r.fulfill({json:{announcement:''}})
        if(pathname==='/api/ceremony' && req.method()==='GET')return r.fulfill({json:{enabled:false}})
        if(pathname==='/api/capsules' && req.method()==='POST'){
          const {kind,private:encrypted,paper,wrap,publicKey,box:payload}=req.postDataJSON()
          if(!encrypted || !payload?.cipher || req.postData().includes(sample))failures.push('encryption')
          box=payload
          // The synthetic server treats the selected date as already reached.
          return r.fulfill({json:{id,share:'0'.repeat(32),publicKey,kind,private:encrypted,
            paper,wrap,year:2026,opensAt:Math.floor(Date.now()/1000)-10}})
        }
        if(pathname==='/api/capsules/mine/'+id+'/open' && req.method()==='GET')return r.fulfill({json:{box}})
      }
      failures.push('unexpected request')
      return r.abort()
    })
    await page.clock.install()
    await page.goto(origin+'/capsules')
    const src=await page.locator('script[type=module]').getAttribute('src')
    if(!script)script=src
    assert.equal(script,src,'build changed')
    const click=name=>page.getByRole('button',{name,exact:true}).click()
    await click('给未来的自己')
    await page.getByLabel('信件正文').fill(sample)
    const next=()=>page.locator('.cap-next .ks-main').click()
    await next()
    await page.locator('.samples button').nth(width>600?0:1).click()
    await next()
    await page.locator('.wraps button').nth(width>600?4:3).click()
    await next()
    await click('一年后')
    await next()
    await page.getByRole('button',{name:'封存时间胶囊'}).waitFor()
    // Freeze JS phase timers while sampling individual CSS animations on their own timeline.
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+2000)))
    const activate=name=>page.getByRole('button',{name,exact:true}).evaluate(button=>button.click())
    await activate('封存时间胶囊')
    await story(page,false,width)
    await activate('拆开信件')
    await story(page,true,width)
    const revealed=page.locator('#cap-reader').getByText(sample)
    await revealed.waitFor()
    await activate('收起信件')
    await activate('拆开信件')
    await page.locator('dialog.ritual[open]').waitFor()
    await activate('跳过动画')
    await revealed.waitFor()
    await activate('收起信件')
    await page.emulateMedia({reducedMotion:'reduce'})
    await activate('拆开信件')
    await revealed.waitFor()
    assert.equal(await page.locator('dialog.ritual').count(),0)
    console.log(width,'reveal, skip and reduced motion passed')
  }finally{await context.close()}
}

try {
  await review(1179,901)
  await review(390,844)
  if(failures.length) console.log(failures)
  assert.deepEqual(failures,[])
  console.log(script,'ritual review passed')
} catch(error) {
  process.exitCode=1
  console.error(error.name,String(error.message).split('\n')[0].slice(0,125),
    error.stack?.split('\n').filter(l=>l.includes('ritual-review.mjs')).slice(0,2))
} finally { await browser.close() }

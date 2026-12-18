// Run after town-local.php. Read-only browser inspection of the local test fixture.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
const port=process.env.EVERPINE_TEST_PORT||'8787'
assert.match(port,/^\d{4,5}$/)
const url='http://127.0.0.1:'+port+'/v/v-snowvalley'
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 for(const [width,height] of [[1366,820],[390,844]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const start=Date.now()
  await page.goto(url)
  await page.locator('.t-world').waitFor({timeout:60000})
  await page.locator('.t-wait').waitFor({state:'detached',timeout:60000})
  const click=name=>page.getByRole('button',{name,exact:true}).click({timeout:40000})
  await click('缩小')
  await page.waitForTimeout(1400)
  await page.screenshot({path:'../.runtime/v3/valley-'+width+'.png'})
  const heap=()=>page.evaluate(()=>Math.round((performance.memory?.usedJSHeapSize||0)/1048576))
  console.log({width,height,firstShotMs:Date.now()-start,heapMiB:await heap()})
  await click('向右旋转')
  await click('切换昼夜')
  await page.locator('.t-mini').click({position:{x:width<500?39:60,y:width<500?41:64}})
  await page.waitForTimeout(1500)
  await page.screenshot({path:'../.runtime/v3/valley-night-'+width+'.png'})
  await click('找朋友')
  await page.locator('.resident').last().click()
  await click('进屋看看')
  await page.locator('.house-panel').waitFor()
  await click('出门')
  await page.waitForTimeout(900)
  console.log({width,afterExitHeapMiB:await heap(),errors})
  assert.equal(errors.length,0)
  await page.close()
 }
}finally{await browser.close()}

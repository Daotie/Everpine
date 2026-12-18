import { test,expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const draft=readFileSync(new URL('../src/ops/december.txt',import.meta.url),'utf8').trim()
const before=!!process.env.NOTICE_BASELINE
test.use({serviceWorkers:'block'})
for(const [width,height] of [[1799,1261],[1280,720],[390,844],[320,568],[667,320],[740,320]]){
 test('Long news on '+width+'×'+height,async({page,baseURL},info)=>{
  await page.setViewportSize({width,height})
  let news=draft
  await page.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin!==baseURL)return route.abort()
   if(!url.pathname.startsWith('/api/'))return route.continue()
   return route.fulfill({json:url.pathname==='/api/site-status'?{announcement:news}:url.pathname==='/api/health'?{ok:true,now:Math.floor(Date.now()/1000)}:{enabled:false}})
  })
  const popup=page.locator('.ep-popup')
  const center=page.locator('.notices')
  async function check(root,label){
   await expect(root.locator('.news-letter')).toContainText('愿每一份心意')
   await page.evaluate(()=>document.fonts.ready)
   const sizes=await root.evaluate(el=>[el,...el.querySelectorAll('.news-letter,.news-letter small,.news-scroll,.notice-row')].map(e=>[e.className||e.localName,e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight,getComputedStyle(e).whiteSpace]))
   console.log(width,label,JSON.stringify(sizes))
   await page.screenshot({path:info.outputPath(label+'.png'),animations:'disabled'})
   if(before)return
   for(const [name,w,sw] of sizes)expect(sw,name).toBeLessThanOrEqual(w+1)
   const rect=await root.boundingBox()
   expect(rect.y+rect.height).toBeLessThanOrEqual(height+1)
   const scroller=root===center?center:popup.locator('.news-scroll')
   await expect(scroller).toHaveCSS('scrollbar-width','none')
   if(root===popup){
    await popup.getByRole('button',{name:'继续阅读'}).click()
    await expect.poll(()=>scroller.evaluate(e=>e.scrollTop)).toBeGreaterThan(5)
   }
   await scroller.focus()
   await page.keyboard.press('End')
   await expect(root.locator('.news-letter small')).toBeInViewport()
   const summary=root.locator('.news-letter summary')
   await summary.click()
   await expect(root.locator('details[open]')).toBeVisible()
   await scroller.focus()
   await page.keyboard.press('End')
   if(root===center){
    const header=await center.locator('h2').boundingBox()
    const close=await page.locator('dialog[open] .dismiss').boundingBox()
    expect(header.y+header.height).toBeGreaterThanOrEqual(close.y+close.height)
    await expect(center.locator('h2')).toHaveCSS('position','sticky')
   }
   await expect(root.locator('.news-letter')).toContainText('举报')
   await expect.poll(()=>root.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
   await page.screenshot({path:info.outputPath(label+'-bottom.png'),animations:'disabled'})
  }
  await page.goto('/')
  await check(popup,'popup')
  await popup.getByRole('button',{name:'通知中心'}).click()
  await check(center,'center')
  if(before)return
  await center.getByRole('button',{name:'标为已读',exact:true}).click()
  await page.reload()
  await expect(page.getByRole('button',{name:'冬枝空间',exact:true})).toBeVisible()
  await expect(popup).toHaveCount(0)
  news=draft+'\n\n'+'X'.repeat(390)
  await page.reload()
  await check(popup,'new')
  await popup.getByRole('button',{name:'稍后提醒'}).click()
  await expect(popup).toHaveCount(0)
  await expect(page.locator('.notice-dot')).toBeVisible()
 })
}

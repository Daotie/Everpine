import {test,expect} from '@playwright/test'
import {masteryKey} from '../src/town/mastery.ts'
import {newShop,shopKey} from '../src/town/bakery.ts'

const village={slug:'v-0000000001',name:'初雪小径',visibility:'public',year:2026,memberCount:1,plotCount:1,theme:'alpine',ceremonyAt:null}
const trees=[{slot:0,style:1,nickname:'远山',wishCount:0,canVisit:true,role:'creator',look:{wall:0,roof:0,door:0,garden:0,paper:0,floor:0,light:0}}]
test.use({launchOptions:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']},isMobile:true,hasTouch:true,viewport:{width:320,height:568},serviceWorkers:'block'})

test('Challenge completion and bakery milestones survive a return to the town',async({page},info)=>{
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('/api/villages/')?{trees,village,pendingMembers:[],callerRole:'visitor'}:{}}))
 await page.goto('/v/'+village.slug,{waitUntil:'domcontentloaded'})
 const tap=name=>page.getByRole('button',{name,exact:true}).tap()
 const open=async()=>{
  await tap('小镇生活')
  await page.locator('.t-sheet .resident').filter({hasText:'麦香面包店'}).tap()
 }
 const prefix=masteryKey(village.slug,null)
 const stamp=id=>page.evaluate(k=>localStorage.getItem(k),prefix+id)
 const game=page.locator('.life-game')
 const cocoa=page.locator('[data-game="cocoa"]')
 const sheet=page.locator('.t-sheet')
 const fits=async()=>expect(await sheet.evaluate(el=>el.clientWidth>=el.scrollWidth&&[...el.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1))).toBe(true)
 await open()
 await cocoa.tap()
 await expect(game.locator('label')).toHaveCount(3)
 for(const label of await game.locator('label').all()){
  await label.locator('input').fill((await label.innerText()).split('目标 ')[1])
 }
 await tap('搅拌')
 await expect(game.locator('.life-win')).toBeVisible()
 expect(await stamp('cocoa')).toBeNull()
 await tap('三关挑战')
 for(let stage=1;stage<=3;stage++){
  const [total,both,diff]=(await game.locator('p').first().innerText()).match(/\d+/g).map(Number)
  const amounts=[(both+diff)/2,(both-diff)/2,total-both]
  for(const [i,n] of amounts.entries())await game.locator('input').nth(i).fill(String(n))
  await tap('搅拌')
  await expect(game.locator('.life-win')).toBeVisible()
  expect(await stamp('cocoa')).toBe(stage===3?'1':null)
  if(stage<3)await tap('下一关')
 }
 await tap('回到活动')
 await expect(cocoa).toContainText('挑战通关')
 await fits()
 const shop={...newShop(),day:2,record:4,coins:55}
 await page.evaluate(([k,v])=>localStorage.setItem(k,v),[shopKey(village.slug,null),JSON.stringify(shop)])
 await page.locator('.t-shop').tap()
 await expect(page.locator('.bake')).toContainText('第 2 天')
 expect(await stamp('bakery')).toBe('1')
 await page.reload({waitUntil:'domcontentloaded'})
 await open()
 await expect(cocoa).toContainText('挑战通关')
 await expect(page.locator('.t-shop')).toContainText('首日达标')
 await fits()
 await tap('冬日手帐')
 await expect(sheet).toHaveCSS('scrollbar-width','none')
 await expect(page.locator('.achievements')).toContainText('1 / 22 项 · 面包店首日达标')
 await expect(page.locator('.summary')).toContainText('1 / 25')
 await page.locator('.line .stop').filter({hasText:'麦香面包店'}).tap()
 expect(await page.locator('.line .stop .journal-toggle').evaluateAll(arrows=>arrows.every(el=>{
  const btn=el.closest('button').getBoundingClientRect(),icon=el.getBoundingClientRect()
  return icon.top>=btn.top&&icon.bottom<=btn.bottom&&icon.right<=btn.right&&icon.left>=btn.left
 }))).toBe(true)
 await expect(page.locator('.task').filter({hasText:'调热可可'})).toContainText('挑战通关')
 await fits()
 await page.screenshot({path:info.outputPath('journal-mastery.png')})
 await page.locator('.task').filter({hasText:'调热可可'}).scrollIntoViewIfNeeded()
 await page.screenshot({path:info.outputPath('journal-detail.png')})
 await sheet.focus()
 await page.keyboard.press('End')
 await expect(page.getByRole('button',{name:'合上手帐'})).toBeInViewport()
 expect(await sheet.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
 await tap('合上手帐')
 await expect(page.locator('.t-shop')).toBeVisible()
 expect(errors).toEqual([])
})

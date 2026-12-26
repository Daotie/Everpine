import { test,expect } from '@playwright/test'
import { bread,spreads,shopKey } from '../src/town/bakery.ts'
const village={slug:'v-0000000001',name:'初雪小径',visibility:'public',year:2026,memberCount:1,plotCount:1,theme:'alpine',ceremonyAt:null}
const trees=[{slot:0,style:1,nickname:'远山',wishCount:0,canVisit:true,role:'creator',look:{wall:0,roof:0,door:0,garden:0,paper:0,floor:0,light:0}}]
const key=shopKey(village.slug,null)
test.use({launchOptions:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']},isMobile:true,hasTouch:true,viewport:{width:390,height:844},serviceWorkers:'block'})
async function enterShop(page,raw){
 await page.route('**/api/villages/**',r=>r.fulfill({json:{village,trees,callerRole:'visitor',pendingMembers:[]}}))
 await page.route('**/api/site-status',r=>r.fulfill({json:{}}))
 if(raw!==undefined)await page.addInitScript(([k,d])=>localStorage.setItem(k,d),[key,raw])
 await page.goto('/v/'+village.slug)
 await enter(page)
}
async function enter(page){
  const tap=async name=>page.getByRole('button',{name,exact:true}).tap()
  await tap('小镇生活')
  await page.locator('.t-sheet .resident').filter({hasText:'麦香面包店'}).tap()
  await page.locator('.t-shop').tap()
  await expect(page.locator('.bake')).toBeVisible()
}
const item=(page,id)=>page.locator('.counter [data-item="'+id+'"]')
const data=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
async function tapPair(page,from,to){
 await item(page,from).tap()
 await item(page,to).tap()
}
// Send real touch events through Chromium. Hit the visible prop at its current
// location, even after the counter resizes or the line of guests moves.
async function gestures(page){
 const client=await page.context().newCDPSession(page)
 const touch=(type,point)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]})
 async function center(id){
  const target=item(page,id)
  await expect(target).toBeVisible()
  const b=await target.boundingBox()
  return {x:b.x+b.width/2,y:b.y+b.height/2}
 }
 return async(from,to,{cancel=false,holding}={})=>{
  const start=await center(from)
  await touch('touchStart',start)
  const end=await center(to)
  await touch('touchMove',{x:(start.x+end.x)/2,y:(start.y+end.y)/2})
  await touch('touchMove',end)
  if(from.startsWith('jam-')&&to==='plate'){
   const counter=await page.locator('.counter').boundingBox()
   for(const dx of [.035,.07])await touch('touchMove',{x:end.x+dx*counter.width,y:end.y})
  }
  if(holding)await holding()
  await touch(cancel?'touchCancel':'touchEnd')
 }
}
test('Guest can run a bakery and resume after an interruption',async({page},info)=>{
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const tap=async name=>page.getByRole('button',{name,exact:true}).tap()
 const shift=page.locator('.bake')
 // A slow GPU or a screenshot must not consume the six-second pickup window.
 // Keep touch input real, advance the shift's animation frames explicitly,
 // and restore the live clock while loading the town after each reload.
 await page.clock.install()
 const stopClock=async()=>page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+5000)))
 const pauseShift=async()=>{
  await tap('暂停营业')
  await expect(shift.locator('.brief')).toContainText('已暂停')
 }
 const waitInLine=async millis=>{
  // Skip idle time in steps shorter than the background-tab pause threshold.
  while(millis>0){
   const step=Math.min(500,millis)
   await page.clock.fastForward(step)
   millis-=step
  }
 }
 const bake=async()=>{
  await expect(shift.locator('.oven')).toContainText('烤制')
  await page.clock.runFor(4200)
  await expect(shift.locator('.oven.ready')).toBeVisible()
 }
 const shot=async label=>{
  await page.clock.runFor(80)
  await page.screenshot({path:info.outputPath(label+'.png')})
  const sizes=await page.locator('.t-bakery').evaluate(el=>[el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight])
  console.log(label,sizes)
  expect(sizes[1]).toBeLessThanOrEqual(sizes[0]+1)
 }
 await enterShop(page)
 await expect(shift.locator('canvas')).toBeVisible()
 await stopClock()
 await shot('menu')
 await tap('开始营业')
 const drag=await gestures(page)
 await drag('dough-0','oven-0')
 await item(page,'pot').tap()
 await shot('baking')
 await bake()
 await drag('oven-0','plate')
 await expect(shift.locator('.tray')).toContainText(bread[0])
 await drag('jam-0','plate')
 await expect(shift.locator('.tray')).toContainText(spreads[0])
 await drag('plate','guest-1')
 await expect(shift).toContainText('出餐 1 / 3')
 await pauseShift()
 await page.clock.resume()
 await page.reload()
 await enter(page)
 await expect(shift).toContainText('出餐 1 / 3')
 await stopClock()
 await tap('继续营业')
 for(let i=0;i<2;i++){
  const saved=await data(page)
  const order=saved.shift.orders[0]
  await drag('dough-'+order.recipe,'oven-0')
  if(order.drink&&!saved.shift.cups)await item(page,'pot').tap()
  await bake()
  await drag('oven-0','plate')
  await expect(shift.locator('.tray')).toContainText(bread[order.recipe])
  if(order.drink){
   await expect(shift.locator('.pot.ready')).toBeVisible()
   await drag('pot','cup')
   expect((await data(page)).shift.drink).toBe(true)
  }
  await drag('jam-'+order.topping,'plate')
  await expect(shift.locator('.tray')).toContainText(spreads[order.topping])
  await shot('serve-'+i)
  await drag('plate','guest-'+order.id)
  await expect(shift).toContainText('出餐 '+(i+2)+' / 3')
 }
 await pauseShift()
 await page.setViewportSize({width:320,height:568})
 await shot('paused')
 await tap('继续营业')
 await waitInLine(20500)
 await shift.locator('.ticket').nth(2).waitFor()
 for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
  await page.setViewportSize({width,height})
  await page.waitForTimeout(240)
  await shot('rush-'+width)
  await expect(shift.locator('.counter')).toBeInViewport({ratio:.99})
 }
 await waitInLine(43000)
 await expect(shift.locator('.receipt')).toBeVisible()
 await shot('result')
 const settled=await data(page)
 expect(settled.day).toBe(2)
 expect(settled.coins).toBeGreaterThanOrEqual(36)
 const warmer=shift.locator('[data-station="1"]')
 await warmer.tap()
 await expect(shift.locator('.workshop')).toHaveAttribute('data-gear','010')
 expect((await data(page)).coins).toBe(settled.coins)
 await tap('取消预览')
 await expect(shift.locator('.workshop')).toHaveAttribute('data-gear','000')
 await warmer.tap()
 await shift.locator('.wrench').tap()
 expect((await data(page)).coins).toBe(settled.coins-36)
 expect((await data(page)).tools[1]).toBe(true)
 await page.clock.resume()
 await page.reload()
 await enter(page)
 await expect(shift).toContainText('已安装')
 await expect(shift).toContainText('同行客人')
 await stopClock()
 await tap('开始营业')
 await expect(shift.locator('.pair')).toHaveCount(2)
 await page.setViewportSize({width:320,height:568})
 await shot('pair-ready')
 const second=(await data(page)).shift.orders[1]
 await tapPair(page,'dough-'+second.recipe,'oven-0')
 await item(page,'pot').tap()
 await bake()
 await tapPair(page,'oven-0','plate')
 await expect(shift.locator('.pot.ready')).toBeVisible()
 await tapPair(page,'pot','cup')
 await tapPair(page,'jam-'+second.topping,'plate')
 await tapPair(page,'plate','guest-'+second.id)
 await expect(shift.locator('.pair')).toContainText('+8币')
 await shot('pair-bonus')
 await pauseShift()
 await tap('返回麦香面包店')
 await expect(page.locator('.t-shop')).toContainText('首日达标')
 expect(errors).toEqual([])
})

test('Cancelled counter gestures leave the food intact and delivery persists across tabs',async({page,context},info)=>{
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await enterShop(page)
 const tap=async name=>page.getByRole('button',{name,exact:true}).tap()
 await tap('开始营业')
 const drag=await gestures(page)
 await drag('dough-1','oven-0',{cancel:true})
 await drag('dough-0','oven-0')
 expect((await data(page)).shift.ovens[0].recipe).toBe(0)
 await item(page,'pot').tap()
 expect((await data(page)).shift.brewing).toBeGreaterThan(0)
 await expect(page.locator('.oven.ready')).toBeVisible()
 await drag('oven-0','plate')
 await drag('jam-1','plate',{cancel:true})
 await expect(page.locator('.tray')).not.toContainText(spreads[1])
 await drag('jam-0','plate')
 await item(page,'plate').tap()
 await expect(page.locator('.shift')).toContainText('出餐 0 / 3')
 await item(page,'plate').tap()
 const aiming=()=>expect(page.locator('.ticket.aiming[data-order="1"]')).toHaveCount(1)
 await drag('plate','guest-1',{cancel:true,holding:aiming})
 await expect(page.locator('.ticket.aiming')).toHaveCount(0)
 await expect(page.locator('.tray')).toContainText(bread[0])
 await expect(page.locator('.tray')).toContainText(spreads[0])
 await drag('plate','guest-1',{holding:async()=>{
  await aiming()
  await page.screenshot({path:info.outputPath('handoff.png')})
 }})
 await expect(page.locator('.shift')).toContainText('出餐 1 / 3')
 await tap('暂停营业')
 const other=await context.newPage()
 await enterShop(other)
 await other.getByRole('button',{name:'继续营业'}).tap()
 await tapPair(other,'dough-1','oven-0')
 expect((await data(other)).shift.ovens[0].recipe).toBe(1)
 await expect(page.locator('.bake')).toContainText('另一页更新')
 await other.getByRole('button',{name:'暂停营业'}).tap()
 await other.close()
 await page.getByText('载入最新记录').tap()
 await tap('继续营业')
 await expect(page.locator('.oven.ready')).toBeVisible()
 await tapPair(page,'oven-0','plate')
 await expect(page.locator('.tray')).toContainText(bread[1])
 expect(errors).toEqual([])
})

test('Unreadable local data stays intact while a temporary game remains playable',async({page})=>{
 await enterShop(page,'{old')
 await expect(page.locator('.bake')).toContainText('无法使用本机存档')
 await page.getByRole('button',{name:'开始营业'}).tap()
 await tapPair(page,'dough-1','oven-0')
 await expect(page.locator('.oven.ready')).toBeVisible()
 await page.getByRole('button',{name:'暂停营业'}).tap()
 expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe('{old')
})

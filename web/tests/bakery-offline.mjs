import {chromium,expect} from '@playwright/test'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {newShop,start,shopKey} from '../src/town/bakery.ts'
const file=pathToFileURL(process.argv[2]?resolve(process.argv[2]):resolve(import.meta.dirname,'../../../麦香面包店.html')).href
const key=shopKey('offline-preview',null)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[]
async function open(shop,width=1366,height=840){
 const page=await browser.newPage({offline:true,viewport:{width,height},hasTouch:true})
 page.setDefaultTimeout(12000)
 page.on('pageerror',err=>errors.push(err.message))
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,80))})
 await page.goto(file)
 if(shop){
  await page.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,shop])
  await page.reload()
 }
 const shot=async label=>page.screenshot({path:resolve(import.meta.dirname,'../../.runtime/worktop-'+label+'.png')})
 const item=id=>page.locator('[data-item="'+id+'"]')
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const data=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 const drag=async(a,b,smear=false,hold)=>{
  const center=async id=>{const box=await item(id).boundingBox();return {x:box.x+box.width*.5,y:box.y+box.height*.5}}
  const p=await center(a),q=await center(b)
  await page.mouse.move(p.x,p.y)
  await page.mouse.down()
  await page.mouse.move(q.x,q.y,{steps:2})
  if(smear)await page.mouse.move(q.x+(await page.locator('.counter').boundingBox()).width*.074,q.y,{steps:2})
  if(hold)await hold()
  await page.mouse.up()
  console.log(a,b,await page.locator('.hint').innerText())
 }
 return {page,shot,item,click,data,drag}
}
try{
 {
  const shop=newShop()
  shop.coins=126
  const {page,shot,data,click}=await open(shop,390,844)
  const station=i=>page.locator('[data-station="'+i+'"]')
  const wrench=page.locator('.wrench')
  const gear=()=>page.locator('.workshop').getAttribute('data-gear')
  await station(0).tap()
  await expect(page.locator('.oven')).toHaveCount(2)
  await shot('preview')
  assert.equal((await data()).coins,126)
  await page.keyboard.press('Escape')
  expect(await gear()).toBe('000')
  await expect(station(0)).toBeFocused()
  await station(0).tap()
  await wrench.dragTo(station(1))
  assert.equal((await data()).coins,126)
  await wrench.dragTo(station(0))
  await expect(wrench).toHaveCount(0)
  assert.equal((await data()).coins,78)
  await station(1).press('Enter')
  await wrench.press('Enter')
  assert.equal((await data()).coins,42)
  await station(2).tap()
  await page.setViewportSize({width:568,height:320})
  await expect(wrench).toBeInViewport({ratio:.99})
  await expect(station(2)).toBeInViewport({ratio:.99})
  await shot('upgrade-short')
  await wrench.tap()
  assert.equal((await data()).coins,0)
  await page.reload()
  expect(await gear()).toBe('111')
  for(const [width,height] of [[320,568],[390,844],[844,390],[1366,840]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(170)
   await shot('gear-'+width)
   const sizes=await page.locator('.spot').evaluateAll(all=>all.map(el=>[el.clientWidth,el.clientHeight,el.scrollWidth]))
   assert(sizes.every(([w,h,sw])=>w>=44&&h>=44&&sw<=w+1))
  }
  await station(2).tap()
  await expect(wrench).toHaveCount(0)
  await click('开始营业')
  await expect(page.locator('.spot')).toHaveCount(0)
  await expect(page.locator('.oven')).toHaveCount(2)
  await click('暂停营业')
  await expect(page.locator('.spot')).toHaveCount(0)
  await page.close()
  console.log('PASS preview, cancel, wrong drop, drag install, keyboard and touch, exact balance, persistence, no mid-shift changes')
 }
 {
  const {page}=await open(newShop(),320,568)
  await page.locator('[data-station="1"]').tap()
  await expect(page.locator('.fitting')).toContainText('还差 36 松果币')
  await expect(page.locator('.wrench')).toHaveCount(0)
  await page.close()
  console.log('PASS zero balance')
 }
 {
  const {page,shot,item,click,data,drag}=await open()
  await expect(page.locator('.bake canvas')).toBeVisible()
  await page.waitForTimeout(600)
  await shot('menu')
  await click('开始营业')
  await page.waitForTimeout(800)
  await shot('open')
  await drag('dough-0','oven-0')
  await item('pot').click()
  await expect(page.locator('.oven.ready')).toBeVisible()
  await drag('oven-0','plate')
  await drag('jam-0','plate',true,()=>shot('spread'))
  await drag('plate','bin')
  await click('保留')
  assert.equal((await data()).shift.plate,0)
  await drag('plate','guest-1')
  await expect(page.locator('.shift')).toContainText('出餐 1 / 3')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('.shift')).toContainText('出餐 1 / 3')
  await click('继续营业')
  const order=(await data()).shift.orders[0]
  await drag('dough-'+order.recipe,'oven-0')
  await expect(page.locator('.oven.ready')).toBeVisible()
  await drag('oven-0','plate')
  await drag('cup','plate')
  assert.equal((await data()).shift.drink,true)
  await drag('cup','pot')
  assert.equal((await data()).shift.drink,false)
  await drag('cup','plate')
  await drag('jam-'+order.topping,'plate',true)
  await expect(item('plate')).toContainText('可可')
  await drag('plate','guest-'+order.id)
  await expect(page.locator('.shift')).toContainText('出餐 2 / 3')
  await page.close()
  console.log('PASS offline kitchen, pointer gestures, discard cancellation, beverage, reload and serving twice')
 }
 {
  const shop=newShop()
  shop.tools=[true,true,true]
  shop.day=2
  start(shop)
  const {page,shot,item,click,drag,data}=await open(shop,1280,790)
  await page.emulateMedia({reducedMotion:'reduce'})
  await click('继续营业')
  const [a,b]=shop.shift.orders
  await drag('dough-'+a.recipe,'oven-1')
  await item('pot').click()
  await drag('dough-'+b.recipe,'oven-0')
  await expect(page.locator('.oven.ready')).toHaveCount(2)
  await drag('oven-1','plate')
  if(a.drink)await drag('cup','plate')
  await drag('jam-'+a.topping,'plate',true)
  await shot('pair')
  await drag('plate','guest-'+a.id)
  await drag('oven-0','plate')
  if(b.drink)await drag('pot','cup')
  await drag('jam-'+b.topping,'plate',true)
  await drag('plate','guest-'+b.id)
  assert.equal((await data()).shift.served,2)
  await expect(page.locator('.hint')).toContainText('同行加奖')
  await page.close()
  console.log('PASS day two, parallel baking in selected ovens, two orders, paired delivery bonus')
 }
 {
  const {page,shot,click,item}=await open(null,390,844)
  await click('开始营业')
  await page.locator('.bakery-stage').evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
  await expect(page.locator('.counter.flat')).toBeVisible()
  const keypress=async id=>item(id).press('Enter')
  await keypress('dough-0')
  await keypress('oven-0')
  await expect(page.locator('.oven.ready')).toBeVisible()
  await keypress('oven-0')
  await keypress('plate')
  await keypress('jam-0')
  await keypress('plate')
  await shot('flat')
  await keypress('plate')
  await keypress('guest-1')
  await expect(page.locator('.shift')).toContainText('出餐 1 / 3')
  await page.close()
  console.log('PASS WebGL loss, keyboard handoff')
 }
 // Force one change in the queue while holding the plate, without changing production timing.
 for(const leaving of [false,true]){
  const shop=newShop()
  start(shop)
  const f=shop.shift
  f.plate=0
  f.topping=0
  if(leaving)f.orders[0].left=2.8
  else f.arrival=2.8
  const {page,click,drag,data}=await open(shop,700,600)
  await page.emulateMedia({reducedMotion:'reduce'})
  await click('继续营业')
  await drag('plate','guest-1',false,async()=>{
   await expect(page.locator('.ticket.aiming')).toBeVisible()
   await expect(page.locator('[data-order="2"]')).toBeVisible()
  })
  const current=(await data()).shift
  assert.equal(current.served,leaving?0:1)
  assert.equal(current.plate,leaving?0:-1)
  await page.close()
 }
 console.log('PASS guest arriving during drag, intended guest leaving during drag, no reassignment')
 assert.deepEqual(errors,[])
 console.log('PASS no page errors or HTTP traffic')
}finally{await browser.close()}

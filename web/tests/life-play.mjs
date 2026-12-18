// Run with node web/tests/life-play.mjs. Only serve the isolated game component.
import {route,harvest} from './life-solvers.mjs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'

const harness = `<!doctype html><meta charset="utf-8"><style>.t-game *{animation:none!important;transition:none!important}</style><main class="t-game"><div class="t-scrim"><section class="t-sheet"><div id="game"></div></section></div></main>
<script type="module">
import {createApp, h} from 'vue'
import '/src/town/game.css'
import LifeGame from '/src/town/LifeGame.vue'
import {book, games} from '/src/town/life.ts'
let app
window.play = game => {
  app?.unmount()
  let seed = 127
  Math.random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  window.events = []
  app = createApp(() => h(LifeGame, {
    game, onMastered: () => events.push('mastered'), onWon: prize => events.push(prize), onBack: () => events.push('back')
  }))
  app.mount('#game')
}
window.catalog = games.map(id => [id, book[id][1], book[id][3]])
</script>`

const server = await createServer({
  root:fileURLToPath(new URL('../',import.meta.url)), configFile:false, publicDir:false,
  cacheDir:'node_modules/.vite-life-play',
  server:{host:'127.0.0.1',port:0,hmr:false}, optimizeDeps:{include:['vue'],noDiscovery:true},
  plugins:[vue(), {
    name:'life-harness',
    configureServer(vite) {
      vite.middlewares.use(async (req,res,next) => {
        if (req.url !== '/life.html') return next()
        try {
          res.setHeader('Content-Type','text/html')
          res.end(await vite.transformIndexHtml(req.url,harness))
        } catch (error) { next(error) }
      })
    }
  }]
})

async function solve(page,id) {
  const el = selector => page.locator(selector)
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const wait = ms => page.clock.runFor(ms)
  const action = el('.life-game > button')
  const grid = el('.life-grid button')
  const center = () => el('.life-meter i').evaluate(node =>
    parseFloat(node.style.left) + parseFloat(node.style.width)/2)
  switch (id) {
    case 'toast':
      await action.click()
      for (let side=0;side<2;side++) {
        await wait(Math.round(await center()*34))
        await action.click()
      }
      break
    case 'wood':
    case 'curl':
      for (let n=0;n<(id==='wood'?3:1);n++) {
        await action.hover()
        await page.mouse.down()
        await wait(Math.round(await center()*17))
        await page.mouse.up()
      }
      break
    case 'kettle':
      await action.click()
      for (let n=0;n<5;n++) {
        await action.click()
        await wait(640)
      }
      break
    case 'fish':
      await action.click()
      await action.click()
      assert.match(await el('p[role=status]').innerText(),/提早/)
      await action.click()
      for (let t=0;t<5200 && !await el('.fishing.bite').count();t+=200) await wait(200)
      assert.equal(await el('.fishing.bite').count(),1)
      await action.click()
      break
    case 'beat':
      await action.click()
      for (let n=0;n<4;n++) {
        await wait(n?1500:750)
        await action.click()
      }
      break
    case 'tune': {
      await action.click()
      const notes = []
      for (let n=0;n<5;n++) {
        await wait(n?640:160)
        const lit = el('button[aria-pressed=true]')
        assert.equal(await lit.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 223, 154)')
        notes.push(await lit.innerText())
      }
      await wait(640)
      for (const note of notes) await click(note)
      break
    }
    case 'dough':
      for (let n=0;n<4;n++) {
        await click('左压')
        await click('右压')
      }
      await click('对折')
      break
    case 'order':
    case 'yarn':
    case 'wreath': {
      const order = (await el('.life-sample').innerText()).trim().split(/\s+/)
      if (id==='wreath') order.reverse()
      for (const key of order) await click(key)
      break
    }
    case 'parcel':
      for (let n=0;n<5;n++) await click((await el('.life-sample').innerText()).split(' ')[1].trim())
      break
    case 'lens':
    case 'cocoa':
      await action.click()
      assert.equal(await el('.life-win').count(),0)
      for (const label of await el('label').all()) {
        const goal = Number((await label.innerText()).split('目标 ')[1])
        await label.locator('input').fill(String(goal))
      }
      await action.click()
      break
    case 'berry':
      await clickFirst('🟢')
      for (let n=0;n<5;n++) await clickFirst('🔴')
      break
    case 'bells':
      for (let n=0;n<4 && await grid.count();n++) {
        const keys = await grid.allInnerTexts()
        if (keys[n]===String(n+1)) continue
        await grid.nth(n).click()
        await click(String(n+1))
      }
      break
    case 'stars':
      for (let n=1;n<=7;n++) await click(String(n))
      break
    case 'tracks':
    case 'compass':
    case 'trail':
      await click('←')
      assert.match(await el('small').innerText(),/0 步/)
      for (const arrow of id==='trail'?'→↓':'→↓→→↓→↓↓') await click(arrow)
      break
    case 'match':
      // Try unmatched partners in order, waiting for mismatches to turn over.
      for (let i=0;i<8;i++) {
        if (await grid.nth(i).isDisabled()) continue
        for (let j=i+1;j<8;j++) {
          if (await grid.nth(j).isDisabled()) continue
          await grid.nth(i).click()
          await grid.nth(j).click()
          if (await el('.life-win').count()) return
          if (await grid.nth(i).isDisabled()) break
          await wait(864)
        }
      }
      break
    case 'light': {
      // Solve from the visible lamps, independently of the game's toggle function.
      const lamps = (await grid.allInnerTexts()).map(s => s==='✦')
      for (let mask=0;mask<512;mask++) {
        const clicks = lamps.map((_,i)=>i).filter(i=>mask & (1<<i))
        if (!lamps.every((on,i)=>clicks.reduce((lit,j)=>
          Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1 ? !lit : lit,on))) continue
        for (const i of clicks) await grid.nth(i).click()
        return
      }
      assert.fail('No solution for lamps')
      break
    }
    default: assert.fail('Missing playthrough for '+id)
  }
  function clickFirst(text) { return grid.filter({hasText:text}).first().click() }
}

async function challenge(page,id,l){
 const el=sel=>page.locator(sel)
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const wait=ms=>page.clock.runFor(ms)
 const action=el('.life-game > button')
 const grid=el('.life-grid button')
 const center=()=>el('.life-meter i').evaluate(node=>parseFloat(node.style.left)+parseFloat(node.style.width)/2)
 const info=await el('.life-game>p').first().innerText()
 switch(id){
  case 'toast':
   await action.click()
   for(let n=0;n<2;n++){
    await wait(Math.round(await center()*(34-3*l)))
    await action.click()
   }
   break
  case 'wood':case 'curl':
   for(let n=0;n<(id==='wood'?3:l+1);n++){
    await action.focus()
    await page.keyboard.down('Space')
    await wait(Math.round(await center()*17))
    await page.keyboard.up('Space')
   }
   break
  case 'kettle':case 'fish':
   await action.click()
   if(id==='fish'){
    for(let n=0;n<26&&!await el('.fishing.bite').count();n++)await wait(200)
    await action.click()
   }
   for(let n=0;n<90&&!await el('.life-win').count();n++){
    const v=await el('.life-meter b').evaluate(b=>parseFloat(b.style.left))
    if(v<52)await action.click()
    await wait(100)
   }
   break
  case 'beat':{
   await action.click()
   let t=0
   for(let n=0;n<4+l*2;n++){
    const next=Math.round((n+await center()/100)*(1500-120*l))
    await wait(next-t);t=next;await action.click()
   }
   break
  }
  case 'dough':case 'order':case 'yarn':case 'wreath':{
   const keys=await el('.study span').allInnerTexts()
   if((id==='wreath'||id==='yarn')&&info.includes('右往左'))keys.reverse()
   if(id==='order'&&l!==1)keys.sort()
   if(id==='order'&&l===3)keys.reverse()
   if((id==='yarn'||id==='wreath')&&l===3){
    for(let i=0;i<keys.length;i++)keys[i]=keys[i]==='★'?'♥':keys[i]==='♥'?'★':keys[i]
   }
   await click('记好了')
   for(const k of keys)await click(k.replace(/^\d号 /,''))
   break
  }
  case 'tune':{
   await action.click()
   const keys=[]
   for(let n=0;n<5+l;n++){
    await wait(n?640:128)
    keys.push(await el('button[aria-pressed=true]').innerText())
   }
   await wait(640)
   if(l!==1)keys.reverse()
   for(const k of keys)await click(k)
   break
  }
  case 'bells':{
   const keys=await grid.allInnerTexts()
   for(let pos=0;pos<5;pos++){
    for(let j=keys.indexOf(String(pos+1));j>pos;j--){
     await grid.nth(j).click()
     await grid.nth(j-1).click()
     ;[keys[j],keys[j-1]]=[keys[j-1],keys[j]]
    }
   }
   break
  }
  case 'match':{
   const known=new Map()
   for(let i=0;i<8;i++){
    if(await grid.nth(i).isDisabled())continue
    await grid.nth(i).click()
    const first=await grid.nth(i).innerText()
    if(known.has(first)){await grid.nth(known.get(first)).click();continue}
    known.set(first,i)
    let j=i+1
    while(await grid.nth(j).isDisabled())j++
    await grid.nth(j).click()
    if(await el('.life-win').count())break
    if(await grid.nth(i).isDisabled()){i=j;continue}
    const other=await grid.nth(j).innerText()
    await wait(864)
    if(known.has(other)){
     await grid.nth(known.get(other)).click()
     await grid.nth(j).click()
    }else known.set(other,j)
    i=j
   }
   break
  }
  case 'cocoa':case 'lens':{
   const [a,b,c]=info.match(/\d+/g).map(Number)
   const values=id==='cocoa'?[(b+c)/2,(b-c)/2,a-b]:[(a-b)/2,(a+b)/2]
   for(const [i,n] of values.entries())await el('input').nth(i).fill(String(n))
   await action.click()
   break
  }
  case 'parcel':{
   for(let n=0;n<5;n++){
    const key=new Map((await el('.postal-key span').allInnerTexts()).map(s=>s.split(' ')))
    await click(key.get((await el('.life-sample').innerText()).split(' ')[1]))
   }
   break
  }
  case 'stars':{
   const positions=await el('.life-stars button').evaluateAll(nodes=>nodes.map(el=>el.style.left))
   await click('记好了')
   for(const left of positions)await el('.life-stars button[style*="left: '+left+';"]').click()
   break
  }
  case 'tracks':case 'trail':case 'compass':{
   const before=await el('.life-map span').allInnerTexts()
   await click('重试本关')
   assert.deepEqual(await el('.life-map span').allInnerTexts(),before)
   for(const key of route(before,id==='trail'))await click(key)
   break
  }
  case 'berry':{
   const berries=(await grid.allInnerTexts()).map(val=>val==='🔴'?1:val==='🟢'?0:-1)
   for(const i of harvest(berries))await grid.nth(i).click()
   break
  }
  case 'light':await solve(page,id);break
  default:assert.fail('Missing challenge '+id)
 }
}

let browser
try {
  await server.listen()
  const origin = server.resolvedUrls.local[0]
  browser = await chromium.launch({channel:'msedge',headless:true})
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>route.request().url().startsWith(origin) ? route.continue() : route.abort())
  await page.clock.install({time:new Date('2026-12-01T00:00:00Z')})
  await page.clock.pauseAt(new Date('2026-12-01T00:01:00Z'))
  await page.goto(origin+'life.html',{timeout:60000})
  const catalog = await page.evaluate(()=>window.catalog)
  assert.equal(new Set(catalog.map(([id])=>id)).size,22)
  let passed = 0
  for (const [id,title,prize] of catalog) {
    try {
      await page.evaluate(id=>window.play(id),id)
      assert.equal(await page.locator('.life-game strong').innerText(),title)
      assert.ok(await page.locator('.t-sheet').evaluate(el=>el.scrollWidth===el.clientWidth),'horizontal overflow')
      await solve(page,id)
      assert.ok((await page.locator('.life-win').innerText()).includes('「'+prize+'」'))
      await page.getByText('再玩一次',{exact:true}).click()
      assert.equal(await page.locator('.life-win').count(),0)
      await page.getByText('回到活动',{exact:true}).click()
      assert.deepEqual(await page.evaluate(()=>window.events),[prize,'back'])
      console.log('PASS',id,title,prize)
      passed++
    } catch (error) {
      console.error('FAIL',id,error.message,await page.locator('body').innerText())
    }
  }
  console.log(passed+'/'+catalog.length,'completed')
  // Record two additional rule checks separately from the completion count.
  await page.evaluate(()=>window.play('beat'))
  const action = page.locator('.life-game > button')
  await action.click()
  for (const ms of [750,3000,1500,1500]) {
    await page.clock.runFor(ms)
    if (await page.locator('.life-win').count()) break
    await action.click()
  }
  console.log('Beat after hits 1,3,4,5:',await page.evaluate(()=>window.events))
  assert.deepEqual(await page.evaluate(()=>window.events),[])
  await page.evaluate(()=>window.play('curl'))
  const zone = await page.locator('.life-meter i').evaluate(node => ({
    color:getComputedStyle(node).backgroundColor,
    right:parseFloat(node.style.left)+parseFloat(node.style.width)
  }))
  await action.hover()
  await page.mouse.down()
  await page.clock.runFor(Math.round((zone.right-0.5)*17))
  await page.mouse.up()
  console.log('Curl at 0.5 percentage points inside right edge:',zone,await page.evaluate(()=>window.events))
  assert.deepEqual(await page.evaluate(()=>window.events),[catalog.find(([id])=>id==='curl')[2]])
  // A near miss outside the visible band should fail. Keyboard charge must end on keyup.
  await page.evaluate(()=>window.play('curl'))
  await action.focus()
  await page.keyboard.down('Space')
  await page.clock.runFor(Math.round((zone.right+0.5)*17))
  await page.keyboard.up('Space')
  assert.deepEqual(await page.evaluate(()=>window.events),[])
  assert.match(await page.locator('p[role=status]').innerText(),/晚了/)
  await page.keyboard.down('Space')
  await page.clock.runFor(Math.round((zone.right-5)*17))
  await page.keyboard.up('Space')
  assert.equal(await page.locator('.life-win').count(),1)

  // Keep the first log and cancel only the interrupted swing.
  await page.evaluate(()=>window.play('wood'))
  await action.focus()
  await page.keyboard.down('Space')
  const middle = await page.locator('.life-meter i').evaluate(el=>parseFloat(el.style.left)+parseFloat(el.style.width)/2)
  await page.clock.runFor(Math.round(middle*17))
  await page.keyboard.up('Space')
  await action.hover()
  await page.mouse.down()
  await action.dispatchEvent('pointercancel')
  await page.mouse.up()
  assert.match(await page.locator('small').innerText(),/1 \/ 3/)
  assert.match(await page.locator('p[role=status]').innerText(),/取消/)

  // Do not advance the count or run down a deadline while the document is hidden.
  await page.evaluate(()=>window.play('beat'))
  await action.click()
  await page.clock.runFor(750)
  await action.click()
  await action.click()
  assert.match(await page.locator('small').innerText(),/1 \/ 4/)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(8000)
  await page.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByText('继续',{exact:true}).click()
  for(let n=0;n<3;n++) {
    await page.clock.runFor(1500)
    await action.click()
  }
  assert.equal(await page.locator('.life-win').count(),1)
  await page.evaluate(()=>window.play('beat'))
  await action.click()
  await page.clock.runFor(1100)
  assert.match(await page.locator('p[role=status]').innerText(),/漏掉/)

  await page.setViewportSize({width:320,height:568})
  await page.evaluate(()=>window.play('stars'))
  const rects = await page.locator('.life-stars button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().toJSON()))
  for(const [index,box] of rects.entries()) {
    for(const other of rects.slice(index+1)) {
      assert.ok(box.right<=other.left||box.left>=other.right||box.bottom<=other.top||box.top>=other.bottom,'overlapping star controls')
    }
    await page.getByRole('button',{name:String(index+1),exact:true}).tap()
  }
  assert.equal(await page.locator('.life-win').count(),1)
  await page.evaluate(()=>window.play('berry'))
  await page.getByRole('button',{name:'红果'}).first().tap()
  await page.getByRole('button',{name:'青果'}).first().tap()
  assert.match(await page.locator('small').innerText(),/1 \/ 5/)
  assert.equal(await page.getByRole('button',{name:'红果'}).count(),4)

  await page.setViewportSize({width:1280,height:800})
  await page.evaluate(()=>window.play('trail'))
  await page.keyboard.press('ArrowLeft')
  assert.match(await page.locator('p[role=status]').innerText(),/不通/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator('.life-win').count(),1)
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(()=>window.events.at(-1)),'back')
  console.log('PASS keyboard, pause/resume, timing bounds, cancellation, repeat input, touch and narrow layout')
  await page.setViewportSize({width:320,height:640})
  let cleared=0
  for(const [id,title,prize] of catalog){
   try{
    await page.evaluate(id=>window.play(id),id)
    await page.getByText('三关挑战',{exact:true}).tap()
    for(const l of [1,2,3]){
     assert.ok(await page.locator('.t-sheet').evaluate(el=>el.scrollWidth===el.clientWidth),'challenge overflow')
     await challenge(page,id,l)
     assert.equal(await page.locator('.life-win').count(),1)
     assert.deepEqual(await page.evaluate(()=>window.events),l===3?[prize,'mastered']:[])
     if(l<3)await page.getByText('下一关',{exact:true}).click()
     cleared++
    }
    await page.getByText('再玩一次',{exact:true}).click()
    await page.getByText('回练习',{exact:true}).click()
    assert.equal(await page.getByText('三关挑战',{exact:true}).count(),1)
    console.log('PASS challenge',id,title)
   }catch(error){console.error('FAIL challenge',id,error.message,await page.locator('body').innerText())}
  }
  console.log(cleared+'/66 challenge stages')
  assert.equal(cleared,66)
  assert.deepEqual(errors,[])
  assert.equal(passed,catalog.length)
} finally {
  await browser?.close()
  await server.close()
}

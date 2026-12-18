// Run with node web/tests/life-play.mjs. Only serve the isolated game component.
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import vue from '@vitejs/plugin-vue'

const harness = `<!doctype html><meta charset="utf-8"><div id="game"></div>
<script type="module">
import {createApp, h} from 'vue'
import LifeGame from '/src/town/LifeGame.vue'
import {book, games} from '/src/town/life.ts'
let app
window.play = game => {
  app?.unmount()
  let seed = 127
  Math.random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  window.events = []
  app = createApp(() => h(LifeGame, {
    game, onWon: prize => events.push(prize), onBack: () => events.push('back')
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
        notes.push(await el('button[aria-pressed=true]').innerText())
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
      for (let n=0;n<5;n++) await click((await el('.life-sample').innerText()).split(' ')[1])
      break
    case 'lens':
    case 'cocoa':
      await action.click()
      assert.equal(await el('.life-win').count(),0)
      for (const label of await el('label').all()) {
        const goal = Number((await label.innerText()).split('/')[1])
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

let browser
try {
  await server.listen()
  const origin = server.resolvedUrls.local[0]
  browser = await chromium.launch({channel:'msedge',headless:true})
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
  page.setDefaultTimeout(30000)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>route.request().url().startsWith(origin) ? route.continue() : route.abort())
  await page.clock.install({time:new Date('2026-12-01T00:00:00Z')})
  await page.clock.pauseAt(new Date('2026-12-01T00:01:00Z'))
  await page.goto(origin+'life.html')
  const catalog = await page.evaluate(()=>window.catalog)
  assert.equal(new Set(catalog.map(([id])=>id)).size,22)
  let passed = 0
  for (const [id,title,prize] of catalog) {
    try {
      await page.evaluate(id=>window.play(id),id)
      assert.equal(await page.locator('.life-game strong').innerText(),title)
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
  assert.deepEqual(errors,[])
  assert.equal(passed,catalog.length)
} finally {
  await browser?.close()
  await server.close()
}

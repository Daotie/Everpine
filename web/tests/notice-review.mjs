// Run from the workspace with node web/tests/notice-review.mjs.
// Every API response is local and synthetic. No messages or drafts are sent.
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { respondToConfirmation } from './confirm-action.mjs'

const origin=process.env.EVERPINE_TEST_PORT==='8792'?'http://127.0.0.1:8792':'http://127.0.0.1:8791'
const output=resolve(import.meta.dirname,'../../.runtime/v3-polish')
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
let version
async function review(width,height) {
  const context=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Singapore',
    viewport:{width,height},reducedMotion:'no-preference',serviceWorkers:'block',hasTouch:width<600})
  try {
    let news='平安夜晚八点，和朋友一起点亮共生之树。'
    await context.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url())
      if (url.origin===origin && req.method()==='GET') {
        if (!url.pathname.startsWith('/api/')) return r.continue()
        if (url.pathname==='/api/site-status') return r.fulfill({json:{announcement:news}})
        if (url.pathname==='/api/health') return r.fulfill({json:{ok:true,now:Math.floor(Date.now()/1000)}})
        if (url.pathname==='/api/ceremony') return r.fulfill({json:{enabled:false}})
      }
      // Keep externally injected browser scripts offline and record them separately.
      if(url.origin!==origin && req.method()==='GET' && /^\/[A-F0-9-]{36}\/main\.js$/.test(url.pathname)) {
        console.info('Blocked non-site browser script')
        return r.abort()
      }
      errors.push('unexpected request '+req.method()+' '+url.pathname)
      return r.abort()
    })
    const page=await context.newPage()
    page.setDefaultTimeout(45000)
    page.on('pageerror',()=>errors.push('pageerror'))
    page.on('dialog',dialog=>{errors.push('native dialog');void dialog.dismiss()})
    const popup=page.locator('.ep-popup')
    const dot=page.locator('.notice-dot')
    const spaces=page.getByRole('button',{name:'冬枝空间',exact:true})
    const inbox=page.locator('.notices')
    const home=async()=>{
      const [status]=await Promise.all([
        page.waitForResponse(r=>new URL(r.url()).pathname==='/api/site-status'),
        page.goto(origin,{waitUntil:'domcontentloaded'})
      ])
      await status.finished()
      await spaces.waitFor()
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      const src=await page.locator('script[type=module]').getAttribute('src')
      if (!version) version=src
      assert.equal(src,version,'Build changed during capture')
    }
    const shot=async(name,el)=>{
      await page.mouse.move(1,1)
      await page.evaluate(()=>document.fonts.ready)
      await page.waitForTimeout(720)
      await expect(el).toBeVisible()
      assert(await el.evaluate(node=>{
        const rect=node.getBoundingClientRect()
        return rect.left>=-1 && rect.right<=innerWidth+1 && rect.top>=-1 && rect.bottom<=innerHeight+1
          && node.scrollWidth<=node.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1
      }),name+' geometry')
      await page.screenshot({path:resolve(output,'notice-'+width+'-'+name+'.jpg'),quality:92,animations:'allow'})
    }
    await home()
    await expect(popup).toContainText(news)
    await expect(dot).toBeVisible()
    await popup.getByRole('button',{name:'稍后提醒'}).click()
    await expect(popup).toHaveCount(0)
    await expect(dot).toBeVisible()
    await spaces.click()
    const badge=page.locator('#spaces .space-tools b')
    await expect(badge).toHaveText('1')
    await page.keyboard.press('Escape')
    await page.evaluate(()=>{
      const now=Math.floor(Date.now()/1000)
      localStorage.setItem('everpine.reminders.v1',JSON.stringify([
        {kind:'capsule',startEpoch:now-120},{kind:'wish',startEpoch:now+86400}]))
    })
    await home()
    await expect(popup).toContainText(news)
    await expect(popup).toContainText('通知中心 · 2')
    await shot('popup',popup)
    await expect(spaces.locator("svg")).toBeVisible()
    if(width<600) assert(await popup.evaluate(el=>el.getBoundingClientRect().bottom < document.querySelector(".hero-actions").getBoundingClientRect().top))
    await popup.locator('.read').click()
    await expect(popup).toContainText('时间胶囊开启')
    await home()
    await expect(popup).toContainText('时间胶囊开启')
    await popup.getByRole('button',{name:'通知中心'}).click()
    await expect(inbox.locator('.unread')).toHaveCount(1)
    await expect(inbox).toContainText(news)
    await expect(inbox).toContainText('回顾新年心愿')
    await shot('center',inbox)
    await inbox.getByRole('button',{name:'将到期提醒标为已读'}).click()
    await expect(inbox.locator('.unread')).toHaveCount(0)
    await page.locator('dialog[open] .dismiss').click()
    await expect(inbox).toHaveCount(0)
    await expect(dot).toHaveCount(0)
    await home()
    await expect(popup).toHaveCount(0)
    await expect(dot).toHaveCount(0)
    await spaces.click()
    await expect(badge).toHaveCount(0)
    await page.getByRole('button',{name:'通知中心'}).click()
    await expect(inbox).toContainText(news)
    await expect(inbox).toContainText('时间胶囊开启 · 已读')
    news='平安夜的点灯仪式即将开始。'
    await home()
    await expect(popup).toContainText(news)
    await popup.locator('.read').click()
    await expect(popup).toHaveCount(0)
    await home()
    await expect(popup).toHaveCount(0)
    console.log(width,'dismissal, due vs future, counts, read persistence, review and new announcement passed')
    await page.goto(origin+'/capsules')
    const text='明年冬天，再去海边走一走。'
    const draft=page.getByLabel('信件正文')
    const leave=page.getByRole('button',{name:'返回冬枝'})
    await draft.fill(text)
    await leave.click()
    await expect(spaces).toBeVisible()
    await page.goto(origin+'/capsules')
    await expect(draft).toHaveValue(text)
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put=function(...args){
        if(this.name==='drafts')throw new DOMException('Full','QuotaExceededError')
        return put.apply(this,args)
      }
    })
    await draft.fill(text+'！')
    for (const action of ['cancel','escape','accept']) {
      await leave.click()
      const box=page.locator('dialog.ep-confirm[open]')
      await expect(box).toBeVisible()
      await expect(box.getByRole('button')).toHaveCount(2)
      if (action==='cancel') {
        await shot('confirm',box)
        assert((await box.boundingBox()).height < height * .6)
      }
      await respondToConfirmation(page,action)
      if(action!=='accept') {
        await expect(draft).toHaveValue(text+'！')
        assert.equal(new URL(page.url()).pathname,'/capsules')
      }
    }
    await expect(spaces).toBeVisible()
    assert.equal(new URL(page.url()).pathname,'/')
    console.log(width,'cancel, escape, focus, draft preservation and explicit confirmation passed')
  } finally { await context.close() }
}
try {
  await review(1179,901)
  await review(390,844)
  assert.deepEqual(errors,[])
  console.log(version,'notice review passed')
} finally { await browser.close() }

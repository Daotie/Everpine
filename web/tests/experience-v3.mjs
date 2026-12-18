// From project root, run node web/tests/experience-v3.mjs against the local v3 preview.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const base = 'http://127.0.0.1:8791'
const output = resolve(import.meta.dirname, process.env.EP_REVIEW ? '../../.runtime/v3/polish-experience' : '../../docs/experience-v3')
const cold = process.argv.includes('--cold')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({channel: 'msedge', headless: true})
const results = {engine: browser.version(), scenarios: []}
const at = Date.UTC(2026, 11, 24, 12) / 1000
const nickname = '冬日灯塔'
const share = 'a'.repeat(32)
const marker = 'b'.repeat(64)
const mobile = {isMobile:true, hasTouch:true, viewport:{ width:360, height:740 }}
const pause = ms => new Promise(resolve=>setTimeout(resolve, ms))

async function run(title, action, settings={}, network=false) {
  const report = { title, checks:[], errors:0 }
  results.scenarios.push(report)
  const context = await browser.newContext({locale:'zh-CN', reducedMotion:'reduce',
    serviceWorkers:network?'allow':'block', ...settings})
  const page = await context.newPage()
  page.setDefaultTimeout(32000)
  page.on('pageerror',()=>report.errors++)
  const key = { tree:randomUUID(), token:randomBytes(32).toString('hex'), secret:randomBytes(138).toString('base64') }
  let read = false, first = true, blocked = 0
  const calls = []
  if (!network) await context.route('**/*',async route=>{
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin!==base || decodeURIComponent(req.url()).includes(nickname) || req.url().includes(key.token) ||
      req.url().includes(key.secret) || req.postData()?.includes(nickname)) {
      blocked++
      return route.abort()
    }
    if (!pathname.startsWith('/api/')) return route.continue()
    const owner = '/api/mine/'+key.tree+'/notifications'
    if (pathname.startsWith(owner)) {
      if (req.headers().authorization !== 'Bearer '+key.token) {blocked++;return route.abort()}
      calls.push(req.method()+' '+pathname.slice(owner.length))
      if (first) {first=false;return route.fulfill({status:403,json:{}})}
      if (pathname===owner+'/read' && req.method()==='POST') read=true
      return route.fulfill({json:{notifications:[{id:'one',title:'冬日来信', summary:'新挂件', read, created_at:'2026-12-01'}]}})
    }
    if (pathname==='/api/t/'+share) return route.fulfill({status:404,json:{}})
    if (pathname==='/api/ceremony') return route.fulfill({json:{enabled:true,ceremonyAt:at,serverTime:at-7200,recommendedPollSec:120}})
    if (pathname==='/api/site-status') return route.fulfill({json:{announcement:''}})
    if (pathname==='/api/status') return route.fulfill({json:{overall:'operational',checkedAt:at,history:[],incidents:[],services:[]}})
    if (pathname==='/api/changelog') return route.fulfill({json:{releases:[]}})
    if (pathname==='/api/reminders' && req.method()==='GET') return route.fulfill({json:{key:null}})
    blocked++
    return route.abort()
  })
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
  const tool=async name=>{await click('冬枝空间');await click(name)}
  const see=async text=>page.getByText(text,{exact:typeof text==='string'}).first().waitFor()
  const visit=async (path='/')=>{
    const res=await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:45000})
    assert(res.ok())
    const src = await page.locator('script[type=module]').getAttribute('src')
    if (results.script) assert.equal(src,results.script)
    results.script=src
    await page.locator('button').first().waitFor()
  }
  const check=text=>report.checks.push(text)
  const shot=async label=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    await page.screenshot({path:resolve(output,label+'.jpg'),quality:83,animations:'disabled'})
  }
  try {
    await action({page,context,click,tool,see,visit,check,shot,key,calls,report})
    assert.equal(blocked,0,'Unexpected outgoing request')
    assert.equal(report.errors,0,'Uncaught page errors')
    report.passed=true
  } catch(e) {
    report.passed=false
    process.exitCode=1
    console.error(title,e.message.slice(0,480),e.stack.split('\n').filter(l=>l.includes('experience-v3.mjs')).slice(-3))
  } finally {
    await context.close()
    console.log(title, report.passed, report.checks.length)
  }
}

async function calendar({page,context,click,tool,see,visit,check,shot}, zone, wall, embedded) {
  await visit('/#'+marker)
  await click('冬枝空间')
  await page.getByTitle('添加日历提醒',{exact:true}).click()
  const dialog=page.locator('dialog.ep-calendar[open]')
  await dialog.waitFor()
  const shown=await dialog.innerText()
  assert(shown.includes(zone) && shown.includes(wall),shown)
  assert.equal(shown.includes('微信内'),embedded)
  check('local date, zone, embedded browser hint')
  const [google,outlook]=await Promise.all(['Google','Outlook'].map(async name=> {
    const link=dialog.getByRole('link',{name:new RegExp(name)})
    assert.equal(await link.getAttribute('rel'),'noopener noreferrer')
    return new URL(await link.getAttribute('href'))
  }))
  const title='冬枝 · 平安夜集体点亮'
  assert.equal(google.origin+google.pathname,'https://calendar.google.com/calendar/render')
  assert.equal(outlook.origin+outlook.pathname,'https://outlook.live.com/calendar/0/deeplink/compose')
  assert.deepEqual(Object.fromEntries(google.searchParams),{action:'TEMPLATE',text:title,dates:'20261224T120000Z/20261224T123000Z',details:'请回到 Everpine 查看。'})
  assert.deepEqual(Object.fromEntries(outlook.searchParams),{path:'/calendar/action/compose',rru:'addevent',subject:title,body:'请回到 Everpine 查看。',startdt:'2026-12-24T12:00:00.000Z',enddt:'2026-12-24T12:30:00.000Z'})
  assert(!google.hash && !outlook.hash)
  check('exact Google and Outlook links, no user data or fingerprint')
  if (embedded) await shot('calendar')
  const [file]=await Promise.all([page.waitForEvent('download'),click(/Apple 日历/)])
  assert.equal(file.suggestedFilename(),'Everpine.ics')
  const ics=await readFile(await file.path(),'utf8')
  for(const field of ['SUMMARY:'+title,'DTSTART:20261224T120000Z','DTEND:20261224T123000Z','TRIGGER:-PT15M','END:VCALENDAR']) assert(ics.includes(field+'\r\n'))
  assert(!/URL:|https?:|EP1\.|127\.0\.0\.1/i.test(ics)&&!ics.includes(marker))
  check('downloaded ICS has exact UTC, duration and alarm and no URLs')
  // Deliberately refuse clipboard access instead of touching the host clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await click('复制事件信息')
  const manual=await page.getByLabel('手动复制事件信息').inputValue()
  assert(manual.includes(wall)&&manual.includes(zone)&&!manual.includes(marker))
  check('clipboard denial exposes manual copy')
  await click('加入站内提醒')
  await click('加入站内提醒')
  await see(/已保存到本机通知中心/)
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('everpine.reminders.v1'))),[{kind:'ceremony',startEpoch:at}])
  await click('关闭日历')
  await visit()
  await tool(/通知中心/)
  await see(/种下树或恢复树主密钥/)
  assert.equal(await page.locator('.notice-row').count(),1)
  await click(/平安夜集体点亮/)
  await dialog.waitFor()
  await click('关闭日历')
  await click('移除本机提醒')
  await see(/添加日历时/)
  check('duplicate reminder merged, reload, anonymous empty state, reopen and remove')
}

async function draftStorage({page,visit,click,check,see}) {
  await visit()
  await click('试挂祝福')
  await click('写祝福')
  await page.getByPlaceholder('见字如面，愿你这个冬天……').fill('示例正文不应自动保留')
  await page.waitForTimeout(1800)
  assert.equal(await page.evaluate(()=>localStorage.getItem('everpine.drafts.v1')),null)
  check('demo text remains in memory by default')
  await page.evaluate(()=>{
    const write=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='drafts')throw new DOMException('Quota','QuotaExceededError')
      return write.apply(this,args)
    }
  })
  await click('存草稿')
  await see(/未保存草稿，请另行备份/)
  assert.equal(await page.evaluate(()=>localStorage.getItem('everpine.drafts.v1')),null)
  check('storage denial shows a warning instead of success')
}

async function feedback({page,visit,click,check}) {
  await visit('/status#feedback')
  for(const type of ['EP1.', 'EC1.', 'ER1.']){
    for(const label of ['简要标题','详细说明','联系方式（可选）']){
      await page.getByLabel('简要标题').fill('测试标题')
      await page.getByLabel('详细说明').fill('测试说明')
      await page.getByLabel('联系方式（可选）').fill('')
      await page.getByLabel(label).fill('模拟'+type+randomBytes(18).toString('hex'))
      await click('提交反馈')
      await page.getByRole('alert').filter({hasText:'凭证'}).waitFor()
    }
    check(type+' rejected in title, message and contact without a request')
  }
}

async function persona({page,click,tool,see,visit,shot,check}) {
  await visit()
  await tool('我的树与密钥')
  await page.locator('.persona summary').click()
  await click('月亮头像')
  await page.getByPlaceholder('选填，默认匿名').fill(nickname)
  await click('保存资料')
  await see('已保存到本机')
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('everpine.persona.v1'))),{name:nickname,face:1})
  await shot('persona')
  check('local nickname and avatar saved')
  for(const [button,placeholder] of [['种下我的树','留空显示「匿名朋友」'],['试挂祝福','留空匿名发布']]) {
    await visit()
    await click(button)
    await page.locator('form.paper .actions button.primary,form.paper button.primary[type=submit]').first().click()
    const input=page.getByPlaceholder(placeholder)
    assert.equal(await input.inputValue(),'')
    await click('填入本机昵称')
    assert.equal(await input.inputValue(),nickname)
    await input.fill('')
    check(button+' starts anonymous and accepts explicit fill')
  }
  await visit()
  await tool('我的树与密钥')
  await page.locator('.persona summary').click()
  await click('清除资料')
  assert.equal(await page.evaluate(()=>localStorage.getItem('everpine.persona.v1')),null)
  await page.getByPlaceholder('粘贴 EP1 密钥或恢复卡内容').fill('invalid')
  await click('恢复树主身份')
  await see(/请输入完整的 EP1/)
  check('clear profile and decline malformed key')
  await visit('/t/'+share+'#'+marker)
  await see(/这条分享链接已失效/)
  await click('返回首页')
  await see('种下我的树')
  check('invalid public share 404, return home')
}

async function notifications({page,visit,tool,check,key,see,click,calls,shot}) {
  await visit()
  await page.evaluate(key=>localStorage.setItem('everpine.cards.v1',JSON.stringify([{key,name:'测试树',saved:true}])),key)
  await visit()
  await tool(/通知中心/)
  await see(/暂时无法读取通知/)
  await click('重试')
  await see(/冬日来信/)
  await shot('notifications')
  await click('全部标为已读')
  await page.locator('.notice-row:not(.unread)').waitFor()
  assert.deepEqual(calls,['GET ','GET ','POST /read','GET '])
  check('synthetic owner auth header, 403, retry, mark read and refresh')
}

async function offline({page,context,visit,see,tool,check,report}) {
  const session=await context.newCDPSession(page)
  await session.send('Network.enable')
  const apply=(latency,down)=>session.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:down,uploadThroughput:down})
  await apply(180, 256*1024)
  const start=Date.now()
  await visit()
  await see('种下我的树')
  report.elapsedMsUntilButton=Date.now()-start
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:45000})
  check('180 ms latency and 256 KiB/s, service worker controls first visit')
  await apply(0,-1)
  await visit()
  await tool(/通知中心/)
  await see(/添加日历时/)
  await page.waitForLoadState('load')
  await page.evaluate(()=>fetch('/api/health',{cache:'no-store'}).then(r=>r.ok)).then(assert)
  await pause(500)
  const paths=await page.evaluate(async()=> {
    const entries=await Promise.all((await caches.keys()).map(async key=>(await (await caches.open(key)).keys()).map(q=>new URL(q.url))))
    return entries.flat().map(u=>u.pathname+u.search)
  })
  assert(paths.includes('/')&&paths.includes(results.script))
  assert(paths.every(path=>!/^\/(api\/|ops-console|mine\/|t\/)/.test(path)&&!path.includes('?')))
  report.cachedEntries=paths.length
  check('cache contains shell and current bundle, no API or query URLs')
  await context.setOffline(true)
  const res=await page.reload({waitUntil:'domcontentloaded'})
  assert(res.fromServiceWorker())
  await see('种下我的树')
  assert(await page.evaluate(()=>fetch('/api/health',{cache:'no-store'}).then(()=>false,()=>true)))
  await tool(/通知中心/)
  await see(/添加日历时/)
  check('offline navigation and previously opened panel, API unavailable')
  await context.setOffline(false)
  assert(await page.evaluate(()=>fetch('/api/health',{cache:'no-store'}).then(r=>r.ok)))
  check('online health restored')
}

async function firstOffline({page,context,visit,tool,check,click,see,report}) {
  const missing = new Set()
  page.on('requestfailed',request=>{
    const path = new URL(request.url()).pathname
    if (/^\/assets\/[-\w]+\.(js|css)$/.test(path)) missing.add(path)
  })
  await visit()
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:45000})
  await context.setOffline(true)
  const res = await page.reload({waitUntil:'domcontentloaded'})
  assert(res.fromServiceWorker())
  await see('种下我的树')
  check('cold offline navigation')
  try {
    await tool(/通知中心/)
    await see(/添加日历时/)
    check('first offline visit to notifications')
    await click('我的树与密钥')
    await page.locator('.persona summary').waitFor()
    check('first offline visit to profile')
  } finally {
    report.unavailableChunks = [...missing]
    await context.setOffline(false)
  }
}

if (cold) {
  try {
    await run('first offline notification and profile visit',firstOffline,mobile,true)
  } finally {
    await browser.close()
    await writeFile(resolve(output,'cold.json'),JSON.stringify(results,null,2)+'\n')
  }
} else try {
  await run('mobile profile and anonymous error paths',persona,mobile)
  await run('owner notifications with local fixtures',notifications,mobile)
  await run('Singapore mobile, WeChat UA',ctx=>calendar(ctx,'Asia/Singapore','20:00',true),{...mobile,timezoneId:'Asia/Singapore',userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile MicroMessenger/8.0.52'})
  await run('Los Angeles desktop',ctx=>calendar(ctx,'America/Los_Angeles','04:00',false),{timezoneId:'America/Los_Angeles'})
  await run('demo draft privacy and unavailable storage',draftStorage,mobile)
  await run('feedback client redaction',feedback,mobile)
  await run('local network loss and recovery',offline,mobile,true)
} finally {
  await browser.close()
  await writeFile(resolve(output,'results.json'),JSON.stringify(results,null,2)+'\n')
}

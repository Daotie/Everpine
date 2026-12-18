import {chromium, request} from '@playwright/test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const origin = 'http://127.0.0.1:8791'
const binary = '/everpine-3.0.0.apk'
const digest = data => createHash('sha256').update(data).digest('hex')
const expected = digest(readFileSync('../android/release'+binary))
const http = await request.newContext({baseURL:origin, timeout:30000})
try {
  for (const suffix of ['', '.sha256']) {
    const response = await http.get(binary+suffix,{maxRedirects:0})
    assert.equal(response.status(),200)
    assert(!response.headers()['content-type']?.includes('html'))
    if (suffix) assert.equal((await response.text()).trim(),expected+'  '+binary.slice(1))
    else assert.equal(digest(await response.body()),expected)
  }
  console.log('APK and SHA-256 verified', expected)
} finally { await http.dispose() }

const browser = await chromium.launch({channel:'msedge'})
try {
  const agent = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
  for (const extra of ['', ' MicroMessenger/8.0', ' EverpineAndroid/3.0.0']) {
    const page = await browser.newPage({userAgent:agent+extra,viewport:{width:360,height:780},hasTouch:true,isMobile:true,serviceWorkers:'block'})
    const issues=[]
    await page.route('**/*',route=>{
      const r=route.request()
      if (new URL(r.url()).origin!==origin||!['GET','HEAD'].includes(r.method())||r.headers().authorization) {
        issues.push(r.method())
        return route.abort()
      }
      return route.continue()
    })
    page.on('pageerror',e=>issues.push(e.name))
    await page.goto(origin+'/village')
    const card=page.locator('.ep-android')
    await page.locator('.v-dir').waitFor()
    if (extra.includes('EverpineAndroid')) {
      assert.equal(await card.count(),0)
    } else {
      await card.waitFor()
      if (!extra) {
        assert.equal(await card.getByRole('link',{name:/下载 Android/}).getAttribute('href'),binary)
        const dismiss=card.getByRole('button',{name:'不再提示 Android 版'})
        await page.waitForTimeout(700)
        const hit = await dismiss.evaluate(el=>{
          const b=el.getBoundingClientRect()
          return {x:b.x,y:b.y,w:b.width,h:b.height,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button')===el}
        })
        console.log('dismiss',hit)
        await page.screenshot({path:'../.runtime/v3/android-prompt.png'})
        assert(hit.hit&&hit.x>=0&&hit.x+hit.w<=360&&hit.w>=42&&hit.h>=42)
        await dismiss.tap()
        await page.reload()
        await page.locator('.v-dir').waitFor()
        assert.equal(await card.count(),0)
      } else {
        assert.equal(await card.locator('a[href$=".apk"]').count(),0)
        assert.match(await card.innerText(),/系统浏览器/)
      }
    }
    assert.deepEqual(issues,[])
    console.log(extra||'Android browser', 'OK')
    await page.close()
  }
} finally { await browser.close() }

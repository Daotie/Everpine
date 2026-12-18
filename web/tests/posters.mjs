import { respondToConfirmation } from './confirm-action.mjs'
// Run from web after a production build. All owner API routes are fixtures.
// Each saved PNG is decoded from disk and checked against the full public URL.
import assert from 'node:assert/strict'
import {createHash, randomBytes, randomUUID, webcrypto} from 'node:crypto'
import fs from 'node:fs'
import {chromium} from '@playwright/test'
import jsqr from 'jsqr'
import {PNG} from 'pngjs'

const base='http://127.0.0.1:8787'
const output='../.runtime/screens/'
fs.mkdirSync(output,{recursive:true})
const pair=await webcrypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits'])
const raw=Buffer.from(await webcrypto.subtle.exportKey('raw',pair.publicKey))
const secret=Buffer.from(await webcrypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')
const token=randomBytes(32).toString('hex')
const fingerprint=createHash('sha256').update(raw).digest('hex')
const author='访客署名不可印出'
const nickname='小雪'
const now=Math.floor(Date.now()/1000)
const fixture={
  id:randomUUID(),publicKey:raw.toString('base64'),share:randomBytes(16).toString('hex'),
  nickname,greeting:'这里没有私密内容',style:1,lights:0,scene:0,foreground:3,topper:1,
  growth:'count',snow:true,sway:true,accepting:true,track:null,layoutRevision:'a'.repeat(64),
  createdAt:now-86400,opensAt:now+86400,now,
  wishes:Array.from({length:38},(_,i)=>({
    id:randomUUID(),slot:i,author,private:true,ornament:i===21?50:(i*7)%100
  }))
}
const expected=()=>base+'/t/'+fixture.share+'#'+fingerprint
const ownerPath='/api/mine/'+fixture.id
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1158,height:901},reducedMotion:'reduce'})
  page.setDefaultTimeout(45000)
  const errors=[],requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/api/**',route=>{
    const req=route.request()
    const path=new URL(req.url()).pathname
    if(req.method()==='GET'&&path==='/api/site-status')return route.fulfill({json:{announcement:''}})
    if(req.headers().authorization==='Bearer '+token){
      if(req.method()==='GET'&&path===ownerPath)return route.fulfill({json:fixture})
      if(req.method()==='POST'&&path===ownerPath+'/renew'){
        fixture.share=randomBytes(16).toString('hex')
        return route.fulfill({json:fixture})
      }
    }
    requests.push(path)
    return route.abort()
  })
  await page.addInitScript(card=>{
    localStorage.setItem('everpine.cards.v1',JSON.stringify([card]))
    const fillText=CanvasRenderingContext2D.prototype.fillText
    const drawImage=CanvasRenderingContext2D.prototype.drawImage
    window.posterRows=[]
    window.posterStickers=[]
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(this.canvas.width===1200)window.posterRows.push(String(value))
      return fillText.call(this,value,...args)
    }
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(this.canvas.width===1200&&image.width===160)window.posterStickers.push(image.src)
      return drawImage.call(this,image,...args)
    }
  },{name:'海报测试树',saved:true,key:{tree:fixture.id,token,secret}})
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const image=page.locator('.poster-studio img.poster')
  const ready=async()=>{
    await image.waitFor({state:'visible'})
    await image.evaluate(el=>el.decode())
    assert(await button('保存高清 PNG').isEnabled())
  }
  const save=async id=>{
    await ready()
    const pending=page.waitForEvent('download')
    await click('保存高清 PNG')
    const downloaded=await pending
    const path=output+'poster-'+id+'.png'
    await downloaded.saveAs(path)
    const bytes=fs.readFileSync(path)
    const {data,width,height}=PNG.sync.read(bytes)
    assert.deepEqual([width,height],[1200,1920])
    const qr=jsqr(new Uint8ClampedArray(data),width,height)
    assert.equal(qr?.data,expected())
    console.log(id,'1200 × 1920, QR + fingerprint OK')
    return createHash('sha256').update(bytes).digest('hex')
  }
  const capture=async name=>page.screenshot({path:output+'invitation-'+name+'.png'})
  const reset=()=>page.evaluate(()=>{window.posterRows=[];window.posterStickers=[]})
  const labels=()=>page.evaluate(()=>window.posterRows.join('\n'))
  const count=()=>page.evaluate(()=>window.posterStickers.length)

  await page.goto(base+'/mine/'+fixture.id)
  await click('下一页祝福')
  await click('邀请朋友')
  assert.equal(await page.getByLabel('公开链接').inputValue(),expected())
  await click('生成海报')
  await ready()
  await page.waitForFunction(()=>document.querySelectorAll('.studio-mini img').length===4)
  await capture('desktop')
  const hashes=new Set()
  hashes.add(await save('harbor'))
  assert.equal(await count(),17)
  assert((await labels()).includes('第 2 / 2 页'))
  assert((await labels()).includes(nickname))
  assert(!(await labels()).includes(author))
  for(const [template,id] of [['奶油邮票','stamp'],['极光雪夜','aurora'],['松林印画','print']]) {
    await reset()
    await click(template)
    hashes.add(await save(id))
    assert.equal(await count(),17)
    assert(!(await labels()).includes(author))
  }
  assert.equal(hashes.size,4)
  await page.setViewportSize({width:390,height:844})
  await capture('mobile')
  await click('放大查看海报')
  await capture('enlarged')
  await click('缩小预览')
  await page.getByLabel('树主昵称',{exact:true}).uncheck()
  await page.getByLabel('当前页挂件和总数',{exact:true}).uncheck()
  await ready()
  await page.getByLabel('海报标题').fill('给远方的你写一封有雪有风也有阳光的信')
  await click('冬港夜色')
  await click('奶油邮票')
  await reset()
  await page.locator('#poster-title').fill('伴你度过每一个晴天雪夜的温柔祝福与你不期而遇')
  await save('custom')
  assert.equal(await count(),0)
  const visible=await labels()
  assert(!visible.includes(nickname)&&!visible.includes(author))
  assert(!visible.includes('38 封祝福'))
  assert(visible.includes('伴你度过'))
  await page.setViewportSize({width:320,height:568})
  await capture('small')
  await click('返回邀请')
  assert.equal(await image.count(),0)
  const previous=expected()
  await click('重置公开链接')
  await respondToConfirmation(page)
  await page.waitForFunction(old=>document.querySelector('input[readonly]')?.value!==old,previous)
  assert.notEqual(previous,expected())
  assert.equal(await image.count(),0)
  await click('生成海报')
  await save('renewed')
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  console.log('PASS. Current page, privacy controls, rapid edits, renewed link, desktop and mobile previews.')
} finally {
  await browser.close()
}

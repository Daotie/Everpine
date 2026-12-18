import { respondToConfirmation } from './confirm-action.mjs'
// node --experimental-strip-types web/tests/album-v3.mjs
import {chromium} from '@playwright/test'
import {generate,seal} from '../src/keys.ts'
import {randomUUID,randomBytes} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const dest=resolve(import.meta.dirname,process.env.EP_REVIEW ? '../../.runtime/v3/polish-album' : '../../docs/v3')
const origin='http://127.0.0.1:8791'
await mkdir(dest,{recursive:true})
const kp=await generate()
const key={tree:randomUUID(),token:kp.token,secret:kp.secret}
const author='灯塔'
const body='窗边亮着一盏灯。<em>愿你平安。</em>'
const tree={id:key.tree,publicKey:kp.publicKey,share:randomUUID().replaceAll('-',''),nickname:'雪松',visibility:'public',greeting:'愿每一封信，都找到它的收信人。',style:0,topper:null,lights:0,scene:0,year:2026,createdAt:1795930000,opensAt:null,collectiveOptIn:true,wishes:Array.from({length:6},(_,i)=>({id:randomUUID(),slot:i,ornament:i,private:i===0,receivedAt:1796540000+i*60000,author:i?'朋友 '+i:author}))}
const box=await seal(tree,author,0,body)
const browser=await chromium.launch({channel:'msedge',headless:true})
const page=await browser.newPage({locale:'zh-CN',viewport:{width:1366,height:900},serviceWorkers:'block'})
page.setDefaultTimeout(30000)
const checks=[], errors=[]
let inherited=null, confirmed=''
const pass=name=>{checks.push(name);console.log(name)}
const click=async name=>{
  await page.getByRole('button',{name,exact:true}).click()
  if(['离线 HTML + ZIP','打印 / PDF','继承此树风格到新一年'].includes(name)) confirmed=await respondToConfirmation(page)
}
const shot=async label=>{await page.waitForTimeout(600);assert(await page.evaluate(()=>[...document.querySelectorAll('.album nav')].every(n=>getComputedStyle(n).position!=='absolute')));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:resolve(dest,label+'.jpg'),quality:86})}
const download=async name=>{const [dl]=await Promise.all([page.waitForEvent('download'),click(name)]);return await dl.path()}
page.on('pageerror',()=>errors.push('runtime'))
await page.route('**/*',route=>{
  const r=route.request()
  const u=new URL(r.url())
  if(u.origin===origin && u.pathname==='/api/trees' && r.method()==='POST'){
    inherited=r.postDataJSON()
    return route.fulfill({json:{...inherited,id:randomUUID(),share:randomUUID().replaceAll('-',''),wishes:[],createdAt:1795930000,accepting:true}})
  }
  if(u.origin!==origin || r.method()!=='GET') { errors.push('unexpected request');return route.abort() }
  if(!u.pathname.startsWith('/api/'))return route.continue()
  const json=data=>route.fulfill({json:data})
  if(u.pathname==='/api/site-status')return json({announcement:''})
  if(u.pathname==='/api/ceremony')return json({enabled:false})
  if(r.headers().authorization!=='Bearer '+kp.token){errors.push('authorization');return route.abort()}
  if(u.pathname==='/api/villages')return json({villages:[{name:'白桦巷',year:2026}]})
  const base='/api/mine/'+key.tree
  if(u.pathname===base)return json(tree)
  if(u.pathname===base+'/wishes/'+tree.wishes[0].id)return json({box})
  if(u.pathname.startsWith(base+'/wishes/'))return json({content:'平安喜乐'})
  errors.push('path')
  return route.abort()
})
try{
  await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),{key,saved:true,name:'雪松的树'})
  await page.goto(origin+'/memories')
  await page.getByText('雪松的树').first().waitFor()
  await page.locator('.canvas .pine img').first().waitFor()
  await shot('album')
  await click('翻开纪念册')
  await page.locator('.leaf').getByRole('button',{name:/灯塔/}).click()
  await page.getByText(body,{exact:true}).waitFor()
  assert.equal(await page.locator('.body em').count(),0)
  pass('E2EE envelope read in browser as plain text')
  await page.getByRole('button',{name:'收藏信件'}).first().click()
  await page.reload()
  await click('信件收藏')
  await page.locator('.leaf').getByRole('button',{name:/灯塔/}).click()
  await page.getByText(body,{exact:true}).waitFor()
  await page.setViewportSize({width:360,height:740})
  await shot('album-mobile')
  pass('favorite persists, mobile width and private reading')
  await click('同行的冬枝')
  await page.getByText('白桦巷').waitFor()
  await click('年度回顾')
  await page.getByText(/1 棵冬枝，6 封来信/).waitFor()
  pass('membership and year totals')
  await page.locator('.exports summary').click()
  const cover=await download('高清封面')
  const {width,height}=await sharp(cover).metadata()
  assert.deepEqual([width,height],[1600,2160])
  await sharp(cover).resize(480).toFile(resolve(dest,'cover.jpg'))
  pass('1600 x 2160 cover')
  const zip=await readFile(await download('离线 HTML + ZIP'))
  assert.equal(zip.readUInt32LE(0),0x04034b50)
  assert(zip.includes(Buffer.from(body)) && !zip.includes(kp.secret) && !zip.includes(kp.token))
  pass('zip plain text after consent, no recovery key')
  const printEvent=page.waitForEvent('popup')
  await click('打印 / PDF')
  const print=await printEvent
  await print.locator('.letter-card').first().waitFor()
  assert.equal(await print.locator('.letter-card').count(),6)
  assert((await print.pdf({format:'A4'})).subarray(0,4).toString()==='%PDF')
  await print.close()
  pass('print view to PDF')
  await click('加密纪念册')
  const password=randomBytes(18).toString('hex')
  await page.getByLabel('纪念册保护密码').fill(password)
  const src=await download('生成加密离线 HTML')
  const html=await readFile(src,'utf8')
  for(const s of [author,body,tree.nickname,kp.secret,kp.token,password])assert(!html.includes(s))
  const reader=await browser.newPage()
  await reader.context().setOffline(true)
  await reader.goto(pathToFileURL(src).href).catch(()=>{})
  if(!await reader.locator('#pwd').count()){
    const offline=resolve(import.meta.dirname,'../../.runtime/v3/album-test.html')
    await writeFile(offline,html)
    await reader.goto(pathToFileURL(offline).href)
  }
  await reader.locator('#pwd').fill('incorrect password')
  await reader.locator('#go').click()
  await reader.locator('#err').filter({hasText:/.+/}).waitFor()
  await reader.locator('#pwd').fill(password)
  await reader.locator('#go').click()
  await reader.getByText(body,{exact:true}).waitFor()
  pass('encrypted offline HTML, wrong password rejected, full decryption')
  await click('继承此树风格到新一年')
  await page.getByText('树种好了！请备份密钥',{exact:true}).waitFor()
  assert(confirmed.includes('不加入共生之树') && confirmed.includes('公开'))
  assert.equal(inherited.visibility,'public')
  assert.equal(inherited.collectiveOptIn,false)
  assert.equal(inherited.nickname,null)
  assert.equal(inherited.greeting,null)
  assert.equal(inherited.style,tree.style)
  assert.notDeepEqual(inherited.publicKey,tree.publicKey)
  assert.equal(await page.getByLabel('在此浏览器记住密钥').isChecked(), false)
  const savedIds=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('everpine.cards.v1')).map(c=>c.key.tree))
  assert.deepEqual(await savedIds(),[tree.id])
  await page.getByLabel('在此浏览器记住密钥').check()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('everpine.cards.v1')).length===2)
  pass('new year inherits appearance without personal copy or collective opt-in, storage by consent')
  assert.deepEqual(errors,[])
  await writeFile(resolve(dest,'album.json'),JSON.stringify({engine:browser.version(),script:await page.locator('script[type=module]').getAttribute('src'),checks,errors},null,2))
} finally { await browser.close() }

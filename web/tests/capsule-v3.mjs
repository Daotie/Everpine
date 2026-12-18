import { respondToConfirmation } from './confirm-action.mjs'
// Run from the workspace with the isolated test server on loopback only.
// Never persist the test keys, codes, URLs, request bodies or raw exceptions.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'

const origin='http://127.0.0.1:8791'
const root=resolve(import.meta.dirname,'../..')
const target=resolve(root,process.env.EP_REVIEW ? '.runtime/v3/polish-capsule' : 'docs/capsule-v3')
const env=readFileSync(resolve(root,'.runtime/v3/test.env'),'utf8')
if(!/^DB_DATABASE=everpine_v3_[a-f0-9]{8}\s*$/m.test(env)||!/^DB_HOST=127\.0\.0\.1\s*$/m.test(env)) throw new Error('Isolated test database required')
mkdirSync(target,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const report={engine:browser.version(),checks:[],frames:[],screens:{},unexpected:0}
const notes=report.checks
const cleanup=[]
const full='下次见面，一起去看海边的第一场雪。'
const changed='等雪落下，再沿着那条旧街走一遍。'
const privateNote='本机备忘专用文本'
const codeSecrets=[full,changed,privateNote,'ER1.','EC1.']
let stage='start'
function check(value,name) {
  if(!value) throw new Error(name)
  notes.push(name)
}
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const hit=async (p,name)=>{stage='click '+name;await button(p,name).click()}
const capture=async (p,name,fullPage=false)=>{
  const size=await p.evaluate(()=>({width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth}))
  report.screens[name]=size
  if(size.overflow>0)throw new Error('layout overflow '+name)
  await p.screenshot({path:resolve(target,name+'.jpg'),type:'jpeg',quality:87,fullPage})
}
async function openPage(width,height,reduced=false,link=origin+'/capsules'){
  const ctx=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Singapore',viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
  await ctx.addInitScript(()=>{
    // Capture only in a fresh test browser's memory, leaving the OS clipboard untouched.
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.savedCopy=text}}})
    Object.defineProperty(navigator,'hardwareConcurrency',{value:8})
    Object.defineProperty(navigator,'deviceMemory',{value:8})
    window.ritualFrames=[]
    new MutationObserver(()=>{
      const el=document.querySelector('dialog.ritual[open]')
      if(!el)return
      const phase=el.querySelector('p')?.textContent
      if(!phase||window.ritualFrames.at(-1)?.phase===phase)return
      window.ritualFrames.push({phase,animations:el.getAnimations({subtree:true}).map(a=>a.animationName).filter(Boolean).map(s=>s.split('-v-')[0])})
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['open'],characterData:true})
  })
  await ctx.route('**/*',route=>{
    const req=route.request()
    const {origin:host,pathname}=new URL(req.url())
    if(host!==origin){report.unexpected++;return route.abort()}
    if(pathname.startsWith('/api/')){
      const payload=[req.url(),req.postData(),JSON.stringify(req.headers())].join(' ')
      if(codeSecrets.some(v=>payload.includes(v))){report.unexpected++;return route.abort()}
      if(req.method()!=='GET'&&!pathname.startsWith('/api/capsules')){report.unexpected++;return route.abort()}
    }
    return route.continue()
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror',()=>{report.unexpected++})
  await p.goto(link)
  const src=await p.locator('script[type=module]').getAttribute('src')
  if(report.script&&report.script!==src) throw new Error('build changed')
  report.script=src
  return p
}
async function clipboard(p,name){
  await p.evaluate(()=>{window.savedCopy=''})
  await hit(p,name)
  if(name==='恢复凭据') await respondToConfirmation(p)
  await p.waitForFunction(()=>!!window.savedCopy)
  return p.evaluate(()=>window.savedCopy)
}
async function film(p,opening){
  const labels=opening?['拆开包装','取出信件','展开信纸']:['折叠信纸','放入包装','盖上火漆']
  const dlg=p.locator('dialog.ritual')
  stage=labels[2]
  await p.waitForFunction(()=>window.ritualFrames.length===3)
  await p.waitForTimeout(210)
  await capture(p,(opening?'open':'seal')+'-2')
  await dlg.waitFor({state:'hidden'})
  const frames=await p.evaluate(()=>window.ritualFrames)
  if(frames.length!==3||!frames.every((f,i)=>f.phase===labels[i]&&f.animations.length))throw Error('missing animation')
  report.frames.push(...frames)
  check(true,opening?'opening animation, all three stages':'sealing animation, all three stages')
}
async function write(p,kind,id){
  await hit(p,kind)
  await p.getByLabel('收件对象').fill(id)
  await p.getByLabel('信件正文').fill(full)
  const next=async()=>p.locator('.cap-next .ks-main').click()
  if(kind==='给未来的好友')await capture(p,'desk')
  await next()
  await p.locator('.samples button').nth(1).click()
  if(kind==='给未来的好友')await capture(p,'paper',true)
  await next()
  await p.locator('.wraps button').nth(3).click()
  if(kind==='给未来的好友')await capture(p,'wrap',true)
  await next()
  await hit(p,'自定义')
  await p.getByPlaceholder(/例如，和那年/).fill(privateNote)
}
async function seal(p,kind,due){
  const local=new Date((due+8*3600)*1000).toISOString().slice(0,16)
  await p.getByLabel('自定义开启时间').fill(local)
  await p.locator('.cap-next .ks-main').click()
  const response=p.waitForResponse(r=>r.request().method()==='POST'&&r.url()===origin+'/api/capsules')
  await hit(p,'封存时间胶囊')
  const res=await response
  if(!res.ok())throw Error('creation status '+res.status())
  const data=res.request().postDataJSON()
  const json=await res.json()
  check(!data.content&&data.box.cipher&&!!data.box.delivery===(kind==='friend')&&json.opensAt===due,kind+' encrypted payload and scheduled instant')
  if(kind==='friend')await film(p,false)
  if(kind==='self')await hit(p,'跳过动画')
  await p.locator('article.cap-item').waitFor()
  const item=await p.evaluate(()=>JSON.parse(localStorage.getItem('everpine.capsules.v1'))[0])
  cleanup.push({p,item})
  codeSecrets.push(item.secret)
  const events=await p.evaluate(()=>JSON.parse(localStorage.getItem('everpine.reminders.v1')||'[]'))
  check(kind==='friend'?events.length===0:events.some(e=>e.kind===(kind==='self'?'capsule':'wish')&&e.startEpoch===due),kind+' local reminders')
  if(kind!=='friend')check(await button(p,'复制收信链接').count()===0,kind+' no private sharing control')
  return item
}
async function verifyShared(friend,guest,link,code){
  const input=guest.getByPlaceholder(/ER1/)
  await input.fill('ER1.'+randomBytes(32).toString('base64'))
  const ask=guest.waitForResponse(r=>r.url().endsWith('/open'))
  await hit(guest,'拆开来信')
  const reply=await ask
  const body=await reply.json()
  check(reply.status()===200&&Object.keys(body.box).sort().join(',')==='cipher,delivery,iv,v','public response restricted to recipient envelope')
  await guest.getByText(/阅读码不匹配/).waitFor()
  check(!(await guest.locator('#cap-reader').count()),'wrong code denied')
  await input.fill(code)
  await hit(guest,'拆开来信')
  await film(guest,true)
  await guest.locator('#cap-reader').getByText(changed).waitFor()
  check(!(await guest.evaluate(()=>localStorage.getItem('everpine.capsules.v1'))),'edited body decrypted after unlock in independent context without owner credentials')
  await capture(guest,'delivered')
  await hit(friend,'拆开信件')
  await hit(friend,'跳过动画')
  await friend.locator('#cap-reader').getByText(changed).waitFor()
  check(true,'owner and recipient read same revised message')
  await hit(friend,'收起信件')
  await hit(friend,'撤回')
  await respondToConfirmation(friend)
  await friend.getByText(/时间胶囊已撤回/).waitFor()
  check((await guest.request.get(origin+'/api/capsules/'+new URL(link).searchParams.get('c'))).status()===404,'withdrawal revokes guest link')
}
try {
  const friend=await openPage(1280,920), self=await openPage(768,1024), wish=await openPage(360,740,true)
  await write(friend,'给未来的好友','写给小岚')
  await write(self,'给未来的自己','留给明年的我')
  await write(wish,'新年心愿','明年的心愿')
  const due=Math.ceil((Date.now()/1000+45)/60)*60
  const f=await seal(friend,'friend',due)
  const link=await clipboard(friend,'复制收信链接')
  const code=await clipboard(friend,'复制阅读码')
  check(link===origin+'/capsules?c='+f.share&&/^ER1\.[a-zA-Z0-9+/]{43}=$/.test(code),'link and reading code copied separately')
  const guest=await openPage(390,844,false,link)
  await guest.getByText(/距离拆封还有/).waitFor()
  await capture(guest,'locked')
  await guest.getByPlaceholder(/ER1/).fill(code)
  check(await button(guest,'拆开来信').isDisabled(),'early opening disabled')
  const locked=await guest.request.get(origin+'/api/capsules/'+f.share+'/open')
  check(locked.status()===423,'recipient denied early with HTTP 423')
  await hit(friend,'修改')
  check(await friend.getByLabel('替换正文').inputValue()===full,'editing restores the sending browser’s original message')
  await friend.getByLabel('替换正文').fill(changed)
  await hit(friend,'保存修改')
  await friend.getByText(/已更新封存中的正文/).waitFor()
  check((await clipboard(friend,'复制阅读码'))===code,'editing preserves recipient code')
  const s=await seal(self,'self',due)
  await seal(wish,'wish',due)
  const card=await clipboard(self,'恢复凭据')
  check(card.startsWith('EC1.'),'recovery credential emitted separately')
  const restore=await openPage(390,844,true)
  await hit(restore,'恢复胶囊')
  await restore.getByLabel('胶囊恢复凭据').fill(card)
  await hit(restore,'恢复到本机')
  await restore.getByText('已在本机恢复胶囊。').waitFor()
  check(true,'EC1 recovery in new context')
  const pause=Math.max(0,due*1000-Date.now()+1200)
  console.log('Prepared on isolated API, waiting for release',Math.round(pause/1000),'seconds')
  await new Promise(resolve=>setTimeout(resolve,pause))
  await verifyShared(friend,guest,link,code)
  check((await guest.request.get(origin+'/api/capsules/'+s.share+'/open')).status()===403,'private self message blocked at public endpoint after unlock')
  await restore.getByText('你有一封到期的信。').waitFor()
  await hit(restore,'拆开信件')
  await restore.locator('#cap-reader').getByText(full).waitFor()
  check(await restore.locator('.ritual').count()===0,'restored private self message with reduced motion')
  await wish.getByText('可以回顾当年的心愿了。').waitFor()
  await hit(wish,'拆开信件')
  await wish.locator('#cap-reader').getByText(full).waitFor()
  await hit(wish,'已实现')
  await wish.getByText('心愿已实现').waitFor()
  await capture(wish,'review',true)
  await wish.reload()
  await wish.getByText('心愿已实现').waitFor()
  check(true,'new year wish review survives reload')
  check(report.unexpected===0,'no browser exceptions, cross-origin requests, or sensitive marker in intercepted API requests')
  report.passed=true
} catch (e) {
  process.exitCode=1
  const safe=e.name==='TimeoutError'?'wait timeout':/^[a-zA-Z0-9 ,.-]{1,95}$/.test(e.message)?e.message:'unexpected error'
  console.error(stage,safe,notes.slice(-3))
} finally {
  for(const {p,item} of cleanup){
    const res=await p.request.delete(origin+'/api/capsules/mine/'+item.id,{headers:{Authorization:'Bearer '+item.token,Accept:'application/json'},maxRedirects:0}).catch(()=>undefined)
    if(!res||![200,403].includes(res.status()))process.exitCode=1
  }
  await browser.close()
  if(!process.exitCode){
    writeFileSync(resolve(target,'results.json'),JSON.stringify(report,null,2)+'\n')
    console.log(notes.length,'checks passed')
  }
}

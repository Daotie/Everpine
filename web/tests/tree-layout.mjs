// Offline visual fixtures. No real token, share ID, message or local tree is used here.
import fs from 'node:fs'
import {randomUUID,randomBytes} from 'node:crypto'
import {chromium} from '@playwright/test'
import {generate,fingerprint} from '../src/keys.ts'
const base='http://127.0.0.1:8787'
const dir='../.runtime/screens'
const {publicKey,secret,token}=await generate()
const mark=await fingerprint(publicKey)
const id=randomUUID(),share=randomBytes(16).toString('hex')
const now=Math.floor(Date.now()/1000)
const letterNames=['白鲸','小雪','橘子','阿栗','半糖','小米','蛋挞','羊驼','暖暖','月月','云朵','小小']
const ornaments=[1,20,50,9,14,8,51,5,77,2,0,70,6,52,16,4,10,39,46,41,85]
const wishes=Array.from({length:24},(_,i)=>({id:randomUUID(),slot:i,ornament:ornaments[i%21],private:true,author:letterNames[i%12]}))
const tree={id,share,publicKey,scene:1,style:1,lights:0,topper:1,foreground:3,snow:true,sway:true,track:'hearth',growth:'off',createdAt:now-86400,now,layoutRevision:'a'.repeat(64)}
const longName='把冬天的第一捧雪留给一直陪我看星星的那群朋友们呀'.slice(0,24)
const longText='如果你正好路过这片小小的松林，欢迎在树上给我留一封信。等到我们约好的那天，我想一边喝热可可，一边拆开大家从各地寄来的冬日祝福。希望你一切都好。'.slice(0,72)
const sample={nickname:'小雪',greeting:'想收到你的一封冬日来信。',opensAt:now+86400*7,accepting:true,wishes}
const scenes=[
 ['host',true,sample],
 ['open',false,{...sample,wishes:wishes.slice(0,8),opensAt:null}],
 ['long',true,{...sample,nickname:longName,greeting:longText,accepting:false}],
 ['locked',false,{...sample,nickname:longName,greeting:longText,accepting:false}],
]
const sizes=[[320,568],[360,640],[375,667],[390,844],[430,932],[768,1024],[820,720],[1158,901],[1280,720],[1440,900]]
const skipped=process.argv.includes('--short')
const issues=[]
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const page=await browser.newPage({reducedMotion:'reduce'})
 page.setDefaultTimeout(65000)
 page.on('pageerror',e=>issues.push(e.message))
 await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),{name:'小雪的树',saved:true,key:{tree:id,token,secret}})
 let fixture
 await page.route('**/api/**',route=>route.fulfill({json:fixture}))
 for(const [name,owner,props] of scenes){
  if(skipped&&name==='locked')continue
  fixture={...tree,...props}
  await page.goto(base+(owner?'/mine/'+id:'/t/'+share+'#'+mark))
  await page.locator('.real').waitFor()
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode()))})
  for (const [width,height] of sizes){
   if(skipped&&![320,390,820,1158].includes(width))continue
   await page.setViewportSize({width,height})
   const checks=await page.evaluate(()=>{
    const box=q=>document.querySelector(q)?.getBoundingClientRect()
    const real=box('.real'),tree=box('.tree-wrap'),nav=box('nav'),pager=box('.pager'),actions=box('.hero-actions')
    const mobile=matchMedia('(max-width:760px),(max-aspect-ratio:9/10)').matches
    const errors=[]
    if(tree.width<196||tree.height<226)errors.push('undersized tree '+Math.round(tree.width))
    if(document.documentElement.scrollWidth>innerWidth)errors.push('horizontal scroll')
    if(real.top<nav.bottom-1)errors.push('header overlaps title')
    const txt=document.querySelector('.real p')
    if(txt.scrollHeight>txt.clientHeight+2)errors.push('truncated welcome')
    if(mobile){
     if(tree.top+1<real.bottom)errors.push('tree overlaps intro by '+Math.ceil(real.bottom-tree.top))
     if(tree.bottom>(pager||actions).top+1)errors.push('tree overlaps controls')
     if(pager&&pager.bottom>actions.top)errors.push('pager overlaps call to action')
    }
    if(pager&&Math.abs(pager.left+pager.width/2-tree.left-tree.width/2)>1)errors.push('off-centre page number')
    for(const el of document.querySelectorAll('main button')){
     const r=el.getBoundingClientRect()
     if(!el.getClientRects().length)continue
     if(r.bottom>innerHeight+1||r.right>innerWidth+1||r.top<0||r.left<0){
      errors.push('off screen '+el.textContent.trim().slice(0,6))
      continue
     }
     if(!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))errors.push('covered '+(el.ariaLabel||el.textContent).trim().slice(0,6))
    }
    return [...new Set(errors)]
   })
   if(checks.length)issues.push(name+' '+width+': '+checks.join(', '))
   if([320,390].includes(width)||[820,1158].includes(width)&&['long','host'].includes(name)){
    await page.screenshot({path:dir+'/tree-'+name+'-'+width+'.png',fullPage:true})
   }
  }
  console.log(name,'checked')
 }
}finally{await browser.close()}
if(issues.length){console.log(issues.join('\n'));process.exitCode=1}
else console.log('Tree controls, full welcome text and all ornament hit targets passed.')

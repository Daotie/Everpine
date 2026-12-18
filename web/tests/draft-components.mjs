// Isolated browser component test with local fixtures. No API and no build output.
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { chromium, expect } from '@playwright/test'
import {resolve} from 'node:path'
const entry=resolve('src/draft-fixture.js').replaceAll('\\','/')
const source=`
import { createApp,h,ref } from 'vue'
import Reader from './Reader.vue'
import Capsules from './CapsulesPage.vue'
import * as local from './autoDraft'
import {storageKey} from './keepsakes/capsules'
window.local=local
async function mount(){
  if(location.pathname==='/capsules'){
    if(!localStorage.getItem(storageKey)){
      const saved=[]
      for (const i of [1,2,3]){
        const c={id:crypto.randomUUID(),share:String(i).repeat(32),publicKey:'test'+i,kind:'future_self',
          token:'fixture',secret:'fixture',opensAt:Math.round(Date.now()/1000)+3600,private:true,
          paper:'warm-handwritten',wrap:'deep-starry',recipientLabel:'收件人'+i}
        saved.push(c)
        if(i<3)await local.writeDraft('capsule:copy:'+c.id+':'+c.publicKey,'原文'+i)
      }
      localStorage.setItem(storageKey,JSON.stringify(saved))
    }
    createApp(Capsules,{cards:[]}).mount('#app')
  }else{
    const idx=ref(0)
    createApp({render:()=>h(Reader,{tree:{id:'tree'},wish:{id:'message'+idx.value,ornament:0,private:true},owner:true,
        body:'已开启',opening:false,locked:false,error:'',demo:false,verified:true,now:1,index:idx.value,total:2,starred:false,
        onJump:d=>idx.value+=d,onSendReply:v=>window.sent=v,onReportWish:v=>window.report=v})}).mount('#app')
  }
}
mount()
`
const built=await build({configFile:false,logLevel:'error',plugins:[vue(),{
  name:'draft-fixture',resolveId:id=>id===entry?entry:null,load:id=>id===entry?source:null,
}],build:{write:false,rollupOptions:{input:entry,output:{inlineDynamicImports:true}}}})
const js=built.output.find(o=>o.type==='chunk').code
const browser=await chromium.launch({channel:'msedge'})
try{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width:375,height:812}})
  p.setDefaultTimeout(5000)
  const errors=[]
  p.on('pageerror',err=>errors.push(err.message))
  const base='http://127.0.0.1:8511'
  await p.route('**/*',route=>{
    const req=route.request()
    if(req.url()===base+'/ui.js')return route.fulfill({contentType:'text/javascript',body:js})
    if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<div id="app"></div><script type="module" src="/ui.js"></script>'})
    return route.abort()
  })
  const button=(name,n=0)=>p.getByRole('button',{name,exact:true}).nth(n).click()
  await p.goto(base+'/capsules')
  const body=p.getByLabel('信件正文')
  await body.fill('新年心愿一')
  await p.getByText('已自动保存到本机').first().waitFor()
  await p.reload()
  await expect(body).toHaveValue('新年心愿一')
  const edit=p.getByLabel('替换正文')
  await button('修改')
  await expect(edit).toHaveValue('原文1')
  await edit.fill('修改一')
  await button('修改',1)
  await expect(edit).toHaveValue('原文2')
  await edit.fill('修改二')
  await button('修改',2)
  await expect(edit).toHaveValue('')
  await p.getByText(/本机没有原文/).waitFor()
  await button('修改')
  await expect(edit).toHaveValue('修改一')
  await p.reload()
  await button('修改',1)
  await expect(edit).toHaveValue('修改二')
  await p.goto(base+'/reader')
  const reply=p.getByLabel('回信内容'),report=p.getByLabel(/补充说明/)
  const open=async()=>{await button('发送感谢回信');await button('举报这封祝福')}
  await open()
  await reply.fill('谢谢一')
  await report.fill('说明一')
  await p.locator('.reply-box input[type=checkbox]').check()
  await button('下一封')
  await open()
  await expect(reply).toHaveValue('')
  await expect(report).toHaveValue('')
  await reply.fill('谢谢二')
  await report.fill('说明二')
  await button('上一封')
  await open()
  await expect(reply).toHaveValue('谢谢一')
  await expect(report).toHaveValue('说明一')
  await expect(p.locator('.reply-box .primary')).toBeDisabled()
  await p.locator('.reply-box input[type=checkbox]').check()
  await p.locator('.reply-box .primary').click()
  await button('提交举报')
  await expect(reply).toHaveValue('谢谢一')
  await expect(report).toHaveValue('说明一')
  await p.evaluate(async()=>{window.sent.done();window.report.done();await local.countAutoDrafts()})
  await p.reload()
  await open()
  await expect(reply).toHaveValue('')
  await expect(report).toHaveValue('')
  await button('下一封')
  await open()
  await expect(reply).toHaveValue('谢谢二')
  await expect(report).toHaveValue('说明二')
  expect(errors).toEqual([])
  console.log('PASS capsule compose, edit original, switch drafts, missing original, reload, reply & report isolation, consent and cleanup')
}finally{await browser.close()}

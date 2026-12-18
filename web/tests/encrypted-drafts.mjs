// Run from web. All data is generated in disposable local contexts. No server needed.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from '@playwright/test'
const source = await build({stdin:{contents:`
import * as drafts from './src/drafts'
import * as helper from './src/autoDraft'
import * as cap from './src/keepsakes/capsules'
import {ref,createApp,nextTick} from 'vue'
Object.assign(window,{drafts,helper,cap,nextTick})
const app = createApp({setup(){
const text=ref(''),id=ref('one')
const local=helper.useAutoDraft(()=>id.value,()=>text.value,v=>text.value=v,{empty:v=>!v})
Object.assign(window,{local,text,id})
return ()=>null
}})
app.mount('#app')
`,resolveDir:process.cwd()},bundle:true,format:'iife',write:false})
const browser=await chromium.launch({channel:'msedge'})
try{
  const fresh=async()=>{
    const page=await browser.newPage({serviceWorkers:'block'})
    await page.route('**/*',route=>{
      if(route.request().url()!=='http://127.0.0.1:8511/')return route.abort()
      return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'})
    })
    await page.goto('http://127.0.0.1:8511/')
    await page.addScriptTag({content:source.outputFiles[0].text})
    return page
  }
  const first=await fresh(),second=await fresh()
  const check=await first.evaluate(async()=>{
    const {writeDraft,readDraft,countAutoDrafts,eraseDraft}=helper
    const db=await new Promise((ok,fail)=>{
      const req=indexedDB.open('everpine.local-drafts.v2')
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    const get=async(store,method,...args)=>new Promise((ok,fail)=>{
      const req=db.transaction(store,'readwrite').objectStore(store)[method](...args)
      req.onsuccess=()=>ok(req.result)
      req.onerror=()=>fail(req.error)
    })
    const hidden='在暖炉边写下祝福🎄'.repeat(1500)
    localStorage.setItem('everpine.drafts.v1',JSON.stringify([{treeShare:'tree1',id:'w1',text:hidden,updatedAt:Date.now()}]))
    const migrated=await drafts.listDrafts('tree1')
    const noPlain=!JSON.stringify(localStorage).includes('暖炉')&&!JSON.stringify(sessionStorage).includes('暖炉')
    const isolated=(await drafts.listDrafts('tree2')).length===0
    const key=await get('device','get','key')
    const [box]=await get('drafts','getAll')
    const [address]=await get('drafts','getAllKeys')
    const encrypted=key.extractable===false&&key.algorithm.name==='AES-GCM'&&box.data instanceof ArrayBuffer&&box.iv.length===12&&!new TextDecoder().decode(box.data).includes('暖炉')
    box.iv[0]^=1
    await get('drafts','put',box,address)
    const rejected=(await drafts.listDrafts()).length===0
    await drafts.deleteDraft('w1')
    await writeDraft('expired',hidden,Date.now()-1)
    const expiry=(await readDraft('expired'))===undefined && (await countAutoDrafts())===0
    text.value=hidden
    await local.flush()
    const saved=await readDraft('one')===hidden
    await writeDraft('two','其他草稿')
    id.value='two'
    await nextTick()
    await countAutoDrafts()
    const switched=text.value==='其他草稿'
    text.value='正在保存的草稿'
    const pending=local.flush()
    await local.clear()
    await pending
    const cleared=await readDraft('two')===undefined
    await writeDraft('draft-300k','🎄'.repeat(300000))
    const long=Array.from(await readDraft('draft-300k')).length===300000
    await eraseDraft('draft-300k')
    return {migrated:migrated[0]?.text===hidden,noPlain,isolated,encrypted,rejected,expiry,saved,switched,cleared,long}
  })
  for(const [name,value] of Object.entries(check))assert.equal(value,true,name)
  assert.equal(await second.evaluate(()=>helper.countAutoDrafts()),0)
  await first.reload()
  await first.addScriptTag({content:source.outputFiles[0].text})
  await first.waitForFunction(()=>text.value.includes('暖炉'))
  assert(await first.evaluate(()=>drafts.clearAllLocalDrafts()))
  assert.equal(await first.evaluate(()=>helper.countAutoDrafts()),0)
  console.log('PASS',Object.keys(check).join(', '),'browser isolation, reload, delete all')
}finally{await browser.close()}

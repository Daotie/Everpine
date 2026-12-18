import {test, expect} from '@playwright/test'
import {randomUUID,randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {generate} from '../src/keys.ts'

const button=(root,name)=>root.getByRole('button',{name,exact:true})
const panel=p=>p.locator('.mem-sync')
const sync=p=>button(panel(p),'合并并加密同步')
const status=p=>panel(p).getByRole('status')
const localDB=/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/

function cleanup(id){
  const php=fileURLToPath(new URL('../../.runtime/php/php.exe',import.meta.url))
  const api=fileURLToPath(new URL('../../api/',import.meta.url))
  execFileSync(php,['-r',String.raw`
    require 'vendor/autoload.php';
    $app=require 'bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $db=Illuminate\Support\Facades\DB::connection();
    if (!$app->environment('testing') || $db->getConfig('host')!=='127.0.0.1' ||
        $db->getDatabaseName()!==getenv('DB_DATABASE') ||
        !preg_match('/^[0-9a-f-]{36}$/D',getenv('TEST_TREE'))) exit(1);
    $db->table('trees')->where('id',getenv('TEST_TREE'))->where('nickname','EPmemoryTree')->delete();
  `],{cwd:api,stdio:'ignore',env:{...process.env,TEST_TREE:id}})
}

// Production bundles expose no draft test hooks. Seed the same encrypted IndexedDB
// format as autoDraft.ts and independently check what each device retained.
function drafts(page,entries=[]){
  return page.evaluate(async entries=>{
    const enc=new TextEncoder()
    const req=r=>new Promise((resolve,reject)=>{
      r.onsuccess=()=>resolve(r.result)
      r.onerror=()=>reject(r.error)
    })
    const open=indexedDB.open('everpine.local-drafts.v2',1)
    open.onupgradeneeded=()=>{
      open.result.createObjectStore('device')
      open.result.createObjectStore('drafts').createIndex('expires','expires')
    }
    const db=await req(open)
    try{
      const store=(name,mode='readonly')=>db.transaction(name,mode).objectStore(name)
      let key=await req(store('device').get('key'))
      if(!key){
        key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
        await req(store('device','readwrite').add(key,'key'))
      }
      const params=(id,iv,expires)=>({name:'AES-GCM',iv,additionalData:enc.encode(id+'/'+expires)})
      for(const [name,value] of entries){
        const hash=await crypto.subtle.digest('SHA-256',enc.encode('Everpine/draft/v2/'+name))
        const id=(name.startsWith('wish-copy:')?'wish:':'')+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
        const expires=Date.now()+86400000
        const iv=crypto.getRandomValues(new Uint8Array(12))
        const data=await crypto.subtle.encrypt(params(id,iv,expires),key,enc.encode(JSON.stringify(value)))
        await req(store('drafts','readwrite').put({iv,data,expires},id))
      }
      const entriesOnDisk=store('drafts')
      const [ids,rows]=await Promise.all([req(entriesOnDisk.getAllKeys()),req(entriesOnDisk.getAll())])
      const result=[]
      for(const [i,{iv,expires,data}] of rows.entries()){
        const bytes=await crypto.subtle.decrypt(params(ids[i],iv,expires),key,data)
        const value=JSON.parse(new TextDecoder().decode(bytes))
        if(ids[i].startsWith('wish:'))result.push(value.text)
        else if(value.body)result.push(value.body)
      }
      return result.sort()
    }finally{db.close()}
  },entries)
}

test.use({serviceWorkers:'block'})
test('两台设备手动同步 · 只发密文、版本冲突、保留不同草稿与撤回状态、删除云端副本',async({browser,page,request,baseURL})=>{
  const env=process.env
  if(new URL(baseURL).hostname!=='127.0.0.1'||env.APP_ENV!=='testing'||env.DB_HOST!=='127.0.0.1'||
     env.DB_URL||!localDB.test(env.DB_DATABASE||''))throw Error('Local test database required')
  const keys=await generate()
  const headers={Authorization:'Bearer '+keys.token}
  const created=await request.post('/api/trees',{data:{
    ownerHash:keys.ownerHash,publicKey:keys.publicKey,style:1,scene:0,lights:1,
    nickname:'EPmemoryTree',opensAt:Math.floor(Date.now()/1000)+86400,
  }})
  expect(created.ok()).toBe(true)
  const tree=await created.json()
  let phone
  try{
    const mine='/api/mine/'+tree.id
    const path=mine+'/memory'
    const card={name:tree.nickname,saved:true,key:{tree:tree.id,secret:keys.secret,token:keys.token}}
    const treeShare=randomBytes(16).toString('hex')
    const receipt={wishId:randomUUID(),treeShare,treeName:'冬日信箱',senderToken:randomBytes(32).toString('hex'),
      replySecret:(await generate()).secret,private:true,createdAt:Date.now(),opensAt:tree.opensAt}
    const wish={treeShare,treeName:receipt.treeName,id:'draft-'+randomUUID(),ornament:1,paper:'classic-christmas',
      wrap:'ribbon',format:'plain',author:'',revealMode:'anonymous',secret:true,text:'EP_wish_first_'+randomUUID(),updatedAt:Date.now()}
    const capsule={body:'EP_capsule_first_'+randomUUID(),author:'',recipient:'自己',private:true}
    const secondWish={...wish,text:'EP_wish_second_'+randomUUID(),updatedAt:wish.updatedAt+5000}
    const secondCapsule={...capsule,body:'EP_capsule_second_'+randomUUID()}
    const protectedValues=[keys.secret,receipt.senderToken,receipt.replySecret,wish.text,capsule.body,secondWish.text,secondCapsule.body,treeShare]
    const leaked=wire=>protectedValues.some(v=>wire.includes(v)||wire.includes(encodeURIComponent(v)))
    const putReceipt=(device,r)=>device.evaluate(r=>localStorage.setItem('everpine.sent.v1',JSON.stringify([r])),r)
    const receiptMatches=(device,expected)=>device.evaluate(expected=>{
      const rows=JSON.parse(localStorage.getItem('everpine.sent.v1')||'[]')
      if(!expected)return !rows.length
      return rows.length===1&&rows[0].wishId===expected.wishId&&rows[0].senderToken===expected.senderToken&&
        rows[0].replySecret===expected.replySecret&&rows[0].withdrawnAt===expected.withdrawnAt
    },expected)
    const submit=async(device,code=200)=>{
      const response=device.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='PUT')
      await sync(device).click()
      const res=await response
      expect(res.status()).toBe(code)
      const body=res.request().postDataJSON()
      expect(Object.keys(body).sort()).toEqual(['envelope','previous','revision'])
      expect((Buffer.from(body.envelope,'base64url').length-28)%4096).toBe(0)
      await expect(status(device)).toContainText(code===409?/刷新/:/已同步|已合并/)
    }
    const refresh=async device=>{
      const res=device.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET')
      await button(panel(device),'刷新资料状态').click()
      const snapshot=await res
      expect(snapshot.ok()).toBe(true)
      expect(leaked(await snapshot.text())).toBe(false)
      await expect(sync(device)).toBeEnabled()
    }
    phone=await browser.newPage({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true,
      serviceWorkers:'block',reducedMotion:'reduce'})
    let exposed=false,writes=0
    for(const device of [page,phone]){
      device.on('request',req=>{
        if(leaked(JSON.stringify([req.url(),req.headers(),req.postData()])))exposed=true
        if(new URL(req.url()).pathname===path&&req.method()==='PUT')writes++
      })
      await device.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),card)
      await device.goto('/mine/'+tree.id)
      await button(device,'我的树').click()
      await button(device,'同步寄信记录与草稿').click()
      await expect(panel(device)).toContainText('暂无云端资料')
      const boxes=panel(device).getByRole('checkbox')
      await expect(boxes).toHaveCount(3)
      await expect(sync(device)).toBeDisabled()
      for(const box of await boxes.all()){
        await expect(box).not.toBeChecked()
        await box.check()
      }
    }
    const address='wish-copy:'+wish.id
    await drafts(page,[[address,wish],['capsule:new',capsule]])
    await putReceipt(page,receipt)
    expect(writes).toBe(0)
    await submit(page)
    expect(await receiptMatches(phone,null)).toBe(true)
    const reader=await generate()
    expect((await request.post(mine+'/devices',{headers,data:{hash:reader.ownerHash,name:'EPmemoryReader'}})).ok()).toBe(true)
    expect((await request.get(path,{headers:{Authorization:'Bearer '+reader.token}})).status()).toBe(403)

    // Both browsers initially read the empty slot. A stale non-empty local edit
    // must not replace the first writer's encrypted snapshot.
    await drafts(phone,[[address,secondWish]])
    await submit(phone,409)
    expect(await drafts(phone)).toEqual([secondWish.text])
    expect(await receiptMatches(phone,null)).toBe(true)
    await refresh(phone)
    await submit(phone)
    expect(await receiptMatches(phone,receipt)).toBe(true)
    expect(await drafts(phone)).toEqual([wish.text,secondWish.text,capsule.body].sort())

    await drafts(phone,[['capsule:new',secondCapsule]])
    const withdrawn={...receipt,withdrawnAt:Date.now(),senderToken:'',replySecret:undefined}
    await putReceipt(phone,withdrawn)
    await sync(phone).click()
    await expect(status(phone)).toContainText(/胶囊草稿不同/)
    expect(writes).toBe(3)
    await panel(phone).getByRole('checkbox',{name:/时间胶囊/}).uncheck()
    await submit(phone)
    await refresh(page)
    await submit(page)
    expect(await receiptMatches(page,withdrawn)).toBe(true)
    expect(await drafts(page)).toEqual([wish.text,secondWish.text,capsule.body].sort())
    await refresh(phone)
    await submit(phone)
    expect(await drafts(phone)).toEqual([wish.text,secondWish.text,secondCapsule.body].sort())
    expect(await receiptMatches(phone,withdrawn)).toBe(true)
    await button(panel(phone),'删除云端副本').click()
    await button(phone.locator('dialog.ep-confirm'),'删除同步资料').click()
    await expect(panel(phone)).toContainText('暂无云端资料')
    expect(await (await request.get(path,{headers})).json()).toEqual({revision:null,envelope:null,updated:null})
    expect(await drafts(phone)).toEqual([wish.text,secondWish.text,secondCapsule.body].sort())
    expect(await receiptMatches(page,withdrawn)).toBe(true)
    expect(exposed).toBe(false)
  }finally{
    try{await phone?.close()}finally{cleanup(tree.id)}
  }
})

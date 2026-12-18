import {test, expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {generate} from '../src/keys.ts'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
test.use({serviceWorkers:'block'})
test('云恢复码：跨设备恢复、错误口令、无明文上传、默认无持久化',async({browser,page,request,baseURL})=>{
  const env=process.env
  if(new URL(baseURL).hostname!=='127.0.0.1'||env.APP_ENV!=='testing'||env.DB_HOST!=='127.0.0.1'||
    !/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(env.DB_DATABASE||''))throw Error('Local test database required')
  const keys=await generate()
  const headers={Authorization:'Bearer '+keys.token}
  const treeRes=await request.post('/api/trees',{data:{ownerHash:keys.ownerHash,publicKey:keys.publicKey,
    style:1,scene:0,lights:1,nickname:'EP测试云备份',opensAt:Math.floor(Date.now()/1000)+86400}})
  expect(treeRes.ok()).toBeTruthy()
  const tree=await treeRes.json()
  const mine='/api/mine/'+tree.id
  const fresh=await browser.newPage({baseURL,viewport:{width:375,height:790},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
  let leaked=false,checks=0,code=''
  const pass=randomUUID()
  const inspect=req=>{
    const url=new URL(req.url())
    if(!url.pathname.startsWith('/api/'))return
    const data=JSON.stringify([req.url(),req.postData()])
    if([keys.token,keys.secret,pass,code,code.replace(/-/g,'')].some(s=>s&&data.includes(s)))leaked=true
    if(url.pathname==='/api/cloud/recover'&&req.headers().authorization)leaked=true
  }
  page.on('request',inspect)
  fresh.on('request',req=>{
    inspect(req)
    if(new URL(req.url()).pathname===mine)checks++
  })
  try{
    await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),
      {name:tree.nickname,saved:true,key:{tree:tree.id,secret:keys.secret,token:keys.token}})
    await page.goto('/mine/'+tree.id)
    await button(page,'我的树').click()
    await button(page,'管理加密云备份').click()
    await button(page,'创建云恢复码').click()
    code=await page.locator('.ep-vault code').innerText()
    await page.getByLabel('我已单独保存恢复码').check()
    await page.getByLabel('设置独立口令（至少 12 个字符）').fill(pass)
    await page.getByLabel('再次输入独立口令').fill(pass)
    await button(page,'保存加密备份').click()
    await expect(button(page,'删除恢复码备份')).toBeVisible()
    await fresh.goto('/')
    await button(fresh,'我的树').click()
    await button(fresh,'从云备份恢复').click()
    await button(fresh,'使用云恢复码').click()
    await fresh.getByLabel('云恢复码',{exact:true}).fill(code)
    await fresh.getByLabel('云备份口令').fill(pass+'wrong')
    await button(fresh,'取回加密备份').click()
    await expect(fresh.locator('.ep-vault [role=alert]')).toBeVisible()
    expect(checks).toBe(0)
    await fresh.getByLabel('云备份口令').fill(pass)
    await button(fresh,'取回加密备份').click()
    await expect(fresh).toHaveURL(new URL(mine.replace('/api/','/'),baseURL).href)
    expect(checks).toBeGreaterThan(0)
    expect(leaked).toBe(false)
    expect(await fresh.evaluate(()=>localStorage.getItem('everpine.cards.v1')==null)).toBe(true)
  }finally{await fresh.close();await request.delete(mine,{headers})}
})

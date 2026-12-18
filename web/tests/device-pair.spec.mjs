import {test, expect} from '@playwright/test'
import {generate} from '../src/keys.ts'

const button=(page,name)=>page.getByRole('button',{name,exact:true})
test.use({serviceWorkers:'block'})
test('扫码授权阅读 · 双浏览器核对、截图识别、独立令牌及撤销',async({browser,page,request,baseURL})=>{
  const env=process.env
  if(new URL(baseURL).hostname!=='127.0.0.1'||env.APP_ENV!=='testing'||env.DB_HOST!=='127.0.0.1'||
    !/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(env.DB_DATABASE||''))throw Error('Local test database required')
  const keys=await generate()
  const headers={Authorization:'Bearer '+keys.token}
  const treeRes=await request.post('/api/trees',{data:{ownerHash:keys.ownerHash,publicKey:keys.publicKey,
    style:1,scene:0,lights:1,nickname:'EP测试配对',opensAt:Math.floor(Date.now()/1000)+86400}})
  expect(treeRes.ok()).toBeTruthy()
  const tree=await treeRes.json()
  const mine='/api/mine/'+tree.id
  const fresh=await browser.newPage({baseURL,viewport:{width:375,height:790},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
  let leaked=false,deviceAccess=''
  const inspect=req=>{
    const url=new URL(req.url())
    if(url.pathname===mine&&req.method()==='GET'&&req.headers().authorization)deviceAccess=req.headers().authorization
    if(!url.pathname.startsWith('/api/'))return
    const data=JSON.stringify([req.url(),req.postData(),req.headers()])
    if([keys.token,keys.secret,'EPPAIR1.'].some(s=>data.includes(s)))leaked=true
  }
  fresh.on('request',inspect)
  page.on('request',req=>{if(req.url().includes('/api/pair/'))inspect(req)})
  try{
    await page.route('**/mine/'+tree.id,async route=>{
      if(route.request().resourceType()!=='document')return route.continue()
      const response=await route.fetch()
      await route.fulfill({response,headers:{...response.headers(),'permissions-policy':'camera=()'}})
    })
    await page.addInitScript(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),
      {name:tree.nickname,saved:true,key:{tree:tree.id,secret:keys.secret,token:keys.token}})
    await page.goto('/mine/'+tree.id)
    await button(page,'我的树').click()
    await button(page,'设备管理与授权').click()
    await button(page,'授权新设备').click()
    await expect(page.getByLabel('配对码截图')).toHaveCount(1)
    await expect(button(page,'扫码')).toHaveCount(0)
    await fresh.goto('/')
    await button(fresh,'我的树').tap()
    await button(fresh,'用旧设备授权阅读').tap()
    const img=fresh.getByAltText('临时设备配对码')
    await expect(img).toBeVisible()
    const png=Buffer.from((await img.getAttribute('src')).split(',')[1],'base64')
    await page.getByLabel('配对码截图').setInputFiles({name:'pair.png',mimeType:'image/png',buffer:png})
    await expect(fresh.locator('.ep-pair-digits')).toBeVisible()
    expect(await fresh.locator('.ep-pair-digits').textContent()).toEqual(await page.locator('.ep-pair-digits').textContent())
    await expect(button(page,'数字一致，授权这台设备')).toHaveCount(0)
    await button(fresh,'数字一致，申请授权').tap()
    await page.getByLabel('新设备名称').fill('配对阅读设备')
    await button(page,'数字一致，授权这台设备').click()
    await expect(fresh).toHaveURL(new URL('/mine/'+tree.id,baseURL).href)
    await expect(button(fresh,'阅读设备')).toBeVisible()
    expect(leaked).toBeFalsy()
    expect(!!deviceAccess&&deviceAccess!==headers.Authorization).toBeTruthy()
    const active=(await (await request.get(mine+'/devices',{headers})).json()).devices
    expect(active).toHaveLength(1)
    expect(active[0].label).toBe('配对阅读设备')
    const device={Authorization:deviceAccess}
    expect((await request.get(mine+'/devices',{headers:device})).status()).toBe(403)
    expect((await request.delete(mine+'/devices/'+active[0].id,{headers})).ok()).toBeTruthy()
    expect((await request.get(mine,{headers:device})).ok()).toBeFalsy()
    expect((await request.get(mine,{headers})).ok()).toBeTruthy()
  } finally{
    await fresh.close()
    await request.delete(mine,{headers})
  }
})

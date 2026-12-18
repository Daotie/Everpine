import {test,expect} from '@playwright/test'
import {generate} from '../src/keys.ts'
test('匿名树主实时收件、未拆封预览与通知偏好',async({page,request,baseURL})=>{
  expect(baseURL).toBe('http://127.0.0.1:' + (process.env.EVERPINE_TEST_PORT || '8791'))
  const k=await generate()
  const headers={Authorization:'Bearer '+k.token}
  const create=await request.post('/api/trees',{data:{ownerHash:k.ownerHash,publicKey:k.publicKey,style:1,scene:0,lights:1,nickname:'EP测试提醒',opensAt:Math.floor(Date.now()/1000)+86400}})
  expect(create.ok()).toBeTruthy()
  const t=await create.json()
  try{
    await page.setViewportSize({width:390,height:844})
    await page.goto('/')
    await page.evaluate(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),{name:t.nickname,saved:true,key:{tree:t.id,secret:k.secret,token:k.token}})
    await page.goto('/mine/'+t.id)
    await expect(page.getByRole('button',{name:'我的信箱',exact:true})).toBeVisible()
    await page.waitForResponse(r=>r.url().endsWith('/notifications/pulse')&&r.ok())
    const body='密封祝福🎄'
    const result=await request.post('/api/t/'+t.share+'/wishes',{data:{ornament:2,private:false,content:body,countMode:'exact',slot:0}})
    expect(result.ok()).toBeTruthy()
    await expect(page.locator('.pendent.justHung')).toHaveCount(1,{timeout:16000})
    await page.locator('.pendent').first().click({force:true})
    await expect(page.locator('.reader')).toContainText('5 字')
    await expect(page.locator('.reader')).not.toContainText(body)
    const received=await request.get('/api/mine/'+t.id+'/notifications',{headers})
    expect((await received.json()).unread).toBe(1)
    await page.goto('/#notifications')
    await page.getByRole('button',{name:/只看未读.*1 条未读/}).click()
    await expect(page.getByRole('button',{name:/查看全部.*1 条未读/})).toBeEnabled()
    await page.getByRole('button',{name:'标为已读',exact:true}).last().click()
    await expect(page.getByText('没有未读通知。')).toBeVisible()
    await expect.poll(async()=> (await (await request.get('/api/mine/'+t.id+'/notifications',{headers})).json()).unread).toBe(0)
    await page.getByRole('button',{name:'通知偏好',exact:true}).click()
    const wish=page.getByRole('checkbox',{name:'新祝福 · 站内'})
    await expect(wish).toBeChecked()
    await wish.uncheck()
    await page.getByRole('button',{name:'保存偏好'}).click()
    await expect(page.getByText('已保存这棵树的通知偏好。')).toBeVisible()
    expect((await (await request.get('/api/mine/'+t.id+'/alerts',{headers})).json()).preferences.types.wish).toEqual([])
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  }finally{await request.delete('/api/mine/'+t.id,{headers})}
})

test('通知链接在新标签与已打开的首页均能打开通知中心',async({page, baseURL})=>{
  expect(baseURL).toBe('http://127.0.0.1:' + (process.env.EVERPINE_TEST_PORT || '8791'))
  for(const width of [390,1179]){
    await page.setViewportSize({width,height:844})
    await page.goto('/#notifications')
    const title=page.locator('.notices h2')
    await expect(title).toBeVisible()
    await expect(page).toHaveURL(baseURL+'/')
    await page.keyboard.press('Escape')
    await expect(title).toBeHidden()
    await page.evaluate(()=>location.hash='notifications')
    await expect(title).toBeVisible()
    await expect(page).toHaveURL(baseURL+'/')
    await page.goto('about:blank')
  }
})

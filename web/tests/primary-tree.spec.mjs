import {test, expect} from '@playwright/test'
import {generate} from '../src/keys.ts'
test.use({serviceWorkers:'block',viewport:{width:375,height:790},hasTouch:true,isMobile:true})
test('手机端主树优先、同年新树确认、跨标签页忘记凭据',async({page,context,request,baseURL},testInfo)=>{
  expect(baseURL).toBe('http://127.0.0.1:' + (process.env.EVERPINE_TEST_PORT || '8791'))
  expect(process.env.APP_ENV).toBe('testing')
  expect(process.env.DB_HOST).toBe('127.0.0.1')
  expect(process.env.DB_DATABASE).toMatch(/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/)
  const cards=[]
  try {
    const now=Number((await request.get('/api/health')).headers()['x-everpine-time'])
    const year=new Date(now*1000+28800000).getUTCFullYear()
    for(const name of ['冬日松林','林间小径']){
      const k=await generate()
      const response=await request.post('/api/trees',{data:{ownerHash:k.ownerHash,publicKey:k.publicKey,
        style:1,scene:0,lights:1,nickname:name,opensAt:now+3600}})
      expect(response.ok()).toBeTruthy()
      cards.push({name,year,saved:true,key:{tree:(await response.json()).id,secret:k.secret,token:k.token}})
    }
    await page.goto('/')
    await page.evaluate(items=>localStorage.setItem('everpine.cards.v1',JSON.stringify(items)),cards)
    const open=()=>page.getByRole('button',{name:'我的树',exact:true}).tap()
    await page.goto('/mine/'+cards[0].key.tree)
    await expect(page.locator('.tools')).toBeVisible()
    await open()
    const primary=page.locator('.tree-line').filter({hasText:cards[1].name}).locator('.pin')
    await primary.tap()
    await expect(primary).toHaveAttribute('aria-pressed','true')
    expect(await page.locator('.identity-area').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
    await page.screenshot({path:testInfo.outputPath('mobile.png')})
    await page.goto('/')
    await expect(page).toHaveURL(new URL('/mine/'+cards[1].key.tree,baseURL).href)
    await expect(page.locator('.tools')).toBeVisible()
    await open()
    await page.getByRole('button',{name:'种一棵新树',exact:true}).tap()
    await expect(page.getByText(/今年已经有树了/)).toBeVisible()
    const other=await context.newPage()
    await other.goto('/security')
    await other.evaluate(card=>localStorage.setItem('everpine.cards.v1',JSON.stringify([card])),cards[0])
    await expect(page).toHaveURL(baseURL+'/')
    await other.close()
  } finally{
    for(const {key} of cards)await request.delete('/api/mine/'+key.tree,{headers:{Authorization:'Bearer '+key.token}})
  }
})

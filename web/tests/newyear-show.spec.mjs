import {test,expect} from '@playwright/test'

test.use({serviceWorkers:'block'})
const share='a'.repeat(32)
const row={id:'show-fixture',launched:true,design:{seed:20270101,shape:'chrysanthemum',color:'#FFD66B',size:2,effect:'glow',x:0,y:.6}}

test.beforeEach(async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('everpine.lang.v1','en'))
  await page.route('**/api/**',async route=>{
    const body=route.request().url().includes('/site-status')?{features:{new_year_activity:true}}:route.request().url().includes('/new-year/2027/space/')?{fireworks:[row]}:{}
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)})
  })
})

test('saved show can finish, skip, replay and leave without page errors',async({page},testInfo)=>{
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/newyear/'+share)
  const stage=page.locator('.newyear-observatory')
  const skip=stage.getByRole('button',{name:'Skip the fireworks show',exact:true})
  await expect(skip).toBeVisible()
  await expect(stage.getByRole('button',{name:'Preview and place',exact:true})).toBeVisible()
  await skip.click()
  await expect(stage.locator('.observatory-hud')).toContainText('Show skipped.')
  await expect(skip).toHaveCount(0)
  await stage.getByRole('button',{name:'Replay the formal show',exact:true}).click()
  await expect(skip).toBeVisible()
  await expect(stage.locator('.observatory-hud')).toContainText('Finale · Wishes gathered',{timeout:15000})
  await expect(skip).toHaveCount(0)
  await page.screenshot({path:testInfo.outputPath('show-finale-desktop.png')})
  await stage.getByRole('button',{name:'Replay the formal show',exact:true}).click()
  await expect(skip).toBeVisible()
  await stage.getByRole('button',{name:'Leave observatory',exact:true}).click()
  await expect(stage).toHaveCount(0)
  expect(errors).toEqual([])
})

test('English show controls fit narrow and short mobile viewports',async({page},testInfo)=>{
  for(const [width,height] of [[320,844],[360,844],[320,568]]){
    await page.setViewportSize({width,height})
    await page.goto('/newyear/'+share)
    const stage=page.locator('.newyear-observatory')
    const skip=stage.getByRole('button',{name:'Skip the fireworks show',exact:true})
    await expect(skip).toBeVisible()
    const boxes=await stage.evaluate(el=>{
      const stage=el.getBoundingClientRect(),designer=el.querySelector('.firework-designer').getBoundingClientRect(),footer=el.querySelector('.observatory-foot').getBoundingClientRect(),hud=el.querySelector('.observatory-hud').getBoundingClientRect()
      return {stage:{left:stage.left,right:stage.right},designerTop:designer.top,designerBottom:designer.bottom,footerTop:footer.top,hudBottom:hud.bottom,buttons:[...el.querySelectorAll('.observatory-foot button')].map(button=>{const r=button.getBoundingClientRect();return {left:r.left,right:r.right,height:r.height,overflow:button.scrollWidth-button.clientWidth}})}
    })
    expect(boxes.designerBottom).toBeLessThanOrEqual(boxes.footerTop)
    expect(boxes.designerTop).toBeGreaterThanOrEqual(boxes.hudBottom)
    const place=stage.getByRole('button',{name:'Preview and place',exact:true})
    await place.scrollIntoViewIfNeeded()
    await expect(place).toBeVisible()
    const placeBox=await place.boundingBox()
    expect(placeBox.y).toBeGreaterThanOrEqual(boxes.designerTop)
    expect(placeBox.y+placeBox.height).toBeLessThanOrEqual(boxes.designerBottom)
    for(const box of boxes.buttons){
      expect(box.left).toBeGreaterThanOrEqual(boxes.stage.left)
      expect(box.right).toBeLessThanOrEqual(boxes.stage.right)
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.overflow).toBeLessThanOrEqual(1)
    }
    await page.screenshot({path:testInfo.outputPath('show-mobile-'+width+'x'+height+'.png'),fullPage:true})
    await skip.click()
    await expect(stage.locator('.observatory-hud')).toContainText('Show skipped.')
  }
})

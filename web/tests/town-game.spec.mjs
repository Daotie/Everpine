import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const BASE = 'http://127.0.0.1:'+(process.env.EVERPINE_TEST_PORT||'8787')
const ROOT = path.resolve(process.cwd(), '..')
const PHP = path.join(ROOT, '.runtime', 'php', 'php.exe')

function cleanupTestData() {
  if (process.env.DB_HOST !== '127.0.0.1' || !/^everpine_(?:v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(process.env.DB_DATABASE || '')) throw new Error('Use an isolated local everpine_test database for fixture cleanup')
  try {
    execFileSync(PHP, ['-r', `
      require '../api/vendor/autoload.php';
      $app = require '../api/bootstrap/app.php';
      $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();
      use Illuminate\\Support\\Facades\\DB;
      $connection = DB::connection();
      if ($connection->getDatabaseName() !== getenv('DB_DATABASE') || $connection->getConfig('host') !== '127.0.0.1') exit(1);
      DB::table('trees')->where('nickname', 'like', 'EP雪验%')->delete();
      DB::table('villages')->where('name', 'like', 'EP雪验%')->delete();
    `], { stdio: 'ignore' })
  } catch { throw new Error('Fixture cleanup failed. Check the isolated test connection.') }
}

test.beforeAll(() => cleanupTestData())
test.afterAll(() => cleanupTestData())

async function createTreeUi(page, nickname, immediate = false) {
  await page.goto(BASE)
  await page.getByRole('button', { name: '种下我的树' }).click()
  const dlg = page.locator('dialog')
  await dlg.getByRole('button', { name: '下一步' }).click()
  await dlg.getByPlaceholder('留空显示「匿名朋友」').fill(nickname)
  if (immediate) await dlg.getByRole('button', { name: '随时可拆' }).click()
  await dlg.getByLabel('在此浏览器记住树主密钥').check()
  await dlg.getByRole('button', { name: '种下我的树' }).click()
  await expect(dlg.getByText('树种好了！请备份密钥')).toBeVisible({ timeout: 10000 })
  await dlg.getByRole('button', { name: '进入我的树' }).click()
}


test.use({launchOptions:{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']},reducedMotion:'reduce'})
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const click=async (p,name)=>button(p,name).click({timeout:40000})
const shot=async(p,id)=>{
  await p.waitForTimeout(1400)
  await p.screenshot({path:'../.runtime/v3/game-'+id+'.png',timeout:20000})
}
async function ready(p) {
  await expect(p.locator('.t-world')).toBeVisible()
  await expect(p.locator('.t-wait')).toHaveCount(0)
  await expect(p.locator('.t-world')).toBeVisible()
}
const save=r=>r.url().includes('/homes/0')&&r.request().method()==='PUT'&&r.ok()
async function home(p) {
  await ready(p)
  await click(p,'回家')
  await click(p,'进屋装修')
  await expect(button(p,'装修')).toBeVisible()
}
test('Three.js town, real persistence, visits, mobile, privacy and fallback',async({browser,page})=>{
  test.setTimeout(600000)
  const guest=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
  const issues=[], seats=new Map()
  for(const p of [page,guest]){
    const client=p===page?'host':'guest'
    p.on('response',async r=>{
      if(!r.url().endsWith('/presence'))return
      const action=r.request().postDataJSON()?.camp?.action
      if(!action&&r.ok())return
      const state=(await r.json().catch(()=>null))?.camp
      if(action==='join'&&r.ok()&&state?.seat>=0){
        const {sites,pose}=r.request().postDataJSON()
        seats.set(client,{sites,seat:state.seat,distance:Math.hypot(pose.x,pose.z)})
      }
      console.log('presence',client,action||'pulse',r.status(),state?.seat,state?.error||'-')
    })
    p.on('requestfailed',r=>{if(r.url().endsWith('/presence'))console.log('presence failure',client,r.postDataJSON()?.camp?.action||'pulse',r.failure()?.errorText)})
    const safePath = url => new URL(url).pathname.replace(/(?:v-|[0-9a-f]{8}-)[a-zA-Z0-9-]+|[a-zA-Z0-9_-]{20,}/g, '…')
    p.on('response', r => { if(r.status() >= 500) { const failure = [r.status(),r.request().method(),safePath(r.url())]; issues.push(failure); console.log('HTTP error', ...failure) } })
    p.on('requestfailed', r => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') console.log('Network failure', safePath(r.url()), r.failure()?.errorText) })
    p.on('pageerror',e=>{issues.push(e.message);console.log(e.message)})
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
    p.on('response',r=>{if(r.url().includes('survey.worker')||r.url().endsWith('.glb'))console.log('Asset',r.status(),r.headers()['content-type'])})
  }
  try{
    await createTreeUi(page,'EP雪验云杉')
    await page.goto(BASE+'/village')
    await click(page,'创建专属小镇')
    const name=page.getByLabel('小镇名称')
    await expect(name).not.toHaveAttribute('placeholder',/.+/)
    await name.fill('EP雪验松风谷')
    await expect(page.getByLabel('访问权限')).toHaveValue('unlisted')
    await page.getByLabel('访问权限').selectOption('public')
    await click(page,'创建并落户第一棵树')
    await ready(page)
    const village=page.url()
    expect(village).toContain('/v/')
    await shot(page,'plaza')
    // A real owner walks into the bakery, fills the first order and resumes from a remount.
    await click(page,'小镇生活')
    await page.locator('.t-sheet .resident').filter({hasText:'麦香面包店'}).click()
    await page.locator('.t-shop').click()
    const bakery=page.locator('.bake')
    await expect(bakery).toContainText('今天的目标')
    await click(page,'开始营业')
    const prop=id=>bakery.locator('.counter [data-item="'+id+'"]')
    const spread=async id=>{
      const jar=await prop('jam-'+id).boundingBox()
      const plate=await prop('plate').boundingBox()
      const width=(await bakery.locator('.counter').boundingBox()).width
      const x=plate.x+plate.width*.5,y=plate.y+plate.height*.5
      await page.mouse.move(jar.x+jar.width*.5,jar.y+jar.height*.5)
      await page.mouse.down()
      await page.mouse.move(x,y,{steps:5})
      await page.mouse.move(x+width*.07,y,{steps:4})
      await page.mouse.up()
    }
    await prop('dough-0').dragTo(prop('oven-0'))
    await prop('pot').click()
    await expect(bakery.locator('.oven.ready')).toBeVisible()
    await prop('oven-0').dragTo(prop('plate'))
    await spread(1)
    await expect(bakery.locator('.tray')).toContainText('蜂蜜')
    await prop('plate').dragTo(prop('guest-1'))
    await expect(bakery).toContainText('需要草莓酱')
    await expect(bakery).toContainText('出餐 0 / 3')
    await spread(0)
    await prop('plate').dragTo(prop('guest-1'))
    await expect(bakery).toContainText('出餐 1 / 3')
    await expect(bakery.locator('canvas')).toBeVisible()
    await shot(page,'bakery')
    await page.keyboard.press('Escape')
    await expect(bakery).toContainText('已暂停')
    await page.keyboard.press('Escape')
    await page.locator('.t-shop').click()
    await expect(bakery).toContainText('继续营业')
    await expect(bakery).toContainText('出餐 1 / 3')
    await page.keyboard.press('Escape')
    await page.locator('[data-game=dough]').click()
    await expect(page.locator('.life-game canvas')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-game=dough]')).toBeFocused()
    await click(page,'关闭')
    await click(page,'小镇生活')
    await click(page,'冬日手帐')
    await click(page,'加入路线钟楼工坊')
    await click(page,'下一站 · 钟楼工坊')
    await click(page,'冬日手帐')
    await click(page,'路线')
    await expect(page.locator('.winter-journal')).toContainText('已抵达 1 / 1')
    await click(page,'再走一遍')
    await expect(button(page,'下一站 · 钟楼工坊')).toBeFocused()
    await page.keyboard.press('Escape')
    await click(page,'冬日手帐')
    await click(page,'路线')
    await expect(page.locator('.winter-journal')).toContainText('已抵达 0 / 1')
    await click(page,'关闭')
    await click(page,'小镇生活')
    await click(page,'冬日音乐盒')
    await click(page,'录谱')
    await page.keyboard.press('3')
    await page.keyboard.press('5')
    await click(page,'停录')
    await expect(page.locator('.mb-strip button')).toHaveCount(2)
    await page.keyboard.press('Escape')
    await click(page,'关闭')
    await expect(page.locator('.t-stick')).toBeVisible()
    await page.keyboard.down('d')
    await page.waitForTimeout(500)
    await page.keyboard.up('d')
    await click(page,'向右旋转')
    await click(page,'切换昼夜')
    await click(page,'回家')
    await expect(button(page,'进屋装修')).toBeVisible({timeout:45000})
    await expect(page.locator('.house-panel')).toHaveCount(0)
    await shot(page,'home')
    await page.keyboard.press('e')
    await expect(button(page,'装修')).toBeVisible()
    await shot(page,'room')
    await click(page,'装修')
    await page.locator('.hp-shelf button').filter({hasText:'小熊'}).click()
    await click(page,'旋转')
    await click(page,'收起')
    await click(page,'撤销')
    await click(page,'重做')
    await click(page,'撤销')
    await click(page,'配色')
    const saving=page.waitForResponse(r=>save(r)&&r.request().postDataJSON().look.paper===2)
    await click(page,'墙纸3')
    const data=await (await saving).json()
    expect(data.items.some(i=>i.kind==='bear'&&i.r===1)).toBeTruthy()
    await expect(page.locator('.hp-status')).toContainText('已保存')
    await shot(page,'decor')
    await click(page,'完成')
    await click(page,'出门')
    await page.reload()
    await ready(page)
    const reload=page.waitForResponse(r=>r.url().endsWith('/homes/0')&&r.ok())
    await home(page)
    const fresh=await (await reload).json()
    expect(fresh.items).toEqual(data.items)
    expect(fresh.look.paper).toBe(2)
    await click(page,'照片墙')
    await click(page,'拍照')
    await expect(page.locator('.hp-shot')).toBeVisible()
    await click(page,'出门')
    await createTreeUi(guest,'EP雪验雪鸮')
    await guest.goto(village)
    await ready(guest)
    await click(guest,'加入小镇')
    const picker=guest.getByRole('dialog',{name:'在小镇安个家'})
    await expect(picker).toBeVisible()
    await picker.getByText('港湾夜色',{exact:true}).click()
    const settling=guest.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/join'))
    await click(guest,'确认入住')
    expect((await settling).postDataJSON().homeStyle).toBe('harbor')
    await expect(button(guest,'回家')).toBeVisible()
    await ready(guest)
    await shot(guest,'phone')
    // Two actual village memberships with separate credentials and one shared server cache.
    for (const device of [page,guest]) {
      await click(device,'人物与同屏')
      await expect(button(device,'隐身')).toHaveAttribute('aria-pressed','true')
      await click(device,'小镇成员')
    }
    for (const device of [page,guest]) {
      await expect(device.locator('.t-sheet [role="status"]')).toContainText('附近有 1 位居民',{timeout:45000})
    }
    for(const device of [page,guest]){
      if(device===guest){
        await click(device,'烤火')
        await click(device,'结束烤火')
      }else await device.keyboard.press('Escape')
      await click(device,'小镇生活')
      await device.locator('.t-sheet .resident').filter({hasText:'松枝篝火'}).click()
      await click(device,'参加围炉添柴')
      await expect(device.locator('.t-coop progress')).toBeVisible({timeout:30000})
    }
    for(const device of [page,guest])await expect(device.locator('.t-coop')).toContainText('2 / 6 人',{timeout:35000})
    expect(seats.size).toBe(2)
    expect(seats.get('host').sites).toEqual(seats.get('guest').sites)
    expect(seats.get('host').seat).not.toEqual(seats.get('guest').seat)
    for(const visit of seats.values()){
      expect(visit.sites.fire).toBeGreaterThanOrEqual(0)
      expect(visit.sites.fire).toBeLessThan(576)
      expect(visit.distance).toBeGreaterThan(15.6)
    }
    await click(page,'添一根柴')
    await expect(guest.locator('.t-coop progress')).toHaveAttribute('value','1',{timeout:30000})
    await click(guest,'添一根柴')
    await expect(page.locator('.t-coop progress')).toHaveAttribute('value',/^[23]$/,{timeout:30000})
    await shot(guest,'coop')
    await click(guest,'退出活动')
    await expect(page.locator('.t-coop')).toContainText('1 / 6 人',{timeout:35000})
    await click(page,'退出活动')
    for(const device of [page,guest])await click(device,'人物与同屏')
    await click(guest,'仅好友')
    await expect(page.locator('.t-sheet [role="status"]')).toContainText('附近有 0 位居民')
    await expect(guest.locator('.t-sheet [role="status"]')).toContainText('附近有 0 位居民')
    for(const device of [page,guest]){
      await click(device,'隐身')
      await device.keyboard.press('Escape')
      await expect(device.locator('.t-sheet')).toHaveCount(0)
    }
    await click(guest,'找朋友')
    await guest.getByPlaceholder('搜索居民昵称').fill('云杉')
    await guest.locator('.resident').filter({hasText:'云杉'}).click()
    await click(guest,'收藏宅地')
    await expect(button(guest,'收藏宅地')).toHaveAttribute('aria-pressed','true')
    await expect(button(guest,'进屋看看')).toBeVisible({timeout:45000})
    await expect(guest.locator('.house-panel')).toHaveCount(0)
    await button(guest,'进屋看看').tap()
    await expect(button(guest,'出门')).toBeVisible()
    await expect(button(guest,'装修')).toHaveCount(0)
    await shot(guest,'visit')
    await click(guest,'留言簿')
    await guest.getByLabel('留言内容').fill('窗边的松树好漂亮')
    await click(guest,'留言')
    await expect(guest.locator('.hp-list')).toContainText('窗边的松树好漂亮')
    await click(guest,'出门')
    await home(page)
    await click(page,'来访')
    await expect(page.locator('.hp-list')).toContainText('雪鸮')
    await click(page,'访问权限')
    const privacy=page.waitForResponse(r=>save(r)&&r.request().postDataJSON().privacy==='private')
    await click(page,'仅自己')
    await privacy
    await click(page,'装修')
    await page.locator('.hp-shelf button').filter({hasText:'圆凳'}).click()
    await click(page,'撤销')
    await click(page,'访问权限')
    await expect(button(page,'仅自己')).toHaveAttribute('aria-pressed','true')
    await click(page,'完成')
    await click(page,'出门')
    const reject=guest.waitForResponse(r=>r.url().includes('/homes/0/visit'))
    await click(guest,'进屋看看')
    expect([403,404]).toContain((await reject).status())
    await expect(button(guest,'出门')).toHaveCount(0)
    await click(guest,'关闭住宅菜单')
    await home(guest)
    await guest.setViewportSize({width:844,height:390})
    await click(guest,'装修')
    await shot(guest,'landscape-editor')
    await guest.locator('.hp-shelf button').filter({hasText:'木椅'}).tap()
    await guest.setViewportSize({width:390,height:844})
    await shot(guest,'mobile-editor')
    await click(guest,'完成')
    await click(guest,'出门')
    await click(guest,'拜访这棵树')
    await expect(guest).toHaveURL(/\/t\//)
    const liteResponse = await page.goto(village+'?lite')
    expect(liteResponse?.status(), 'lightweight map document').toBe(200)
    await expect(page.locator('.v-canvas')).toBeVisible({timeout:60000})
    await expect(page.locator('.t-world')).toHaveCount(0)
    expect(issues).toEqual([])
  }catch(e){
    for(const [p,id] of [[page,'failed'],[guest,'failed-phone']]){
      await shot(p,id).catch(()=>{})
      console.log(id, (await p.locator('body').innerText()).slice(0,430).replace(/[a-zA-Z0-9_-]{20,}/g,'…'))
    }
    throw e
  }finally{await guest.close()}
})

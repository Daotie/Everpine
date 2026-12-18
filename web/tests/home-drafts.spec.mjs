import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { respondToConfirmation } from './confirm-action.mjs'

const nickname = 'EP家验' + randomBytes(5).toString('hex')
const button=(page,name)=>page.getByRole('button',{name,exact:true})
function checkLocal(clean=false) {
  const env = process.env
  if (env.APP_ENV!=='testing' || env.DB_HOST!=='127.0.0.1' ||
       !/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(env.DB_DATABASE || ''))
    throw Error('Run only against an isolated loopback test database.')
  execFileSync('../.runtime/php/php.exe', ['-r',
    "require '../api/vendor/autoload.php';$app = require '../api/bootstrap/app.php';"+
    "$app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();"+
    "$db=Illuminate\\Support\\Facades\\DB::connection();"+
    "if (!$app->environment('testing') || $db->getDatabaseName()!==getenv('DB_DATABASE') || $db->getConfig('host')!=='127.0.0.1')exit(1);"+
    (clean?"$db->table('trees')->where('nickname',$argv[1])->delete();":""),nickname],{stdio:'ignore'})
}

test.use({serviceWorkers:'block'})
test.beforeAll(()=>checkLocal())
test.afterAll(()=>checkLocal(true))
test('tree draft, optional notification setup, preference drafts, recent tree and recovery',async({page,browser})=>{
  const dlg=page.locator('dialog[open]')
  const name=dlg.getByPlaceholder('留空显示「匿名朋友」')
  const remember=dlg.getByLabel('在此浏览器记住树主密钥')
  await page.goto('/village')
  await button(page,'创建专属小镇').click()
  await page.getByLabel('小镇名称').fill(nickname)
  await expect(page.getByText('已自动保存到本机')).toBeVisible()
  await button(page,'先种一棵树').click()
  await button(dlg,'松露金叶').click()
  await button(dlg,'雪镇').click()
  await button(dlg,'月紫').click()
  await button(dlg,'下一步').click()
  await name.fill(nickname)
  await remember.check()
  await expect(dlg.getByText('已自动保存到本机')).toBeVisible()
  await page.reload()
  await button(page,'种下我的树').click()
  await button(dlg,'下一步').click()
  await expect(name).toHaveValue(nickname)
  await expect(remember).not.toBeChecked()
  await remember.check()
  await button(dlg,'种下我的树').click()
  await expect(dlg.getByText('树种好了！请备份密钥')).toBeVisible()
  const key=await dlg.getByLabel('树主密钥',{exact:true}).inputValue()
  const mine=page.url()
  await button(dlg,'设置新祝福通知').click()
  const pref=dlg.getByLabel('新祝福 · 站内',{exact:true})
  await expect(pref).toBeChecked()
  await pref.uncheck()
  await expect(dlg.getByText(/已自动保存到本机/)).toBeVisible()
  await page.goto('/#notifications')
  await button(dlg,'通知偏好').click()
  await expect(dlg.getByText(/已恢复本机草稿/)).toBeVisible()
  await expect(pref).not.toBeChecked()
  await button(dlg,'撤销修改').click()
  await expect(pref).toBeChecked()
  await page.goto('/')
  await expect(page).toHaveURL(mine)
  await button(page,'冬枝首页').click()
  await button(page,'回到我的树').click()
  await expect(page).toHaveURL(mine)
  await page.goto('/village')
  await button(page,'创建专属小镇').click()
  await button(page,'继续种树前的小镇草稿').click()
  await expect(page.getByLabel('小镇名称')).toHaveValue(nickname)
  await expect(page.getByLabel('访问权限')).toHaveValue('unlisted')
  const fresh=await browser.newPage({serviceWorkers:'block'})
  try{
    await fresh.goto(new URL('/',mine).href)
    await button(fresh,'我的树').click()
    await fresh.getByPlaceholder('粘贴 EP1 密钥或恢复卡内容').fill(key)
    await button(fresh,'恢复树主身份').click()
    await expect(fresh).toHaveURL(mine)
    await fresh.goto(new URL('/',mine).href)
    await expect(button(fresh,'种下我的树')).toBeVisible()
  } finally {await fresh.close()}
})

test('feedback restores writing without personal contact or device consent, privacy clears drafts',async({page})=>{
  await page.goto('/status#feedback')
  const title=page.getByLabel('简要标题')
  const text=page.getByLabel('详细说明')
  const contact=page.getByLabel('联系方式（可选）')
  const device=page.getByLabel('附带屏幕尺寸与平台类型')
  await title.fill(nickname)
  await text.fill('新雪铺在松枝上')
  await contact.fill('redacted@example.invalid')
  await device.check()
  await expect(page.getByText('已自动保存到本机')).toBeVisible()
  await page.reload()
  await expect(title).toHaveValue(nickname)
  await expect(text).toHaveValue('新雪铺在松枝上')
  await expect(contact).toHaveValue('')
  await expect(device).not.toBeChecked()
  await page.goto('/privacy')
  await button(page,'清理草稿（1）与缓存').click()
  await respondToConfirmation(page)
  await expect(button(page,'清理草稿（0）与缓存')).toBeVisible()
  await page.goto('/status#feedback')
  await expect(title).toHaveValue('')
  await expect(text).toHaveValue('')
})

for (const width of [1176,390]) {
  test.describe('viewport '+width,()=>{
    test.use({viewport:{width,height:width===390?844:901},isMobile:width===390,hasTouch:width===390,reducedMotion:'no-preference'})
    test('village creation and privacy tabs',async({page},info)=>{
      async function snapshot(id){
        const path=info.outputPath(id+'.png')
        await page.screenshot({path,animations:'disabled',fullPage:true})
        await info.attach(id,{path,contentType:'image/png'})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(1)
      }
      await page.goto('/village')
      await button(page,'创建专属小镇').click()
      const name=page.getByLabel('小镇名称')
      const mode=page.getByLabel('访问权限')
      await expect(name).toBeVisible()
      await expect(name).not.toHaveAttribute('placeholder')
      await expect(mode).toHaveValue('unlisted')
      await snapshot('village')
      if(width>600){
        const [n,m]=await Promise.all([name.boundingBox(),mode.boundingBox()])
        expect(Math.abs(n.y-m.y)).toBeLessThan(3)
      }
      await name.fill(nickname)
      await expect(page.getByText('已自动保存到本机')).toBeVisible()
      await page.reload()
      await button(page,'创建专属小镇').click()
      await expect(name).toHaveValue(nickname)
      await page.goto('/security')
      const nav=page.getByRole('navigation',{name:'隐私与安全'})
      await expect(nav.getByText('安全',{exact:true})).toHaveAttribute('aria-current','page')
      await snapshot('security')
      await nav.getByText('隐私',{exact:true}).click()
      await expect(page.getByRole('heading',{name:'隐私与数据'})).toBeVisible()
    })
  })
}

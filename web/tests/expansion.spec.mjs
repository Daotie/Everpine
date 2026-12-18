import { respondToConfirmation } from './confirm-action.mjs'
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
      DB::table('trees')->where('nickname', 'like', 'EP测试%')->delete();
      DB::table('villages')->where('name', 'like', 'EP测试%')->delete();
      DB::table('capsules')->where('recipient_label', 'like', 'EP测试%')->delete();
      DB::table('feedback_reports')->where('title', 'like', 'EP测试%')->delete();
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

test('1. Gift wrap, rich text XSS safety, drafts, handwriting & E2EE attachment, thank-you reply', async ({ page }) => {
  await createTreeUi(page, 'EP测试扩展树', true)

  // Open Composer on owned tree
  await page.getByRole('button', { name: '挂个祝福' }).click()
  await page.getByRole('button', { name: '写祝福' }).click()

  // Toggle Rich toolbar, Media drawer, Drafts
  await page.getByRole('button', { name: '排版工具' }).click()
  await page.getByRole('button', { name: '标题' }).click()
  const ta = page.locator('textarea').first()
  // First verify content filter blocks <script> injection locally before encryption
  await ta.fill('<script>window.__xss=1</script>')
  await expect(page.locator('.filter-alert')).toBeVisible()
  // Now enter safe rich text with angle brackets (must render as escaped text, zero HTML execution)
  await ta.fill('# 冬日问候\n\n**加粗祝福** 与 <b>非HTML标签</b> 安全文本')
  await page.getByRole('button', { name: '存草稿' }).click()
  await expect(page.getByText('已保存至本机草稿箱')).toBeVisible()

  // Draw on handwriting pad and attach it
  await page.getByRole('button', { name: /多媒体/ }).click()
  await page.getByRole('tab', { name: '手写' }).click()
  const hw = page.locator('canvas.hw-canvas')
  await hw.scrollIntoViewIfNeeded()
  await expect(hw).toBeInViewport({ratio:0.9})
  await hw.hover({position:{x:40,y:40}})
  await page.mouse.down()
  const box = await hw.boundingBox()
  expect(box).toBeTruthy()
  await page.mouse.move(box.x + box.width*.6, box.y + box.height*.45, {steps:12})
  await page.mouse.up()
  await expect(page.getByRole('button', { name: '添加到祝福' })).toBeEnabled()
  await page.getByRole('button', { name: '添加到祝福' }).click()
  await expect(page.locator('.staged-chip')).toHaveCount(1)

  // Switch to E2EE private mode so handwriting is encrypted client-side before upload!
  await page.getByRole('button', { name: '私密祝福' }).click()
  await page.getByRole('button', { name: '预览祝福' }).click()

  // Pick a gift wrap preset
  await expect(page.getByText(/礼物包装（\d+ 款预设）/)).toBeVisible()
  await page.getByRole('button', { name: '酒红香槟金' }).click()
  await page.getByRole('button', { name: '确认挂上' }).click()
  await expect(page.getByText('祝福已挂上树').first()).toBeVisible({ timeout: 12000 })

  // Click the ornament to read -> see GiftWrap unwrap stage -> skip animation -> see rich text + decrypted handwriting + zero HTML injection
  await page.locator('.tree-wrap .pendent').first().click()
  await expect(page.getByRole('button', { name: '跳过动画' })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: '跳过动画' }).click()
  await expect(page.locator('.prose h1')).toContainText('冬日问候')
  await expect(page.locator('.prose strong')).toContainText('加粗祝福')
  await expect(page.locator('.prose')).toContainText('<b>非HTML标签</b>')
  expect(await page.locator('.prose b').count()).toBe(0)
  await expect(page.locator('.letter-att img')).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('端到端解密')).toBeVisible()

  // Send thank-you reply
  await page.getByRole('button', { name: '发送感谢回信' }).click()
  await page.getByRole('button', { name: '简短致谢' }).click()
  await page.getByRole('button', { name: '发送感谢回信' }).last().click()
  await expect(page.getByText('感谢回信已寄出').first()).toBeVisible({ timeout: 10000 })
})

test('2. Time Capsules (/capsules) create E2EE capsule, locked 423, edit & withdraw', async ({ page }) => {
  await page.goto(BASE + '/capsules')
  await expect(page.getByRole('heading', { name: '封存一封给未来的信' })).toBeVisible()
  await page.getByRole('button',{name:'给未来的自己',exact:true}).click()
  await page.getByLabel('收件对象').fill('EP测试2027自己')
  await page.getByLabel('信件正文').fill('希望明年的冬天依然温暖自由。')
  await expect(page.getByText('已自动保存到本机').first()).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('信件正文')).toHaveValue('希望明年的冬天依然温暖自由。')
  await expect(page.getByLabel('收件对象')).toHaveValue('EP测试2027自己')
  for(let i=0;i<4;i++)await page.getByRole('button',{name:/下一步 ·/}).click()
  const posted=page.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/api/capsules',{timeout:30000})
  await page.getByRole('button', { name: '封存时间胶囊' }).click()
  const capsuleResponse = await posted
  expect(capsuleResponse.ok()).toBe(true)
  const { share } = await capsuleResponse.json()
  await expect(page.getByText(/时间胶囊已封存/).first()).toBeVisible({ timeout: 10000 })
  await expect(page.getByText(/EP测试2027自己/).first()).toBeVisible()
  await page.getByRole('button',{name:'修改',exact:true}).first().click()
  const contents=page.getByLabel('替换正文')
  await expect(contents).toHaveValue('希望明年的冬天依然温暖自由。')
  await contents.fill('明年再相见。')
  await page.getByRole('button',{name:'收起',exact:true}).click()
  await expect(contents).toHaveCount(0)
  await page.reload()
  await page.getByRole('button',{name:'修改',exact:true}).first().click()
  await expect(contents).toHaveValue('明年再相见。')
  await page.getByRole('button',{name:'收起',exact:true}).click()

  // The UI blocks early attempts. The API independently enforces the deadline.
  await expect(page.getByRole('button', { name: '尚未到期' }).first()).toBeDisabled()
  expect((await page.request.get(BASE + '/api/capsules/' + share + '/open')).status()).toBe(423)

  // Withdraw capsule
  await page.getByRole('button', { name: '撤回' }).first().click()
  await respondToConfirmation(page)
  await expect(page.getByText(/时间胶囊已撤回/)).toBeVisible({ timeout: 8000 })
})

test('3. Everpine Village (/village), Memories (/memories), Privacy (/privacy), Security (/security), Status (/status)', async ({ page }) => {
  // First create an owned tree in this browser context
  await createTreeUi(page, 'EP测试小镇主', false)

  // Navigate via TopControls drawer to Village
  await page.getByTitle('冬枝空间').click()
  await page.getByRole('button', { name: /冬日小镇/ }).click()
  await expect(page.getByRole('heading', { name: '探索公开的冬日小镇' })).toBeVisible({ timeout: 10000 })

  // Create a village and verify canvas renders
  await page.getByRole('button', { name: '创建专属小镇' }).click()
  await expect(page.getByLabel('访问权限')).toHaveValue('unlisted')
  await expect(page.getByLabel('小镇名称')).not.toHaveAttribute('placeholder')
  await page.getByLabel('小镇名称').fill('EP测试冬日广场')
  await page.getByRole('button', { name: '创建并落户第一棵树' }).click()
  await expect(page.getByRole('heading', { name: 'EP测试冬日广场' })).toBeVisible({ timeout: 10000 })
  await expect(page.locator('canvas.v-canvas')).toBeVisible()

  // Memories page
  await page.goto(BASE + '/memories')
  await expect(page.getByRole('heading', { name: '冬日纪念馆' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('EP测试小镇主的树')).toBeVisible()

  // Privacy & Security Center
  await page.goto(BASE + '/security')
  await expect(page.getByRole('heading', { name: /核验公钥指纹/ })).toBeVisible({ timeout: 10000 })
  await expect(page.getByAltText('含分享码和公钥指纹的二维码')).toBeVisible()

  // Public Status & Feedback (verify no internal IP/credentials leak)
  await page.goto(BASE + '/status')
  await expect(page.getByText(/主要服务运行正常|站点维护中|部分功能受限/)).toBeVisible({ timeout: 10000 })
  const bodyText = await page.locator('body').innerText()
  expect(bodyText).not.toContain('192.0.2.42')
  expect(bodyText).not.toContain('EverpineLocal')

  await page.getByRole('link',{name:'反馈',exact:true}).click()
  await expect(page.getByLabel('反馈类别')).toHaveValue('')
  await expect(page.getByLabel('附带屏幕尺寸与平台类型')).not.toBeChecked()
  await page.getByLabel('反馈类别').selectOption('defaults')
  await page.getByLabel('简要标题').fill('EP测试反馈条目')
  await page.getByLabel("详细说明").fill('验证公开反馈接口正常工作，不含任何私密祝福数据。')
  const screenshot = await page.locator('h1').first().screenshot()
  const file = page.locator('.fb-form input[type=file]')
  await file.setInputFiles({name:'title.png', mimeType:'image/png', buffer:screenshot})
  await expect(page.getByAltText('将提交的截图')).toBeVisible()
  await page.getByRole('button', {name:'移除截图'}).click()
  await expect(page.getByAltText('将提交的截图')).toHaveCount(0)
  await file.setInputFiles({name:'title.png', mimeType:'image/png', buffer:screenshot})
  const request = page.waitForRequest(r=>r.method()==='POST' && r.url().endsWith('/api/feedback'))
  await page.getByRole('button', { name: '提交反馈' }).click()
  const payload = (await request).postDataJSON()
  expect(payload.screenshot).toMatch(/^data:image\/jpeg;base64,/)
  expect(payload.deviceInfo).toBeNull()
  await expect(page.getByText('反馈已提交，谢谢你。')).toBeVisible({ timeout: 8000 })
})

test('截图由用户选择，反馈分类和诊断授权独立，提交后不保留截图', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.goto('/status#feedback')
  const category = page.getByLabel('反馈类别')
  const submit = page.getByRole('button',{name:'提交反馈',exact:true})
  const device = page.getByLabel('附带屏幕尺寸与平台类型')
  await expect(category).toHaveValue('')
  await expect(device).not.toBeChecked()
  await page.getByLabel('简要标题').fill('EP测试默认选项')
  await page.getByLabel('详细说明').fill('希望显示当前分享范围')
  await expect(submit).toBeDisabled()
  await category.selectOption('defaults')
  const buffer = Buffer.from(await page.evaluate(()=>{
    const canvas = document.createElement('canvas')
    canvas.width=80
    canvas.height=100
    canvas.getContext('2d').fillRect(5,5,50,50)
    return canvas.toDataURL().split(',')[1]
  }),'base64')
  const image = page.getByAltText('将提交的截图')
  const upload = () => page.locator('input[type="file"]').setInputFiles({name:'demo.png',mimeType:'image/png',buffer})
  await upload()
  await expect(image).toBeVisible()
  await page.getByRole('button',{name:'移除截图'}).click()
  await expect(image).toHaveCount(0)
  await upload()
  await expect(image).toBeVisible()
  const posted=page.waitForRequest(r=>r.method()==='POST' && r.url().endsWith('/api/feedback'))
  await submit.click()
  const payload=(await posted).postDataJSON()
  expect(payload.screenshot.startsWith('data:image/jpeg;base64,')).toBe(true)
  expect(payload.deviceInfo).toBeNull()
  expect(payload.category).toBe('defaults')
  await expect(page.getByText('反馈已提交，谢谢你。')).toBeVisible()
  await expect(image).toHaveCount(0)
  await expect(category).toHaveValue('')
})

test('4. PWA manifest, Service Worker safe caching, Multi-language & Weak-network toggles', async ({ page }) => {
  await page.goto(BASE)
  const manifestRes = await page.request.get(BASE + '/manifest.webmanifest')
  expect(manifestRes.status()).toBe(200)
  const manifest = await manifestRes.json()
  expect(manifest.name).toContain('Everpine')

  const swRes = await page.request.get(BASE + '/sw.js')
  expect(swRes.status()).toBe(200)
  const swText = await swRes.text()
  expect(swText).toContain('/api/')

  // Toggle language & weak-network mode
  await page.getByTitle('场景动效').click()
  await page.getByLabel('切换语言').selectOption('en')
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en')
  await expect(page.getByRole('button', { name: 'Plant a tree' })).toBeVisible()
  await page.getByLabel('Change language').selectOption('zh-CN')

  const weakBtn = page.getByRole('switch', { name: '弱网省流模式' })
  await weakBtn.click()
  await expect(weakBtn).toHaveAttribute('aria-checked', 'true')
  await weakBtn.click()
})

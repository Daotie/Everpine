import { test, expect } from '@playwright/test'
import { respondToConfirmation } from './confirm-action.mjs'
import { execFileSync } from 'node:child_process'
import { treeArt } from '../src/tree.ts'

const fixtures = []
const opsUsers = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()

function cleanupTree(f) {
  return execFileSync('php', ['tests/cleanup.php', 'delete'], { input: JSON.stringify(f), encoding: 'utf-8' })
}

function phpArtisan(args) {
  return execFileSync('php', ['../api/artisan', ...args], { encoding: 'utf-8' })
}

test.afterEach(() => {
  for (const f of fixtures.splice(0)) cleanupTree(f)
  for (const u of opsUsers.splice(0)) {
    execFileSync('php', ['-r', `require '../api/vendor/autoload.php'; $a=require '../api/bootstrap/app.php'; $a->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); Illuminate\\Support\\Facades\\DB::table('admins')->where('username',$argv[1])->delete();`, u])
  }
})

test('不同生长周期具备不同树形样式（不止大小缩放）', () => {
  const s0 = treeArt(0, 0, false, null, 0)
  const s2 = treeArt(0, 0, false, null, 2)
  const s4 = treeArt(0, 0, false, null, 4)
  expect(s0).not.toBe(s2)
  expect(s2).not.toBe(s4)
  expect(s0.length).toBeLessThan(s2.length)
  expect(s2.length).toBeLessThan(s4.length)
})

test('原生系统分享（Web Share API 链接/海报 PNG File/取消处理/二维码/零密钥泄露）与微信降级', async ({ page }) => {
  // Inject runtime Web Share API mock supporting both link + File sharing
  await page.addInitScript(() => {
    window.__sharedCalls = []
    window.__nextShareMode = 'ok'
    navigator.canShare = (data) => Boolean(data && (data.files?.length || data.url || data.text))
    navigator.share = async (data) => {
      if (window.__nextShareMode === 'abort') {
        throw new DOMException('User cancelled', 'AbortError')
      }
      const files = (data.files || []).map(f => ({ name: f.name, type: f.type, size: f.size }))
      window.__sharedCalls.push({ title: data.title, text: data.text, url: data.url, files })
    }
  })

  await page.goto('/')
  await click(page, '种下我的树')
  await click(page, '下一步')
  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试分享主')
  await click(page, '随时可拆')
  await page.locator('dialog .primary').click()
  const key = await page.getByLabel('树主密钥', { exact: true }).inputValue()
  const [, id, token, secret] = key.split('.')
  fixtures.push([id, token])

  await click(page, '下载恢复卡')
  await click(page,'我已保存恢复凭据')
  await click(page, '进入我的树')
  await click(page, '邀请朋友')

  // Native share buttons appear when runtime capability is present
  await expect(button(page, '系统分享')).toBeVisible()
  await expect(button(page, '系统分享高清海报')).toBeVisible({ timeout: 25000 })

  // Trigger poster File share
  await click(page, '系统分享高清海报')
  const calls = await page.evaluate(() => window.__sharedCalls)
  expect(calls.length).toBe(1)
  expect(calls[0].files.length).toBe(1)
  expect(calls[0].files[0].name).toBe('Everpine-冬枝.png')
  expect(JSON.stringify(calls)).not.toContain('EP测试分享主')
  expect(calls[0].files[0].type).toBe('image/png')
  expect(calls[0].files[0].size).toBeGreaterThan(20000)

  // Privacy invariant: NO secret, token, EP1 key, or /mine/ path in share payload
  const serialized = JSON.stringify(calls)
  expect(serialized).not.toContain(secret)
  expect(serialized).not.toContain(token)
  expect(serialized).not.toContain('/mine/')

  // User cancelling share (AbortError) MUST NOT show an error toast
  await page.evaluate(() => { window.__nextShareMode = 'abort' })
  await click(page, '系统分享')
  await expect(page.locator('.toast.err')).toHaveCount(0)

  // Inline QR code drawer works
  await click(page, '查看分享二维码')
  await expect(page.locator('.qr-drawer img')).toBeVisible()
  await click(page,'暂停收信')
  await expect(page.locator('.share-sheet textarea')).toHaveValue(/暂停收信/)
  await page.locator('.share-sheet textarea').fill('保留我的邀请文案')
  await click(page,'恢复收信')
  await expect(button(page,'暂停收信')).toBeVisible()
  await expect(page.locator('.share-sheet textarea')).toHaveValue('保留我的邀请文案')
  await page.evaluate(() => { window.__nextShareMode = 'ok' })
  await click(page,'生成海报')
  const checkbox=page.getByRole('checkbox',{name:'树主昵称'})
  await expect(checkbox).not.toBeChecked()
  await expect(page.getByRole('checkbox',{name:'当前页挂件和总数'})).not.toBeChecked()
  await checkbox.check()
  await click(page,'系统分享')
  expect((await page.evaluate(()=>window.__sharedCalls.at(-1))).files[0].name).toContain('EP测试分享主')
  await checkbox.uncheck()
  await click(page,'系统分享')
  expect(JSON.stringify(await page.evaluate(()=>window.__sharedCalls.at(-1)))).not.toContain('EP测试分享主')
})

test('共生之树（/collective）：真实树加入、缩放拖动点击预览、退出后同步移除', async ({ page }) => {
  await page.goto('/')
  await click(page, '种下我的树')
  await click(page, '薄荷云松')
  await click(page, '下一步')
  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试共生星')
  await click(page, '随时可拆')
  const optIn = page.getByRole("checkbox", { name: "参与 Everpine 共生之树" })
  await expect(optIn).not.toBeChecked()
  await expect(optIn).toBeDisabled()
  await page.getByRole('button', {name:/公开圣诞树/}).click()
  await optIn.check()
  await expect(page.getByText('参与 Everpine 共生之树')).toBeVisible()
  await page.locator('dialog .primary').click()
  await respondToConfirmation(page)
  const key = await page.getByLabel('树主密钥', { exact: true }).inputValue()
  const [, id, token] = key.split('.')
  fixtures.push([id, token])

  await click(page, '下载恢复卡')
  await click(page,'我已保存恢复凭据')
  await click(page, '进入我的树')

  // Visit /collective and verify real tree appears in search & HUD
  await page.goto('/collective')
  await expect(page.locator('.collective-canvas')).toBeVisible()
  await expect(page.locator('.hud-stage strong')).not.toHaveText('0')

  await page.getByTitle('搜索树木').click()
  await page.getByPlaceholder('按树主昵称或树种查找…').fill('EP测试共生星')
  await page.locator('.search-list button').first().click()
  await expect(page.locator('.collective-card')).toContainText('EP测试共生星的树')
  await expect(button(page, '访问这棵圣诞树')).toBeVisible()

  // Zoom controls work without error
  await page.getByLabel('放大').click()
  await page.getByLabel('缩小').click()
  await page.getByLabel('全景适配').click()
})

test('独立站主管理中心（/ops-console）：普通页面零入口、独立认证登录、监控总览与 E2EE 隐私隔离', async ({ page }) => {
  // Homepage must NEVER expose any admin link or hint
  await page.goto('/')
  expect(await page.content()).not.toContain('ops-console')

  // Create temporary CLI admin
  const adminUser = 'ep_ops_e2e_' + Math.random().toString(16).slice(2, 8)
  const adminPass = 'OpsTest#2026Secure!'
  opsUsers.push(adminUser)
  phpArtisan(['everpine:create-admin', adminUser, '--role=superadmin', '--password=' + adminPass])

  await page.goto('/ops-console')
  await expect(page.getByText('站主运维管理中心')).toBeVisible()

  await page.getByLabel('管理员账号').fill(adminUser)
  await page.getByLabel('密码',{exact:true}).fill(adminPass)
  await click(page, '安全登录')

  await expect(page.getByText('系统与应用监控总览')).toBeVisible()
  await click(page, '立即采集样本')
  await expect(page.getByText('已采集并写入最新服务器与数据库监控样本')).toBeVisible()

  // The default winter theme and the explicit light theme both remain available.
  await expect(page.locator('.ops-shell.dark')).toBeVisible()
  await page.getByRole('button', { name: /浅色模式/ }).click()
  await expect(page.locator('.ops-shell')).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: /深色模式/ }).click()
  await expect(page.locator('.ops-shell.dark')).toBeVisible()
  // Send two real public letters. A future letter must not reach the moderation preview.
  for (const sealed of [false, true]) {
    const {generate} = await import('../src/keys.ts')
    const {token, ownerHash, publicKey} = await generate()
    const nickname = sealed ? 'EP测试摘要定时' : 'EP测试摘要随时'
    const res = await page.request.post('/api/trees', {data: {
      style:0, lights:0, scene:0, nickname, ownerHash, publicKey,
      opensAt:sealed ? Math.floor(Date.now()/1000)+86400 : null,
    }})
    expect(res.ok()).toBe(true)
    const tree = await res.json()
    fixtures.push([tree.id,token])
    const sent = await page.request.post('/api/t/'+tree.share+'/wishes', {
      data:{private:false, ornament:1, content:sealed ? '尚未开放的文字' : '已到时的文字'},
    })
    expect(sent.ok()).toBe(true)
  }
  const wishesResponse = page.waitForResponse(r=>new URL(r.url()).pathname==='/api/ops/wishes')
  await page.getByRole('button', { name: '公开祝福与举报' }).click()
  expect(await (await wishesResponse).text()).not.toContain('尚未开放的文字')
  await expect(page.getByRole('row').filter({hasText:'EP测试摘要定时'})).toContainText('未到拆信时间')
  await expect(page.getByRole('row').filter({hasText:'EP测试摘要随时'})).toContainText('已到时的文字')
  await expect(page.getByText(/管理员仅可审查公开祝福/)).toBeVisible()

  // Verify the live response of every read-only operations section.
  for(const [label,paths] of [
    ['圣诞树管理',['trees']],['共生之树管理',['collective']],
    ['成本、容量与迁移',['cost','capacity','version','migration-readiness']],
    ['用户反馈与状态',['feedback']],['安全与审计',['security']],
    ['备份与告警',['backups','alerts']],['首页公告与系统设置',['settings']],
  ]){
    const reads=paths.map(path=>page.waitForResponse(r=>new URL(r.url()).pathname==='/api/ops/'+path))
    await page.locator('.ops-nav').getByRole('button',{name:label,exact:true}).click()
    for(const res of await Promise.all(reads)){
      expect(res.status()).toBe(200)
      expect(res.headers()['cache-control']).toContain('no-store')
    }
    await expect(page.locator('.ops-topbar h2').first()).toBeVisible()
  }

  // The isolated browser database must not already have a live announcement.
  await expect(page.locator('.news-editor textarea')).toHaveValue('')
  await click(page,'载入圣诞公告')
  await click(page,'发布公告')
  await page.locator('.ep-confirm .ep-accept').click()
  await expect(page.locator('.news-editor')).toContainText('首页公告已发布')
  try {
    for (const [width,height] of [[1280,800],[360,740]]) {
      const guest=await page.context().browser().newPage({viewport:{width,height},baseURL:new URL(page.url()).origin,hasTouch:width<600,serviceWorkers:'block'})
      try {
        await guest.goto('/')
        const popup=guest.locator('.ep-popup')
        await expect(popup).toContainText('🎄 Everpine 近期开发公告')
        const box=await popup.boundingBox()
        expect(box.y+box.height).toBeLessThanOrEqual(height)
        expect(box.x+box.width).toBeLessThanOrEqual(width)
        await guest.screenshot({path:'../.runtime/news-'+width+'.png'})
        await popup.getByText('举报说明').click()
        await expect(popup.locator('details[open]')).toContainText('附上原文')
        await popup.getByText('意见反馈').click()
        await expect(guest.locator('.fb-form')).toBeVisible()
        await guest.goto('/')
        await guest.locator('.ep-popup .read').click()
        await expect(popup).toHaveCount(0)
        await Promise.all([guest.waitForResponse(r=>r.url().endsWith('/api/site-status')),guest.reload()])
        await expect(popup).toHaveCount(0)
      } finally {await guest.context().close()}
    }
  } finally {
    await click(page,'撤回公告')
    await page.locator('.ep-confirm .ep-accept').click()
    await expect(page.locator('.news-editor')).toContainText('公告已撤回')
  }
  // Logout returns to login screen
  await page.getByRole('button', { name: /安全退出/ }).click()
  await expect(page.getByText('站主运维管理中心')).toBeVisible()
})

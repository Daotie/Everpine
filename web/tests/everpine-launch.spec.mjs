import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { checkContent } from '../src/contentFilter.ts'
import { opening } from '../src/dates.ts'
import { STATIONERY_THEMES } from '../src/stationery.ts'
import { generate, seal, unsealEnvelope } from '../src/keys.ts'

const fixtures = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()

function cleanup(f, mode = 'delete') {
  return execFileSync('php', ['tests/cleanup.php', mode], { input: JSON.stringify(f), encoding: 'utf-8' })
}

test.afterEach(() => {
  for (const f of fixtures.splice(0)) cleanup(f)
})

test('默认建树设置：平安夜 20:00 (UTC+8)、公开发表、动效默认开启与跨年自动滚动', async ({ page, request }) => {
  // Verify dynamic yearly rollover (never hardcoded to 2026)
  expect(opening('平安夜', '', new Date('2026-12-15T12:00:00Z'))).toBe(Date.UTC(2026, 11, 24, 12, 0, 0) / 1000)
  expect(opening('平安夜', '', new Date('2026-12-24T12:00:01Z'))).toBe(Date.UTC(2027, 11, 24, 12, 0, 0) / 1000)
  expect(opening('平安夜', '', new Date('2028-06-01T00:00:00Z'))).toBe(Date.UTC(2028, 11, 24, 12, 0, 0) / 1000)

  await page.goto('/')
  await click(page, '种下我的树')
  await click(page, '下一步')

  // Default opening time is 平安夜 (2026-12-24 20:00 Beijing Time)
  await expect(button(page, '平安夜')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('dialog')).toContainText('2026 年 12 月 24 日')

  // Default visibility is public
  await expect(page.getByRole('button', { name: /公开圣诞树/ })).toHaveAttribute('aria-pressed', 'true')

  // Default visual effects ON
  await expect(page.getByLabel('飘雪', { exact: true })).toBeChecked()
  await expect(page.getByLabel('挂件摇摆', { exact: true })).toBeChecked()

  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试默认树')
  await page.locator('dialog .primary').click()
  const key = await page.getByLabel('树主密钥', { exact: true }).inputValue()
  const [, id, token] = key.split('.')
  fixtures.push([id, token])

  const meta = await (await request.get('/api/mine/' + id, { headers: { Authorization: 'Bearer ' + token } })).json()
  expect(meta.opensAt).toBe(Date.UTC(2026, 11, 24, 12, 0, 0) / 1000)
  expect(meta.visibility).toBe('public')
  expect(meta.snow).toBe(true)
  expect(meta.sway).toBe(true)
  expect(meta.lights).toBe(0)

  // Verify robots.txt blocks personal trees
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Disallow: /t/')
  expect(robots).toContain('Disallow: /mine/')
})

test('访问权限后端强制校验：公开、仅限链接与私密圣诞树', async ({ page, browser, request }) => {
  await page.goto('/')
  await click(page, '种下我的树')
  await click(page, '下一步')
  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试权限')
  await click(page, '随时可拆')
  await page.getByRole('button', { name: /私密圣诞树/ }).click()
  await page.locator('dialog .primary').click()
  const key = await page.getByLabel('树主密钥', { exact: true }).inputValue()
  const [, id, token] = key.split('.')
  fixtures.push([id, token])

  await click(page, '下载恢复卡')
  await click(page,'我已保存恢复凭据')
  await click(page, '进入我的树')
  await click(page, '邀请朋友')
  const link = await page.getByLabel('公开链接', { exact: true }).inputValue()
  const sharePath = new URL(link).pathname

  // Guest gets 403 Forbidden from backend while tree is private
  expect((await request.get('/api' + sharePath)).status()).toBe(403)
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
  try {
    await guest.goto(link)
    await expect(guest.locator('.unavailable')).toContainText('私密')
    await expect(guest.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)

    // Owner switches to unlisted -> guest can access!
    await click(page, '关闭')
    await click(page, '装扮')
    await click(page, '下一步')
    await page.getByRole('button', { name: /仅限链接/ }).click()
    await click(page, '保存更改')
    await expect(page.locator('dialog')).not.toBeVisible()

    await guest.goto(link)
    await expect(button(guest, '挂个祝福')).toBeVisible()
  } finally {
    await guest.close()
  }
})

test('14 款信纸主题实时预览、默认公开祝福、E2EE v2 加密信纸与 30 万字往返', async ({ page, browser }) => {
  expect(STATIONERY_THEMES).toHaveLength(14)

  await page.goto('/')
  await click(page, '种下我的树')
  await click(page, '下一步')
  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试信纸')
  await click(page, '随时可拆')
  await page.locator('dialog .primary').click()
  const key = await page.getByLabel('树主密钥', { exact: true }).inputValue()
  const [, id, token, secretKey] = key.split('.')
  fixtures.push([id, token])

  await click(page, '下载恢复卡')
  await click(page,'我已保存恢复凭据')
  await click(page, '进入我的树')
  await click(page, '邀请朋友')
  const link = await page.getByLabel('公开链接', { exact: true }).inputValue()
  await click(page, '关闭')

  const guest = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  try {
    await guest.goto(link)
    await click(guest, '挂个祝福')
    await click(guest, '写祝福')

    // Default wish privacy MUST be 公开祝福
    await expect(button(guest, '公开祝福')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(guest, '仅树主可读')).toHaveAttribute('aria-pressed', 'false')

    // Client-side content filter blocks external URL without deleting user's draft
    await guest.locator('textarea').fill('快点看 https://spam.example.com 领取礼物')
    await expect(guest.locator('.filter-alert')).toContainText('外部链接')
    await expect(button(guest, '预览祝福')).toBeDisabled()
    await expect(guest.locator('textarea')).toHaveValue('快点看 https://spam.example.com 领取礼物')

    // Allowed content with email + version number + decimal passes cleanly
    const publicMsg = '祝你新年快乐！联系邮箱 winter@example.com，升级 PHP 8.3.37 成功率 99.9%！'
    await guest.locator('textarea').fill(publicMsg)
    await guest.getByPlaceholder('留空匿名发布').fill('公开访客')
    await expect(guest.locator('.filter-alert')).toHaveCount(0)
    await click(guest, '预览祝福')

    // All 14 stationery themes selectable with live preview
    await expect(guest.locator('.stationery-card')).toHaveCount(14)
    await guest.getByRole('button', { name: /酒红与香槟金/ }).click()
    await expect(guest.locator('.stationery')).toHaveAttribute('data-theme', 'burgundy-champagne')
    await click(guest, '确认挂上')

    // Open public wish and verify theme + Copy/Export actions
    await click(guest, '公开访客的冬青球')
    await expect(guest.locator('.reader .stationery')).toHaveAttribute('data-theme', 'burgundy-champagne')
    await expect(guest.locator('.prose')).toHaveText(publicMsg)
    await expect(button(guest, '复制正文')).toBeVisible()
    await expect(button(guest, '导出当前信件')).toBeVisible()
    await click(guest, '关闭')

    // Now send an E2EE private wish with encrypted stationery (v2)
    await click(guest, '挂个祝福')
    await click(guest, '森林')
    await click(guest, '驯鹿')
    await click(guest, '写祝福')
    await click(guest, '仅树主可读')
    await expect(guest.getByText('同时加密信纸主题')).toBeVisible()
    const secretMsg = '这是一封端到端加密的悄悄话，连信纸选择也被加密保护。'
    await guest.locator('textarea').fill(secretMsg)
    await guest.getByPlaceholder('留空匿名发布').fill('密友')
    await click(guest, '预览祝福')
    await guest.getByRole('button', { name: /雪瓷蓝/ }).click()
    await expect(guest.locator('.stationery')).toHaveAttribute('data-theme', 'cobalt-porcelain')
    await click(guest, '确认挂上')

    // Verify DB stores neither plaintext nor paper for encrypted-paper E2EE v2 wish
    const rows = JSON.parse(cleanup([id, token], 'check'))
    const privRow = rows[0]
    expect(privRow.content).toBeNull()
    expect(privRow.paper).toBeNull()
    expect(privRow.box).not.toContain('悄悄话')
    expect(JSON.parse(privRow.box).v).toBe(2)

    // Owner decrypts wish and recovers BOTH plaintext AND cobalt-porcelain stationery theme
    await page.reload()
    await page.getByPlaceholder('粘贴 EP1 密钥或恢复卡内容').fill(key)
    await click(page, '恢复树主身份')
    await click(page, '密友的驯鹿')
    await expect(page.locator('.prose')).toHaveText(secretMsg)
    await expect(page.locator('.reader .stationery')).toHaveAttribute('data-theme', 'cobalt-porcelain')

    // Verify 300,000-character E2EE v2 cryptographic round-trip directly
    const creds = await generate()
    const fakeTree = { id, publicKey: creds.publicKey, opensAt: null }
    const longText = '冬'.repeat(299998) + '🎄\n'
    const boxV2 = await seal(fakeTree, '长信', 0, longText, 'pine-botanical')
    expect(boxV2.v).toBe(2)
    const opened = await unsealEnvelope({ tree: id, token: creds.token, secret: creds.secret }, fakeTree, '长信', 0, boxV2)
    expect(opened.content).toBe(longText)
    expect(opened.paper).toBe('pine-botanical')
    expect(secretKey.length).toBeGreaterThan(100)
  } finally {
    await guest.close()
  }
})

test('前端内容过滤与服务端一致：拦截违禁/外链且不误杀正常表达', () => {
  expect(checkContent('访问 https://evil.example.com').category).toBe('external_link')
  expect(checkContent('短链 bit.ly/abc123').category).toBe('external_link')
  expect(checkContent('混淆 foo[.]com').category).toBe('external_link')
  expect(checkContent('<script>alert(1)</script>').category).toBe('malicious_code')
  expect(checkContent('澳门新葡京首存送彩金').category).toBe('gambling')
  expect(checkContent('兼职刷单日赚500元').category).toBe('scam_fraud')

  // Must NOT false-positive
  expect(checkContent('联系邮箱 alice@example.com').ok).toBe(true)
  expect(checkContent('版本 v2.4.1，圆周率 3.14159，使用 Vue.js 与 Node.js').ok).toBe(true)
  expect(checkContent('Hello.My friend, see you at 8 a.m. Dr. Wang').ok).toBe(true)
  expect(checkContent('谢谢你分享的乳腺癌早筛科普、历史论文与公共政策讨论！').ok).toBe(true)
})

import {test, expect} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'

const button = (page, name) => page.getByRole('button', {name, exact:true})
test.use({serviceWorkers:'block'})
test('加密恢复卡跨浏览器恢复，错误口令不访问树主接口，默认不保存凭证', async ({page, browser, baseURL}) => {
  const env = process.env
  if (new URL(baseURL).hostname !== '127.0.0.1' || env.APP_ENV !== 'testing' ||
      env.DB_HOST !== '127.0.0.1' || !/^everpine_(v3_[a-f0-9]{8}|test[a-z0-9_]*)$/.test(env.DB_DATABASE || '')) {
    throw Error('Run only with an isolated local test database.')
  }
  const secret = randomUUID()
  await page.goto('/')
  await button(page, '种下我的树').click()
  await button(page, '下一步').click()
  await page.getByPlaceholder('留空显示「匿名朋友」').fill('EP测试加密恢复卡')
  const dialog = page.locator('dialog[open]')
  await button(dialog, '种下我的树').click()
  const [, id, token, privateKey] = (await dialog.getByLabel('树主密钥', {exact:true}).inputValue()).split('.')
  const other = await browser.newPage({serviceWorkers:'block', viewport:{width:375, height:760}})
  try {
    await expect(button(dialog, '设置新祝福通知')).toBeDisabled()
    await button(dialog, '制作加密恢复卡').click()
    await dialog.getByLabel('设置恢复卡口令').fill(secret)
    await dialog.getByLabel('确认恢复卡口令').fill(secret)
    await button(dialog, '生成加密文件').click()
    const pending = page.waitForEvent('download')
    await button(dialog, '下载加密恢复卡').click()
    const file = await pending
    const data = await readFile(await file.path())
    await file.delete()
    expect([privateKey, token, secret].some(s => data.includes(s))).toBe(false)
    await expect(button(dialog, '设置新祝福通知')).toBeDisabled()
    await button(dialog, '我已保存恢复凭据').click()
    await expect(button(dialog, '设置新祝福通知')).toBeEnabled()
    await button(dialog, '进入我的树').click()
    await other.goto(baseURL)
    await button(other, '我的树').click()
    let checks = 0
    let leaked = false
    other.on('request', req => {
      if (req.url().includes('/api/mine/')) checks++
      const request = JSON.stringify([req.url(), req.postData(), req.headers()])
      if ([secret, privateKey, data.toString()].some(s => request.includes(s))) leaked = true
    })
    await other.locator('.backup-file input[type=file]').setInputFiles({
      name:file.suggestedFilename(), mimeType:'application/octet-stream', buffer:data
    })
    const password = other.getByLabel('恢复卡口令', {exact:true})
    await password.fill('wrong password')
    await button(other, '用这张卡恢复').click()
    await expect(other.getByText('口令不对或文件已损坏', {exact:false})).toBeVisible()
    expect(checks).toBe(0)
    expect(await other.locator('dialog .simple').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await password.fill(secret)
    await button(other, '用这张卡恢复').click()
    await expect(other).toHaveURL(new URL('/mine/' + id, baseURL).href)
    expect(checks).toBeGreaterThan(0)
    expect(leaked).toBe(false)
    expect(await other.evaluate(() => localStorage.getItem('everpine.cards.v1') == null)).toBe(true)
    await other.goto(baseURL)
    await expect(button(other, '种下我的树')).toBeVisible()
  } finally {
    await other.close()
    execFileSync('php', ['tests/cleanup.php'], {input:JSON.stringify([id,token]), stdio:['pipe','ignore','ignore']})
  }
})

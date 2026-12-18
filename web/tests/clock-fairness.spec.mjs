import { test, expect } from '@playwright/test'
import { generate, seal } from '../src/keys.ts'
import { encodeLetter, readingCode } from '../src/keepsakes/capsules.ts'

// setFixedTime changes Date only. Real timers, performance.now and the API clock
// keep running, as they do when a person changes the device calendar.
const year = 365 * 86400
async function deadline(request, baseURL) {
  expect(baseURL).toBe('http://127.0.0.1:' + (process.env.EVERPINE_TEST_PORT || '8791'))
  const response = await request.get('/api/health')
  expect(response.ok()).toBeTruthy()
  const now = Number(response.headers()['x-everpine-time'])
  expect(Number.isSafeInteger(now) && now > 1600000000).toBe(true)
  return now + 3900
}

async function checkClock(page, deadline, timer, checkLocked) {
  await expect(timer).toBeVisible()
  for (const shift of [year, -year]) {
    const time = (deadline + shift) * 1000
    await page.clock.setFixedTime(new Date(time))
    expect(await page.evaluate(() => Date.now())).toBe(time)
    const old = await timer.innerText()
    // Wait for a real UI tick, so stale pre-shift DOM cannot pass this assertion.
    await expect(timer).not.toHaveText(old, { timeout: 6000 })
    await expect(timer).toContainText(/01:0[0-5]:[0-5]\d/)
    await checkLocked()
  }
}

async function locked(response) {
  expect(response.status()).toBe(423)
  expect(await response.text()).not.toMatch(/"(?:content|box|cipher|wrapped|delivery)"\s*:/)
}

test('调快和调慢设备时钟，树主仍只能看密封预览', async ({ request, page, baseURL }) => {
  const opensAt = await deadline(request, baseURL)
  const pair = await generate()
  const headers = { Authorization: 'Bearer ' + pair.token }
  const created = await request.post('/api/trees', { data: {
    publicKey: pair.publicKey, ownerHash: pair.ownerHash, opensAt,
    style: 1, scene: 0, lights: 1, nickname: 'EP测试计时', visibility: 'unlisted',
  } })
  expect(created.ok()).toBeTruthy()
  const tree = await created.json()
  const mine = '/api/mine/' + tree.id
  try {
    const body = '愿冬日来信如期抵达。'
    const box = await seal(tree, null, 2, body, null, true)
    expect(box.v).toBe(3)
    const posted = await request.post('/api/t/' + tree.share + '/wishes', {
      data: { private: true, ornament: 2, box, countMode: 'hidden' },
    })
    expect(posted.ok()).toBeTruthy()
    const wish = await posted.json()
    const meta = await request.get(mine, { headers })
    expect(meta.ok()).toBeTruthy()
    expect(await meta.text()).not.toContain(box.cipher)
    const reads = []
    page.on('request', r => { if (r.url().endsWith('/wishes/' + wish.id)) reads.push(r.method()) })
    await page.goto('/')
    await page.evaluate(card => localStorage.setItem('everpine.cards.v1', JSON.stringify([card])), {
      name: tree.nickname, saved: true, key: { tree: tree.id, token: pair.token, secret: pair.secret },
    })
    await page.goto('/mine/' + tree.id)
    await page.locator('.tree-wrap .pendent').first().click({ force: true })
    await checkClock(page, opensAt, page.locator('.reader .until'), async () => {
      await expect(page.locator('.reader')).toContainText('已密封')
      await expect(page.locator('.reader')).not.toContainText(body)
      await expect(page.getByRole('button', { name: '拆开祝福' })).toHaveCount(0)
      await locked(await request.get(mine + '/wishes/' + wish.id, { headers }))
    })
    expect(reads).toEqual([])
  } finally {
    expect((await request.delete(mine, { headers })).ok()).toBeTruthy()
  }
})

test('好友持有效阅读码，设备改时后胶囊仍按服务端时间倒数', async ({ request, page, baseURL }) => {
  const opensAt = await deadline(request, baseURL)
  const pair = await generate()
  const headers = { Authorization: 'Bearer ' + pair.token }
  const fields = { kind: 'future_friend', private: true, opensAt, recipientLabel: 'EP测试计时' }
  const body = '约定的日子再相见。'
  const { box } = await encodeLetter({ ...pair, ...fields }, body)
  const response = await request.post('/api/capsules', {
    data: { ...fields, publicKey: pair.publicKey, ownerHash: pair.ownerHash, box },
  })
  expect(response.ok()).toBeTruthy()
  const capsule = await response.json()
  const mine = '/api/capsules/mine/' + capsule.id
  const shared = '/api/capsules/' + capsule.share
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    const reads = []
    page.on('request', r => { if (r.url().endsWith('/open')) reads.push(r.method()) })
    await page.clock.setFixedTime(new Date((opensAt + year) * 1000))
    await page.goto('/capsules?c=' + capsule.share)
    await page.getByPlaceholder(/ER1/).fill(await readingCode(pair.secret))
    const timer = page.getByText(/距离拆封还有/)
    await checkClock(page, opensAt, timer, async () => {
      await expect(page.getByRole('button', { name: '拆开来信' })).toBeDisabled()
      await expect(page.locator('#cap-reader')).toHaveCount(0)
      await locked(await request.get(shared + '/open'))
      await locked(await request.get(mine + '/open', { headers }))
    })
    expect(reads).toEqual([])
    expect(await (await request.get(shared)).text()).not.toContain(box.cipher)
  } finally {
    expect((await request.delete(mine, { headers })).ok()).toBeTruthy()
  }
})

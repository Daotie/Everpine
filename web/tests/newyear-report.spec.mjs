import { test, expect } from '@playwright/test'

test.use({ serviceWorkers: 'block' })
const share = 'c'.repeat(32)

const row = (id, privateWish, content) => ({
  id,
  design: { color: '#FFD66B', shape: 'heart', type: 'burst', size: 2, effect: 'glow', x: 0, y: 0.6, seed: id.length },
  author: privateWish ? null : 'A friend',
  private: privateWish,
  content,
  messageUnlocked: true,
  launched: true,
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('everpine.lang.v1', 'en'))
  await page.route('**/api/site-status', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: { new_year_activity: true } }) })
  })
})

test('private report never offers a plaintext attachment', async ({ page }) => {
  let payload
  await page.route('**/api/new-year/2027/space/**', async route => {
    if (route.request().method() === 'POST') {
      payload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'report-1', recorded: true, status: 'open' }) })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ year: 2027, now: 1798761600, fireworks: [row('private-firework', true, null)], hasMore: false }) })
  })
  await page.goto('/newyear/' + share)
  await page.getByRole('button', { name: 'Report firework' }).click()
  await expect(page.getByText('Private wish text is never uploaded.')).toBeVisible()
  await expect(page.locator('.report-consent')).toHaveCount(0)
  await page.getByLabel('Reason').selectOption('harassment')
  await page.getByLabel('Additional details (optional)').fill('Please review')
  await page.getByRole('button', { name: 'Submit report' }).click()
  await expect(page.getByRole('status')).toContainText('Report recorded')
  expect(payload).toEqual({ category: 'harassment', note: 'Please review', includePlaintext: false })
})

test('public text is attached only after explicit user consent', async ({ page }) => {
  let payload
  await page.route('**/api/new-year/2027/space/**', async route => {
    if (route.request().method() === 'POST') {
      payload = route.request().postDataJSON()
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'report-2', recorded: true, status: 'open' }) })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ year: 2027, now: 1798761600, fireworks: [row('public-firework', false, 'Visible wish')], hasMore: false }) })
  })
  await page.goto('/newyear/' + share)
  await page.getByRole('button', { name: 'Report firework' }).click()
  const consent = page.getByLabel('I agree to attach this already-public wish text as report evidence.')
  await expect(consent).toBeVisible()
  await page.getByLabel('Reason').selectOption('abusive')
  await page.getByRole('button', { name: 'Submit report' }).click()
  expect(payload.includePlaintext).toBe(false)
  await page.getByLabel('I agree to attach this already-public wish text as report evidence.').check()
  await page.getByRole('button', { name: 'Submit report' }).click()
  expect(payload).toEqual({ category: 'abusive', note: null, includePlaintext: true })
})

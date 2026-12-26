import { test, expect } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

const share = 'b'.repeat(32)
const savedFirework = {
  id: 'saved-firework-1',
  design: { color: '#FFD66B', shape: 'heart', type: 'burst', size: 2, effect: 'glow', x: 0, y: 0.6, seed: 20270101 },
  content: 'Happy New Year',
  author: null,
  createdAt: 1798761600,
  launched: true,
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('everpine.lang.v1', 'en'))
  await page.route('**/api/site-status', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: { new_year_activity: true } }) })
  })
})

test('a saved firework is confirmed and played only after the API succeeds', async ({ page }) => {
  let postCount = 0
  let postedContent = ''
  await page.route('**/api/new-year/2027/space/**', async route => {
    if (route.request().method() === 'POST') {
      postCount++
      postedContent = (route.request().postDataJSON()).content
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(savedFirework) })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ year: 2027, now: 1798761600, fireworks: [], hasMore: false }) })
  })

  await page.goto('/newyear/' + share)
  const stage = page.locator('.newyear-observatory')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  const response = await page.request.get('/newyear/' + share)
  expect(response.headers()['x-robots-tag']).toMatch(/noindex/i)
  await stage.getByRole('button', { name: 'Preview and place', exact: true }).click()
  await expect(stage.locator('.observatory-hud')).toContainText('1 formal firework')
  await expect(stage.locator('.designer-message[role=status]')).toContainText('Firework design added to the New Year space')
  await expect(page.locator('.saved')).toContainText('1 fireworks saved')
  expect(postCount).toBe(1)
  expect(postedContent).toBe('Happy New Year. May we meet again throughout the year ahead.')
})

test('a closed activity hides the entry and refuses direct space navigation', async ({ page }) => {
  await page.route('**/api/site-status', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: { new_year_activity: false } }) })
  })
  await page.goto('/newyear/' + share)
  await expect(page.locator('.newyear-page')).toHaveCount(0)
  await expect(page.locator('.observatory-head')).toHaveCount(0)
})

test('a failed save shows an error and never claims the firework was saved', async ({ page }) => {
  let postCount = 0
  await page.route('**/api/new-year/2027/space/**', async route => {
    if (route.request().method() === 'POST') {
      postCount++
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Temporarily unavailable' }) })
      return
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ year: 2027, now: 1798761600, fireworks: [], hasMore: false }) })
  })

  await page.goto('/newyear/' + share)
  const stage = page.locator('.newyear-observatory')
  await stage.getByRole('button', { name: 'Preview and place', exact: true }).click()
  await expect(stage.getByRole('alert')).toContainText('The firework was not saved. Try again.')
  await expect(stage.locator('.observatory-hud')).toContainText('0 formal fireworks')
  await expect(stage.locator('.designer-message[role=status]')).toHaveCount(0)
  await expect(page.locator('.saved')).toBeEmpty()
  expect(postCount).toBe(1)
})

test('a failed space load uses the selected English language', async ({ page }) => {
  await page.route('**/api/new-year/2027/space/**', async route => {
    await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: '该空间当前设为私密' }) })
  })
  await page.goto('/newyear/' + share)
  await expect(page.getByRole('alert')).toContainText('You cannot access this New Year space. Check the sharing link.')
})

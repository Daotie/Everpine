import { test, expect } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test('the disabled seasonal feature stays out of navigation and direct routes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('everpine.lang.v1', 'en'))
  await page.route('**/api/site-status', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: { new_year_activity: false } }) })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Explore' }).click()
  await expect(page.getByRole('button', { name: /2027 New Year space/ })).toHaveCount(0)

  await page.goto('/newyear/' + 'd'.repeat(32))
  await expect(page.locator('.newyear-page')).toHaveCount(0)
  await expect(page.locator('.newyear-observatory')).toHaveCount(0)
})

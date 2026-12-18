import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block', timezoneId: 'Asia/Singapore' })

for (const width of [390, 1280]) {
  test(`OpsConsole 区分未拆、公开正文、附件和异常空摘要，私密信息不展示（${width}）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const opensAt = Date.parse('2030-12-25T10:15:00+08:00') / 1000
    const admin = { id: 'preview', username: 'preview', role: 'viewer' }
    const fixtures = {
      '/api/ops/auth/login': { admin, token: 'mock-only' },
      '/api/ops/auth/me': { admin },
      '/api/ops/overview': {
        live: { cpu: {}, memory: {}, disk: {}, system: {}, application: { mysql: {}, http: {}, services: {} } },
        business: { daily: [] },
      },
      '/api/ops/metrics/history': { points: [] },
    }
    const publicWishes = [
      { id: '1', treeNickname: '定时树', sealed: true, opensAt, contentPreview: null },
      { id: '2', treeNickname: '公开树', contentPreview: '冬日平安', attachmentKinds: { image: 2 } },
      { id: '3', treeNickname: '附件树', contentPreview: '', attachmentKinds: { audio: 1, handwriting: 2 } },
      { id: '4', treeNickname: '空白树', contentPreview: '  ', attachmentKinds: {} },
    ]
    // Include synthetic sentinel fields to check that the private view ignores them.
    const privateWishes = [
      { id: '5', treeNickname: '私密树', private: true, contentPreview: '测试占位', attachmentKinds: { image: 3 } },
    ]
    await page.route('**/api/**', route => {
      const { pathname, searchParams } = new URL(route.request().url())
      if (pathname === '/api/ops/wishes') {
        const wishes = searchParams.get('scope') === 'public' ? publicWishes : privateWishes
        return route.fulfill({ json: { wishes } })
      }
      return route.fulfill({ json: fixtures[pathname] || {} })
    })
    await page.goto('/ops-console')
    await page.getByLabel('管理员账号').fill(admin.username)
    await page.getByLabel('密码', { exact: true }).fill('mock-input')
    await page.getByRole('button', { name: '安全登录' }).click()
    await expect(page.getByText('业务统计')).toBeVisible()
    await page.getByRole('button', { name: '公开祝福与举报' }).click()
    const summary = name => page.getByRole('row').filter({ hasText: name }).getByRole('cell').nth(2)
    await expect(summary('定时树')).toHaveText(/未到拆信时间.*2030.*12.*25.*10:15/)
    await expect(summary('公开树')).toHaveText(/冬日平安.*图片 × 2/)
    await expect(summary('附件树')).toHaveText(/有附件，无可显示的正文.*语音 × 1.*手写 × 2/)
    await expect(summary('空白树')).toHaveText('暂无可显示的正文，请核查')
    await page.getByRole('button', { name: '端到端加密祝福（仅元数据）' }).click()
    await expect(summary('私密树')).toHaveText('[端到端加密密文 · 管理员不可见]')
    await expect(page.locator('.ops-main')).not.toContainText(/测试占位|图片 × 3|冬日平安/)
    await page.getByRole('button', { name: '公开祝福', exact: true }).click()
    await expect(summary('公开树')).toContainText('冬日平安')
    await expect(summary('私密树')).toHaveCount(0)
  })
}

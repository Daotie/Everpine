import assert from 'node:assert/strict'

// Call after triggering an action so a missing confirmation fails the test.
export async function respondToConfirmation(page, response = 'accept') {
  const box = page.locator('dialog.ep-confirm[open]')
  await box.waitFor({state:'visible'})
  const copy = await box.locator('p').textContent()
  const cancel = box.getByRole('button', {name:'取消', exact:true})
  assert(await cancel.evaluate(el => el === document.activeElement), 'Cancel should be focused by default')
  if (response === 'escape') await page.keyboard.press('Escape')
  else if (response === 'cancel') await cancel.click()
  else {
    assert.equal(response, 'accept')
    await box.locator('button.ep-accept').click()
  }
  await box.waitFor({state:'detached'})
  return copy
}

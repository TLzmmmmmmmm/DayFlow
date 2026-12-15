import { test, expect } from '@playwright/test'
import { launchDayFlow } from './window'

test('calendar and header share the selected local date', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const heading = page.locator('h2')
    const selected = page.locator('.month [aria-pressed=true]')
    const today = await heading.innerText()
    await expect(page.locator('.now')).toHaveCount(1)
    await page.getByLabel('Next day').click()
    await expect(page.locator('.now')).toHaveCount(0)
    await expect(heading).not.toHaveText(today)
    await page.locator('.month button[data-date]').last().click()
    await page.getByLabel('Next day').click()
    await expect(selected).toHaveText('1')
    await expect(heading).toContainText(' 1,')
    await page.getByLabel('Previous day').click()
    await expect(selected).toHaveText(/^(28|29|30|31)$/)
    await page.getByText('Today', {exact:true}).click()
    await expect(heading).toHaveText(today)
    await expect(page.locator('.now')).toHaveCount(1)
  } finally { await app.close() }
})

for (const date of ['2026-03-08','2026-11-01']) {
  test('local schedule on DST transition ' + date, async ({}, info) => {
    const app = await launchDayFlow(info.outputPath('profile'))
    try {
      const page = await app.firstWindow()
      await page.waitForLoadState('load')
      await expect(page.locator('.event')).toHaveCount(6)
      // Seed Luxon's local date in the next renderer document only.
      await page.addInitScript(iso => {
        const instant = Date.parse(iso)
        Date.now = () => instant
      }, date + 'T17:00:00Z')
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload())
      await expect(page.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date', date)
      await expect(page.locator('.event')).toHaveCount(6)
      await expect(page.locator('.agenda [data-id=ml] time')).toHaveText('09:00 – 11:00')
      const block = page.locator('.event[data-id=ml]')
      await expect(block.locator('time')).toHaveText('09:00 – 11:00')
      await page.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el => el.scrollTop = 0)
      const slots = page.locator('.fc-timegrid-slot-lane')
      const distance = (await slots.nth(36).boundingBox())!.y - (await slots.nth(4).boundingBox())!.y
      const box = (await block.boundingBox())!
      await page.mouse.move(box.x + 30, box.y + 12)
      await page.mouse.down()
      await page.mouse.move(box.x + 30, box.y + 12 - distance, { steps: 22 })
      await page.mouse.up()
      const start = new Date(date + 'T01:00:00')
      const end = new Date(start.getTime() + 7200000).toTimeString().slice(0, 5)
      await expect(page.locator('.agenda [data-id=ml] time')).toHaveText('01:00 – ' + end)
    } finally { await app.close() }
  })
}

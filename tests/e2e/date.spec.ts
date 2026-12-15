import { test, expect } from '@playwright/test'
import { launchSample, seed } from './fixtures'

test('calendar and header share the selected local date', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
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

const transitions = [
  { date: '2026-03-08', label: '01:00 – 04:00', start: '2026-03-08T09:00:00Z', end: '2026-03-08T11:00:00Z' },
  // The first 01:00 is PDT. The second occurrence would be 09:00 UTC.
  { date: '2026-11-01', label: '01:00 – 02:00', start: '2026-11-01T08:00:00Z', end: '2026-11-01T10:00:00Z' }
]

for (const {date, label, start, end} of transitions) {
  test('local schedule on DST transition ' + date, async ({}, info) => {
    const app = await launchSample(info.outputPath('profile'))
    try {
      const page = await app.firstWindow()
      await page.waitForLoadState('load')
      await expect(page.locator('.event')).toHaveCount(6)
      const mainZone = await app.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
      const rendererZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
      console.log({ mainZone, rendererZone })
      expect(mainZone).toBe('America/Los_Angeles')
      expect(rendererZone).toBe('America/Los_Angeles')
      // Seed Luxon's local date in the next renderer document only.
      await seed(app,date)
      await page.addInitScript(iso => {
        const instant = Date.parse(iso)
        Date.now = () => instant
      }, date + 'T17:00:00Z')
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload())
      await expect(page.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date', date)
      await expect(page.locator('.event')).toHaveCount(6)
      await expect(page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001] time')).toHaveText('09:00 – 11:00')
      const block = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
      await expect(block.locator('time')).toHaveText('09:00 – 11:00')
      await page.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el => el.scrollTop = 0)
      const slots = page.locator('.fc-timegrid-slot-lane')
      const distance = (await slots.nth(36).boundingBox())!.y - (await slots.nth(4).boundingBox())!.y
      const box = (await block.boundingBox())!
      await page.mouse.move(box.x + 30, box.y + 12)
      await page.mouse.down()
      await page.mouse.move(box.x + 30, box.y + 12 - distance, { steps: 22 })
      await page.mouse.up()
      await expect(page.locator('.fc-event-mirror')).toHaveCount(0)
      const row = page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001]')
      await expect(row.locator('time')).toHaveText(label)
      await expect(block.locator('time')).toHaveText(label)
      const [actualStart, actualEnd] = await row.evaluate(el => [
        Number(el.dataset.startMs), Number(el.dataset.endMs)
      ])
      const durationMs = actualEnd - actualStart
      console.log({ date, label, actualStart, actualEnd, durationMs })
      expect(actualStart).toBe(Date.parse(start))
      expect(actualEnd).toBe(Date.parse(end))
      expect(durationMs).toBe(7_200_000)
    } finally { await app.close() }
  })
}

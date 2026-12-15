import { expect, test } from '@playwright/test'
import { launchSample } from './fixtures'
import { drag } from './drag'

test('M1-R01: edits survive Schedule unmount and return via Tasks', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const block = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
    const time = page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001] time')
    const others = (selector: string) => page.locator(selector + ':not([data-id=a0000000-0000-4000-8000-000000000001])').evaluateAll(rows =>
      rows.map(row => [row.getAttribute('data-id'), row.querySelector('time')?.textContent]).sort())
    await expect(block).toBeVisible()
    const baseline = await others('.agenda [data-id]')
    expect(await others('.event')).toEqual(baseline)
    expect(baseline).toHaveLength(5)
    await drag(page, block, 5)
    await expect(time).toHaveText('14:00 – 16:00')
    await block.click()
    await drag(page, page.locator('.chosen .fc-event-resizer-end'), -.5)
    await expect(time).toHaveText('14:00 – 15:30')
    await page.getByRole('button', {name:'Tasks', exact:true}).click()
    await expect(page.locator('.calendar')).toHaveCount(0)
    await page.getByText('Open schedule').click()
    await expect(page.locator('.event')).toHaveCount(6)
    await expect(page.locator('.agenda [data-id]')).toHaveCount(6)
    await expect(time).toHaveText('14:00 – 15:30')
    await expect(block.locator('time')).toHaveText('14:00 – 15:30')
    expect(await others('.agenda [data-id]')).toEqual(baseline)
    expect(await others('.event')).toEqual(baseline)
  } finally { await app.close() }
})

test('Sunday to next Monday shares one date with calendar and Schedule', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await expect(page.locator('.event')).toHaveCount(6)
    await page.addInitScript(() => { Date.now = () => Date.parse('2026-12-13T20:00:00Z') })
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.reload())
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    const selected = page.locator('.week [aria-pressed=true]')
    await expect(selected).toHaveAttribute('data-date','2026-12-13')
    await page.getByLabel('Next week').click()
    await page.locator('.week button').first().click()
    await expect(selected).toHaveAttribute('data-date','2026-12-14')
    await page.getByText('Open schedule').click()
    await expect(page.locator('h2')).toContainText('Dec 14, 2026')
    await expect(page.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date','2026-12-14')
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await expect(selected).toHaveAttribute('data-date','2026-12-14')
    await page.getByLabel('Previous week').click()
    await expect(selected).toHaveAttribute('data-date','2026-12-07')
    await page.getByText('This week').click()
    await expect(selected).toHaveAttribute('data-date','2026-12-13')
  } finally { await app.close() }
})

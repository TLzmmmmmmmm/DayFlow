import { expect, test, type Locator, type Page } from '@playwright/test'
import { launchDayFlow } from './window'

async function drag(page: Page, target: Locator, hours: number) {
  const box = (await target.boundingBox())!
  const slots = page.locator('.fc-timegrid-slot-lane')
  const hour = (await slots.nth(40).boundingBox())!.y - (await slots.nth(36).boundingBox())!.y
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + hours * hour, { steps: 18 })
  await page.mouse.up()
  await expect(page.locator('.fc-event-mirror')).toHaveCount(0)
}

for (const width of [1421, 1050]) {
  test('drag and resize both ends at ' + width, async ({}, info) => {
    const app = await launchDayFlow(info.outputPath('profile'))
    try {
      const page = await app.firstWindow()
      await page.setViewportSize({ width, height: width === 1421 ? 941 : 760 })
      const block = page.locator('.event[data-id=ml]')
      const row = page.locator('.agenda [data-id=ml]')
      const other = page.locator('.agenda [data-id]:not([data-id=ml]) time')
      const check = async (time: string) => {
        await expect(row.locator('time')).toHaveText(time)
        await expect(block.locator('time')).toHaveText(time)
      }
      const snapshot = async (state: string) => {
        await page.screenshot({path: info.outputPath(state + '.png')})
      }
      await expect(page.locator('.agenda [data-id]')).toHaveCount(6)
      await expect(page.locator('.event')).toHaveCount(6)
      await expect(page.locator('.agenda')).toContainText('Lunch')
      const baseline = await other.allTextContents()
      await check('09:00 – 11:00')
      await snapshot('adjacent')
      await block.click()
      const top = page.locator('.fc-event:has([data-id=ml]) .fc-event-resizer-start')
      const bottom = page.locator('.fc-event:has([data-id=ml]) .fc-event-resizer-end')
      await expect(top).toBeVisible()
      await snapshot('selected')
      await drag(page, top, .5)
      await check('09:30 – 11:00')
      await drag(page, top, -.5)
      await check('09:00 – 11:00')
      await drag(page, bottom, -.5)
      await check('09:00 – 10:30')
      await drag(page, bottom, .5)
      await check('09:00 – 11:00')
      await drag(page, block, 5)
      await check('14:00 – 16:00')
      await block.click()
      await drag(page, bottom, -.5)
      await check('14:00 – 15:30')
      expect(await other.allTextContents()).toEqual(baseline)
      const gym = page.locator('.event[data-id=gym]')
      const a = (await block.boundingBox())!
      const b = (await gym.boundingBox())!
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(Math.min(a.width,b.width))
      await gym.click()
      await expect(page.locator('.agenda [data-id=gym]')).toHaveAttribute('aria-pressed','true')
      await snapshot('overlap')
      await row.click()
      await drag(page, top, 1.5)
      await check('14:00 – 15:30')
      await drag(page, top, 1.23)
      await check('15:15 – 15:30')
      await expect(block.locator('strong')).toBeVisible()
      await page.getByLabel('Next day').click()
      await expect(page.locator('.agenda [data-id]')).toHaveCount(0)
      await page.getByLabel('Previous day').click()
      await check('15:15 – 15:30')
    } finally { await app.close() }
  })
}

test('adjacent 09–10 and 10–11, overlapping 09–11 and 10–12', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const study = page.locator('.event[data-id=ml]')
    const code = page.locator('.event[data-id=code]')
    const start = page.locator('.chosen .fc-event-resizer-start')
    const end = page.locator('.chosen .fc-event-resizer-end')
    await code.click()
    await drag(page, start, -1)
    await expect(code.locator('time')).toHaveText('10:00 – 12:00')
    const a = (await study.boundingBox())!
    const b = (await code.boundingBox())!
    expect(a.x + a.width).toBeLessThan(b.x)
    await study.click()
    await expect(page.locator('.agenda [data-id=ml]')).toHaveAttribute('aria-pressed','true')
    await drag(page, end, -1)
    await code.click()
    await drag(page, end, -1)
    await expect(code.locator('time')).toHaveText('10:00 – 11:00')
    await expect(study.locator('time')).toHaveText('09:00 – 10:00')
    const first = (await study.boundingBox())!
    expect(first.y + first.height).toBeLessThan((await code.boundingBox())!.y)
    await study.click()
    await drag(page, start, .75)
    await expect(study.locator('time')).toHaveText('09:45 – 10:00')
    await expect.poll(async () => (await study.boundingBox())!.width).toBeCloseTo(first.width,0)
  } finally { await app.close() }
})

test('23:00 to 01:00 remains one event on both dates', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await page.setViewportSize({width:1421,height:941})
    const study = page.locator('.event[data-id=ml]')
    await expect(study).toBeVisible()
    await page.getByLabel('Zoom out').click()
    await page.getByLabel('Zoom out').click()
    await expect(study).toBeVisible()
    const box = (await study.boundingBox())!
    const slots = page.locator('.fc-timegrid-slot-lane')
    const distance = (await slots.nth(92).boundingBox())!.y - (await slots.nth(36).boundingBox())!.y
    await page.mouse.move(box.x + 50, box.y + 6)
    await page.mouse.down()
    await page.mouse.move(box.x + 50, box.y + 6 + distance, {steps:25})
    await page.mouse.up()
  await expect(page.locator('.fc-event-mirror')).toHaveCount(0)
    const time = page.locator('.agenda [data-id=ml] time')
    await expect(time).toHaveText('23:00 – 01:00')
    await page.getByLabel('Next day').click()
    await expect(time).toHaveText('23:00 – 01:00')
    await expect(study).toHaveCount(1)
    await expect(page.locator('.agenda [data-id]')).toHaveCount(1)
  } finally { await app.close() }
})

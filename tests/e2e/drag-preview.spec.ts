import { observe, record } from './resize-log'
import { expect, test, type ElectronApplication, type TestInfo } from '@playwright/test'
import { launchSample } from './fixtures'
import {holdReads,pending,release} from './read-gate'
import { drag } from './drag'

test.use({trace:'retain-on-failure'})

for (const width of [1421, 1050]) {
  test('drag and resize both ends at ' + width, async ({}, info) => {
    const app = await launchSample(info.outputPath('profile'))
    try {
      const page = await app.firstWindow()
      await page.setViewportSize({ width, height: width === 1421 ? 941 : 760 })
      const block = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
      const row = page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001]')
      const other = page.locator('.agenda [data-id]:not([data-id=a0000000-0000-4000-8000-000000000001]) time')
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
      await observe(app,page)
      await block.click()
      const top = page.locator('.fc-event:has([data-id=a0000000-0000-4000-8000-000000000001]) .fc-event-resizer-start')
      const bottom = page.locator('.fc-event:has([data-id=a0000000-0000-4000-8000-000000000001]) .fc-event-resizer-end')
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
      const gym = page.locator('.event[data-id=d0000000-0000-4000-8000-000000000001]')
      const a = (await block.boundingBox())!
      const b = (await gym.boundingBox())!
      expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(Math.min(a.width,b.width))
      await gym.click()
      await expect(page.locator('.agenda [data-id=d0000000-0000-4000-8000-000000000001]')).toHaveAttribute('aria-pressed','true')
      await snapshot('overlap')
      await row.click()
      await drag(page, top, 1.5)
      await check('14:00 – 15:30')
      await drag(page, top, 1.23)
      await check('15:15 – 15:30')
      // A 15-minute segment can have as little as 8px after margins.
      await expect(block).toHaveAccessibleName(/Machine Learning.*15:15.*15:30/)
      if ((await block.boundingBox())!.height < 13) {
        await expect(block.locator('strong')).toBeHidden()
        for(let i=0;i<3;i++) await page.getByLabel('Zoom in').click()
      }
      await expect(block.locator('strong')).toBeVisible()
      await page.getByLabel('Next day').click()
      await expect(page.locator('.agenda [data-id]')).toHaveCount(0)
      await page.getByLabel('Previous day').click()
      await check('15:15 – 15:30')
    } catch (error) {
      await captureFailure(app,info)
      throw error
    } finally { await finish(app,info) }
  })
}

test('adjacent 09–10 and 10–11, overlapping 09–11 and 10–12', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await observe(app,page)
    const study = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
    const code = page.locator('.event[data-id=b0000000-0000-4000-8000-000000000001]')
    const start = page.locator('.chosen .fc-event-resizer-start')
    const end = page.locator('.chosen .fc-event-resizer-end')
    await code.click()
    await drag(page, start, -1)
    await expect(code.locator('time')).toHaveText('10:00 – 12:00')
    const a = (await study.boundingBox())!
    const b = (await code.boundingBox())!
    expect(a.x + a.width).toBeLessThan(b.x)
    await study.click()
    await expect(page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001]')).toHaveAttribute('aria-pressed','true')
    await drag(page, end, -1)
    await expect(study.locator('time')).toHaveText('09:00 – 10:00')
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
  } catch (error) {
    await captureFailure(app,info)
    throw error
  } finally { await finish(app,info) }
})

test('23:00 to 01:00 remains one event on both dates', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await page.setViewportSize({width:1421,height:941})
    const study = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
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
    const time = page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001] time')
    await expect(time).toHaveText('23:00 – 01:00 +1d')
    await page.getByLabel('Next day').click()
    await expect(time).toHaveText('23:00 – 01:00 +1d')
    await expect(study).toHaveCount(1)
    await expect(page.locator('.agenda [data-id]')).toHaveCount(1)
  } finally { await app.close() }
})

async function finish(app:ElectronApplication,info:TestInfo) {
  try {
    const page = app.windows()[0]
    if (page && !page.isClosed()) {
      try { await record(app,page,info) }
      catch (error) {
        await page.screenshot({path:info.outputPath('verification-failure.png')})
        throw error
      }
    }
  } finally { await app.close() }
}

test('M3-R07 previous resize refresh arrives during the next handle gesture',async ({},info) => {
  const app = await launchSample(info.outputPath('resize-read'))
  try {
    const page = await app.firstWindow()
    const id = 'b0000000-0000-4000-8000-000000000001'
    const block = page.locator('.event[data-id="'+id+'"]')
    const agenda = page.locator('.agenda [data-id="'+id+'"] time')
    await block.click()
    await observe(app,page)
    await holdReads(page)
    await drag(page,page.locator('.chosen .fc-event-resizer-start'),-1)
    await pending(page,1)
    await expect(agenda).toHaveText('10:00 – 12:00')
    await drag(page,page.locator('.chosen .fc-event-resizer-end'),-1,() => release(page))
    await pending(page,1)
    await release(page)
    await expect(agenda).toHaveText('10:00 – 11:00')
    await expect(block.locator('time')).toHaveText('10:00 – 11:00')
  } catch (error) {
    await captureFailure(app,info)
    throw error
  } finally { await finish(app,info) }
})

async function captureFailure(app:ElectronApplication,info:TestInfo) {
  const page = app.windows()[0]
  if (!page || page.isClosed()) return
  const path = info.outputPath('failure.png')
  await page.screenshot({path})
  await info.attach('gesture failure',{path,contentType:'image/png'})
}

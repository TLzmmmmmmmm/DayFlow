import {test,expect} from '@playwright/test'
import {launchSample,seed,testSQL} from './fixtures'
import {drag} from './drag'

const cases = [
  // A 30 minute civil resize at the far edge must preserve the other instant.
  ['spring','2026-03-08','2026-03-08T01:00Z','2026-03-08T04:00Z','2026-03-08T04:30Z','01:00 – 04:30'],
  ['fall','2026-11-01','2026-11-01T01:00Z','2026-11-01T02:00Z','2026-11-01T02:30Z','01:00 – 02:30'],
  ['midnight','2026-12-16','2026-12-15T23:00Z','2026-12-16T01:00Z','2026-12-16T01:30Z','23:00 – 01:30 +1d']
]
const id = 'a0000000-0000-4000-8000-000000000001'

for (const [scenario,date,start,end,after,label] of cases) {
  test('M3-R07 valid end resize across '+scenario, async ({},info) => {
    const app = await launchSample(info.outputPath('bounds'))
    try {
      const page = await app.firstWindow()
      expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe('America/Los_Angeles')
      await seed(app,date)
      await testSQL(app,`UPDATE events SET start_min=${Date.parse(start)/60000},end_min=${Date.parse(end)/60000} WHERE id='${id}'`)
      await page.addInitScript(day => { Date.now = () => Date.parse(day+'T18:00Z') },date)
      await page.reload()
      const row = page.locator('.agenda [data-id="'+id+'"]')
      const block = page.locator('.event[data-id="'+id+'"]')
      await expect(row).toHaveAttribute('data-end-min',String(Date.parse(end)/60000))
      await page.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el => el.scrollTop = 0)
      await row.click()
      await drag(page,page.locator('.chosen .fc-event-resizer-end'),.5)
      await expect(row.locator('time')).toHaveText(label)
      await expect(block.locator('time')).toHaveText(label)
      await page.reload()
      await expect(row).toHaveAttribute('data-start-min',String(Date.parse(start)/60000))
      await expect(row).toHaveAttribute('data-end-min',String(Date.parse(after)/60000))
      console.log({scenario,start,after,label})
    } finally { await app.close() }
  })
}

test('M3-R07 zoomed drag includes grid scrolling between press and release',async ({},info) => {
  const app = await launchSample(info.outputPath('scroll'))
  try {
    const page = await app.firstWindow()
    const row = page.locator('.agenda [data-id="'+id+'"]')
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
    await page.getByLabel('Zoom in').click()
    await row.click()
    const top = page.locator('.chosen .fc-event-resizer-start')
    const slots = page.locator('.fc-timegrid-slot-lane')
    const hour = (await slots.nth(40).boundingBox())!.y - (await slots.nth(36).boundingBox())!.y
    const scroll = page.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
    // At 08:00 the 09:00 handle can enter FullCalendar's auto-scroll
    // zone. Leave headroom to isolate the explicit one-hour scroll.
    await scroll.evaluate((el,h) => el.scrollTop-=2*h,hour)
    const before = await scroll.evaluate(el => el.scrollTop)
    const box = (await top.boundingBox())!
    const x = box.x+box.width/2, y = box.y+box.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    try {
      await page.mouse.move(x,y-10,{steps:5})
      await scroll.evaluate((el,h) => el.scrollTop+=h,hour)
      await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeCloseTo(before+hour,0)
      // Pointer goes up 30 minutes, grid scrolls down an hour. Net change +30.
      await page.mouse.move(x,y-hour/2,{steps:12})
      expect(await scroll.evaluate(el=>el.scrollTop)).toBeCloseTo(before+hour,0)
    } finally { await page.mouse.up() }
    await expect(row.locator('time')).toHaveText('09:30 – 11:00')
    await page.reload()
    await expect(row.locator('time')).toHaveText('09:30 – 11:00')
  } finally { await app.close() }
})

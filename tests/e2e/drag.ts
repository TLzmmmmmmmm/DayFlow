import { expect, type Locator, type Page } from '@playwright/test'

export async function drag(page: Page, target: Locator, hours: number, beforeRelease?:() => Promise<void>, grabOffsetY = 0) {
  await expect(target).toBeVisible()
  const handle = await target.evaluate(el => el.classList.contains('fc-event-resizer'))
  const box = (await target.boundingBox())!
  const slots = page.locator('.fc-timegrid-slot-lane')
  const hour = (await slots.nth(40).boundingBox())!.y - (await slots.nth(36).boundingBox())!.y
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2 + grabOffsetY
  await page.mouse.move(x, y)
  // Capture the actual down target, not merely the element at the planned coordinates.
  await target.evaluate(el => {
    document.addEventListener('mousedown',e => {
      Reflect.set(window,'dragHit',el.contains(e.target as Node))
    },{once:true,capture:true})
    Reflect.set(window,'dragHit',false)
  })
  await page.mouse.down()
  try {
    expect(await page.evaluate(() => Reflect.get(window,'dragHit')), 'mouse down hit intended target').toBe(true)
    await page.mouse.move(x, y + hours * hour, { steps: 18 })
    if (handle) {
      const started = await page.evaluate(() => {
        const log = Reflect.get(window,'resizeTrace') as {name:string}[] | undefined
        if (!log) return true
        const down = log.findLastIndex(t => t.name === 'mousedown')
        return log.slice(down).some(t => t.name === 'eventResizeStart')
      })
      expect(started,'FullCalendar began resizing').toBe(true)
    }
    await beforeRelease?.()
  } finally { await page.mouse.up() }
  await expect(page.locator('.fc-event-mirror')).toHaveCount(0)
}

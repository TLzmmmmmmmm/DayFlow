import { expect, type Locator, type Page } from '@playwright/test'

// setViewportSize resolves before ResizeObserver + React replace the old
// grid. Never plan a gesture using the previous viewport's pixels per hour.
export async function expectGridLayout(page:Page,zoom=0){
  await expect.poll(()=>page.evaluate(z=>{
    const grid=document.querySelector<HTMLElement>('.calendar-grid')
    const slot=grid?.querySelector('.fc-timegrid-slots tr')
    if(!grid||!slot)return false
    const hour=Math.max(26,Math.ceil(grid.getBoundingClientRect().height/14*Math.pow(1.25,z)))
    return grid.style.getPropertyValue('--hour')===hour+'px'&&slot.getBoundingClientRect().height*4===hour
  },zoom)).toBe(true)
}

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
  await target.evaluate((el,planned) => {
    Reflect.set(window,'dragPlan',planned)
    document.addEventListener('mousedown',e => {
      Reflect.set(window,'dragHit',el.contains(e.target as Node))
    },{once:true,capture:true})
    Reflect.set(window,'dragHit',false)
  },{hour,x,y,hours})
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

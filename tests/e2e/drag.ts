import { expect, type Locator, type Page } from '@playwright/test'

export async function drag(page: Page, target: Locator, hours: number) {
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

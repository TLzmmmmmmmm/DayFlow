import { test, expect } from '@playwright/test'
import { launchDayFlow } from './window'

test('fit, zoom and scroll retain six timed events', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const blocks = page.locator('.event')
    await expect(blocks).toHaveCount(6)
    const times = () => blocks.locator('time').allTextContents()
    const before = await times()
    const slot = page.locator('.fc-timegrid-slot-lane').first()
    const height = async () => page.locator('.fc-timegrid-slot-lane').evaluateAll(rows =>
      (rows[28].getBoundingClientRect().top - rows[0].getBoundingClientRect().top) / 28)
    const fit = await height()
    const scroll = page.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
    await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeCloseTo(28 * fit, -1)
    const seven = page.getByText('07:00', { exact: true })
    await expect(seven).toBeInViewport({ratio: 0.98})
    expect(await scroll.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(22)
    await page.getByLabel('Zoom in').click()
    await expect.poll(height).toBeGreaterThan(fit)
    await scroll.evaluate(el => el.scrollTop = 0)
    await expect(slot).toBeInViewport()
    await page.getByLabel('Zoom out').click()
    await page.getByLabel('Zoom out').click()
    await expect.poll(height).toBeLessThan(fit)
    await page.getByText('Fit day').click()
    await expect.poll(height).toBe(fit)
    await scroll.evaluate(el => el.scrollTop = 0)
    await page.getByText('Fit day').click()
    await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeCloseTo(28 * fit, -1)
    const study = (await blocks.first().boundingBox())!
    const code = (await blocks.nth(1).boundingBox())!
    expect(code.y - study.y - study.height).toBeGreaterThan(2)
    expect(await times()).toEqual(before)
    await expect(blocks.getByText('Lunch')).toBeVisible()
  } finally { await app.close() }
})

import { test, expect } from '@playwright/test'
import { launchSample } from './fixtures'

test('fit, zoom and scroll retain six timed events', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const blocks = page.locator('.event')
    await expect(blocks).toHaveCount(6)
    const times = () => blocks.locator('time').allTextContents()
    const before = await times()
    const slot = page.locator('.fc-timegrid-slot-lane').first()
    // Fit day replaces the grid. Locate row 32 before measuring both rows
    // synchronously in that same grid, including during a remount.
    const height = () => page.locator('.fc-timegrid-slot-lane').nth(32).evaluate(row => {
      const first = row.closest('.fc-timegrid-slots')!.querySelector('.fc-timegrid-slot-lane')!
      return (row.getBoundingClientRect().top - first.getBoundingClientRect().top) / 32
    })
    const fit = await height()
    const scroll = page.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
    await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeCloseTo(32 * fit, -1)
    const eight = page.getByText('08:00', { exact: true })
    await expect(eight).toBeInViewport({ratio: 0.98})
    const remaining = await scroll.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)
    expect(Math.abs(remaining - 8*fit)).toBeLessThan(18)
    await scroll.evaluate(el => el.scrollTop = el.scrollHeight)
    await expect(page.locator('.fc-timegrid-slot-lane').last()).toBeInViewport()
    await page.getByText('Fit day').click()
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
    await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeCloseTo(32 * fit, -1)
    const study = (await blocks.first().boundingBox())!
    const code = (await blocks.nth(1).boundingBox())!
    expect(code.y - study.y - study.height).toBeGreaterThan(2)
    expect(await times()).toEqual(before)
    await expect(blocks.getByText('Lunch')).toBeVisible()
  } finally { await app.close() }
})

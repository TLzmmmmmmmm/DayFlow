import { test,expect } from '@playwright/test'
import { launchDayFlow } from './window'
import { bounds } from '../../src/shared/civil'

const zone = 'America/Los_Angeles'
for (const date of ['2026-03-08','2026-11-01']) {
  test('M4 editor resolves daylight transition '+date,async ({},info) => {
    const app = await launchDayFlow(info.outputPath('profile'))
    try {
      const page = await app.firstWindow()
      expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(zone)
      await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
      await page.addInitScript(day => { Date.now = () => Date.parse(day+'T17:00Z') },date)
      await page.reload()
      await expect(page.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date',date)
      await page.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el => el.scrollTop=0)
      const spring = date.includes('-03-')
      await page.locator('.fc-timegrid-slot-lane').nth(spring ? 10 : 6).click()
      const start = page.getByLabel('Start',{exact:true})
      const title = page.getByLabel('Title',{exact:true})
      await expect(start).toHaveValue(date+(spring?'T02:30':'T01:30'))
      await title.fill('Transition')
      await title.press('Enter')
      await expect(page.locator('dialog')).toHaveCount(0)
      const {startMin,endMin} = bounds(date)
      const events = () => page.evaluate(async ({startMin,endMin}) => {
        const result = await window.dayflow['events:list'](startMin,endMin)
        if (!result.ok) throw Error()
        return result.data
      },{startMin,endMin})
      expect(await events()).toHaveLength(1)
      await expect(page.locator('.fc-timegrid-slot-lane')).toHaveCount(96)
      await page.screenshot({path:info.outputPath(spring?'spring.png':'fall.png')})
      const [saved] = await events()
      expect(saved.startMin).toBe(startMin+(spring?150:90))
      expect(saved.endMin-saved.startMin).toBe(30)
      await page.locator('.agenda [data-id]').dblclick()
      await title.fill('Updated')
      await title.press('Enter')
      await expect(page.locator('.agenda [data-id]')).toContainText('Updated')
      expect((await events())[0].startMin).toBe(saved.startMin)
    } finally {await app.close()}
  })
}

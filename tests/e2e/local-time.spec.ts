import { test,expect } from '@playwright/test'
import { launchDayFlow } from './window'
import { dayRange } from '../../src/shared/time'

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
      const end = page.getByLabel('End',{exact:true})
      const title = page.getByLabel('Title',{exact:true})
      await expect(start).toHaveValue(date+(spring?'T02:30':'T01:30'))
      await title.fill('Transition')
      await title.press('Enter')
      await expect(page.locator('dialog [role=alert]')).toContainText(spring?'does not exist':'offset')
      const {startMs,endMs} = dayRange(date,zone)
      const events = () => page.evaluate(async ({startMs,endMs}) => {
        const result = await window.dayflow['events:list'](startMs,endMs)
        if (!result.ok) throw Error()
        return result.data
      },{startMs,endMs})
      expect(await events()).toHaveLength(0)
      if (spring) {
        await start.fill(date+'T01:30')
        await end.fill(date+'T03:30')
      } else {
        await page.getByLabel('Start offset').selectOption({label:'UTC-08:00'})
        await end.fill(date+'T02:30')
      }
      await expect(page.locator("dialog [role=alert]")).toHaveCount(0)
      await page.screenshot({path:info.outputPath(spring?'spring.png':'fall.png')})
      await title.press('Enter')
      await expect(page.locator('dialog')).toHaveCount(0)
      const [saved] = await events()
      expect(saved.startAtMs).toBe(Date.parse(date+'T09:30Z'))
      expect(saved.endAtMs-saved.startAtMs).toBe(3600000)
      await page.locator('.agenda [data-id]').dblclick()
      await title.fill('Updated')
      await title.press('Enter')
      await expect(page.locator('.agenda [data-id]')).toContainText('Updated')
      expect((await events())[0].startAtMs).toBe(saved.startAtMs)
    } finally {await app.close()}
  })
}

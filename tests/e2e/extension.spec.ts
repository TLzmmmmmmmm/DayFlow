import {test, expect} from '@playwright/test'
import {launchSample} from './fixtures'
import {drag} from './drag'
import {observe,record,capture} from './resize-log'
test.use({trace:'retain-on-failure'})
for (const [edge,delta,time] of [
  ['start',-.5,'08:30 – 11:00'],
  ['end',.5,'09:00 – 11:30']
] as const) test('exact extension '+time,async({},info)=>{
 const app=await launchSample(info.outputPath('profile'))
 const page=await app.firstWindow()
 try {
  await observe(app,page)
  const block=page.locator('.event[data-id^="a000"]')
  const row=page.locator('.agenda [data-id^="a000"]')
  const other=page.locator('.agenda [data-id]:not([data-id^="a000"]) time')
  const before=await other.allTextContents()
  expect(before.length).toBe(5)
  await expect(block.locator('time')).toHaveText('09:00 – 11:00')
  await block.click()
  await drag(page,page.locator('.chosen .fc-event-resizer-'+edge),delta)
  await expect(block.locator('time')).toHaveText(time)
  await expect(row.locator('time')).toHaveText(time)
  expect(await other.allTextContents()).toEqual(before)
  await record(app,page,info)
  expect(await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resizeCalls').filter((v:{channel:string})=>v.channel==='events:update').length)).toBe(1)
  await page.keyboard.press('Control+z')
  await expect(row.locator('time')).toHaveText('09:00 – 11:00')
  await expect(block.locator('time')).toHaveText('09:00 – 11:00')
  expect(await other.allTextContents()).toEqual(before)
 } catch(error) {
  await capture(app,page,info,'extension-failure').catch(reason=>console.error('Capture failed',reason))
  throw error
 } finally {await app.close()}
})

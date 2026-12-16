import {test,expect,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {drag} from './drag'

test.use({trace:'retain-on-failure'})
const date = '2026-11-01'
async function openDay(page:Page) {
  await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
  expect(await page.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe('America/Los_Angeles')
  await page.addInitScript(day => {Date.now=()=>Date.parse(day+'T17:00Z')},date)
  await page.reload()
  await expect(page.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date',date)
  await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
  await page.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el=>el.scrollTop=0)
}
async function list(page:Page) {
  return page.evaluate(async()=>{
    const r=await window.dayflow['events:list'](Date.parse('2026-11-01T07:00Z'),Date.parse('2026-11-02T08:00Z'))
    if (!r.ok) throw Error()
    return r.data
  })
}
test('M4-R03 backward wall interval stays selectable with exact offsets across restart and undo',async ({},info)=>{
  const profile=info.outputPath('fold')
  let app=await launchDayFlow(profile)
  try {
    const page=await app.firstWindow()
    page.on('pageerror',e=>console.log('renderer error',e.message))
    await openDay(page)
    await page.getByRole('button',{name:'New event'}).click()
    const title=page.getByLabel('Title',{exact:true})
    await title.fill('Over the fold')
    await page.getByLabel('Start',{exact:true}).fill(date+'T01:45')
    await page.getByLabel('End',{exact:true}).fill(date+'T01:15')
    await page.getByLabel('Start offset').selectOption({label:'UTC-07:00'})
    await page.getByLabel('End offset').selectOption({label:'UTC-08:00'})
    await title.press('Enter')
    await expect(page.locator('dialog')).toHaveCount(0)
    console.log('After save',await list(page))
    await page.screenshot({path:info.outputPath('at-save.png')})
    const row=page.locator('.agenda [data-id]')
    await expect(row).toContainText('01:45 UTC-07:00')
    await expect(row).toContainText('01:15 UTC-08:00')
    const id=await row.getAttribute('data-id')
    const range={id,startAtMs:Date.parse(date+'T08:45Z'),endAtMs:Date.parse(date+'T09:15Z')}
    expect(await list(page)).toMatchObject([range])
    console.log(range,range.endAtMs-range.startAtMs)
    const block=page.locator('.calendar .event')
    await page.screenshot({path:info.outputPath('fold.png')})
    await expect(block).toBeVisible()
    await expect(block).toContainText('01:45 UTC-07:00')
    await expect(block).toContainText('01:15 UTC-08:00')
    await page.locator('.toolbar h2').first().click()
    await expect(row).toHaveAttribute('aria-pressed','false')
    await block.click()
    await expect(row).toHaveAttribute('aria-pressed','true')
    await block.dblclick()
    await title.fill('Retitled')
    await title.press('Enter')
    await expect(row).toContainText('Retitled')
    const saved={...range,title:'Retitled'}
    expect(await list(page)).toMatchObject([saved])
    await app.close()
    app=await launchDayFlow(profile)
    const next=await app.firstWindow()
    await openDay(next)
    const event=next.locator('.calendar .event')
    await event.click()
    expect(await list(next)).toMatchObject([saved])
    await next.keyboard.press('Delete')
    await expect(event).toHaveCount(0)
    expect(await list(next)).toEqual([])
    await next.getByLabel('Undo').click()
    await expect(event).toBeVisible()
    expect(await list(next)).toMatchObject([saved])
  } finally {await app.close()}
})

test('M4-R03 resize into ambiguous hour requires editor, no write',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('resize'))
  try {
    const page=await app.firstWindow()
    page.on('pageerror',e=>console.log('renderer error',e.message))
    await openDay(page)
    await page.getByRole('button',{name:'New event'}).click()
    const title=page.getByLabel('Title',{exact:true})
    await title.fill('Late')
    await page.getByLabel('Start',{exact:true}).fill(date+'T02:30')
    await page.getByLabel('End',{exact:true}).fill(date+'T04:00')
    await title.press('Enter')
    await expect(page.locator('.agenda [data-id]')).toContainText('02:30 – 04:00')
    const before=await list(page)
    await page.locator('.calendar .event').click()
    await drag(page,page.locator('.chosen .fc-event-resizer-start'),-1)
    console.log({before,after:await list(page)})
    expect(await list(page)).toEqual(before)
    await expect(page.getByRole('alert')).toContainText('offset')
    await expect(page.locator('.calendar .event time')).toHaveText('02:30 – 04:00')
  } finally {await app.close()}
})

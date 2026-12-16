import {expect,test,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {drag} from './drag'

test.use({trace:'retain-on-failure'})
const title = (page:Page) => page.getByRole('dialog').getByLabel('Title')
const row = '.agenda [data-id]'
const block = '.calendar .event'
const newEvent = (page:Page) => page.getByRole('button',{name:'New event',exact:true}).click()
const day = (page:Page) => page.locator('.month [aria-pressed=true]').getAttribute('data-date')
async function times(page:Page,start:string,end:string) {
  const fields = page.locator('dialog input[type=datetime-local]')
  await fields.first().fill(start)
  await fields.last().fill(end)
}

test('M4 timeline click, drag selection, edit from both views, restore same ID',async ({},info) => {
  const profile = info.outputPath('profile')
  const app = await launchDayFlow(profile)
  let id:string
  try {
    const page = await app.firstWindow()
    const date = await day(page)
    const slots = page.locator('.fc-timegrid-slot-lane')
    await slots.nth(36).click()
    await expect(title(page)).toBeFocused()
    const fields = page.locator('dialog input[type=datetime-local]')
    await expect(fields.first()).toHaveValue(date+'T09:00')
    await expect(fields.last()).toHaveValue(date+'T09:30')
    await title(page).press('Enter')
    await expect(page.getByRole('alert')).toContainText('title')
    await title(page).press('Escape')
    await expect(page.locator(row)).toHaveCount(0)
    const a = (await slots.nth(36).boundingBox())!
    const b = (await slots.nth(43).boundingBox())!
    await page.mouse.move(a.x+45,a.y+5)
    await page.mouse.down()
    await page.mouse.move(b.x+45,b.y+5,{steps:14})
    await page.mouse.up()
    await expect(fields.first()).toHaveValue(date+'T09:00')
    await expect(fields.last()).toHaveValue(date+'T11:00')
    await title(page).fill('新事件')
    await title(page).press('Enter')
    const event = page.locator(block)
    const agenda = page.locator(row)
    await expect(agenda).toContainText('新事件')
    id = (await agenda.getAttribute('data-id'))!
    await expect(event).toHaveAttribute('data-id',id)
    await event.dblclick()
    await expect(title(page)).toHaveValue('新事件')
    await title(page).fill('深度学习')
    await page.getByRole('button',{name:'Study',exact:true}).click()
    await page.getByLabel('Notes').fill('笔记：chapter 1')
    await times(page,date+'T09:17',date+'T09:17')
    await page.getByRole('button',{name:'Save',exact:true}).click()
    await expect(page.getByRole('alert')).toContainText('later')
    await fields.last().fill(date+'T10:42')
    await title(page).press('Enter')
    await expect(agenda).toContainText('09:17 – 10:42')
    await expect(agenda).toHaveClass(/study/)
    await expect(event).toContainText('深度学习')
    await agenda.dblclick()
    await expect(page.getByLabel('Notes')).toHaveValue('笔记：chapter 1')
    await page.getByRole('button',{name:'Delete event'}).click()
    await expect(agenda).toHaveCount(0)
    await expect(event).toHaveCount(0)
    await page.getByLabel('Undo').click()
    await expect(agenda).toHaveAttribute('data-id',id)
    await expect(event).toHaveAttribute('data-id',id)
  } finally { await app.close() }
  const again = await launchDayFlow(profile)
  try {
    const page = await again.firstWindow()
    await expect(page.locator(row)).toHaveAttribute('data-id',id)
    await page.locator(row).dblclick()
    await expect(title(page)).toHaveValue('深度学习')
    await expect(page.getByLabel('Notes')).toHaveValue('笔记：chapter 1')
    await expect(page.getByRole('button',{name:'Study',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(page.locator(row)).toContainText('09:17 – 10:42')
  } finally { await again.close() }
})

test('M4 T15 schedule create, move, undo twice, task independent',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    const input = page.getByPlaceholder('Add a task…')
    await input.fill('Lunch')
    await input.press('Enter')
    await expect(page.getByLabel('Task name')).toHaveValue('Lunch')
    const d = await day(page)
    await newEvent(page)
    await title(page).fill('Lunch')
    await times(page,d+'T13:00',d+'T13:45')
    await title(page).press('Enter')
    const event = page.locator(block)
    const agenda = page.locator(row)
    await expect(event.locator('time')).toHaveText('13:00 – 13:45')
    await drag(page,event,2)
    await expect(agenda).toContainText('15:00 – 15:45')
    await page.getByLabel('Undo').click()
    await expect(agenda).toContainText('13:00 – 13:45')
    await expect(event.locator('time')).toHaveText('13:00 – 13:45')
    await page.getByLabel('Undo').click()
    await expect(agenda).toHaveCount(0)
    await expect(event).toHaveCount(0)
    await expect(page.getByLabel('Task name')).toHaveValue('Lunch')
  } finally {await app.close()}
})

test('M4 failed write retains draft and focus, cross-midnight then move to next date',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await testSQL(app,"CREATE TRIGGER reject_event BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'reject'); END")
    await newEvent(page)
    const d = (await day(page))!
    const next = new Date(Date.parse(d+'T00:00Z')+86400000).toISOString().slice(0,10)
    await title(page).fill('Night')
    await times(page,d+'T23:10',next+'T01:20')
    await page.getByLabel('Notes').fill('do not lose')
    await title(page).press('Enter')
    await expect(page.locator('dialog [role=alert]')).toBeVisible()
    await expect(title(page)).toBeFocused()
    await expect(title(page)).toHaveValue('Night')
    await expect(page.getByLabel('Notes')).toHaveValue('do not lose')
    await expect(page.locator(row)).toHaveCount(0)
    await testSQL(app,'DROP TRIGGER reject_event')
    await title(page).press('Enter')
    const agenda = page.locator(row)
    await expect(agenda).toHaveCount(1)
    const key = (await agenda.getAttribute('data-id'))!
    await page.getByLabel('Next day').click()
    await expect(agenda).toHaveAttribute('data-id',key)
    await agenda.dblclick()
    await times(page,next+'T08:00',next+'T08:50')
    await title(page).press('Enter')
    await expect(agenda).toContainText('08:00 – 08:50')
    await page.getByLabel('Previous day').click()
    await expect(agenda).toHaveCount(0)
    await page.getByLabel('Next day').click()
    await expect(agenda).toHaveAttribute('data-id',key)
  } finally {await app.close()}
})

import {test,expect,type ElectronApplication,type Page} from '@playwright/test'
import {launchSample,testSQL} from './fixtures'
import {launchDayFlow} from './window'
import {holdReads,pending,release} from './read-gate'
import {drag} from './drag'

test.use({trace:'retain-on-failure'})
const id = 'a0000000-0000-4000-8000-000000000001'
const row = (page:Page) => page.locator('.agenda [data-id="'+id+'"]')
const block = (page:Page) => page.locator('.event[data-id="'+id+'"]')
const title = (page:Page) => page.getByLabel('Title',{exact:true})
async function stored(page:Page) {
  return page.evaluate(async key => {
    const r = await window.dayflow['events:list'](0,4102444800000)
    if (!r.ok) throw Error()
    const item = r.data.find(e => e.id === key)
    if (!item) throw Error()
    return item
  },id)
}

// Delegate synchronously to the real transaction. Hold only the first reply.
async function delayReply(app:ElectronApplication) {
  await app.evaluate(({ipcMain}) => {
    const handlers = Reflect.get(ipcMain,'_invokeHandlers')
    const original = handlers.get('events:update')
    const patches:unknown[] = []
    Reflect.set(ipcMain,'eventPatches',patches)
    handlers.set('events:update',(sender:unknown,key:string,patch:unknown,...rest:unknown[]) => {
      const result = original(sender,key,patch,...rest)
      patches.push(patch)
      if (patches.length !== 1) return result
      return new Promise(resolve => Reflect.set(ipcMain,'releaseUpdate',() => resolve(result)))
    })
  })
}

for (const field of ['title','notes','category']) {
  test('M4-R01 committed range with delayed confirmation, edit '+field,async ({},info) => {
    const app = await launchSample(info.outputPath('race'))
    try {
      const page = await app.firstWindow()
      await expect(row(page)).toContainText('09:00 – 11:00')
      const old = await stored(page)
      await delayReply(app)
      const resize = field==='notes'
      if (resize) await block(page).click()
      await drag(page,resize?page.locator('.chosen .fc-event-resizer-end'):block(page),resize?-.5:5)
      const latest = await stored(page)
      expect(latest.startAtMs).toBe(old.startAtMs+(resize?0:18000000))
      expect(latest.endAtMs).toBe(old.endAtMs+(resize?-1800000:18000000))
      await row(page).dblclick()
      await expect(page.getByLabel('Start',{exact:true})).toHaveValue(/T09:00$/)
      const value = field==='category'?'work':'New'
      if (field==='category') await page.getByRole('button',{name:'Work',exact:true}).click()
      if (field==='notes') await page.getByLabel('Notes').fill(value)
      await app.evaluate(({ipcMain}) => Reflect.get(ipcMain,'releaseUpdate')())
      await expect(row(page)).toContainText(resize?'09:00 – 10:30':'14:00 – 16:00')
      if (field==='title') await title(page).fill(value)
      await title(page).press('Enter')
      await expect(page.locator('dialog')).toHaveCount(0)
      const actual = await stored(page)
      const patches = await app.evaluate(({ipcMain}) => Reflect.get(ipcMain,'eventPatches'))
      console.log({old,latest,actual,patches})
      expect(actual).toMatchObject({id,startAtMs:latest.startAtMs,endAtMs:latest.endAtMs,[field]:value})
      expect(patches.slice(1)).toEqual([{[field]:value}])
      await page.getByLabel('Undo').click()
      await expect.poll(()=>stored(page)).toMatchObject({[field]:old[field as keyof typeof old],startAtMs:latest.startAtMs,endAtMs:latest.endAtMs})
      await page.getByLabel('Undo').click()
      await expect(row(page)).toContainText('09:00 – 11:00')
      await expect(block(page)).toContainText('09:00 – 11:00')
    } finally {await app.close()}
  })
}

test('M4-R01 undo committed before delayed snapshot, then title edit',async ({},info) => {
  const app = await launchSample(info.outputPath('undo'))
  try {
    const page = await app.firstWindow()
    await expect(row(page)).toContainText('09:00 – 11:00')
    await drag(page,block(page),5)
    await expect(row(page)).toContainText('14:00 – 16:00')
    await holdReads(page)
    await page.getByLabel('Undo').click()
    await pending(page,1)
    const restored = await stored(page)
    await row(page).dblclick()
    await expect(page.getByLabel('Start',{exact:true})).toHaveValue(/T14:00$/)
    await title(page).fill('After undo')
    await release(page)
    await expect(title(page)).toHaveValue('After undo')
    await title(page).press('Enter')
    await pending(page,1)
    await release(page)
    expect(await stored(page)).toMatchObject({title:'After undo',startAtMs:restored.startAtMs,endAtMs:restored.endAtMs})
    await expect(row(page)).toContainText('09:00 – 11:00')
  } finally {await app.close()}
})

test('M4-R01 external time, failed save, retry, rapid edits, restart',async ({},info) => {
  const profile = info.outputPath('external')
  let app = await launchSample(profile)
  try {
    const page = await app.firstWindow()
    await row(page).dblclick()
    const original = await stored(page)
    await testSQL(app,`UPDATE events SET start_at_ms=start_at_ms+18000000,end_at_ms=end_at_ms+18000000 WHERE id='${id}';
      CREATE TRIGGER blocked BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'blocked'); END`)
    const changed = await stored(page)
    expect(changed.startAtMs-original.startAtMs).toBe(18000000)
    await title(page).fill('First')
    await title(page).press('Enter')
    const alert = page.locator('dialog [role=alert]')
    await expect(alert).toBeVisible()
    await expect(title(page)).toBeFocused()
    const message = await alert.innerText()
    await title(page).fill('Retry')
    await expect(alert).toHaveText(message)
    expect(await stored(page)).toEqual(changed)
    await testSQL(app,'DROP TRIGGER blocked')
    await title(page).press('Enter')
    await expect(row(page)).toContainText('Retry')
    await holdReads(page)
    await row(page).dblclick()
    await page.getByLabel('Notes').fill('Persist me')
    await title(page).press('Enter')
    await pending(page,1)
    await row(page).dblclick()
    await page.getByRole('button',{name:'Health',exact:true}).click()
    await title(page).press('Enter')
    await pending(page,2)
    await release(page,1)
    await release(page)
    const expected = {id,title:'Retry',notes:'Persist me',category:'health',startAtMs:changed.startAtMs,endAtMs:changed.endAtMs}
    expect(await stored(page)).toMatchObject(expected)
    await expect(row(page)).toHaveClass(/health/)
    await app.close()
    app = await launchDayFlow(profile)
    const next = await app.firstWindow()
    await expect(row(next)).toContainText('14:00 – 16:00')
    expect(await stored(next)).toMatchObject(expected)
  } finally {await app.close()}
})

test('M4-R01 competing title change rejects stale edit without consuming undo',async ({},info)=>{
  const app=await launchSample(info.outputPath('conflict'))
  try {
    const page=await app.firstWindow()
    await row(page).dblclick()
    await title(page).fill('My draft')
    const result=await page.evaluate(key=>window.dayflow['events:update'](key,{title:'Committed'}),id)
    expect(result.ok).toBe(true)
    await title(page).press('Enter')
    await expect(page.locator('dialog [role=alert]')).toContainText('changed')
    await expect(title(page)).toHaveValue('My draft')
    await expect(title(page)).toBeFocused()
    expect((await stored(page)).title).toBe('Committed')
    await title(page).press('Escape')
    await page.getByLabel('Undo').click()
    await expect.poll(async()=>(await stored(page)).title).toBe('Machine Learning')
  } finally {await app.close()}
})

test('M4-R01 partial time change validates against latest untouched endpoint',async ({},info)=>{
  const app=await launchSample(info.outputPath('time'))
  try {
    const page=await app.firstWindow()
    await row(page).dblclick()
    const start=page.getByLabel('Start',{exact:true})
    const day=(await start.inputValue()).slice(0,10)
    await testSQL(app,`UPDATE events SET end_at_ms=end_at_ms-3600000 WHERE id='${id}'`)
    const before=await stored(page)
    await start.fill(day+'T10:30')
    await title(page).press('Enter')
    await expect(page.locator('dialog [role=alert]')).toBeVisible()
    expect(await stored(page)).toEqual(before)
    await start.fill(day+'T09:15')
    await title(page).press('Enter')
    await expect(row(page)).toContainText('09:15 – 10:00')
    expect(await stored(page)).toMatchObject({endAtMs:before.endAtMs,startAtMs:before.startAtMs+900000})
  } finally {await app.close()}
})

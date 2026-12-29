import {test,expect,type Page,type ElectronApplication,type TestInfo} from '@playwright/test'
import {writeFileSync} from 'node:fs'
import {launchSample,testSQL} from './fixtures'
import {launchDayFlow} from './window'
import {holdReads,pending,release} from './read-gate'
import {drag,expectGridLayout} from './drag'
import {observe} from './resize-log'

test.use({trace:'retain-on-failure'})
const id='a0000000-0000-4000-8000-000000000001'
const row=(page:Page)=>page.locator('.agenda [data-id="'+id+'"]')
const block=(page:Page)=>page.locator('.event[data-id="'+id+'"]')
const handle=(page:Page,edge:string)=>page.locator('.chosen .fc-event-resizer-'+edge)
async function views(page:Page,time:string) {
  await expect(row(page).locator('time')).toHaveText(time)
  await expect(block(page).locator('time')).toHaveText(time)
}
async function stored(page:Page) {
  return page.evaluate(async key=>{
    const result=await window.dayflow['events:list'](0,68374080)
    if (!result.ok) throw Error()
    return result.data.find(item=>item.id===key)!
  },id)
}
async function record(app:ElectronApplication,page:Page,info:TestInfo) {
  const calls=await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resizeCalls')
    .filter((c:{channel:string})=>c.channel==='events:update'))
  const trace=await page.evaluate(()=>Reflect.get(window,'resizeTrace'))
  const actual=await stored(page)
  const timeline=await block(page).locator('time').innerText()
  const agenda=await row(page).locator('time').innerText()
  const status=await page.locator('.save-state').allTextContents()
  const alert=await page.getByRole('alert').allTextContents()
  writeFileSync(info.outputPath('range.json'),JSON.stringify({calls,trace,actual,timeline,agenda,status,alert},null,2)+'\n')
  console.log({calls:JSON.stringify(calls),actual,timeline,agenda})
  return calls
}

for (const kind of ['body','start','end']) {
  test('M4-R05 stale '+kind+' after external move cannot overwrite time',async ({},info)=>{
    const profile=info.outputPath('stale')
    let app=await launchSample(profile)
    try {
      const page=await app.firstWindow()
      await page.setViewportSize({width:1421,height:941})
      await views(page,'09:00 – 11:00')
      const old=await stored(page)
      const prior=await page.evaluate(key=>window.dayflow['events:update'](key,{notes:'marker'},{notes:''}),id)
      expect(prior.ok).toBe(true)
      await expectGridLayout(page)
      await observe(app,page)
      await drag(page,block(page),5)
      writeFileSync(info.outputPath('initial-drag.json'),JSON.stringify(await page.evaluate(()=>({
        planned:Reflect.get(window,'dragPlan'),trace:Reflect.get(window,'resizeTrace'),decisions:Reflect.get(window,'dayflowDragProbe')
      }))))
      const geometry=await page.evaluate(()=>{
        const press=Reflect.get(window,'resizeTrace').find((e:{name:string})=>e.name==='mousedown')
        return {planned:Reflect.get(window,'dragPlan').hour,actual:press.hour,mounted:press.mounted}
      })
      expect(geometry.mounted).toBe(true)
      expect(geometry.actual).toBe(geometry.planned)
      await views(page,'14:00 – 16:00')
      const moved=await stored(page)
      await holdReads(page)
      await testSQL(app,'UPDATE events SET start_min=start_min-300,end_min=end_min-300')
      const input=page.getByPlaceholder('Add a task…')
      await input.fill('Refresh')
      await input.press('Enter')
      await pending(page,1)
      const restored=await stored(page)
      expect(restored).toMatchObject({...old,notes:'marker',updatedAtMs:restored.updatedAtMs})
      await views(page,'14:00 – 16:00')
      await row(page).click()
      // The exact midpoint of this two-hour event straddles a snap boundary
      // after Chromium rounds the pointer. Start inside the slot to reach IPC.
      await drag(page,kind==='body'?block(page):handle(page,kind),.5,undefined,kind==='body'?5:0)
      await record(app,page,info)
      await pending(page,2)
      await page.screenshot({path:info.outputPath('stale.png')})
      const calls=await record(app,page,info)
      expect(await stored(page)).toEqual(restored)
      expect(calls).toHaveLength(2)
      expect(calls[1].args[2]).toEqual({startMin:moved.startMin,endMin:moved.endMin})
      expect(calls[1].ok).toBe(false)
      await expect(page.getByRole('alert')).toContainText('time changed')
      await expect(page.getByRole('alert')).not.toContainText('draft')
      await release(page,1)
      await views(page,'09:00 – 11:00')
      await page.screenshot({path:info.outputPath('conflict.png')})
      expect((await stored(page)).notes).toBe('marker')
      await drag(page,block(page),1)
      await pending(page,2)
      await views(page,'10:00 – 12:00')
      await release(page,1)
      await release(page)
      await views(page,'10:00 – 12:00')
      await expect(page.getByRole('alert')).toHaveCount(0)
      const saved=await stored(page)
      await app.close()
      app=await launchDayFlow(profile)
      const next=await app.firstWindow()
      await views(next,'10:00 – 12:00')
      expect(await stored(next)).toEqual(saved)
    } finally {await app.close()}
  })
}

test('M4-R05 external time change rejects stale move even if one endpoint equals target',async ({},info)=>{
  const profile=info.outputPath('external')
  let app=await launchSample(profile)
  try {
    const page=await app.firstWindow()
    await views(page,'09:00 – 11:00')
    await observe(app,page)
    await testSQL(app,`UPDATE events SET start_min=start_min+60 WHERE id='${id}'`)
    const changed=await stored(page)
    await drag(page,block(page),1)
    await expect(page.locator('footer')).toContainText('Save failed')
    await views(page,'10:00 – 11:00')
    const calls=await record(app,page,info)
    expect(calls).toHaveLength(1)
    expect(calls[0].ok).toBe(false)
    expect(await stored(page)).toEqual(changed)
    await expect(page.getByRole('alert')).toContainText('time changed')
    await app.close()
    app=await launchDayFlow(profile)
    const next=await app.firstWindow()
    await views(next,'10:00 – 11:00')
    expect(await stored(next)).toEqual(changed)
  } finally {await app.close()}
})

test('M4-R05 unrelated external changes survive move and shortcut',async ({},info)=>{
  const app=await launchSample(info.outputPath('metadata'))
  try {
    const page=await app.firstWindow()
    await views(page,'09:00 – 11:00')
    await testSQL(app,`UPDATE events SET title='Changed',notes='kept',completed=1 WHERE id='${id}'`)
    const changed=await stored(page)
    await drag(page,block(page),1)
    await views(page,'10:00 – 12:00')
    expect(await stored(page)).toMatchObject({id,title:'Changed',notes:'kept',completed:true,startMin:changed.startMin+60,endMin:changed.endMin+60})
    await expect(row(page)).toContainText('Changed')
    await expect(block(page)).toContainText('Changed')
    await page.keyboard.press('Control+z')
    await views(page,'10:00 – 12:00')
    expect((await stored(page)).notes).toBe(changed.notes)
  } finally {await app.close()}
})

test('M4-R05 rapid moves and resize while first acknowledgement is held',async ({},info)=>{
  const app=await launchSample(info.outputPath('rapid'))
  try {
    const page=await app.firstWindow()
    await views(page,'09:00 – 11:00')
    await block(page).click()
    await observe(app,page)
    const old=await stored(page)
    await app.evaluate(({ipcMain})=>{
      const handlers=Reflect.get(ipcMain,'_invokeHandlers')
      const original=handlers.get('events:update')
      handlers.set('events:update',(...args:unknown[])=>{
        const result=original(...args)
        handlers.set('events:update',original)
        return new Promise(resolve=>Reflect.set(ipcMain,'releaseRange',()=>resolve(result)))
      })
    })
    await drag(page,block(page),1)
    await expect(block(page).locator('time')).toHaveText('10:00 – 12:00')
    await drag(page,block(page),1)
    await expect(block(page).locator('time')).toHaveText('11:00 – 13:00')
    await drag(page,handle(page,'end'),.5)
    await expect(block(page).locator('time')).toHaveText('11:00 – 13:30')
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'releaseRange')())
    await expect(page.locator('footer')).toContainText('Saved')
    await views(page,'11:00 – 13:30')
    const calls=await record(app,page,info)
    expect(calls).toHaveLength(3)
    for (const [i,call] of calls.entries()) {
      expect(call.ok).toBe(true)
      expect(call.args[2]).toEqual({startMin:old.startMin+i*60,endMin:old.endMin+i*60})
    }
    expect(await stored(page)).toMatchObject({startMin:old.startMin+120,endMin:old.endMin+150})
    await page.keyboard.press('Control+z')
    await views(page,'11:00 – 13:30')
  } finally {await app.close()}
})

test('M4-R05 end-only conflict refreshes both views and a direct retry clears the hint',async ({},info)=>{
  const app=await launchSample(info.outputPath('retry'))
  const page=await app.firstWindow()
  try {
    await observe(app,page)
    await views(page,'09:00 – 11:00')
    await block(page).click()
    await testSQL(app,`UPDATE events SET end_min=end_min+60 WHERE id='${id}'`)
    const changed=await stored(page)
    await drag(page,handle(page,'start'),.5)
    await expect(page.getByRole('alert')).toContainText('time changed')
    await views(page,'09:00 – 12:00')
    expect(await stored(page)).toEqual(changed)
    await drag(page,handle(page,'start'),.5)
    await views(page,'09:30 – 12:00')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.locator('.save-state')).toHaveText('Saved')
    const calls=await record(app,page,info)
    expect(calls.map((call:{ok:boolean})=>call.ok)).toEqual([false,true])
    await page.keyboard.press('Control+z')
    await views(page,'09:30 – 12:00')
  } finally {
    try { if (info.errors.length) await record(app,page,info) }
    finally { await app.close() }
  }
})

test('M5-R02 refresh arriving during retry must not restore the stale grid',async ({},info)=>{
  const app=await launchSample(info.outputPath('refresh'))
  const page=await app.firstWindow()
  try {
    await views(page,'09:00 – 11:00')
    await block(page).click()
    await observe(app,page)
    await testSQL(app,`UPDATE events SET end_min=end_min+60 WHERE id='${id}'`)
    const changed=await stored(page)
    await holdReads(page)
    await drag(page,handle(page,'start'),.5)
    await expect(page.getByRole('alert')).toContainText('time changed')
    await pending(page,1)
    await drag(page,handle(page,'start'),.5,()=>release(page))
    await views(page,'09:00 – 12:00')
    await expect(page.locator('.save-state')).toHaveText('Save failed')
    expect(await stored(page)).toEqual(changed)
    const calls=await record(app,page,info)
    expect(calls.map((call:{ok:boolean})=>call.ok)).toEqual([false])
    await drag(page,handle(page,'start'),.5)
    await views(page,'09:30 – 12:00')
    await expect(page.locator('.save-state')).toHaveText('Saved')
    const saved=await stored(page)
    expect(saved.updatedAtMs).toBeGreaterThan(changed.updatedAtMs)
    expect(saved).toEqual({...changed,startMin:changed.startMin+30,updatedAtMs:saved.updatedAtMs})
  } finally {await app.close()}
})

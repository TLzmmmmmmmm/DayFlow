import {expect,test} from '@playwright/test'
import {launchSample,testSQL} from './fixtures'
import {observe} from './resize-log'
import {drag} from './drag'
import {writeFileSync} from 'node:fs'

test.use({trace:'retain-on-failure'})
const id = 'a0000000-0000-4000-8000-000000000001'
for (const kind of ['outside','wrong slot']) {
  test('M3-R07 '+kind+' final move cannot persist a false resize',async ({},info) => {
    const app = await launchSample(info.outputPath('interference'))
    try {
      const page = await app.firstWindow()
      await page.setViewportSize({width:1421,height:941})
      const block = page.locator('.event[data-id="'+id+'"]')
      const agenda = page.locator('.agenda [data-id="'+id+'"] time')
      await expect(agenda).toHaveText('09:00 – 11:00')
      const start = await page.locator('.agenda [data-id="'+id+'"]').getAttribute('data-start-ms')
      const from = Number(start)+5*3600000
      const to = from+5400000
      await testSQL(app,`UPDATE events SET start_at_ms=${from},end_at_ms=${to} WHERE id='${id}'`)
      await page.reload()
      await expect(agenda).toHaveText('14:00 – 15:30')
      const input = page.getByPlaceholder('Add a task…')
      await input.fill('Earlier success')
      await input.press('Enter')
      await expect(page.locator('.save-state')).toHaveText('Saved')
      await block.click()
      await observe(app,page)
      const top = page.locator('.chosen .fc-event-resizer-start')
      const box = (await top.boundingBox())!
      const hour = (await page.locator('.fc-timegrid-slot-lane').nth(40).boundingBox())!.y -
        (await page.locator('.fc-timegrid-slot-lane').nth(36).boundingBox())!.y
      const point = kind === 'outside' ? {x:60,y:78} :
        {x:Math.floor(box.x+box.width/2),y:Math.floor(box.y+box.height/2-2.75*hour)}
      await drag(page,top,1.5,async () => {
        // A competing move just before mouseup. Playwright still releases at 15:30.
        await app.evaluate(({BrowserWindow},point) => {
          BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({type:'mouseMove',...point})
        },point)
      })
      await page.screenshot({path:info.outputPath('release.png')})
      const main = await app.evaluate(({app,ipcMain},id) => {
        const {createRequire}:typeof import('node:module') = process.mainModule!.require('node:module')
        const SQLite:typeof import('better-sqlite3') = createRequire(app.getAppPath()+'/package.json')('better-sqlite3')
        const db = new SQLite(app.getPath('userData')+'/dayflow.sqlite',{readonly:true})
        try {
          return {calls:Reflect.get(ipcMain,'resizeCalls'),row:db.prepare('SELECT start_at_ms,end_at_ms FROM events WHERE id=?').get(id)}
        } finally {db.close()}
      },id)
      const trace = await page.evaluate(() => Reflect.get(window,'resizeTrace')) as {name:string,start:number,end:number,slot:number,mounted:boolean,scroll:number}[]
      const views = [await block.locator('time').innerText(),await agenda.innerText()]
      writeFileSync(info.outputPath('guard.json'),JSON.stringify({kind,from,to,trace,...main,views})+'\n')
      await expect(page.locator('.save-state')).toHaveText('Local SQLite')
      const down = trace.find(t => t.name === 'mousedown')!
      const up = trace.find(t => t.name === 'mouseup')!
      expect(up.slot-down.slot).toBe(6)
      expect(up.scroll).toBe(down.scroll)
      expect(up.mounted).toBe(true)
      expect(trace.some(t => t.name === 'eventResizeStart')).toBe(true)
      const callbacks = trace.filter(t => t.name === 'eventResize')
      expect(callbacks).toHaveLength(kind === 'outside' ? 0 : 1)
      if (kind === 'wrong slot') expect([callbacks[0].start,callbacks[0].end]).toEqual([from-9900000,to])
      expect(main.calls.filter((c:{channel:string}) => c.channel === 'events:update')).toHaveLength(0)
      expect(main.row).toEqual({start_at_ms:from,end_at_ms:to})
      expect(views).toEqual(['14:00 – 15:30','14:00 – 15:30'])
      await page.reload()
      await expect(agenda).toHaveText('14:00 – 15:30')
      await expect(block.locator('time')).toHaveText('14:00 – 15:30')
    } finally {await app.close()}
  })
}

test('M3-R07 remount during resize cannot write from a detached grid',async ({},info) => {
  const app = await launchSample(info.outputPath('remount'))
  try {
    const page = await app.firstWindow()
    const row = page.locator('.agenda [data-id="'+id+'"]')
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
    await row.click()
    await observe(app,page)
    const grid = await page.locator('.fc-timegrid-slots').elementHandle()
    await drag(page,page.locator('.chosen .fc-event-resizer-start'),.5,async () => {
      await page.setViewportSize({width:1050,height:670})
      await page.waitForFunction(old => !old.isConnected,grid!)
      await expect(page.locator('.fc-timegrid-slots')).toBeVisible()
    })
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
    expect(await app.evaluate(({ipcMain}) => Reflect.get(ipcMain,'resizeCalls')
      .filter((c:{channel:string}) => c.channel === 'events:update'))).toEqual([])
    await page.reload()
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
  } finally { await app.close() }
})

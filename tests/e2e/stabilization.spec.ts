import {test,expect,type ElectronApplication,type Page} from '@playwright/test'
import {launchSample,testSQL} from './fixtures'
import {holdReads,pending,release} from './read-gate'
import {drag} from './drag'
import {observe,capture} from './resize-log'

test.use({trace:'retain-on-failure'})
const id='a0000000-0000-4000-8000-000000000001'
const block=(p:Page)=>p.locator('.event[data-id="'+id+'"]')
const row=(p:Page)=>p.locator('.agenda [data-id="'+id+'"] time')
const status=(p:Page)=>p.locator('.save-state')
const input=(p:Page)=>p.getByPlaceholder('Add a task…')

async function add(p:Page,title:string) {
  await input(p).fill(title)
  await input(p).press('Enter')
}

// The real handler runs immediately, including SQLite and Undo. Only delivery waits.
async function holdTasks(app:ElectronApplication) {
  await app.evaluate(({ipcMain})=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const original=handlers.get('tasks:create')
    const replies:(()=>void)[]=[]
    Reflect.set(ipcMain,'taskReplies',replies)
    handlers.set('tasks:create',(...args:unknown[])=>{
      const result=original(...args)
      return new Promise(resolve=>replies.push(()=>resolve(result)))
    })
  })
}

async function reply(app:ElectronApplication,index=0) {
  await app.evaluate(({ipcMain},i)=>Reflect.get(ipcMain,'taskReplies').splice(i,1)[0](),index)
}

async function rejectGesture(app:ElectronApplication,p:Page,body:boolean) {
  await block(p).click()
  const target=body?block(p):p.locator('.chosen .fc-event-resizer-end')
  const box=(await target.boundingBox())!
  const lanes=p.locator('.fc-timegrid-slot-lane')
  const hour=(await lanes.nth(40).boundingBox())!.y-(await lanes.nth(36).boundingBox())!.y
  await drag(p,target,1,async()=>{
    await app.evaluate(({BrowserWindow},point)=>{
      BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({type:'mouseMove',...point})
    },{x:Math.floor(box.x+box.width/2),y:Math.floor(box.y+box.height/2+3*hour)})
  })
  const callbacks=await p.evaluate(()=>Reflect.get(window,'resizeTrace').map((v:{name:string})=>v.name))
  expect(callbacks).toContain(body?'eventDrop':'eventResize')
  await expect(row(p)).toHaveText('09:00 – 11:00')
  await expect(block(p).locator('time')).toHaveText('09:00 – 11:00')
}

for (const kind of ['resize','body','failure','rapid']) {
  test('M5-R04 delayed task feedback after rejected '+kind,async({},info)=>{
    const app=await launchSample(info.outputPath('profile'))
    const p=await app.firstWindow()
    try {
      await expect(row(p)).toHaveText('09:00 – 11:00')
      await observe(app,p)
      const initial=await capture(app,p,info,'initial')
      await holdTasks(app)
      if(kind==='failure') await testSQL(app,"CREATE TRIGGER blocked BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT,'test'); END")
      await add(p,'First')
      if(kind==='rapid') await add(p,'Second')
      await expect.poll(()=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'taskReplies').length)).toBe(kind==='rapid'?2:1)
      await expect(status(p)).toHaveText('Saving…')
      await rejectGesture(app,p,kind==='body'||kind==='failure')
      await expect(status(p)).toHaveText('Saving…')
      const held=await capture(app,p,info,'held')
      expect(held.rows).toEqual(initial.rows)
      expect(held.calls.filter((c:{channel:string})=>c.channel==='events:update')).toHaveLength(0)
      expect(held.tasks.map(t=>t.title)).toEqual(kind==='failure'?[]:kind==='rapid'?['First','Second']:['First'])
      if(kind==='rapid'){
        await reply(app,1)
        await expect(status(p)).toHaveText('Saving…')
      }
      await reply(app)
      if(kind==='failure'){
        await expect(status(p)).toHaveText('Save failed')
        await expect(input(p)).toHaveValue('First')
        const error=await p.getByRole('alert').textContent()
        expect(error).toContain('Could not access local data')
        expect(error).not.toContain('Drop position')
        await rejectGesture(app,p,true)
        await expect(status(p)).toHaveText('Save failed')
        expect(await p.getByRole('alert').textContent()).toBe(error)
        return
      }
      await expect(p.getByLabel('Task name').first()).toHaveValue('First')
      if(kind==='rapid') await expect(p.getByLabel('Task name').last()).toHaveValue('Second')
      await expect(status(p)).toHaveText('Local SQLite')
      const confirmed=await capture(app,p,info,'confirmed')
      expect(confirmed.rows).toEqual(initial.rows)
      expect(confirmed.tasks).toEqual(held.tasks)
      expect(confirmed.calls.filter((c:{channel:string})=>c.channel==='events:update')).toHaveLength(0)
      await drag(p,block(p),1)
      await expect(row(p)).toHaveText('10:00 – 12:00')
      await expect(status(p)).toHaveText('Saved')
      await expect(block(p).locator('time')).toHaveText('10:00 – 12:00')
      await expect(p.getByRole('alert')).toHaveCount(0)
      const saved=await capture(app,p,info,'retry')
      expect(saved.calls.filter((c:{channel:string})=>c.channel==='events:update')).toHaveLength(1)
      await p.getByLabel('Undo').click()
      await expect(row(p)).toHaveText('09:00 – 11:00')
      for(let remaining=held.tasks.length-1;remaining>=0;remaining--){
        await p.getByLabel('Undo').click()
        await expect(p.locator('.task-list .entry')).toHaveCount(remaining)
      }
      const restored=await capture(app,p,info,'undo')
      expect(restored.rows).toEqual(initial.rows)
      expect(restored.tasks).toEqual([])
    } finally {
      try {await capture(app,p,info,'final')} finally {await app.close()}
    }
  })
}

test('M5-R02 conflict refresh lands during a second body drag',async({},info)=>{
  const app=await launchSample(info.outputPath('body-refresh'))
  const p=await app.firstWindow()
  const errors:string[]=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)})
  try {
    await expect(row(p)).toHaveText('09:00 – 11:00')
    await observe(app,p)
    await testSQL(app,`UPDATE events SET end_at_ms=end_at_ms+3600000 WHERE id='${id}'`)
    const latest=await capture(app,p,info,'external')
    await holdReads(p)
    await drag(p,block(p),1)
    await expect(p.getByRole('alert')).toContainText('time changed')
    await pending(p,1)
    await expect(block(p).locator('time')).toHaveText('09:00 – 11:00')
    await drag(p,block(p),2,()=>release(p))
    expect(errors).toEqual([])
    await expect(row(p)).toHaveText('09:00 – 12:00')
    await expect(block(p).locator('time')).toHaveText('09:00 – 12:00')
    const state=await capture(app,p,info,'conflict')
    expect(state.trace.map((v:{name:string})=>v.name).filter((name:string)=>
      ['eventDragStart','eventDragStop','eventDrop','eventLeave','eventReceive'].includes(name)
    )).toEqual(['eventDragStart','eventDragStop','eventDrop','eventDragStart','eventDragStop','eventLeave','eventReceive'])
    expect(state.calls.filter((c:{channel:string})=>c.channel==='events:update').map((c:{ok:boolean})=>c.ok)).toEqual([false])
    expect(state.rows).toEqual(latest.rows)
    await expect(status(p)).toHaveText('Save failed')
    await drag(p,block(p),1)
    await expect(row(p)).toHaveText('10:00 – 13:00')
    await expect(block(p).locator('time')).toHaveText('10:00 – 13:00')
    await expect(status(p)).toHaveText('Saved')
    await expect(p.getByRole('alert')).toHaveCount(0)
  } finally {
    try {await capture(app,p,info,'final')} finally {await app.close()}
  }
})

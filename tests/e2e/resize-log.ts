import { expect, type ElectronApplication, type Page, type TestInfo } from '@playwright/test'
import { writeFileSync } from 'node:fs'

// Test process only. Observe the real FullCalendar emitter and delegate every IPC
// invocation to Electron's registered handler with its original sender.
export async function observe(app:ElectronApplication,page:Page) {
  await page.locator('.fc .event').first().waitFor()
  await app.evaluate(({ipcMain}) => {
    const handlers = Reflect.get(ipcMain,'_invokeHandlers')
    const calls:unknown[] = []
    Reflect.set(ipcMain,'resizeCalls',calls)
    for (const channel of ['events:update','events:list']) {
      const handler = handlers.get(channel)
      if (!handler) throw Error('Missing '+channel)
      handlers.set(channel,async(sender:unknown,...args:unknown[]) => {
        const time=Date.now()
        const result = await handler(sender,...args)
        calls.push({time,channel,args,ok:result.ok})
        return result
      })
    }
  })
  await page.evaluate(() => {
    const fc = document.querySelector('.fc')!
    const key = Object.keys(fc).find(k => k.startsWith('__reactFiber'))!
    let fiber = Reflect.get(fc,key)
    while (fiber && !fiber.stateNode?.getApi) fiber = fiber.return
    const calendar = fiber.stateNode.getApi()
    const trace:unknown[] = []
    Reflect.set(window,'resizeTrace',trace)
    Reflect.set(window,'dayflowDragProbe',[])
    for (const name of ['eventResizeStart','eventResizeStop','eventResize','eventDragStart','eventDragStop','eventDrop','eventLeave','eventReceive','eventsSet']) {
      calendar.on(name,({event,oldEvent,delta,startDelta,endDelta}:{delta?:unknown,startDelta?:unknown,endDelta?:unknown,event?:{id:string,start:Date,end:Date},oldEvent?:{start:Date,end:Date}}) =>
        trace.push({time:Date.now(),name,delta,startDelta,endDelta,id:event?.id,start:(event?.start.getTime()??0)/60000,end:(event?.end.getTime()??0)/60000,
          from:(oldEvent?.start.getTime()??0)/60000,to:(oldEvent?.end.getTime()??0)/60000}))
    }
    let down = false
    for (const name of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','mousemove','mouseup'] as const) {
      document.addEventListener(name,e => {
        if(name==='pointerdown'||name==='mousedown') down=true
        if(!down)return
        if(name==='mouseup'||name==='pointercancel')down=false
        const el = e.target as HTMLElement
        trace.push({time:Date.now(),stamp:e.timeStamp,name,button:e.button,pointerId:'pointerId' in e?e.pointerId:null,
          preview:document.querySelector('.fc-event-mirror .event time')?.textContent,
          dpr:devicePixelRatio,x:e.clientX,y:e.clientY,buttons:e.buttons,target:el.className,tag:el.tagName,handle:!!el.closest('.fc-event-resizer'),
          hour:(document.querySelector('.fc-timegrid-slots tr')?.getBoundingClientRect().height??0)*4,
          focus:document.hasFocus(),mounted:fc.isConnected,
          scroll:fc.querySelector('.fc-timegrid-slots')?.closest('.fc-scroller')?.scrollTop,
          slot:[...fc.querySelectorAll('.fc-timegrid-slots tr')].findIndex(row => {
            const rect = row.getBoundingClientRect()
            return rect.top <= e.clientY && e.clientY < rect.bottom
          }),
          id:el.closest('.fc-event')?.querySelector('[data-id]')?.getAttribute('data-id'),
          mirror:!!document.querySelector('.fc-event-mirror')})
      },true)
    }
  })
}

export async function capture(app:ElectronApplication,page:Page,info:TestInfo,name:string) {
  const view = await page.evaluate(() => ({
    trace:Reflect.get(window,'resizeTrace'),
    status:document.querySelector('.save-state')?.textContent,
    alert:document.querySelector('[role=alert]')?.textContent,
    times:[...document.querySelectorAll('.event,.agenda [data-id]')].map(el =>
      [el.className,el.getAttribute('data-id'),el.querySelector('time')?.textContent])
  }))
  const main = await app.evaluate(({app,ipcMain}) => {
    const {createRequire}:typeof import('node:module') = process.mainModule!.require('node:module')
    const SQLite:typeof import('better-sqlite3') = createRequire(app.getAppPath()+'/package.json')('better-sqlite3')
    const db = new SQLite(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true})
    try {
      return {calls:Reflect.get(ipcMain,'resizeCalls'),
        tasks:db.prepare('SELECT id,title FROM tasks ORDER BY sort_order').all() as {id:string,title:string}[],
        rows:db.prepare('SELECT id,start_min,end_min FROM events ORDER BY id').all()}
    } finally { db.close() }
  })
  writeFileSync(info.outputPath(name+'.json'),JSON.stringify({...view,...main}))
  return {...view,...main}
}

export async function record(app:ElectronApplication,page:Page,info:TestInfo) {
  const view = await capture(app,page,info,'resize')
  if (info.errors.length || info.attachments.some(a => a.name === 'gesture failure')) return
  expect(view.trace).toBeDefined()
  const changes = view.trace.filter((v:{name:string}) => ['eventDrop','eventResize'].includes(v.name))
  const updates = view.calls.filter((v:{channel:string}) => v.channel === 'events:update')
  expect(view.trace.filter((t:{name:string,buttons:number}) =>
    t.name === 'mousemove' && t.buttons === 0),'unexpected unpressed movement during gesture').toEqual([])
  expect(changes.length).toBeGreaterThan(0)
  expect(updates.every((call:{ok:boolean}) => call.ok)).toBe(true)
  expect(updates.map((v:{args:unknown[]}) => v.args)).toEqual(
    changes.map((v:{id:string,start:number,end:number,from:number,to:number}) =>
      [v.id,{startMin:v.start,endMin:v.end},{startMin:v.from,endMin:v.to}]))
  const rows = view.rows as {id:string,start_min:number,end_min:number}[]
  for (const id of new Set(changes.map((v:{id:string}) => v.id))) {
    const row = rows.find(r => r.id === id)!
    const last = changes.findLast((v:{id:string}) => v.id === id)
    expect([row.start_min,row.end_min]).toEqual([last.start,last.end])
    const labels = view.times.filter(item => item[1] === row.id).map(item => item[2])
    const local = (ms:number) => new Date(ms*60000).toISOString().slice(11,16)
    const expected = local(last.start)+' – '+local(last.end)
    expect(labels).toEqual([expected,expected])
  }
}

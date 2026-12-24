import {test,expect,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {drag} from './drag'
import {observe} from './resize-log'
import {writeFileSync} from 'node:fs'

test.use({trace:'retain-on-failure'})
const durations=[5,10,15,20,30,60]
const notes='第一行\nSecond line <svg onload="bad()">\n'+'长文本'.repeat(150)
const active='.agenda [data-id]'
async function populate(page:Page) {
  await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
  await page.evaluate(async ({durations,notes})=>{
    const date=document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date
    const base=Date.parse(date+'T09:00:00')
    for (const [i,minutes] of durations.entries()) {
      const startAtMs=base+[0,5,15,30,50,65][i]*60000
      const title=i===2?'短会 · Project review '+ '课程笔记'.repeat(20):minutes+' min'
      const result=await window.dayflow['events:create']({title,startAtMs,endAtMs:startAtMs+minutes*60000,
        category:i===2?'study':'work',notes:i===2||!i?notes:''})
      if (!result.ok) throw Error()
    }
  },{durations,notes})
  await page.reload()
  await expect(page.locator(active)).toHaveCount(durations.length)
}
for (const width of [1421,1050]) {
  test('M4-U01 U03 U04 geometry '+width,async ({},info)=>{
    const app=await launchDayFlow(info.outputPath('ui'))
    try {
      const page=await app.firstWindow()
      await page.setViewportSize({width,height:width===1421?941:760})
      await populate(page)
      const rows=page.locator(active)
      const current=rows.nth(2)
      await current.click()
      await page.screenshot({path:info.outputPath('alignment-'+width+'.png')})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      expect((await page.locator('.calendar').boundingBox())!.width).toBeLessThan(width*.65)
      for (const zoom of [0,-3,7]) {
        await page.getByText('Fit day').click()
        for (let n=0;n<Math.abs(zoom);n++) await page.getByLabel(zoom<0?'Zoom out':'Zoom in').click()
        for (const [index,minutes] of durations.entries()) {
          await rows.nth(index).click()
          const selected=page.locator('.fc-event.chosen')
          await selected.evaluate(el=>el.scrollIntoView({block:'center'}))
          const metrics=await selected.evaluate(el=>{
            const rect=el.querySelector('.event')!.getBoundingClientRect()
            const center=rect.left+rect.width/2
            const handles=[...el.querySelectorAll('.fc-event-resizer')].map(handle=>{
              const r=handle.getBoundingClientRect()
              const x=r.left+r.width/2
              return {height:r.height,top:r.top,bottom:r.bottom,dx:x-center,target:document.elementFromPoint(x,r.top+r.height/2)?.className,hit:document.elementFromPoint(x,r.top+r.height/2)===handle}
            })
            return {height:rect.height,handles}
          })
          console.log(JSON.stringify({width,zoom,minutes,...metrics}))
          const visible=metrics.handles.filter(h=>h.height>0)
          if (!visible.length) {
            expect(metrics.height).toBeLessThan(8)
          } else {
            expect(visible).toHaveLength(2)
            expect(Math.abs(visible[0].dx-visible[1].dx)).toBeLessThanOrEqual(1)
            for (const handle of visible) {
              expect(Math.abs(handle.dx)).toBeLessThanOrEqual(1)
              expect(handle.hit).toBe(true)
            }
            visible.sort((a,b)=>a.top-b.top)
            expect(visible[0].bottom).toBeLessThan(visible[1].top)
          }
        }
      }
      await page.getByText('Fit day').click()
      const normal=await current.boundingBox()
      await current.hover()
      expect(await current.boundingBox()).toEqual(normal)
      await current.click()
      expect(await current.boundingBox()).toEqual(normal)
      for (const row of await rows.all()) {
        const m=await row.evaluate(el=>{
          const rect=el.getBoundingClientRect()
          const center=(target:string)=>{
            const r=el.querySelector(target)!.getBoundingClientRect()
            return r.y+r.height/2-rect.y-rect.height/2
          }
          return {bar:center('i'),title:center('span'),time:center('time'),
            right:rect.right-el.querySelector('time')!.getBoundingClientRect().right,overflow:el.scrollWidth-el.clientWidth}
        })
        expect(Math.max(Math.abs(m.bar),Math.abs(m.title),Math.abs(m.time))).toBeLessThanOrEqual(1)
        expect(m.right).toBeCloseTo(12,0)
        expect(m.overflow).toBeLessThanOrEqual(1)
      }
      const cdp=await page.context().newCDPSession(page)
      for (const scale of [1,1.25,1.5,2]) {
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:width===1421?941:760,deviceScaleFactor:scale,mobile:false})
        expect(await page.evaluate(()=>window.devicePixelRatio)).toBe(scale)
        const buttons=page.locator('.panels h3 button')
        await expect(buttons).toHaveCount(2)
        for (const button of await buttons.all()) {
          const circle=(await button.boundingBox())!
          const icon=(await button.locator('svg').boundingBox())!
          expect(circle.width).toEqual(circle.height)
          for (const [pos,size] of [['x','width'],['y','height']] as const)
            expect(Math.abs(circle[pos]+circle[size]/2-icon[pos]-icon[size]/2)).toBeLessThanOrEqual(.5)
        }
      }
    } finally {await app.close()}
  })
}

for (const width of [1421,1050]) test('M4-U01 short to regular and back with both handles '+width,async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('edges'))
  try {
    const page=await app.firstWindow()
    await page.setViewportSize({width,height:width===1421?941:760})
    await populate(page)
    const row=page.locator(active).nth(2)
    const id=await row.getAttribute('data-id')
    const item=page.locator('.agenda [data-id="'+id+'"]')
    await item.click()
    for (const [edge,hours,time] of [['end',.5,'09:15 – 10:00'],['end',-.5,'09:15 – 09:30'],
      ['start',-.5,'08:45 – 09:30'],['start',.5,'09:15 – 09:30']] as const) {
      await drag(page,page.locator('.chosen .fc-event-resizer-'+edge),hours)
      await expect(item.locator('time')).toHaveText(time)
      await expect(page.locator('.chosen .event time')).toHaveText(time)
    }
  } finally {await app.close()}
})

test('M4-R04 extra move cannot commit a different body drop',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('body'))
  try {
    const page=await app.firstWindow()
    await populate(page)
    await observe(app,page)
    const block=page.locator('.event').filter({hasText:'60 min'})
    const row=page.locator(active).filter({hasText:'60 min'})
    const b=(await block.boundingBox())!
    const lanes=page.locator('.fc-timegrid-slot-lane')
    const hour=(await lanes.nth(40).boundingBox())!.y-(await lanes.nth(36).boundingBox())!.y
    await drag(page,block,5,async()=>{
      await app.evaluate(({BrowserWindow},point)=>{
        BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({type:'mouseMove',...point})
      },{x:Math.floor(b.x+b.width/2),y:Math.floor(b.y+b.height/2+3.25*hour)})
    })
    const trace=await page.evaluate(()=>Reflect.get(window,'resizeTrace'))
    const calls=await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resizeCalls'))
    writeFileSync(info.outputPath('guard.json'),JSON.stringify({trace,calls})+'\n')
    const slots=(name:string)=>trace.find((t:{name:string})=>t.name===name).slot
    expect(slots('mouseup')-slots('mousedown')).toBe(20)
    expect(trace.filter((t:{name:string})=>t.name==='eventDrop')).toHaveLength(1)
    expect(trace.find((t:{name:string})=>t.name==='eventDrop').start-
      trace.find((t:{name:string})=>t.name==='eventDragStart').start).toBe(13*900000)
    expect(calls.filter((v:{channel:string})=>v.channel==='events:update')).toHaveLength(0)
    await expect(row.locator('time')).toHaveText('10:05 – 11:05')
    await expect(block.locator('time')).toHaveText('10:05 – 11:05')
    await page.reload()
    await expect(row.locator('time')).toHaveText('10:05 – 11:05')
  } finally {await app.close()}
})

test('M4-U02 note preview, clear, update and reopen',async ({},info)=>{
  const profile=info.outputPath('notes')
  let app=await launchDayFlow(profile)
  try {
    const page=await app.firstWindow()
    await page.setViewportSize({width:1050,height:760})
    await populate(page)
    const block=page.locator('.event').filter({hasText:'短会'})
    const row=page.locator(active).nth(2)
    const tip=page.getByRole('tooltip')
    await expect(page.locator(active).nth(1).locator('.note-icon')).toHaveCount(0)
    for (const target of [block,row]) {
      if (target===block) await expect(target.locator('.note-icon')).toBeHidden()
      else await expect(target.locator('.note-icon')).toBeVisible()
      await target.hover()
      await expect(tip).toBeVisible()
      await expect(tip).toContainText('第一行')
      await expect(tip).toContainText('Second line <svg')
      await expect(tip.locator('svg')).toHaveCount(0)
      await expect(tip).toContainText('Study')
      await expect(tip).toContainText('09:15 – 09:30')
      const rect=(await tip.boundingBox())!
      expect(rect.x).toBeGreaterThanOrEqual(0)
      expect(rect.y).toBeGreaterThanOrEqual(0)
      expect(rect.x+rect.width).toBeLessThanOrEqual(1050)
      expect(rect.y+rect.height).toBeLessThanOrEqual(760)
      await page.screenshot({path:info.outputPath(target===block?'tooltip-event.png':'tooltip-row.png')})
    }
    await row.dblclick()
    await expect(tip).toHaveCount(0)
    const field=page.getByLabel('Notes')
    await expect(field).toHaveValue(notes)
    await field.fill('')
    await field.press('Enter')
    for (const target of [block,row]) await expect(target.locator('.note-icon')).toHaveCount(0)
    await page.keyboard.press('Control+z')
    await block.dblclick()
    await field.fill('updated')
    await field.press('Enter')
    await expect(page.locator('dialog')).toHaveCount(0)
    await block.hover()
    await expect(tip).toContainText('updated')
    await page.mouse.down()
    await expect(tip).toHaveCount(0)
    await page.mouse.up()
    await page.locator('.event').filter({hasText:/^.*5 min09:00/}).hover()
    await expect(tip).toContainText('第一行')
    await page.getByLabel('Next day').click()
    await expect(tip).toHaveCount(0)
    await app.close()
    app=await launchDayFlow(profile)
    const next=await app.firstWindow()
    await next.getByRole('button',{name:'New event'}).click()
    await next.getByLabel('Title',{exact:true}).fill('New note')
    await next.getByLabel('Notes').fill('Newly created')
    await next.getByLabel('Notes').press('Enter')
    for (const selector of [active,'.calendar .event']) {
      await expect(next.locator(selector).filter({hasText:'New note'}).locator('.note-icon')).toHaveCount(1)
    }
    await next.locator(active).filter({hasText:'New note'}).dblclick()
    await next.getByRole('button',{name:'Delete event'}).click()
    await expect(next.locator(active)).toHaveCount(6)
    await next.locator(active).nth(2).hover()
    await expect(next.getByRole('tooltip')).toContainText('updated')
  } finally {await app.close()}
})

test('M4-U05 U06 add field and notes share optical centers',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('icons'))
  try {
    const page=await app.firstWindow()
    const input=page.getByPlaceholder('Add a task…')
    await expect(input).toBeEnabled()
    await page.getByLabel('New event',{exact:true}).click()
    await page.getByLabel('Title',{exact:true}).fill('Review')
    await page.getByLabel('Notes').fill('Local notes')
    const date=await page.locator('.month [aria-pressed=true]').getAttribute('data-date')
    await page.getByLabel('Start',{exact:true}).fill(date+'T11:45')
    await page.getByLabel('End',{exact:true}).fill(date+'T13:30')
    await page.getByLabel('Title',{exact:true}).press('Enter')
    await expect(page.locator('.agenda .note-icon')).toBeVisible()
    for (const width of [1421,1050]) {
      await page.setViewportSize({width,height:width===1421?941:760})
      await page.getByText('Fit day').click()
      await expect(page.locator('.calendar .note-icon')).toBeVisible()
      const offsets=await page.evaluate(()=>{
        const center=(selector:string)=>{
          const rect=document.querySelector(selector)!.getBoundingClientRect()
          return rect.top+rect.height/2
        }
        return [
          center('.todos .add-title button svg')-center('.todos .add-title input'),
          center('.todos kbd svg')-center('.todos .add-title input'),
          center('.calendar .note-icon')-center('.event strong'),
          center('.calendar .note-icon')-center('.event time'),
          center('.agenda .note-icon')-center('.agenda-title span'),
          center('.agenda .note-icon')-center('.agenda time')
        ]
      })
      console.log({width,offsets})
      for (const delta of offsets) expect(Math.abs(delta)).toBeLessThanOrEqual(1)
      await page.screenshot({path:info.outputPath('icons-'+width+'.png')})
    }
    await input.fill('Add by click')
    await page.getByRole('button',{name:'Add a task',exact:true}).click()
    await input.fill('Add by Enter')
    await input.press('Enter')
    await expect(page.locator('.todos .entry')).toHaveCount(2)
  } finally {await app.close()}
})

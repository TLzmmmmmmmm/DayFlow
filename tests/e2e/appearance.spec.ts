import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'

test('12-C D whole 26h event, completion, failure, concurrent edit and original color',async({},info)=>{
  const profile=info.outputPath('data')
  let app=await launchDayFlow(profile)
  try{
    let p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    await expect(p.locator('.scheduled strong')).toHaveText('0h 00m')
    const day=await p.locator('.month [aria-pressed=true]').getAttribute('data-date')
    const start=Date.parse(day+'T09:00Z')/60000
    const item=await p.evaluate(async startMin=>{
      const r=await window.dayflow['events:create']({title:'Long',notes:'Shared',startMin,endMin:startMin+1560})
      if(!r.ok)throw Error()
      return r.data
    },start)
    await p.reload()
    const box=()=>p.getByRole('checkbox',{name:'Complete Long'})
    const block=()=>p.locator('.fc-event:has(.event)')
    const row=()=>p.locator('.agenda-row')
    await expect(row()).toContainText('09:00 – 11:00 +1d')
    await expect(p.locator('.scheduled strong')).toHaveText('15h 00m')
    await expect(block().locator('.fc-event-resizer-end')).toHaveCount(0)
    await expect(row()).toHaveClass('agenda-row tone-'+item.colorKey)
    await box().focus()
    await box().press('Space')
    await expect(row()).toHaveClass(/event-done/)
    await expect(block()).toHaveClass(/event-done/)
    await expect(p.locator('.agenda [data-id]')).toHaveAttribute('aria-pressed','false')
    await box().dblclick()
    await expect(p.locator('dialog')).toHaveCount(0)
    await expect(box()).toBeChecked()
    await p.getByLabel('Next day').click()
    await expect(p.locator('.scheduled strong')).toHaveText('11h 00m')
    await expect(box()).toBeChecked()
    await expect(block().locator('.fc-event-resizer-start')).toHaveCount(0)
    await p.locator('.agenda [data-id]').dblclick()
    await testSQL(app,'UPDATE events SET completed=0')
    await p.getByLabel('Notes').fill('Updated')
    await p.getByRole('button',{name:'Save',exact:true}).click()
    await expect(box()).not.toBeChecked()
    await expect(row()).toHaveClass('agenda-row tone-'+item.colorKey)
    await testSQL(app,"CREATE TRIGGER stop BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'stop'); END")
    await box().click()
    await expect(p.getByRole('alert')).toBeVisible()
    await expect(box()).not.toBeChecked()
    await testSQL(app,'DROP TRIGGER stop')
    await p.getByLabel('Dismiss').click()
    await box().click()
    await expect(row()).toHaveClass(/event-done/)
    await app.close()
    app=await launchDayFlow(profile)
    p=await app.firstWindow()
    await expect(box()).toBeChecked()
    await box().click()
    await expect(block()).toHaveClass(new RegExp('tone-'+item.colorKey+'\\b'))
    const saved=await p.evaluate(([a,b])=>window.dayflow['events:list'](a,b),[start,start+1560])
    expect(saved).toMatchObject({ok:true,data:[{...item,updatedAtMs:expect.any(Number),notes:'Updated'}]})
    await expect(p.locator('.scheduled strong')).toHaveText('15h 00m')
    await p.locator('.agenda [data-id]').dblclick()
    await p.getByRole('button',{name:'Delete event'}).click()
    await expect(p.locator('.scheduled strong')).toHaveText('0h 00m')
    await p.getByLabel('Next day').click()
    await expect(p.locator('.agenda-row')).toHaveCount(0)
  }finally{await app.close()}
})

test('12-B D long middle day has no synthetic handles, adjacent midnight excluded',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('long'))
  try{
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    const day=await p.locator('.month [aria-pressed=true]').getAttribute('data-date')
    const start=Date.parse(day+'T00:00Z')/60000
    await p.evaluate(async d=>{
      const api=window.dayflow
      for(const [startMin,endMin] of [[d-40*1440,d+2880],[d-1440,d]]){
        const r=await api['events:create']({title:'Span',notes:'One ID',startMin,endMin})
        if(!r.ok)throw Error()
      }
    },start)
    await p.reload()
    await expect(p.locator('.scheduled strong')).toHaveText('24h 00m')
    await expect(p.locator('.agenda-row')).toHaveCount(1)
    await p.locator('.agenda [data-id]').click()
    await expect(p.locator('.chosen .fc-event-resizer')).toHaveCount(0)
    await p.getByLabel('Next day').click()
    await expect(p.locator('.scheduled strong')).toHaveText('24h 00m')
    await p.locator('.agenda [data-id]').click()
    await expect(p.locator('.chosen .fc-event-resizer')).toHaveCount(1)
    await expect(p.locator('.chosen .fc-event-resizer-end')).toHaveCount(1)
    await p.getByLabel('Next day').click()
    await expect(p.locator('.scheduled strong')).toHaveText('0h 00m')
    await expect(p.locator('.agenda-row')).toHaveCount(0)
  }finally{await app.close()}
})

test('12-C palette contrast and completion while a write acknowledgement is delayed',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('colors'))
  try{
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    await p.evaluate(async()=>{
      const day=document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date
      for(let i=0;i<12;i++){
        const startMin=Date.parse(day+'T07:00Z')/60000+60*i
        const r=await window.dayflow['events:create']({title:'Slot '+i,startMin,endMin:startMin+60,notes:'Notes'})
        if(!r.ok)throw Error()
      }
    })
    await p.reload()
    const rows=p.locator('.agenda-row')
    await expect(rows).toHaveCount(12)
    const tones=await rows.evaluateAll(items=>items.map(el=>getComputedStyle(el).getPropertyValue('--tone').trim()))
    expect(new Set(tones).size).toBe(12)
    const luminance=(rgb:number[])=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
    for(const tone of tones){
      const rgb=tone.slice(1).match(/../g)!.map(v=>parseInt(v,16))
      expect(rgb[1]).toBeLessThan(Math.max(rgb[0],rgb[2]))
      const fill=rgb.map((n,i)=>n*.24+[16,15,38][i]*.76)
      expect(1.05/(luminance(fill)+.05)).toBeGreaterThan(4.5)
      expect((luminance(rgb)+.05)/(luminance(fill)+.05)).toBeGreaterThan(3)
    }
    await app.evaluate(({ipcMain})=>{
      const map=Reflect.get(ipcMain,'_invokeHandlers')
      const original=map.get('events:update')
      map.set('events:update',(...args:unknown[])=>{
        const result=original(...args)
        map.set('events:update',original)
        return new Promise(resolve=>Reflect.set(ipcMain,'finishCompletion',()=>resolve(result)))
      })
    })
    const box=rows.first().getByRole('checkbox')
    await box.click()
    await box.click()
    await expect(box).not.toBeChecked()
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'finishCompletion')())
    await expect(p.locator('.save-state')).toHaveText('Saved')
    await expect(box).not.toBeChecked()
    await expect(p.locator('.scheduled strong')).toHaveText('12h 00m')
    await p.reload()
    await expect(p.locator('.agenda-row input:checked')).toHaveCount(0)
    await expect(rows).toHaveCount(12)
    await p.screenshot({path:info.outputPath('palette.png')})
  }finally{await app.close()}
})

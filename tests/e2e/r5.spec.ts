import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'

for(const kind of ['events','tasks'] as const)test('R5 scope and protection '+kind,async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
  const p=await app.firstWindow(),task=kind==='tasks'
  const b=(name:string)=>p.getByRole('button',{name,exact:true})
  await p.getByPlaceholder('Add a task…').waitFor()
  await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.addInitScript(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.evaluate(async task=>{
    const api=window.dayflow,date='2027-01-06',D=Date.parse(date)/60000,days=[1,2,3,4,5,6,7]
    const draft=(n:number,title:string)=>({startMin:D+n*1440+540,endMin:D+n*1440+600,title,notes:'Original'})
    if(task)await api['tasks:recurring']({action:'create',title:'Initial',days,date,planDate:date})
    else await api['events:series']({action:'repeat',days,draft:draft(0,'Initial')},date)
    for(const n of [2,5,9]){
      const title='Rule '+n
      if(task){
        const r=await api['tasks:list'](date,'2027-01-20')
        if(!r.ok||!(await api['tasks:recurring']({action:'following',seed:r.data[n],date,days,title})).ok)throw Error()
      }else{
        const r=await api['events:list'](D,D+14400)
        if(!r.ok||!(await api['events:series']({action:'following',seed:r.data[n],date,days,draft:draft(n,title)},date)).ok)throw Error()
      }
    }
  },task)
  await p.reload()
  await p.setViewportSize({width:1050,height:760})
  const row=p.locator(task?'.task-instance':'.agenda-row').first()
  const open=async()=>{if(task)await row.click();else await row.dblclick()}
  const title=p.getByLabel(task?'Task title':'Title',{exact:true})
  const following=b('This and following '+kind)
  const modal=p.locator('dialog.range-choice')
  const action=(name:string)=>modal.getByRole('button',{name,exact:true})
  await expect(row).toContainText('Initial')
  const writes=async()=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'scopeWrites'))
  await app.evaluate(({ipcMain},channel)=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const handler=handlers.get(channel)
    Reflect.set(ipcMain,'scopeWrites',0)
    handlers.set(channel,(...args:unknown[])=>{
      Reflect.set(ipcMain,'scopeWrites',Reflect.get(ipcMain,'scopeWrites')+1)
      return handler(...args)
    })
  },task?'tasks:recurring':'events:series')
  for(const restore of [false,true]){
    await open()
    await following.click()
    if(restore){
      await title.fill('Other')
      await title.fill(' Initial ')
      await b('Mo').click()
      await b('Mo').click()
    }
    await b('Save').click()
    await expect(p.locator('dialog[open]')).toHaveCount(0)
  }
  await open()
  await following.click()
  expect(await writes()).toBe(0)
  await title.fill('Edited')
  for(const d of ['Tu','We','Th','Fr','Sa','Su'])await b(d).click()
  for(const exit of ['Cancel','Escape','Close']){
    await b('Save').click()
    await expect(action('Until next change')).toBeFocused()
    await expect(modal).toContainText('2027-01-08')
    await expect(modal.getByRole('alert')).toContainText('No selected weekday')
    if(exit==='Cancel')await p.screenshot({path:info.outputPath(kind+'-warning.png')})
    if(exit==='Escape')await p.keyboard.press('Escape')
    else await action(exit).click()
    await expect(title).toHaveValue('Edited')
    await expect(b('Save')).toBeFocused()
    await expect(b('We')).toHaveAttribute('aria-pressed','false')
  }
  await b('We').click()
  await b('Save').click()
  await expect(modal.getByRole('alert')).toHaveCount(0)
  const cdp=await p.context().newCDPSession(p)
  for(const width of [480,1050,1421])for(const scale of [1,1.25,1.5]){
    await p.setViewportSize({width,height:760})
    await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:760,deviceScaleFactor:scale,mobile:false})
    expect(await p.evaluate(()=>[innerWidth,devicePixelRatio])).toEqual([width,scale])
    expect(await modal.evaluate(el=>{
      const d=el.getBoundingClientRect(),r=document.createRange()
      r.selectNodeContents(el.querySelector('h2')!)
      const h=r.getBoundingClientRect()
      return Math.abs(h.left+h.right-d.left-d.right)<2&&h.right<el.querySelector('header button')!.getBoundingClientRect().left&&
        d.left>=0&&d.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1
    })).toBe(true)
    if(scale===1&&width!==1421)await p.screenshot({path:info.outputPath(kind+'-'+width+'.png')})
  }
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await p.setViewportSize({width:1050,height:760})
  expect(await writes()).toBe(0)
  // A second SQLite connection can commit while the modal is open.
  await testSQL(app,'UPDATE '+(task?'task_series':'series')+' SET revision=revision+1')
  await action('Until next change').click()
  await expect(p.locator('dialog[open] [role=alert]')).toBeVisible()
  await expect(title).toHaveValue('Edited')
  await b('Cancel').click()
  await expect(row).toContainText('Initial')
  await open()
  await following.click()
  await title.fill('First')
  await b('Save').click()
  await action('Until next change').click()
  await expect(row).toContainText('First')
  const checkbox=p.locator(task?'.task-list .entry input[type=checkbox]':'.agenda input[type=checkbox]').first()
  await checkbox.check()
  await expect(checkbox).toBeChecked()
  await open()
  await following.click()
  await title.fill('After')
  await b('Save').click()
  await action('All following '+kind).click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await expect(row).toContainText('First')
  for(const uncheck of [false,true]){
    if(uncheck)await checkbox.uncheck()
    await open()
    await expect(title).toHaveValue('First')
    await expect(following).toHaveCount(0)
    await expect(b('Stop repeating')).toBeVisible()
    await b('Cancel').click()
  }
  await b('Next day').click()
  await expect(row).toContainText('After')
  await open()
  await following.click()
  await title.fill('Final')
  await b('Save').click()
  await expect(row).toContainText('Final')
 }finally{await app.close()}
})

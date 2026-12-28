import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'

test('Manage Series empty catalogue',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  await p.getByRole('button',{name:'Manage Series'}).click()
  const modal=p.getByRole('dialog',{name:'Manage Series'})
  await expect(modal.getByRole('heading',{name:'Events 0'})).toBeVisible()
  await expect(modal.getByRole('heading',{name:'Tasks 0'})).toBeVisible()
  await expect(modal).toContainText('No repeating series')
 }finally{await app.close()}
})

test('F116 active groups, search, confirm, error handling and restart',async({},info)=>{
 const profile=info.outputPath('manage')
 let app=await launchDayFlow(profile)
 try{
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.addInitScript(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.reload()
  const open=p.getByRole('button',{name:'Manage Series'})
  const modal=p.locator('.series-ends')
  const long='中文学习计划 Reading '+ 'Long title '.repeat(8).trim()
  await p.evaluate(async long=>{
   const api=window.dayflow,date='2027-01-06',days=[1,2,3,4,5,6,7]
   const startMin=Date.parse('2027-01-05T23:00Z')/60000
   for(const [title,endDate] of [['Yesterday','2027-01-05'],['Today',date],['Alpha',null],[long,null]] as const){
    const res=await api['events:series']({action:'repeat',days,endDate,draft:{title,startMin,endMin:startMin+1560,notes:''}},date)
    if(!res.ok)throw Error(res.error.message)
   }
  },long)
  await open.click()
  const group=(name:string)=>modal.getByRole('region',{name:new RegExp(name)})
  await expect(group('Events 3')).toBeVisible()
  await expect(group('Tasks 0')).toBeVisible()
  await expect(modal).not.toContainText('Yesterday')
  await expect(modal).toContainText('2027-01-06')
  await p.keyboard.press('Escape')
  await p.evaluate(async()=>{
   const api=window.dayflow,date='2027-01-06'
   for(const title of ['Zulu','Prepare','Beta']){
    const result=await api['tasks:recurring']({action:'create',date,planDate:'2027-01-20',title,days:[3]})
    if(!result.ok)throw Error(result.error.message)
   }
   const bad=await api['ends:delete']({} as never)
   if(bad.ok||bad.error.code!=='INVALID')throw Error('Malformed payload accepted')
  })
  await open.click()
  await expect(modal.locator('h3')).toHaveText(['Events 3','Tasks 3'])
  await expect(group('Tasks').locator('strong')).toHaveText(['Beta','Prepare','Zulu'])
  const input=modal.getByPlaceholder('Search series...')
  await input.fill('pReP')
  await expect(modal.locator('strong')).toHaveText(['Prepare'])
  await input.dispatchEvent('compositionstart')
  await input.fill('学习')
  await input.dispatchEvent('compositionend')
  await expect(modal.locator('strong')).toHaveText([long])
  await input.fill('absent')
  await expect(modal.getByRole('status')).toContainText('No matching')
  await modal.getByLabel('Clear search').click()
  const cdp=await p.context().newCDPSession(p)
  for(const width of [480,1050,1421]){
   await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:width===480?500:760,deviceScaleFactor:1,mobile:false})
   const item=modal.getByTitle(long)
   await expect(item).toBeVisible()
   expect(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
   expect(await item.locator('strong').evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true)
   await p.screenshot({path:info.outputPath('manage-'+width+'.png')})
  }
  const del=modal.getByRole('button',{name:'Delete series Alpha',exact:true})
  const confirm=p.getByRole('dialog',{name:'Delete series?'})
  for(const cancel of [true,false]){
   await del.click()
   await expect(confirm.getByRole('button',{name:'Cancel'})).toBeFocused()
   await expect(p.getByLabel('Repeat ends')).toHaveCount(0)
   if(cancel)await confirm.getByText('Cancel').click()
   else await p.keyboard.press('Escape')
   await expect(del).toBeVisible()
  }
  await del.click()
  await p.screenshot({path:info.outputPath('confirm.png')})
  await p.evaluate(async()=>{
   const a=window.dayflow,r=await a['ends:list']()
   if(!r.ok)throw Error()
   const {kind,id}=r.data.find(x=>x.title==='Alpha')!
   const old=await a['ends:read']({kind,id})
   if(!old.ok||!(await a['ends:save'](old.data,'2027-01-30')).ok)throw Error()
  })
  await confirm.getByText('Delete',{exact:true}).click()
  await expect(confirm.getByRole('alert')).toContainText('Could not delete')
  await confirm.getByText('Cancel').click()
  for(const title of ['Alpha','Prepare']){
   const trash=modal.getByRole('button',{name:'Delete series '+title,exact:true})
   await trash.click()
   await confirm.getByText('Delete',{exact:true}).evaluate(b=>{if(!(b instanceof HTMLButtonElement))throw Error();b.click();b.click()})
   await expect(trash).toHaveCount(0)
   await expect(modal).toBeVisible()
  }
  await app.close()
  app=await launchDayFlow(profile)
  const page=await app.firstWindow()
  await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await page.getByRole('button',{name:'Manage Series'}).click()
  await expect(page.locator('.series-ends h3')).toHaveText(['Events 2','Tasks 2'])
  await expect(page.locator('.series-ends')).not.toContainText(/Alpha|Prepare/)
 }finally{await app.close()}
})

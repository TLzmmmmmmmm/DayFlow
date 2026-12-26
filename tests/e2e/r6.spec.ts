import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
test('R6 end date management remains accessible without an occurrence',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  const manage=p.getByRole('button',{name:'Series ends'})
  await expect(manage).toBeVisible()
  await manage.click()
  await expect(p.getByRole('dialog')).toContainText('No repeating series')
 }finally{await app.close()}
})

for(const kind of ['event','task'] as const)test('R6 D01 D10 D11 D14 '+kind,async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
  const p=await app.firstWindow()
  const b=(name:string)=>p.getByRole('button',{name,exact:true})
  const date='2027-01-06',later='2027-01-11'
  const event=kind==='event'
  await p.getByPlaceholder('Add a task…').waitFor()
  await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.addInitScript(()=>{Date.now=()=>Date.parse('2027-01-06T12:00')})
  await p.reload()
  const field=p.getByLabel('Repeat ends',{exact:true})
  const input=p.getByPlaceholder('Add a task…')
  if(event){
    await b('New event').click()
    await p.getByLabel('Title',{exact:true}).fill('Yoga')
    await expect(field).toHaveCount(0)
    await p.locator('input[type=datetime-local]').first().fill(date+'T09:00')
    await p.locator('input[type=datetime-local]').last().fill(date+'T10:00')
    for(const key of ['Mo','Tu','We','Th','Fr','Sa','Su'])await b(key).click()
  }else{
    await input.fill('Yoga')
    await b('Repeat new task').click()
    await b('Every day').click()
  }
  for(const bad of ['2027-02-29','2027-01-05']){
    await field.fill(bad)
    await b(event?'Save':'Apply').click()
    await expect(p.locator('dialog [role=alert]')).toBeVisible()
    await expect(field).toHaveValue(bad)
  }
  await field.fill(date)
  await b(event?'Save':'Apply').click()
  if(!event)await input.press('Enter')
  const row=p.locator(event?'.agenda-row':'.task-instance')
  await expect(row).toContainText('Yoga')
  await (event?row:p.locator('.task-repeat[data-active=true]')).hover()
  await expect(p.getByRole('tooltip')).toContainText('Ends '+date)
  await p.mouse.move(3,3)
  await b('Next day').click();await expect(row).toHaveCount(0)
  await b('Previous day').click();await expect(row).toHaveCount(1)
  if(event)await row.dblclick()
  else await row.click()
  const title=p.getByLabel(event?'Title':'Task title',{exact:true})
  await title.fill('Draft')
  await b('End date').click()
  await expect(p.getByRole('alert')).toContainText('Save or discard')
  await expect(title).toHaveValue('Draft')
  await title.fill('Yoga')
  const modal=p.locator('.series-ends')
  const action=(name:string)=>modal.getByRole('button',{name,exact:true})
  for(const exit of ['Cancel','Close','Escape']){
    await b('End date').click()
    await expect(field).toHaveValue(date)
    await field.fill(later)
    if(exit==='Escape')await p.keyboard.press(exit)
    else await action(exit).click()
    await expect(modal).toHaveCount(0)
    await expect(b('End date')).toBeFocused()
  }
  await b('End date').click()
  await field.fill(later)
  await field.fill(date)
  await action('Save').click()
  await expect(p.locator('dialog')).toHaveCount(0)
  await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-10T12:00')})
  await b('Series ends').click();await modal.locator('.series-row').click()
  await action('Clear').click()
  await expect(modal).toContainText('2027-01-07 through 2027-01-09')
  const cdp=await p.context().newCDPSession(p)
  for(const [width,height] of [[480,600],[1050,760],[1421,941]])for(const scale of [1,1.25,1.5]){
    await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
    await expect.poll(()=>p.evaluate(()=>devicePixelRatio)).toBe(scale)
    await expect.poll(()=>modal.evaluate(el=>{
      const a=el.getBoundingClientRect(),h=el.querySelector('h2')!.getBoundingClientRect()
      return el.scrollWidth<=el.clientWidth+1&&Math.abs(h.left+h.width/2-a.left-a.width/2)<1&&
        h.right<=el.querySelector('header button')!.getBoundingClientRect().left
    })).toBe(true)
    if(scale===1)await p.screenshot({path:info.outputPath(kind+'-'+width+'.png')})
  }
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  await action('Save').click()
  await expect(modal).toHaveCount(0)
  await b('Next day').click();await expect(row).toContainText('Yoga')
  await b('Series ends').click();await modal.locator('.series-row').click()
  await field.fill(later)
  await p.evaluate(async()=>{
    const api=window.dayflow,r=await api['ends:list']()
    if(!r.ok)throw Error()
    const {kind,id}=r.data[0],old=await api['ends:read']({kind,id})
    if(!old.ok||!(await api['ends:save'](old.data,'2027-01-12')).ok)throw Error()
  })
  await action('Save').click()
  await expect(modal.getByRole('alert')).toContainText('Could not save')
  await expect(field).toHaveValue(later)
 }finally{await app.close()}
})

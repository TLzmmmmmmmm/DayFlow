import {test,expect} from '../managed'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {drag} from './drag'

test('R01 R02 same name identity, effective segments, future search and midnight',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  const clock=async(date:string)=>{
   await app.evaluate((_,d)=>{Date.now=()=>Date.parse(d+'T12:00')},date)
   await p.evaluate(d=>{Date.now=()=>Date.parse(d+'T12:00')},date)
  }
  await clock('2027-01-06')
  const day=(i:number)=>Date.parse('2027-01-06T00:00Z')/60000+i*1440
  const id=(i:number)=>'50000000-0000-4000-8000-00000000000'+i
  await testSQL(app,`
   INSERT INTO series(id,first,duration,days,title,notes,colorKey,createdAtMs,stop,revision,deleted_on) VALUES
    ('${id(1)}',${day(-2)+540},60,'[1,3,5]','Gym','',0,0,NULL,0,NULL),
    ('${id(2)}',${day(-2)+1080},60,'[1,3,5]','Gym','',0,0,NULL,0,NULL),
    ('${id(3)}',${day(2)+1380},120,'[5]','Night','',0,0,${day(17)},0,NULL);
   INSERT INTO event_rules VALUES
    ('${id(1)}',${day(-1)},${day(-1)+420},30,'[2]','Earlier',''),
    ('${id(1)}',${day(0)},${day(0)+540},60,'[1,3,5]','Gym',''),
    ('${id(1)}',${day(2)},${day(2)+600},90,'[2,4]','Running',''),
    ('${id(1)}',${day(8)},${day(8)+540},3300,'[4]','长途旅行',''),
    ('${id(3)}',${day(9)},${day(9)+600},45,'[5]','Next',''),
    ('${id(3)}',${day(17)},${day(17)+600},45,'[5]','Hidden','');
   INSERT INTO task_series(id,first,original,stop,revision,deleted_on) VALUES
    ('${id(4)}',${day(-2)},'2027-01-04',NULL,0,NULL),
    ('${id(5)}',${day(-2)},'2027-01-04',NULL,0,NULL),
    ('${id(6)}',${day(2)},'2027-01-08',${day(17)},0,NULL);
   INSERT INTO task_rules VALUES
    ('${id(4)}',${day(-2)},'[1,3,5]','Gym'),
    ('${id(5)}',${day(-2)},'[1,3,5]','Gym'),
    ('${id(6)}',${day(2)},'[5]','Read'),
    ('${id(6)}',${day(9)},'[2,4]','学习'),
    ('${id(6)}',${day(17)},'[1]','Hidden');`)
  await p.getByRole('button',{name:'Manage Series'}).click()
  const modal=p.locator('.series-ends'),search=modal.getByPlaceholder('Search series...')
  const items=modal.locator('.series-item')
  const titles=items.locator('strong')
  await expect(items).toHaveCount(6)
  await p.screenshot({path:info.outputPath('catalogue.png')})
  await search.fill('gYm')
  await expect(items).toHaveCount(4)
  await expect(items.nth(0)).toContainText('09:00–10:00 · Mo We Fr · No end')
  await expect(items.nth(1)).toContainText('18:00–19:00')
  await expect(items.nth(0)).toContainText('Changes on 2027-01-08')
  const task=items.nth(3)
  await expect(task).toContainText('2027-01-04')
  await expect(task).not.toContainText(':00')
  const code=await task.locator('.series-code').innerText()
  expect(code).not.toBe(await items.nth(2).locator('.series-code').innerText())
  const confirm=p.getByRole('dialog',{name:'Delete series?'})
  await task.locator('.series-trash').click()
  for(const x of ['Tasks','Gym','Mo We Fr','2027-01-04','No end',code])await expect(confirm).toContainText(x)
  await confirm.getByText('Cancel').click()
  for(const query of ['Earlier','Hidden']){
    await search.fill(query)
    await expect(items).toHaveCount(0)
  }
  await search.fill('学习')
  await expect(titles).toHaveText(['Read'])
  await expect(items).toContainText('学习')
  await search.fill('night')
  await expect(items).toContainText('23:00–01:00 +1d')
  await expect(items).toContainText('2027-01-22')
  await search.fill('长途')
  await expect(titles).toHaveText(['Gym'])
  await expect(items).toContainText('长途旅行')
  await search.fill('RUN')
  await expect(titles).toHaveText(['Gym'])
  await expect(items).toContainText('Running')
  await p.screenshot({path:info.outputPath('search.png')})
  await items.locator('.series-trash').click()
  for(const x of ['Events','Gym','09:00–10:00','Mo We Fr','No end'])await expect(confirm).toContainText(x)
  await p.screenshot({path:info.outputPath('confirm.png')})
  await confirm.getByText('Cancel').click()
  await search.fill('')
  await clock('2027-01-08')
  await expect(items.filter({hasText:'10:00–11:30 · Tu Th'}).locator('strong')).toHaveText('Running')
  await clock('2027-01-15')
  await expect(items.filter({hasText:'09:00–16:00 +2d'}).locator('strong')).toHaveText('长途旅行')
  await expect(items.filter({hasText:'学习'})).toContainText('Tu Th')
  await search.fill('Gym')
  await items.first().locator('.series-trash').click()
  await expect(confirm).toContainText('18:00–19:00')
  await confirm.getByText('Delete',{exact:true}).click()
  await expect(items).toHaveCount(2)
  await expect(items.locator('.series-code')).toHaveCount(2)
 }finally{await app.close()}
})

test('F116-08 timeline click defaults to one civil hour, independent of selection and sidebar',async({},info)=>{
 const profile=info.outputPath('click')
 let app=await launchDayFlow(profile)
 try{
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  const date=(await p.locator('.month [aria-pressed=true]').getAttribute('data-date'))!
  const next=new Date(Date.parse(date+'T00:00Z')+86400000).toISOString().slice(0,10)
  const fields=p.locator('dialog input[type=datetime-local]')
  const slot=(time:string)=>p.locator('.fc-timegrid-slot-lane[data-time="'+time+':00"]')
  const title=p.getByLabel('Title',{exact:true})
  const b=(name:string)=>p.getByRole('button',{name,exact:true})
  await b('New event').click()
  await expect(fields.last()).toHaveValue(date+'T09:30')
  await p.keyboard.press('Escape')
  for(const [start,end,zoom] of [['08:00','09:00','Fit day'],['10:15','11:15','Zoom in'],['14:30','15:30','Zoom out'],['23:30','00:30','Zoom out'],['23:45','00:45','Fit day']]){
    await b(zoom).click()
    await slot(start).click()
    await expect(fields.first()).toHaveValue(date+'T'+start)
    await expect(fields.last()).toHaveValue((end.startsWith('00')?next:date)+'T'+end)
    if(start==='23:45'){
      await title.fill('Late')
      await p.screenshot({path:info.outputPath('midnight.png')})
      await title.press('Enter')
      await expect(p.locator('.agenda-row')).toContainText('23:45 – 00:45 +1d')
    }else await p.keyboard.press('Escape')
  }
  for(const [start,end] of [['10:00','10:30'],['11:00','11:15']]){
   await slot(start).click()
   await fields.last().fill(date+'T'+end)
   await title.fill('Short '+end)
   await title.press('Enter')
   await expect(p.locator('.agenda-row').filter({hasText:'Short '+end})).toContainText(start+' – '+end)
  }
  await slot('13:00').click()
  await title.fill('Move')
  await title.press('Enter')
  const row=p.locator('.agenda-row').filter({hasText:'Move'})
  await expect(row).toContainText('13:00 – 14:00')
  await drag(p,p.locator('.event').filter({hasText:'Move'}),1,undefined,5)
  await expect(row).toContainText('14:00 – 15:00')
  await row.click()
  await drag(p,p.locator('.chosen .fc-event-resizer-end'),.5)
  await expect(row).toContainText('14:00 – 15:30')
  await row.dblclick()
  await title.fill('Moved')
  await title.press('Enter')
  await expect(row).toContainText('Moved')
  await app.close()
  app=await launchDayFlow(profile)
  const page=await app.firstWindow()
  for(const time of ['14:00 – 15:30','23:45 – 00:45 +1d','10:00 – 10:30','11:00 – 11:15'])
    await expect(page.locator('.agenda')).toContainText(time)
 }finally{await app.close()}
})

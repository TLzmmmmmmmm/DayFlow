import {test,expect,type ElectronApplication,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {holdReads,pending,release} from './read-gate'

test.use({trace:'retain-on-failure'})
async function clock(app:ElectronApplication,p:Page,day:string){
  await app.evaluate((_,date)=>{ Date.now=()=>Date.parse(date+'T12:00') },day)
  await p.evaluate(date=>{ Date.now=()=>Date.parse(date+'T12:00') },day)
}
const day='2036-12-21', next='2036-12-22'
async function start(app:ElectronApplication){
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  await clock(app,p,day)
  await p.addInitScript(date=>{Date.now=()=>Date.parse(date+'T12:00')},day)
  await p.reload()
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  return p
}
async function seed(p:Page){
  return p.evaluate(async day=>{
    const api=window.dayflow
    const ids:string[]=[]
    for(const [planDate,title] of [[day,'Same'],['2036-12-16','Same'],['2036-12-20','Yesterday'],['2036-12-16','Done'],['2036-12-26','Future']]){
      const r=await api['tasks:create']({planDate,title})
      if(!r.ok)throw Error()
      ids.push(r.data.id)
    }
    await api['tasks:setCompleted'](ids[3],true,{planDate:'2036-12-16',completed:false})
    const g=await api['goals:create']('Keep')
    if(!g.ok)throw Error()
    await api['goals:addStep'](g.data.id,'First')
    const startMin=Date.parse(day+'T09:00Z')/60000
    await api['events:create']({title:'Keep',startMin,endMin:startMin+30,notes:'Keep'})
    return ids
  },day)
}
const selected='.month [aria-pressed=true]'
const names='.task-list .item-title'
const all=(p:Page)=>p.evaluate(async()=>{
  const r=await window.dayflow['tasks:list']('2036-12-01','2037-01-01')
  if(!r.ok)throw Error()
  return r.data
})
test('12-E01–09 E12 E13 E18–20 startup, duplicates, order, marker and persistence',async({},info)=>{
  const profile=info.outputPath('clock')
  let app=await launchDayFlow(profile)
  try{
    let p=await start(app)
    expect(await all(p)).toEqual([])
    const ids=await seed(p)
    await p.reload()
    await expect(p.locator(names)).toHaveCount(3)
    await expect(p.locator('.task-list .item-title + .carry')).toHaveCount(2)
    const edges=await p.locator('.task-list .task-convert').evaluateAll(
      buttons=>buttons.map(b=>b.getBoundingClientRect().right))
    expect(edges).toHaveLength(3)
    expect(Math.max(...edges)-Math.min(...edges)).toBeLessThan(1)
    const rows=await all(p)
    expect(rows.map(r=>r.id)).toEqual([ids[3],ids[0],ids[1],ids[2],ids[4]])
    expect(rows.map(r=>r.planDate)).toEqual(['2036-12-16',day,day,day,'2036-12-26'])
    expect(rows[2].originalDate).toBe('2036-12-16')
    await expect(p.locator('.agenda [data-id]')).toHaveCount(1)
    await expect(p.locator('.goal-items')).toContainText('Keep')
    const marker=p.locator('.carry').first()
    await marker.hover()
    await expect(marker.getByRole('tooltip')).toContainText('Originally scheduled for Dec 16, 2036')
    await expect(marker.getByRole('tooltip')).toContainText('Carried over 5 days')
    await p.screenshot({path:info.outputPath('carried.png')})
    await p.locator('.task-list input[type=checkbox]').nth(1).check()
    await expect(p.locator('.carry')).toHaveCount(2)
    await p.getByRole('button',{name:'Tasks',exact:true}).click()
    await expect(p.locator('.carry')).toHaveCount(2)
    await p.locator('[data-task-id="'+ids[2]+'"] .carry').focus()
    await expect(p.getByRole('tooltip')).toContainText(/Carried over 1 day$/)
    await app.close()
    app=await launchDayFlow(profile)
    p=await start(app)
    await expect(p.locator('.carry')).toHaveCount(2)
    await expect(p.locator('[data-task-id]').last()).toHaveAttribute('data-task-id',ids[1])
    await expect(p.locator('.task-list input[type=checkbox]').last()).toBeChecked()
    await clock(app,p,next)
    const moved=await p.evaluate(async()=>Promise.all(Array.from({length:8},()=>window.dayflow['tasks:rollover']())))
    expect(moved.every(r=>r.ok)).toBeTruthy()
    expect(moved.reduce((n,r)=>n+(r.ok?r.data.moved:0),0)).toBe(2)
    const after=await all(p)
    expect(after).toHaveLength(5)
    expect(after.find(t=>t.id===ids[2])).toMatchObject({originalDate:'2036-12-20',planDate:next})
    expect(after.find(t=>t.id===ids[1])).toMatchObject({completed:true,planDate:day})
  }finally{await app.close()}
})

test('12-E10 E14 E15 E17 midnight waits for IME, submitted input and rename',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('clock'))
  try{
    const p=await start(app)
    const input=p.getByPlaceholder('Add a task…')
    await input.fill('草稿')
    await input.dispatchEvent('compositionstart')
    await clock(app,p,next)
    await app.evaluate(({powerMonitor})=>{powerMonitor.emit('resume')})
    await p.waitForTimeout(1150)
    await expect(p.locator(selected)).toHaveAttribute('data-date',day)
    await expect(input).toHaveValue('草稿')
    await input.dispatchEvent('compositionend')
    await input.press('Enter')
    await expect(p.locator(selected)).toHaveAttribute('data-date',next)
    await expect(p.locator(names)).toHaveValue('草稿')
    await p.locator(names).fill('Changed')
    await clock(app,p,'2036-12-23')
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await expect(p.locator(names)).toHaveValue('Changed')
    await p.locator(names).press('Enter')
    await expect(p.locator(selected)).toHaveAttribute('data-date','2036-12-23')
    await expect(p.locator(names)).toHaveValue('Changed')
    expect(await all(p)).toMatchObject([{planDate:'2036-12-23',originalDate:day,title:'Changed'}])
  }finally{await app.close()}
})
for(const offset of [-1,1])test('12-E16 keep non-today selection '+offset,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('clock'))
  try{
    const p=await start(app)
    await seed(p)
    const date=offset<0?'2036-12-15':'2036-12-26'
    await p.locator('.month [data-date="'+date+'"]').click()
    expect((await all(p)).some(t=>t.planDate===next)).toBe(false)
    await clock(app,p,next)
    await app.evaluate(({powerMonitor})=>{powerMonitor.emit('resume')})
    await expect.poll(async()=>(await all(p)).filter(t=>t.planDate===next).length).toBe(3)
    await expect(p.locator(selected)).toHaveAttribute('data-date',date)
    expect((await all(p)).at(-1)!.planDate).toBe('2036-12-26')
  }finally{await app.close()}
})
test('12-E11 E14 transactional failure, retry and failed refresh',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('clock'))
  try{
    const p=await start(app)
    await seed(p)
    const before=await all(p)
    await testSQL(app,"CREATE TRIGGER stop BEFORE UPDATE ON tasks WHEN OLD.title='Yesterday' BEGIN SELECT RAISE(ABORT,'stop'); END")
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await expect(p.getByRole('alert')).toContainText('carry over')
    expect(await all(p)).toEqual(before)
    await testSQL(app,'DROP TRIGGER stop')
    await holdReads(p)
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await pending(p,1)
    await release(p,0,true)
    await expect(p.getByRole('alert')).toContainText('refresh')
    expect((await all(p)).filter(t=>t.planDate===day)).toHaveLength(3)
    await p.getByRole('button',{name:'Reload'}).click()
    await pending(p,1)
    await release(p)
    await expect(p.locator(names)).toHaveCount(3)
  }finally{await app.close()}
})

test('12-E03 E04 real cold start catches up once with no test clock',async({},info)=>{
  const profile=info.outputPath('restart')
  let app=await launchDayFlow(profile)
  try{
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    const id=await p.evaluate(async()=>{
      const r=await window.dayflow['tasks:create']({planDate:'2000-01-01',title:'Old'})
      if(!r.ok)throw Error()
      return r.data.id
    })
    for(let i=0;i<2;i++){
      await app.close()
      app=await launchDayFlow(profile)
      const q=await app.firstWindow()
      await expect(q.locator('.carry')).toHaveCount(1)
      const day=await q.locator('.month [aria-pressed=true]').getAttribute('data-date')
      const rows=await q.evaluate(async()=>{
        const r=await window.dayflow['tasks:list']('2000-01-01','2099-01-01')
        if(!r.ok)throw Error()
        return r.data
      })
      expect(rows).toEqual([expect.objectContaining({id,planDate:day,originalDate:'2000-01-01'})])
    }
  }finally{await app.close()}
})

test('12-E14 past create triggers a fresh read and preserves the chosen original day',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('past-add'))
  try{
    const p=await start(app)
    await p.getByLabel('Previous day').click()
    await expect(p.locator(selected)).toHaveAttribute('data-date','2036-12-20')
    const input=p.getByPlaceholder('Add a task…')
    await input.fill('Late')
    await input.press('Enter')
    await expect.poll(()=>all(p)).toEqual([expect.objectContaining({
      planDate:day,originalDate:'2036-12-20',title:'Late',completed:false
    })])
    await expect(p.locator(names)).toHaveCount(0)
    await expect(p.locator(selected)).toHaveAttribute('data-date','2036-12-20')
    await p.getByLabel('Next day').click()
    await expect(p.locator(names)).toHaveValue('Late')
    await expect(p.locator('.carry')).toHaveCount(1)
  }finally{await app.close()}
})

test('12-E14 midnight waits for a drop and for pressed check and delete controls',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('pressed'))
  try{
    const p=await start(app)
    const input=p.getByPlaceholder('Add a task…')
    for(const title of ['A','B','C']){
      await input.fill(title)
      await input.press('Enter')
    }
    await expect(p.locator(names)).toHaveCount(3)
    const grip=p.locator('.task-list .grip').first()
    const dataTransfer=await p.evaluateHandle(()=>new DataTransfer())
    await grip.dispatchEvent('dragstart',{dataTransfer})
    async function wake(date:string){
      await clock(app,p,date)
      await app.evaluate(({powerMonitor})=>{powerMonitor.emit('resume')})
      await p.waitForTimeout(1100)
    }
    await wake(next)
    await expect(p.locator(selected)).toHaveAttribute('data-date',day)
    await p.locator('[data-task-id]').last().dispatchEvent('drop',{dataTransfer})
    await p.locator('.task-list .grip').last().dispatchEvent('dragend',{dataTransfer})
    await expect(p.locator(selected)).toHaveAttribute('data-date',next)
    await expect(p.locator(names).first()).toHaveValue('B')
    expect((await all(p)).map(t=>t.title)).toEqual(['B','C','A'])
    for(const [selector,before,after] of [
      ['input[type=checkbox]',next,'2036-12-23'],['.remove','2036-12-23','2036-12-24']
    ]){
      const control=p.locator('.task-list '+selector).first()
      await control.hover()
      await p.mouse.down()
      await wake(after)
      await expect(p.locator(selected)).toHaveAttribute('data-date',before)
      await p.mouse.up()
      await expect(p.locator(selected)).toHaveAttribute('data-date',after)
    }
    await expect(p.locator(names)).toHaveCount(1)
    expect(await all(p)).toMatchObject([
      {title:'B',completed:true,planDate:next,originalDate:day},
      {title:'A',completed:false,planDate:'2036-12-24',originalDate:day}
    ])
  }finally{await app.close()}
})

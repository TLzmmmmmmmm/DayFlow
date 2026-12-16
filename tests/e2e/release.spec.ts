import { test, expect, type Page } from '@playwright/test'
import { launchDayFlow } from './window'
import { sampleDay } from '../fixtures/day'
import { DateTime } from 'luxon'

test.use({trace:'retain-on-failure'})

async function offline(page:Page) {
  // Only the renderer is offline. Physical disconnection during NSIS setup is a separate check.
  await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
  expect(await page.evaluate(()=>navigator.onLine)).toBe(false)
  expect(page.url()).toMatch(/^file:/)
}

async function add(page:Page,label:string,text:string) {
  const field=page.getByPlaceholder(label+'…')
  await field.fill(text)
  await field.press('Enter')
  if (label==='Add a goal') await expect(page.getByLabel('Goal name')).toHaveValue(text)
  if (label==='Add step') await expect(page.getByLabel('Step name').last()).toHaveValue(text)
  if (label==='Add a task') await expect(page.getByLabel('Task name').last()).toHaveValue(text)
}

test('M5 T01 T10 T20 T23: offline day and goal progress across a process restart',async ({},info)=>{
  const profile=info.outputPath('profile')
  let app=await launchDayFlow(profile)
  try {
    let page=await app.firstWindow()
    await offline(page)
    const date=await page.locator('.month [aria-pressed=true]').getAttribute('data-date')
    const drafts=sampleDay(DateTime.fromISO(date!))
    const names=['整理笔记','买菜','Read','Review','Design','Test','Exercise','Publish']
    for (const name of names) await add(page,'Add a task',name)
    const taskRows='.task-list [data-task-id]'
    await expect(page.locator(taskRows)).toHaveCount(8)
    const ids=await page.locator(taskRows).evaluateAll(rows=>rows.map(r=>r.getAttribute('data-task-id')))
    expect(new Set(ids).size).toBe(8)
    for (const [i,event] of drafts.entries()) {
      await page.getByRole('button',{name:'New event',exact:true}).click()
      const dialog=page.getByRole('dialog')
      await dialog.getByLabel('Title').fill(event.title)
      const times=dialog.locator('input[type=datetime-local]')
      for (const [n,ms] of [event.startAtMs,event.endAtMs].entries())
        await times.nth(n).fill(DateTime.fromMillis(ms).toFormat("yyyy-MM-dd'T'HH:mm"))
      await dialog.getByLabel('Notes').fill('Offline '+i)
      await dialog.getByRole('button',{name:'Save',exact:true}).click()
      await expect(page.locator('.agenda [data-id]')).toHaveCount(i+1)
    }
    const allEvents=()=>page.evaluate(async date=>{
      const r=await window.dayflow['events:list'](Date.parse(date+'T00:00'),Date.parse(date+'T23:59'))
      if (!r.ok) throw Error('read events')
      return r.data
    },date)
    const saved=await allEvents()
    expect(saved.map(({title,startAtMs,endAtMs})=>({title,startAtMs,endAtMs})))
      .toEqual(drafts.map(({title,startAtMs,endAtMs})=>({title,startAtMs,endAtMs})))
    const open=(name:string)=>page.getByRole('button',{name,exact:true}).click()
    await open('Tasks')
    expect(await page.locator(taskRows).evaluateAll(rows=>rows.map(r=>r.getAttribute('data-task-id')))).toEqual(ids)
    await open('Goals')
    await add(page,'Add a goal','发布个人项目')
    for (const step of ['设计','实现','测试','发布']) await add(page,'Add step',step)
    const boxes=page.locator('.goal-detail input[type=checkbox]')
    await expect(boxes).toHaveCount(4)
    for (let i=0;i<3;i++) await boxes.nth(i).check()
    await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','75')
    await open('Schedule')
    await expect(page.locator('.goals progress')).toHaveAttribute('value','75')
    await app.close()
    app=await launchDayFlow(profile)
    page=await app.firstWindow()
    await offline(page)
    await expect(page.locator('.goals progress')).toHaveAttribute('value','75')
    await expect(page.locator(taskRows)).toHaveCount(8)
    expect(await page.locator(taskRows).evaluateAll(rows=>rows.map(r=>r.getAttribute('data-task-id')))).toEqual(ids)
    expect(await page.locator('.task-list .item-title').evaluateAll(inputs=>inputs.map(el=>(el as HTMLInputElement).value))).toEqual(names)
    expect(await allEvents()).toEqual(saved)
    for (const selector of ['.agenda [data-id]','.calendar .event']) {
      await expect(page.locator(selector)).toHaveCount(6)
      for (const e of saved) await expect(page.locator(selector+'[data-id="'+e.id+'"]')).toContainText(e.title)
    }
    await page.screenshot({path:info.outputPath('offline-day.png')})
    await page.getByText('发布个人项目',{exact:true}).click()
    await expect(page.locator('.goal-detail input:checked')).toHaveCount(3)
    await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','75')
    await page.screenshot({path:info.outputPath('offline-goals.png')})
  } finally {await app.close()}
})

test('M5 T24 T25: undo step removal and idempotent completion',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('profile'))
  try {
    const page=await app.firstWindow()
    await page.getByLabel('New goal').click()
    await add(page,'Add a goal','Other')
    await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','0')
    await add(page,'Add a goal','Project')
    for (const name of ['A','B','C','D']) await add(page,'Add step',name)
    for (const name of ['A','B']) await page.getByRole('checkbox',{name,exact:true}).check()
    async function verify(n:number) {
      await expect(page.locator('.goal-detail progress')).toHaveAttribute('value',String(n))
      await page.getByRole('button',{name:'Schedule',exact:true}).click()
      await expect(page.locator('.goals').getByLabel('Other')).toHaveAttribute('value','0')
      await expect(page.locator('.goals').getByLabel('Project')).toHaveAttribute('value',String(n))
      await page.getByText('Project',{exact:true}).click()
    }
    await verify(50)
    await add(page,'Add step','E')
    await verify(40)
    await page.getByLabel('Delete step').last().click()
    await verify(50)
    await page.getByRole('button',{name:'Undo',exact:true}).click()
    await verify(40)
    await expect(page.getByLabel('Step name').last()).toHaveValue('E')
    for (let i=0;i<2;i++) await page.getByLabel('Delete step').last().click()
    await page.getByRole('checkbox',{name:'C',exact:true}).check()
    await verify(100)
    const repeated=await page.evaluate(async()=>{
      const api=window.dayflow
      const list=await api['goals:list']()
      if (!list.ok) throw Error()
      const goal=list.data.find(g=>g.title==='Project')!
      const again=await api['goals:setStepCompleted'](goal.id,goal.steps[2].id,true)
      if (!again.ok) throw Error()
      return again.data
    })
    expect(repeated.progress).toBe(100)
    expect(repeated.steps.filter(s=>s.completedAtMs!==null)).toHaveLength(3)
  } finally {await app.close()}
})

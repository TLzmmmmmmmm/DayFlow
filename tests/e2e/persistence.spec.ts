import { expect, test } from '@playwright/test'
import { drag } from './drag'
import { testSQL, launchSample } from './fixtures'
import { launchDayFlow } from './window'

test('fresh profile is empty and exposes only validated planning operations', async ({},info) => {
  const app = await launchDayFlow(info.outputPath('empty'))
  try {
    const page = await app.firstWindow()
    await expect(page.getByRole('button',{name:'Undo', exact:true})).toBeVisible()
    await expect(page.locator('.agenda p')).toHaveText('No events')
    const result = await page.evaluate(async () => {
      const api = window.dayflow
      const draft = { title:'Event', startAtMs:1, endAtMs:10, category:'work' as const, notes:'' }
      const invalid = await Promise.all([
        api['tasks:create']({title:' ',planDate:'2026-12-12'}),
        api['tasks:create']({title:'x',planDate:'2026-02-29'}),
        api['events:create']({...draft,endAtMs:Infinity}),
        api['events:create']({...draft,endAtMs:NaN}),
        api['events:create']({...draft,endAtMs:1}),
        api['events:create']({...draft,category:'illegal' as 'work'}),
        api['events:update'](crypto.randomUUID(),{title:'missing'}),
        api['goals:delete']('invalid',[]),
        api['goals:delete'](crypto.randomUUID(),['invalid']),
        api['settings:set']('../file' as 'timeFormat','24h')
      ])
      return { keys:Object.keys(api).sort(), rejected:invalid.every(x => !x.ok),
        events:await api['events:list'](0,100), undo:await api['planning:undo']() }
    })
    expect(result.rejected).toBe(true)
    expect(result.keys).toEqual(['tasks:list','tasks:create','tasks:update','tasks:delete','tasks:setCompleted','tasks:reorder',
      'events:list','events:create','events:update','events:delete','goals:list','goals:create','goals:delete','goals:rename',
      'goals:addStep','goals:renameStep','goals:removeStep','goals:setStepCompleted','settings:get','settings:set','planning:undo'].sort())
    expect(result.events).toEqual({ok:true,data:[]})
    expect(result.undo.ok).toBe(false)
  } finally {await app.close()}
})

test('committed tasks, overnight event, steps and progress survive a full process restart',async ({},info) => {
  const profile = info.outputPath('restart')
  let app = await launchDayFlow(profile)
  try {
    let page = await app.firstWindow()
    const date = await page.locator('.month [aria-pressed=true]').getAttribute('data-date')
    const start = Date.parse(date+'T23:00:00')
    const end = Date.parse(date+'T00:00:00') + 48*3600000
    const tomorrow = new Date(date+'T12:00:00')
    tomorrow.setDate(tomorrow.getDate()+1)
    const next = tomorrow.getFullYear()+'-'+String(tomorrow.getMonth()+1).padStart(2,'0')+'-'+String(tomorrow.getDate()).padStart(2,'0')
    const bounds = {date:date!,next,start,end}
    await page.evaluate(async ({date,start}) => {
      const api = window.dayflow
      const goal = await api['goals:create']('Release')
      if (!goal.ok) throw Error()
      const id = goal.data.id
      const results = await Promise.all([
        api['tasks:create']({title:'Review',planDate:date}),
        api['events:create']({title:'Night',startAtMs:start,endAtMs:start+7200000,notes:'overnight',category:'study'}),
        ...['A','B','C','D'].map(s => api['goals:addStep'](id,s))
      ])
      if (!results.every(r => r.ok)) throw Error()
      const last = await api['goals:list']()
      if (!last.ok) throw Error()
      await Promise.all(last.data[0].steps.slice(0,3).map(s => api['goals:setStepCompleted'](id,s.id,true)))
    },bounds)
    const snapshot = () => page.evaluate(async ({date,next,start,end}) => {
      const api = window.dayflow
      return Promise.all([api['tasks:list'](date,next),api['events:list'](start,end),api['goals:list']()])
    },bounds)
    const before = await snapshot()
    console.log('before process exit',JSON.stringify(before))
    await app.close()
    app = await launchDayFlow(profile)
    page = await app.firstWindow()
    const after = await snapshot()
    console.log('after process restart',JSON.stringify(after))
    expect(after).toEqual(before)
    await expect(page.getByLabel('Task name')).toHaveValue('Review')
    await expect(page.locator('.goals progress')).toHaveAttribute('value','75')
    await expect(page.locator('.event strong')).toHaveText('Night')
    const eventId = await page.locator('.event').getAttribute('data-id')
    await page.screenshot({path:info.outputPath('restored.png')})
    await page.getByLabel('Next day').click()
    await expect(page.locator('.agenda [data-id]')).toHaveAttribute('data-id',eventId!)
    await expect(page.getByLabel('Task name')).toHaveCount(0)
    await expect(page.locator('.event')).toHaveCount(1)
    expect(await page.evaluate(async () => (await window.dayflow['planning:undo']()).ok)).toBe(false)
  } finally {await app.close()}
})

test('UI write failure and failed undo preserve state, retry restores identity across pages',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('failure'))
  try {
    const page = await app.firstWindow()
    const add = page.getByPlaceholder('Add a task…')
    const input = page.getByLabel('Task name')
    const rows = page.locator('[data-task-id]')
    const undo = page.getByRole('button',{name:'Undo',exact:true})
    await add.fill('Original')
    await add.press('Enter')
    await expect(input).toHaveValue('Original')
    const id = await rows.getAttribute('data-task-id')
    await input.fill('Committed')
    await input.press('Enter')
    await expect(input).toHaveValue('Committed')
    await testSQL(app,"CREATE TRIGGER blocked BEFORE UPDATE ON tasks BEGIN SELECT RAISE(ABORT,'test'); END")
    await input.fill('Rejected')
    await input.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(input).toHaveValue('Committed')
    await page.screenshot({path:info.outputPath('rollback.png')})
    await page.getByLabel('Dismiss').click()
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await expect(input).toHaveValue('Committed')
    await undo.click()
    await expect(page.getByRole('alert')).toContainText('Unable to undo')
    await expect(input).toHaveValue('Committed')
    await testSQL(app,'DROP TRIGGER blocked')
    await undo.click()
    await expect(input).toHaveValue('Original')
    await rows.getByRole('checkbox').check()
    await add.fill('Second')
    await add.press('Enter')
    await expect(rows).toHaveCount(2)
    await rows.first().getByLabel('Delete task').click()
    await expect(rows).toHaveCount(1)
    await page.getByText('Open schedule').click()
    await page.keyboard.press('Control+z')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toHaveAttribute('data-task-id',id!)
    await expect(input.first()).toHaveValue('Original')
    await expect(rows.first().getByRole('checkbox')).toBeChecked()
    await expect(input.last()).toHaveValue('Second')
    await page.screenshot({path:info.outputPath('undo.png')})
    console.log('rejected rename rolled back; failed undo retried; original ID, order and completion restored',id)
  } finally {await app.close()}
})

test('rapid edits preserve independent fields and never mix selected dates',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('race'))
  try {
    const page = await app.firstWindow()
    const date = await page.locator('.month [aria-pressed=true]').getAttribute('data-date')
    const results = await page.evaluate(async planDate => {
      const api = window.dayflow
      const task = await api['tasks:create']({planDate,title:'Start'})
      if (!task.ok) throw Error()
      const id = task.data.id
      return Promise.all([
        ...Array.from({length:20},(_,i) => api['tasks:create']({planDate,title:'T'+i})),
        api['tasks:update'](id,{title:'Renamed'}),api['tasks:setCompleted'](id,true),
        api['tasks:reorder'](planDate,[id],[id])
      ])
    },date!)
    expect(results.slice(0,-1).every(r => r.ok)).toBe(true)
    expect(results.at(-1)?.ok).toBe(false)
    await page.getByLabel('Next day').click()
    await page.getByLabel('Previous day').click()
    await expect(page.getByLabel('Task name')).toHaveCount(21)
    await expect(page.getByRole('checkbox',{name:'Renamed'})).toBeChecked()
    await page.getByLabel('Next day').click()
    await expect(page.getByLabel('Task name')).toHaveCount(0)
  } finally {await app.close()}
})

test('failed event drag and step completion roll back both views and do not replace undo',async ({},info) => {
  const app = await launchSample(info.outputPath('rollback'))
  try {
    const page = await app.firstWindow()
    const schedule = page.getByRole('button',{name:'Schedule',exact:true})
    const undo = page.getByRole('button',{name:'Undo',exact:true})
    const alert = page.getByRole('alert')
    const block = page.locator('.event').filter({hasText:'Machine Learning'})
    const row = page.locator('.agenda button').filter({hasText:'Machine Learning'})
    await page.getByLabel('New goal').click()
    await page.getByPlaceholder('Add a goal…').fill('Study')
    await page.getByPlaceholder('Add a goal…').press('Enter')
    await page.getByPlaceholder('Add step…').fill('Step')
    await page.getByPlaceholder('Add step…').press('Enter')
    const step = page.getByRole('checkbox',{name:'Step'})
    await expect(step).toBeVisible()
    await testSQL(app,`CREATE TRIGGER fail_step BEFORE UPDATE ON goal_steps BEGIN SELECT RAISE(ABORT,'step'); END;
      CREATE TRIGGER fail_event BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'move'); END`)
    await step.click()
    await expect(alert).toBeVisible()
    await expect(step).not.toBeChecked()
    await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','0')
    await page.getByLabel('Dismiss').click()
    await schedule.click()
    await expect(page.locator('.goals progress')).toHaveAttribute('value','0')
    await drag(page,block,2)
    await expect(alert).toBeVisible()
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
    await expect(block.locator('time')).toHaveText('09:00 – 11:00')
    await testSQL(app,'DROP TRIGGER fail_step; DROP TRIGGER fail_event')
    await undo.click()
    await page.getByText('Study',{exact:true}).click()
    await expect(page.locator('.progress-summary')).toContainText('0 of 0')
    await schedule.click()
    await drag(page,block,2)
    await expect(row.locator('time')).toHaveText('11:00 – 13:00')
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await undo.click()
    await schedule.click()
    await expect(block.locator('time')).toHaveText('09:00 – 11:00')
    await expect(row.locator('time')).toHaveText('09:00 – 11:00')
    console.log('failed drag and step writes rolled back; one undo per successful drag')
  } finally {await app.close()}
})

test('goal and step titles refresh on undo, failed rename and rapid toggles', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('titles'))
  try {
    const page = await app.firstWindow()
    const undo = page.getByRole('button',{name:'Undo',exact:true})
    await page.getByLabel('New goal').click()
    for (const [field,title] of [['Add a goal…','Plan'],['Add step…','First']]) {
      const input = page.getByPlaceholder(field)
      await input.fill(title)
      await input.press('Enter')
    }
    for (const [label,original] of [['Goal name','Plan'],['Step name','First']]) {
      const input = page.getByLabel(label)
      await input.fill('New')
      await input.press('Enter')
      await expect(input).toHaveValue('New')
      await undo.click()
      await expect(input).toHaveValue(original)
    }
    await testSQL(app,"CREATE TRIGGER blocked BEFORE UPDATE ON goals BEGIN SELECT RAISE(ABORT,'rename'); END")
    await page.getByLabel('Goal name').fill('Failed')
    await page.getByLabel('Goal name').press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByLabel('Goal name')).toHaveValue('Plan')
    await testSQL(app,'DROP TRIGGER blocked')
    await page.getByLabel('Dismiss').click()
    const box = page.getByRole('checkbox',{name:'First'})
    await box.evaluate(el => { for(let i=0;i<9;i++) (el as HTMLInputElement).click() })
    await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','100')
    await expect(box).toBeChecked()
    await page.screenshot({path:info.outputPath('steps.png')})
    await undo.click()
    await expect(box).not.toBeChecked()
  } finally { await app.close() }
})

test('a rapid rename back to the original title survives delayed refresh',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('rename'))
  try {
    const page = await app.firstWindow()
    const add = page.getByPlaceholder('Add a task…')
    await add.fill('Initial')
    await add.press('Enter')
    const title = page.getByLabel('Task name')
    await expect(title).toHaveValue('Initial')
    const result = await title.evaluate(async el => {
      const field = el as HTMLInputElement
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!
      for (const value of ['Intermediate','Initial']) {
        field.focus()
        set.call(field,value)
        field.dispatchEvent(new Event('input',{bubbles:true}))
        field.blur()
      }
      return window.dayflow['tasks:list']('2020-01-01','2099-01-01')
    })
    expect(result.ok && result.data[0].title).toBe('Initial')
    await expect(title).toHaveValue('Initial')
    await page.getByRole('button',{name:'Undo',exact:true}).click()
    await expect(title).toHaveValue('Intermediate')
  } finally {await app.close()}
})

test('event CRUD crosses dates without leaking an old row and undo restores its ID', async ({},info) => {
  const app = await launchDayFlow(info.outputPath('dates'))
  try {
    const page = await app.firstWindow()
    const times = await page.evaluate(async () => {
      const api = window.dayflow
      const start = new Date().setHours(10,0,0,0)
      const moved = new Date(start)
      moved.setDate(moved.getDate()+1)
      const created = await api['events:create']({title:'Day one',category:'project',notes:'Keep',startAtMs:start,endAtMs:start+3600000})
      if (!created.ok) throw Error()
      const id = created.data.id
      const updated = await api['events:update'](id,{title:'Day two',startAtMs:+moved,endAtMs:+moved+3600000})
      if (!updated.ok) throw Error()
      return {id,start,moved:+moved,notes:updated.data.notes}
    })
    expect(times.notes).toBe('Keep')
    const next = page.getByLabel('Next day')
    const block = page.locator('.event')
    const row = page.locator('.agenda [data-id]')
    await next.click()
    await expect(block).toHaveAttribute('data-id',times.id)
    await expect(row).toHaveAttribute('data-start-ms',String(times.moved))
    await expect(row).toContainText('Day two')
    const undo = page.getByRole('button',{name:'Undo',exact:true})
    await undo.click()
    await expect(row).toHaveCount(0)
    await page.getByLabel('Previous day').click()
    await expect(block).toHaveAttribute('data-id',times.id)
    await expect(row).toHaveAttribute('data-start-ms',String(times.start))
    await expect(row).toContainText('Day one')
    expect(await page.evaluate(async id => (await window.dayflow['events:delete'](id)).ok,times.id)).toBe(true)
    await next.click()
    await page.getByLabel('Previous day').click()
    await expect(row).toHaveCount(0)
    await undo.click()
    await expect(row).toHaveAttribute('data-id',times.id)
    await expect(block).toHaveAttribute('data-id',times.id)
  } finally {await app.close()}
})

import {holdReads,pending,release} from './read-gate'
import {expect,test,type Page} from '@playwright/test'
import {launchDayFlow} from './window'

async function add(page:Page,label:string,title:string) {
  const input = page.getByPlaceholder(label+'…')
  await input.fill(title)
  await input.press('Enter')
}

test('M3-R02 rename, completion, unrelated write and delayed superseding reads',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('delays'))
  try {
    const page = await app.firstWindow()
    await add(page,'Add a task','A')
    const rows=page.locator('.task-list .entry')
    await expect(rows).toHaveCount(1)
    const id=await rows.first().getAttribute('data-task-id')
    const original=page.locator('[data-task-id="'+id+'"]')
    const name=original.getByLabel('Task name')
    const box=original.getByRole('checkbox')
    await expect(name).toHaveValue('A')
    await holdReads(page)
    await name.fill('B')
    await name.press('Enter')
    await pending(page,1)
    await box.click()
    await pending(page,2)
    await release(page)
    expect(await name.inputValue()).toBe('B')
    expect(await box.isChecked()).toBe(true)
    await add(page,'Add a task','Other')
    await pending(page,2)
    await release(page)
    expect(await box.isChecked()).toBe(true)
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await expect(name).toHaveValue('B')
    await expect(box).toBeChecked()
    await release(page)
    await expect(page.getByLabel('Task name')).toHaveCount(2)
    await expect(rows.first().getByLabel('Task name')).toHaveValue('Other')
    await expect(rows.last()).toHaveAttribute('data-task-id',id!)
    await expect(box).toBeChecked()
    await name.fill('C')
    await name.press('Enter')
    await pending(page,1)
    await name.fill('B')
    await name.press('Enter')
    await pending(page,2)
    await release(page,1)
    await release(page)
    await expect(name).toHaveValue('B')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.screenshot({path:info.outputPath('confirmed.png')})
  } finally { await app.close() }
})

for (const field of ['task','completion','goal','step','step completion']) {
  test('M3-R02 successful '+field+' write followed by failed read', async ({},info) => {
    const app = await launchDayFlow(info.outputPath('read-failure'))
    try {
      const page = await app.firstWindow()
      const task = field === 'task' || field === 'completion'
      if (task) await add(page,'Add a task','Original')
      else {
        await page.getByLabel('New goal').click()
        await add(page,'Add a goal','Original')
        await add(page,'Add step','Original')
      }
      const name = page.getByLabel(task ? 'Task name' : field === 'goal' ? 'Goal name' : 'Step name')
      const box = page.getByRole('checkbox',{name:'Original'})
      const completing = field.includes('completion')
      await expect(name).toHaveValue('Original')
      await expect(box).toBeVisible()
      await holdReads(page)
      if (completing) await box.click()
      else {
        await name.fill('Confirmed')
        await name.press('Enter')
      }
      await pending(page,1)
      await release(page,0,true)
      await expect(page.getByRole('alert')).toBeVisible()
      if (completing) expect(await box.isChecked()).toBe(true)
      else expect(await name.inputValue()).toBe('Confirmed')
      if (field === 'step completion') await expect(page.locator('.goal-detail progress')).toHaveAttribute('value','100')
      await page.getByRole('button',{name:'Reload'}).click()
      await pending(page,1)
      await release(page)
      if (completing) await expect(box).toBeChecked()
      else await expect(name).toHaveValue('Confirmed')
      await page.getByRole('heading',{name:'DayFlow'}).click()
      await page.keyboard.press('Control+z')
      if (completing) await expect(box).toBeChecked()
      else await expect(name).toHaveValue('Confirmed')
    } finally {await app.close()}
  })
}

test('M3-R01 simultaneous IPC reorders reject an obsolete base, then retry',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('order'))
  try {
    const page = await app.firstWindow()
    await expect(page.locator('.agenda p')).toHaveText('No events')
    const state = await page.evaluate(async () => {
      const api = window.dayflow
      const day = '2026-12-15'
      const list = async () => {
        const result = await api['tasks:list'](day,'2026-12-16')
        if (!result.ok) throw Error('Read failed')
        return result.data.map(item => item.id)
      }
      for (const title of 'ABCD') await api['tasks:create']({title,planDate:day})
      const initial = await list()
      const [a,b,c,d] = initial
      const first = [b,a,c,d]
      const target = [a,b,d,c]
      const [one,two] = await Promise.all([
        api['tasks:reorder'](day,first,initial),api['tasks:reorder'](day,target,initial)
      ])
      const saved = await list()
      const retry = await api['tasks:reorder'](day,target,saved)
      const retried = await list()
      return {initial,first,target,one,two,saved,retry,retried}
    })
    expect(state.one.ok).toBe(true)
    expect(state.two).toMatchObject({ok:false,error:{code:'ORDER_CONFLICT'}})
    expect(state.saved).toEqual(state.first)
    expect(state.retry.ok).toBe(true)
    expect(state.retried).toEqual(state.target)
    console.log('R01 IPC: ABCD -> BACD -> conflict -> ABDC -> BACD -> ABCD')
  } finally {await app.close()}
})

test('M3-R02 goal, step and completion survive superseded reads and a failed final refresh', async ({},info) => {
  const app = await launchDayFlow(info.outputPath('goal-overlap'))
  try {
    const page = await app.firstWindow()
    await page.getByLabel('New goal').click()
    await add(page,'Add a goal','Goal')
    await add(page,'Add step','Step')
    const goal = page.getByLabel('Goal name')
    const step = page.getByLabel('Step name')
    await expect(step).toHaveValue('Step')
    await holdReads(page)
    await goal.fill('Renamed')
    await goal.press('Enter')
    await pending(page,1)
    await step.fill('Updated')
    await step.press('Enter')
    await pending(page,2)
    await page.getByRole('checkbox').click()
    await pending(page,3)
    await release(page,1,true)
    await release(page)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await release(page,0,true)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(goal).toHaveValue('Renamed')
    await expect(step).toHaveValue('Updated')
    await expect(page.getByRole('checkbox')).toBeChecked()
    await page.getByRole('button',{name:'Schedule',exact:true}).click()
    await expect(page.locator('.goals progress')).toHaveAttribute('value','100')
    await page.getByText('Renamed',{exact:true}).click()
    await expect(step).toHaveValue('Updated')
    await page.screenshot({path:info.outputPath('confirmed-goal.png')})
  } finally {await app.close()}
})

test('11-B failed refresh after committed delete retains remaining tasks',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('delete-refresh'))
  try {
    const page = await app.firstWindow()
    await add(page,'Add a task','Keep')
    await add(page,'Add a task','Remove')
    const rows = page.getByLabel('Task name')
    await expect(rows).toHaveCount(2)
    await holdReads(page)
    await page.getByLabel('Delete task').last().click()
    await pending(page,1)
    await release(page,0,true)
    await expect(page.getByRole('alert')).toBeVisible()
    await page.keyboard.press('Control+z')
    await page.getByRole('button',{name:'Reload'}).click()
    await pending(page,1)
    await release(page)
    await expect(rows).toHaveCount(1)
    await expect(rows).toHaveValue('Keep')
  } finally { await app.close() }
})

for (const screen of ['Schedule','Tasks']) {
  test('M3-R06 '+screen+' blocks creates until the selected date has loaded',async ({},info) => {
    const app = await launchDayFlow(info.outputPath('transition'))
    try {
      const page = await app.firstWindow()
      await page.getByRole('button',{name:screen,exact:true}).click()
      // Test the read barrier without triggering a second, legitimate rollover refresh.
      await page.getByRole('button',{name:'Next month'}).click()
      await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
      await add(page,'Add a task','Original')
      const name = page.getByLabel('Task name')
      await expect(name).toHaveValue('Original')
      const dates = page.locator('.month [data-date]')
      const a = await page.locator('.month [aria-pressed=true]').getAttribute('data-date')
      const others = (await dates.evaluateAll(nodes => nodes.map(el => el.getAttribute('data-date')!))).filter(d => d !== a)
      const [b,c] = others
      const select = (day:string) => page.locator('.month [data-date="'+day+'"]').click()
      const input = page.getByPlaceholder('Add a task…')
      const create = page.getByRole('button',{name:'Add a task',exact:true})
      const rows = async () => page.evaluate(async () => {
        const list = await window.dayflow['tasks:list']('2020-01-01','2099-01-01')
        if (!list.ok) throw Error(list.error.message)
        return list.data.map(t => [t.planDate,t.title]).sort()
      })
      async function blocked() {
        // Exercise the old bug if the input is accidentally enabled again.
        if (await input.isEnabled()) await add(page,'Add a task','New')
        await create.evaluate(el => (el as HTMLButtonElement).click())
        expect(await rows()).toEqual([[a,'Original']])
        await expect(input).toBeDisabled()
        await expect(create).toBeDisabled()
        await expect(name).toHaveCount(0)
      }
      await holdReads(page)
      await select(b)
      await pending(page,1)
      await blocked()
      await expect(page.getByRole('status')).toContainText('Loading tasks')
      await release(page,0,true)
      await blocked()
      await expect(page.getByRole('alert')).toContainText('Could not load tasks')
      await page.screenshot({path:info.outputPath(screen+'-failed.png')})
      await page.getByRole('button',{name:'Reload'}).click()
      await pending(page,1)
      await blocked()
      await release(page)
      await expect(input).toBeEnabled()
      await expect(name).toHaveCount(0)
      await add(page,'Add a task','New')
      await pending(page,1)
      await release(page,0,true)
      await expect(name).toHaveValue('New')
      await expect(input).toBeEnabled()
      await page.getByRole('button',{name:'Reload'}).click()
      await pending(page,1)
      await release(page)
      await expect(name).toHaveValue('New')
      await select(c)
      await pending(page,1)
      await select(a!)
      await pending(page,2)
      await release(page,1)
      await expect(name).toHaveValue('Original')
      await release(page)
      await expect(name).toHaveValue('Original')
      await select(b)
      await pending(page,1)
      await release(page)
      await expect(name).toHaveValue('New')
      expect(await rows()).toEqual([[a,'Original'],[b,'New']].sort())
    } finally { await app.close() }
  })
}

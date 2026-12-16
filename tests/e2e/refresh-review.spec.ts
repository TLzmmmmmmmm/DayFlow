import {expect,test,type Page} from '@playwright/test'
import {launchDayFlow} from './window'

// Only in the isolated test page. Hold the three list results after real IPC writes.
// A reload discards the shim. Neither preload nor the production process has a test switch.
type Gate = { waiters: ((fail:boolean) => void)[] }
declare global { interface Window { testReads:Gate } }

async function holdReads(page:Page) {
  await page.evaluate(() => {
    const original = Promise.all.bind(Promise)
    window.testReads = { waiters:[] }
    Promise.all = ((input:unknown[]) => original(input).then(values => {
      if (values.length !== 3 || !values.every(v => v && typeof v === 'object' &&
        'data' in v && Array.isArray(v.data))) return values
      return new Promise<unknown[]>((resolve,reject) => {
        window.testReads.waiters.push(fail => fail ? reject(Error('test read failure')) : resolve(values))
      })
    })) as typeof Promise.all
  })
}

async function pending(page:Page,n:number) {
  await expect.poll(() => page.evaluate(() => window.testReads.waiters.length)).toBe(n)
}
async function release(page:Page,index=0,fail=false) {
  await page.evaluate(async ({index,fail}) => {
    window.testReads.waiters.splice(index,1)[0](fail)
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  },{index,fail})
}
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
    const name = page.getByLabel('Task name').first()
    const box = page.locator('.task-list input[type=checkbox]').first()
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
      await page.getByRole('button',{name:'Undo',exact:true}).click()
      await pending(page,1)
      await release(page)
      await expect(name).toHaveValue('Original')
      await expect(box).not.toBeChecked()
    } finally {await app.close()}
  })
}

test('M3-R01 simultaneous IPC reorders reject an obsolete base, retry and undo one change at a time',async ({},info) => {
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
      await api['planning:undo']()
      const undoOne = await list()
      await api['planning:undo']()
      return {initial,first,target,one,two,saved,retry,retried,undoOne,undoTwo:await list()}
    })
    expect(state.one.ok).toBe(true)
    expect(state.two).toMatchObject({ok:false,error:{code:'ORDER_CONFLICT'}})
    expect(state.saved).toEqual(state.first)
    expect(state.retry.ok).toBe(true)
    expect(state.retried).toEqual(state.target)
    expect(state.undoOne).toEqual(state.first)
    expect(state.undoTwo).toEqual(state.initial)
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

test('M3-R02 failed read after committed undo requires reload, not a second undo',async ({},info) => {
  const app = await launchDayFlow(info.outputPath('undo-refresh'))
  try {
    const page = await app.firstWindow()
    await add(page,'Add a task','Keep')
    await add(page,'Add a task','Remove')
    const rows = page.getByLabel('Task name')
    await expect(rows).toHaveCount(2)
    await holdReads(page)
    await page.getByRole('button',{name:'Undo',exact:true}).click()
    await pending(page,1)
    await release(page,0,true)
    await expect(page.getByRole('alert')).toContainText('Undo saved')
    await page.keyboard.press('Control+z')
    await page.getByRole('button',{name:'Reload'}).click()
    await pending(page,1)
    await release(page)
    await expect(rows).toHaveCount(1)
    await expect(rows).toHaveValue('Keep')
  } finally { await app.close() }
})

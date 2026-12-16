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

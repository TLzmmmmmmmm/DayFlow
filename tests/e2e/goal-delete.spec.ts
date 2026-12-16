import {expect,test,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'

test.use({trace:'retain-on-failure'})

async function goals(page:Page) {
  return page.evaluate(async()=>{
    const result=await window.dayflow['goals:list']()
    if (!result.ok) throw Error()
    return result.data
  })
}

async function add(page:Page,label:string,title:string) {
  const input=page.getByPlaceholder(label+'…')
  await input.fill(title)
  await input.press('Enter')
}

test('M4-U07 goal delete, cancel, atomic failure, one cross-page undo and restart',async ({},info)=>{
  const profile=info.outputPath('goals')
  let app=await launchDayFlow(profile)
  try {
    const page=await app.firstWindow()
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await expect(page.locator('.task-list kbd svg')).toBeVisible()
    await add(page,'Add a task','Launch')
    await expect(page.locator('.task-list .entry')).toHaveCount(1)
    await page.screenshot({path:info.outputPath('week-input.png')})
    await page.getByRole('button',{name:'Goals',exact:true}).click()
    await add(page,'Add a goal','Launch')
    await add(page,'Add step','Design')
    await add(page,'Add step','Publish')
    await page.getByRole('checkbox',{name:'Design'}).check()
    await expect(page.getByLabel('Goal progress')).toHaveAttribute('value','50')
    await add(page,'Add a goal','Other')
    await expect(page.getByLabel('Goal name')).toHaveValue('Other')
    await page.getByText('Launch',{exact:true}).click()
    const original=await goals(page)
    expect(original.map(g=>g.title)).toEqual(['Launch','Other'])
    await expect(page.locator('.goal-editor kbd svg')).toHaveCount(2)
    const remove=page.getByRole('button',{name:'Delete goal',exact:true})
    await expect(remove).toBeVisible()
    await page.screenshot({path:info.outputPath('goal-actions.png')})
    await remove.click()
    const dialog=page.getByRole('dialog')
    await expect(dialog).toContainText('Launch')
    await expect(dialog).toContainText('2 steps')
    await page.screenshot({path:info.outputPath('goal-delete.png')})
    await page.keyboard.press('Escape')
    expect(await goals(page)).toEqual(original)
    await remove.click()
    await dialog.getByText('Cancel').click()
    expect(await goals(page)).toEqual(original)
    await testSQL(app,"CREATE TRIGGER no_delete BEFORE DELETE ON goals BEGIN SELECT RAISE(ABORT,'blocked'); END")
    await remove.click()
    await dialog.getByText('Delete', {exact:true}).click()
    await expect(page.getByRole('alert')).toBeVisible()
    expect(await goals(page)).toEqual(original)
    await page.getByLabel('Dismiss').click()
    await testSQL(app,'DROP TRIGGER no_delete')
    await remove.click()
    await dialog.getByText('Delete',{exact:true}).click()
    await expect(page.locator('.goal-index .goal-items button')).toHaveCount(1)
    expect(await goals(page)).toEqual([original[1]])
    await page.getByRole('button',{name:'Schedule',exact:true}).click()
    await expect(page.locator('.goals .goal-items button')).toHaveCount(1)
    await expect(page.getByRole('checkbox',{name:'Launch'})).toBeVisible()
    await page.getByLabel('Undo').click()
    await expect(page.locator('.goals progress').first()).toHaveAttribute('value','50')
    expect(await goals(page)).toEqual(original)
    await page.getByText('Other',{exact:true}).click()
    await remove.click()
    await dialog.getByText('Delete',{exact:true}).click()
    await expect(page.locator('.goal-items button')).toHaveCount(1)
    await app.close()
    app=await launchDayFlow(profile)
    const next=await app.firstWindow()
    await expect(next.locator('.goals progress')).toHaveAttribute('value','50')
    expect(await goals(next)).toEqual([original[0]])
  } finally {await app.close()}
})

test('M4-U07 stale confirmation cannot delete an external step',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('external-step'))
  try {
    const page=await app.firstWindow()
    await page.getByLabel('New goal').click()
    await add(page,'Add a goal','Shared')
    await page.getByRole('button',{name:'Delete goal',exact:true}).click()
    const [goal]=await goals(page)
    await testSQL(app,`INSERT INTO goal_steps(id,goal_id,title,sort_order,completed_at_ms)
      VALUES ('b0000000-0000-4000-8000-000000000001','${goal.id}','External',0,NULL)`)
    await page.getByRole('dialog').getByText('Delete',{exact:true}).click()
    await expect(page.getByRole('alert')).toContainText('steps changed')
    await expect(page.getByLabel('Step name')).toHaveValue('External')
    expect((await goals(page))[0].steps[0].title).toBe('External')
  } finally {await app.close()}
})

test('Goal confirmation centers message and equal actions at both widths',async ({},info)=>{
  const app=await launchDayFlow(info.outputPath('dialog'))
  try {
    const page=await app.firstWindow()
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await page.getByRole('button',{name:'Goals',exact:true}).click()
    for (const width of [1421,1050]) {
      await page.setViewportSize({width,height:width===1421?941:760})
      const name=width===1421?'2':'项目验收 · '+ 'LongGoalTitle'.repeat(6)
      await add(page,'Add a goal',name)
      await expect(page.getByLabel('Goal name')).toHaveValue(name)
      await page.getByRole('button',{name:'Delete goal',exact:true}).click()
      const dialog=page.getByRole('dialog')
      await expect(dialog).toContainText(name)
      await dialog.screenshot({path:info.outputPath('confirm-'+width+'.png')})
      const layout=await dialog.evaluate(el=>{
        const box=el.getBoundingClientRect()
        const [a,b]=Array.from(el.querySelectorAll('button'))
        const left=a.getBoundingClientRect(),right=b.getBoundingClientRect()
        const offsets=Array.from(el.querySelectorAll('h2,p,button')).flatMap(node=>{
          const range=document.createRange()
          range.selectNodeContents(node)
          const target=node.matches('button')?node.getBoundingClientRect():box
          // React renders the title and step count in separate text nodes.
          const lines=new Map<number,{left:number,right:number}>()
          for (const r of range.getClientRects()) {
            const line=lines.get(r.top) ?? {left:r.left,right:r.right}
            lines.set(r.top,{left:Math.min(line.left,r.left),right:Math.max(line.right,r.right)})
          }
          return Array.from(lines.values(),r=>Math.abs((r.left+r.right)/2-target.left-target.width/2))
        })
        return {offsets,overflow:el.scrollWidth-el.clientWidth,
          delta:Math.abs(left.width-right.width)+Math.abs(left.height-right.height),
          margins:[(left.left-box.left)/box.width,(box.right-right.right)/box.width],
          center:Math.abs(left.left+right.right-box.left-box.right)/2,gap:right.left-left.right,
          cancel:getComputedStyle(a).backgroundColor,remove:getComputedStyle(b).backgroundColor}
      })
      expect(Math.max(...layout.offsets)).toBeLessThanOrEqual(1)
      expect(layout.overflow).toBe(0)
      expect(layout.delta).toBe(0)
      expect(layout.center).toBeLessThanOrEqual(1)
      expect(layout.gap).toBeGreaterThanOrEqual(32)
      for (const margin of layout.margins) expect(margin).toBeCloseTo(.25,2)
      expect(layout.cancel).not.toBe('rgba(0, 0, 0, 0)')
      expect(layout.cancel).not.toBe(layout.remove)
      await dialog.getByText('Cancel').click()
    }
  } finally {await app.close()}
})

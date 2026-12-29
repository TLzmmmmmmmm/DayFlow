import {expect,test} from '@playwright/test'
import {launchSample} from './fixtures'

test('M4 T18 long Chinese text, three panels, zoom, editor and narrow layout', async ({},info) => {
  const app = await launchSample(info.outputPath('layout'))
  try {
    const page = await app.firstWindow()
    await expect(page.locator('.event')).toHaveCount(6)
    const long = '机器学习课程复习与实验报告整理 · 整理本周课程笔记和项目演示材料'
    await page.evaluate(async title => {
      const api = window.dayflow
      const planDate = document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date!
      for (const text of ['整理课程笔记','复习算法','项目演示']) {
        await api['tasks:create']({title:text,planDate})
      }
      const result = await api['goals:create']('发布个人项目')
      if (!result.ok) throw Error()
      const id = result.data.id
      const steps = await api['goals:addStep'](id,'设计')
      await api['goals:addStep'](id,'发布')
      if (steps.ok) await api['goals:setStepCompleted'](id,steps.data.steps[0].id,true,false)
      await api['events:update']('a0000000-0000-4000-8000-000000000001',{title,notes:'检查实验结果并补充图表'},{title:'Machine Learning',notes:''})
    },long)
    await page.reload()
    const item = page.locator('.event').filter({hasText:long})
    await expect(item).toHaveCount(1)
    for (const [width,height] of [[1421,941],[1050,760]]) {
      await page.setViewportSize({width,height})
      await page.getByText('Fit day').click()
      await expect(page.getByText('08:00',{exact:true})).toBeInViewport()
      const panels = page.locator('.panels .panel')
      await expect(panels).toHaveCount(3)
      for (const panel of await panels.all()) {
        expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth+1)).toBe(true)
      }
      const box = (await item.boundingBox())!
      const code = (await page.locator('.event').filter({hasText:'LeetCode'}).boundingBox())!
      expect(code.y-box.y-box.height).toBeGreaterThan(2)
      expect(box.x+box.width).toBeLessThan((await panels.first().boundingBox())!.x)
      await expect(page.locator('.goals progress')).toHaveAttribute('value','50')
      await page.screenshot({path:info.outputPath('schedule-'+width+'.png')})
      await item.dblclick()
      await expect(page.getByLabel('Title',{exact:true})).toBeFocused()
      await expect(page.getByLabel('Title',{exact:true})).toHaveValue(long)
      expect(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth+1)).toBe(true)
      await page.screenshot({path:info.outputPath('editor-'+width+'.png')})
      await page.keyboard.press('Escape')
    }
    await page.getByRole('button',{name:'New event'}).click()
    const date = (await page.locator('.month [aria-pressed=true]').getAttribute('data-date'))!
    await page.getByLabel('Title',{exact:true}).fill('短会')
    await page.getByLabel('Start',{exact:true}).fill(date+'T10:45')
    await page.getByLabel('End',{exact:true}).fill(date+'T11:00')
    await page.getByLabel('Title',{exact:true}).press('Enter')
    await expect(page.locator('.event')).toHaveCount(7)
    for (let n=0;n<3;n++) await page.getByLabel('Zoom out').click()
    await expect(page.locator('.event').filter({hasText:'短会'})).toHaveAttribute('title','短会 10:45 – 11:00')
    await expect(page.locator('.agenda [data-id]').filter({hasText:'短会'})).toContainText('10:45 – 11:00')
    await expect(page.locator('footer .selected-time')).toHaveText('10:45 – 11:00 · 短会')
    await expect(page.locator('footer .selected-time')).toBeVisible()
    await page.screenshot({path:info.outputPath('min-zoom.png')})
  } finally {await app.close()}
})

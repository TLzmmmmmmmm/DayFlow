import {test,expect,type Locator} from '@playwright/test'
import {launchSample,testSQL} from './fixtures'

test.use({trace:'retain-on-failure'})

async function center(el:Locator) {
  const rect=(await el.boundingBox())!
  return rect.y+rect.height/2
}

for (const width of [1050,1421]) test('M5 category alignment and Tasks controls '+width,async ({},info)=>{
  const app=await launchSample(info.outputPath('ui'))
  try {
    const page=await app.firstWindow()
    await page.setViewportSize({width,height:width===1050?760:941})
    await testSQL(app,"UPDATE events SET category='other' WHERE title='Reading'")
    await page.reload()
    for (const category of ['health','work','study','other']) {
      const event=page.locator('.'+category+' .event')
      const icon=event.locator('.category-icon svg')
      await expect(icon).toBeVisible()
      expect(Math.abs(await center(icon)-await center(event.locator('strong')))).toBeLessThanOrEqual(1)
      await expect(icon.locator('..')).toHaveCSS('pointer-events','none')
    }
    const scheduleY=await center(page.locator('footer .save-state'))
    await page.screenshot({path:info.outputPath('icons.png')})
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    const status=page.locator('.tasks-page > .save-state')
    await expect(status).toHaveText('Local SQLite')
    await expect(page.locator('.tasks-heading .save-state')).toHaveCount(0)
    const initial=(await status.boundingBox())!
    await page.getByRole('button',{name:'Goals',exact:true}).click()
    const input=page.getByPlaceholder('Add a goal…')
    await input.fill('Release DayFlow')
    await input.press('Enter')
    await expect(status).toHaveText('Saved')
    await expect(status.locator('svg')).toHaveCount(0)
    await expect(status).toHaveCSS('border-top-style','none')
    await expect(status).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
    const saved=(await status.boundingBox())!
    const viewport=page.viewportSize()!
    expect(Math.abs(initial.x+initial.width-saved.x-saved.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(initial.y-saved.y)).toBeLessThanOrEqual(1)
    expect(viewport.width-saved.x-saved.width).toBeCloseTo(width*.03,0)
    const weekY=initial.y+initial.height/2
    const goalsY=saved.y+saved.height/2
    console.log('Status centers',width,{scheduleY,weekY,goalsY})
    expect(Math.abs(weekY-scheduleY)).toBeLessThanOrEqual(1)
    expect(Math.abs(goalsY-scheduleY)).toBeLessThanOrEqual(1)
    const remove=page.getByRole('button',{name:'Delete goal',exact:true})
    await expect(remove).toHaveCSS('border-top-style','solid')
    await expect(remove).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)')
    await page.screenshot({path:info.outputPath('controls.png')})
    await remove.focus()
    await remove.press('Enter')
    await expect(page.locator('.confirm-goal')).toBeVisible()
  } finally { await app.close() }
})

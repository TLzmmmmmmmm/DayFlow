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
    await page.screenshot({path:info.outputPath('icons.png')})
    await page.getByRole('button',{name:'Tasks',exact:true}).click()
    await page.getByRole('button',{name:'Goals',exact:true}).click()
    const input=page.getByPlaceholder('Add a goal…')
    await input.fill('Release DayFlow')
    await input.press('Enter')
    const pill=page.locator('.tasks-heading .saved')
    await expect(pill).toHaveText('Saved')
    await expect(pill.locator('svg')).toHaveCount(0)
    expect(Math.abs(await center(pill)-await center(page.locator('.tasks-heading h2')))).toBeLessThanOrEqual(1)
    const remove=page.getByRole('button',{name:'Delete goal',exact:true})
    for (const control of [pill,remove]) {
      await expect(control).toHaveCSS('border-top-style','solid')
      await expect(control).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)')
    }
    await page.screenshot({path:info.outputPath('controls.png')})
    await remove.focus()
    await remove.press('Enter')
    await expect(page.locator('.confirm-goal')).toBeVisible()
  } finally { await app.close() }
})

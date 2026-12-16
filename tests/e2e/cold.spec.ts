import { expect, test } from '@playwright/test'
import { launchDayFlow } from './window'
import { testSQL } from './fixtures'

for (const boot of ['process','renderer']) for (const screen of ['Schedule','Tasks']) {
  test('M3-R06 cold '+boot+' failed snapshot and confirmed goal on '+screen,async ({},info) => {
    const profile = info.outputPath('cold')
    let app = await launchDayFlow(profile)
    try {
      const initial = await app.firstWindow()
      const input = initial.getByPlaceholder('Add a task…')
      await input.fill('Existing')
      await input.press('Enter')
      const saved = initial.locator('[data-task-id]')
      await expect(saved).toHaveCount(1)
      const id = await saved.getAttribute('data-task-id')
      if (boot === 'process') {
        // A malformed goal ID makes goals:list fail while goals:create still works.
        await testSQL(app,"INSERT INTO goals VALUES ('invalid','temporary fixture')")
        await app.close()
        app = await launchDayFlow(profile)
      } else {
        await testSQL(app,'ALTER TABLE tasks RENAME COLUMN completed TO unavailable')
        await initial.reload()
      }
      const page = await app.firstWindow()
      const row = page.locator('[data-task-id]')
      const create = page.getByPlaceholder('Add a task…')
      const nav = (name:string) => page.getByRole('button',{name,exact:true}).click()
      await expect(page.getByRole('alert')).toContainText('Could not load tasks')
      await expect(create).toBeDisabled()
      await nav('New goal')
      const goal = page.getByPlaceholder('Add a goal…')
      await goal.fill('Confirmed')
      await goal.press('Enter')
      await expect(page.getByLabel('Goal name')).toHaveValue('Confirmed')
      if (screen === 'Tasks') await nav('Week plan')
      else await nav('Schedule')
      await page.screenshot({path:info.outputPath('cold-'+boot+'-'+screen+'.png')})
      await expect(create).toBeDisabled()
      await expect(page.getByRole('button',{name:'Add a task',exact:true})).toBeDisabled()
      await nav('Reload')
      await expect(page.getByRole('alert')).toContainText('Could not load tasks')
      await expect(create).toBeDisabled()
      await testSQL(app,boot === 'process'
        ? "DELETE FROM goals WHERE id='invalid'"
        : 'ALTER TABLE tasks RENAME COLUMN unavailable TO completed')
      await nav('Reload')
      await expect(create).toBeEnabled()
      await expect(row).toHaveCount(1)
      await expect(row).toHaveAttribute('data-task-id',id!)
      await expect(page.getByLabel('Task name')).toHaveValue('Existing')
      if (screen === 'Tasks') await nav('Schedule')
      await expect(page.locator('.goal-items button')).toHaveCount(1)
      await expect(page.locator('.goal-items button')).toContainText('Confirmed')
    } finally { await app.close() }
    const reopened = await launchDayFlow(profile)
    try {
      const page = await reopened.firstWindow()
      await expect(page.getByLabel('Task name')).toHaveValue('Existing')
      await expect(page.locator('.goal-items button')).toContainText('Confirmed')
    } finally { await reopened.close() }
  })
}

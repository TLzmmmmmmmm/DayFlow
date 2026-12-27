import { expect, test, type Page } from '@playwright/test'
import { launchSample, seed } from './fixtures'
import { drag } from './drag'

async function add(page: Page, label: string, title: string) {
  const input = page.getByPlaceholder(label + '…')
  await input.fill(title)
  await input.press('Enter')
}

test('M2-R01: narrow sidebar edits and both reorder directions survive navigation', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await page.setViewportSize({ width: 1050, height: 760 })
    const rows = page.locator('.task-list [data-task-id]')
    const records = () => rows.evaluateAll(items => items.map(row => ({
      id: row.getAttribute('data-task-id'),
      title: row.querySelector<HTMLInputElement>('.item-title')!.value,
      done: row.querySelector<HTMLInputElement>('input[type=checkbox]')!.checked
    })))
    const tasks = page.getByRole('button', { name: 'Tasks', exact: true })
    await page.getByLabel('Next day').click()
    await add(page, 'Add a task', 'Reading')
    await add(page, 'Add a task', 'Tomorrow')
    await rows.first().getByRole('checkbox').check()
    await expect(rows.last().getByRole('checkbox')).toBeChecked()
    const tomorrow = await records()
    expect(tomorrow).toHaveLength(2)
    await page.getByLabel('Previous day').click()
    await tasks.click()
    for (const title of ['ML', 'Lunch', 'Music', 'Gym', 'Writing', 'Walk', 'Notes', 'Reading']) {
      await add(page, 'Add a task', title)
    }
    await rows.last().getByRole('checkbox').check()
    const expected = await records()
    expect(expected).toHaveLength(8)
    expect(new Set(expected.map(item => item.id)).size).toBe(8)
    await page.getByText('Open schedule').click()
    await expect(page.locator('.todos [data-task-id]')).toHaveCount(8)
    expect(await records()).toEqual(expected)
    await expect(rows.last()).not.toBeInViewport()
    await rows.last().scrollIntoViewIfNeeded()
    await expect(rows.last()).toBeInViewport()
    expect(await page.locator('.todos .task-rows').evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    const input = rows.last().getByRole('textbox')
    await input.fill('Read chapter 2')
    await input.press('Enter')
    expected[7].title = 'Read chapter 2'
    async function move(from: number, to: number) {
      await rows.nth(from).getByLabel('Drag to reorder').dragTo(rows.nth(to))
      const [moved] = expected.splice(from, 1)
      expected.splice(to, 0, moved)
      await expect.poll(records).toEqual(expected)
    }
    // The completed row stays last. Test rejection before both legal moves.
    await rows.nth(7).getByLabel('Drag to reorder').dragTo(rows.nth(6))
    await expect.poll(records).toEqual(expected)
    await move(6, 5)
    await move(5, 6)
    console.log('M2-R01 sidebar', await records())
    await page.screenshot({ path: info.outputPath('sidebar-edited.png') })
    await tasks.click()
    await expect.poll(records).toEqual(expected)
    await page.screenshot({ path: info.outputPath('tasks-return.png') })
    await page.getByText('Open schedule').click()
    await page.getByLabel('Next day').click()
    await expect.poll(records).toEqual(tomorrow)
    console.log('M2-R01 next day', await records())
  } finally { await app.close() }
})

test('M2-R02: same-name task, event and goal step remain independent', async ({}, info) => {
  const app = await launchSample(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await page.setViewportSize({ width: 1421, height: 941 })
    // Simulate crossing the moved event's end in the renderer, without changing Windows time.
    await expect(page.locator('.event')).toHaveCount(6)
    await seed(app,'2026-12-14')
    await page.clock.install({ time: new Date('2026-12-14T16:55:00Z') })
    const loaded = page.waitForEvent('load')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.reload())
    await loaded
    await expect(page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001]')).toHaveAttribute('data-start-min', String(Date.parse('2026-12-14T09:00:00Z')/60000))
    const title = 'Machine Learning'
    const schedule = page.getByRole('button', { name: 'Schedule', exact: true })
    const task = page.locator('.todos [data-task-id]')
    const taskBox = task.getByRole('checkbox', { name: title })
    const event = page.locator('.event[data-id=a0000000-0000-4000-8000-000000000001]')
    const agenda = page.locator('.agenda [data-id=a0000000-0000-4000-8000-000000000001]')
    const goal = page.locator('.goals').getByText('Study plan', { exact: true })
    const step = page.locator('.goal-detail').getByRole('checkbox', { name: title })
    await add(page, 'Add a task', title)
    const taskId = await task.getAttribute('data-task-id')
    expect(taskId).toBeTruthy()
    await page.getByLabel('New goal').click()
    await add(page, 'Add a goal', 'Study plan')
    await add(page, 'Add step', title)
    await schedule.click()

    async function checkEvent(moved: boolean) {
      const label = moved ? '11:00 – 13:00' : '09:00 – 11:00'
      const start = Date.parse(moved ? '2026-12-14T11:00:00Z' : '2026-12-14T09:00:00Z')/60000
      await expect(event.locator('strong')).toHaveText(title)
      await expect(event.locator('time')).toHaveText(label)
      await expect(agenda.locator('span')).toHaveText(title)
      await expect(agenda.locator('time')).toHaveText(label)
      await expect(agenda).toHaveAttribute('data-start-min', String(start))
      await expect(agenda).toHaveAttribute('data-end-min', String(start + 120))
    }
    async function verify(action: string, moved: boolean, done: boolean | null, completed: boolean) {
      await checkEvent(moved)
      if (done === null) {
        await expect(task).toHaveCount(0)
      } else {
        await expect(task).toHaveAttribute('data-task-id', taskId!)
        await expect(task.getByRole('textbox')).toHaveValue(title)
        await expect(taskBox).toBeChecked({ checked: done })
      }
      await expect(page.locator('.goals progress')).toHaveAttribute('value', completed ? '100' : '0')
      const state = {
        time: await page.evaluate(() => new Date().toISOString()),
        taskId: done === null ? null : await task.getAttribute('data-task-id'),
        taskDone: done === null ? null : await taskBox.isChecked(),
        event: await agenda.evaluate(el => ({ ...el.dataset }))
      }
      await goal.click()
      await expect(page.getByLabel('Step name')).toHaveValue(title)
      await expect(step).toBeChecked({ checked: completed })
      console.log(action, { ...state, stepDone: await step.isChecked() })
      await schedule.click()
    }

    await verify('initial', false, false, false)
    await taskBox.check()
    await verify('check task', false, true, false)
    await drag(page, event, 2)
    await verify('move event', true, true, false)
    expect(await page.evaluate(() => Date.now())).toBeLessThan(Date.parse('2026-12-14T21:00:00Z'))
    await page.clock.fastForward('04:10:00')
    expect(await page.evaluate(() => Date.now())).toBeGreaterThan(Date.parse('2026-12-14T21:00:00Z'))
    await verify('simulated end passed', true, true, false)
    await taskBox.uncheck()
    await verify('uncheck task', true, false, false)
    await goal.click()
    await step.check()
    await schedule.click()
    await verify('complete step', true, false, true)
    await page.screenshot({ path: info.outputPath('independent.png') })
    await task.getByLabel('Delete task').click()
    await verify('delete task', true, null, true)
    await page.screenshot({ path: info.outputPath('after-delete.png') })
  } finally { await app.close() }
})

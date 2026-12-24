import { test, expect } from '@playwright/test'
import { launchDayFlow } from './window'

test('DayFlow opens an isolated local window with no renderer Node access', async ({}, info) => {
  const app = await launchDayFlow(info.outputPath('profile'))
  try {
    const page = await app.firstWindow()
    await expect(page).toHaveTitle('DayFlow')
    await expect(page.getByRole('heading', { name: 'DayFlow' })).toBeVisible()
    await expect.poll(()=>page.locator('h1 img').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(1024)
    expect(page.url()).toMatch(/^file:/)
    expect(await page.evaluate(() => typeof window.require)).toBe('undefined')
    const sandboxed = await app.evaluate(({ app, BrowserWindow }) => {
      const pid = BrowserWindow.getAllWindows()[0].webContents.getOSProcessId()
      return app.getAppMetrics().find((process) => process.pid === pid)?.sandboxed
    })
    expect(sandboxed).toBe(true)
    await page.evaluate(() => { window.open('about:blank') })
    expect(app.windows()).toHaveLength(1)
    await page.screenshot({ path: info.outputPath('window.png') })
  } finally {
    await app.close()
  }
})

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { _electron as electron, expect } from '@playwright/test'

export async function launchDayFlow(profile: string) {
  const executablePath = process.env.DAYFLOW_TEST_EXE
  const entry = resolve('out/main/index.js')
  expect(existsSync(executablePath || entry), 'Build the DayFlow desktop entry first').toBe(true)
  const app = await electron.launch({
    executablePath,
    args: [`--user-data-dir=${profile}`, ...(executablePath ? [] : [entry])]
  })
  try {
    const actual = await app.evaluate(({ app }) => app.getPath('userData'))
    expect(resolve(actual)).toBe(resolve(profile))
    return app
  } catch (error) {
    await app.close()
    throw error
  }
}

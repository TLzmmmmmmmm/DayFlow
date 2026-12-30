import { register,observeApp } from '../../tools/workspace/records'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { _electron as electron, expect } from '@playwright/test'

export async function launchDayFlow(profile: string) {
  const registration=register(profile)
  const executablePath = process.env.DAYFLOW_TEST_EXE
  const entry = resolve('out/main/index.js')
  expect(existsSync(executablePath || entry), 'Build the DayFlow desktop entry first').toBe(true)
  const app = await electron.launch({
    executablePath,
    args: ['--disable-gpu-shader-disk-cache',`--user-data-dir=${profile}`, ...(executablePath ? [] : [entry])]
  })
  try {
    const [actual,session] = await app.evaluate(({ app }) => [app.getPath('userData'),app.getPath('sessionData')])
    expect(resolve(session)).toBe(resolve(profile))
    expect(resolve(actual)).toBe(resolve(profile))
    observeApp(app,registration)
    console.log('Isolated Electron',await app.evaluate(()=>process.pid),actual,session)
    return app
  } catch (error) {
    await app.close()
    throw error
  }
}

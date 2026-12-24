import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launchDayFlow } from './window'

// These statements run via the test driver, never as part of normal app startup.
test('the Electron SQLite binding persists a value across two launches', async ({}, info) => {
  const profile = info.outputPath('sqlite-profile')
  const file = join(profile, 'dayflow-v2.sqlite')
  for (const action of ['write', 'read'] as const) {
    const app = await launchDayFlow(profile)
    try {
      const page = await app.firstWindow()
      await expect(page.getByRole('heading', { name: 'DayFlow' })).toBeVisible()
      expect(existsSync(file), 'The main process should open SQLite in userData').toBe(true)
      const result = await app.evaluate(async ({ app }, { action, file }) => {
        // Inspector evaluation can interrupt a synchronous rollover transaction.
        // Queue the probe on the next main-loop turn so it cannot block its owner.
        await new Promise<void>(resolve=>setImmediate(resolve))
        // Resolve through the running app so the installed build must ship its own binding.
        const { createRequire }: typeof import('node:module') = process.mainModule!.require('node:module')
        const fromApp = createRequire(app.getAppPath() + '/package.json')
        const Sqlite: typeof import('better-sqlite3') = fromApp('better-sqlite3')
        const db = new Sqlite(file, { fileMustExist: true })
        try {
          if (action === 'write') {
            db.exec('CREATE TABLE probe (value INTEGER NOT NULL)')
            db.prepare('INSERT INTO probe VALUES (?)').run(42)
          }
          return {
            packaged: app.isPackaged,
            answer: db.prepare('SELECT value FROM probe').pluck().get()
          }
        } finally {
          db.close()
        }
      }, { action, file })
      expect(result.packaged).toBe(Boolean(process.env.DAYFLOW_TEST_EXE))
      expect(result.answer).toBe(42)
    } finally {
      await app.close()
    }
  }
})

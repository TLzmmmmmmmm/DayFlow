import { DateTime } from 'luxon'
import type { ElectronApplication } from '@playwright/test'
import { sampleDay } from '../fixtures/day'
import { launchDayFlow } from './window'

// Runs only via Playwright in its own profile, never through the preload API.
export async function testSQL(app:ElectronApplication, sql:string) {
  await app.evaluate(({app},sql) => {
    const {createRequire}: typeof import('node:module') = process.mainModule!.require('node:module')
    const load = createRequire(app.getAppPath() + '/package.json')
    const SQLite:typeof import('better-sqlite3') = load('better-sqlite3')
    const db = new SQLite(app.getPath('userData') + '/dayflow-v2.sqlite',{fileMustExist:true})
    try { db.exec(sql) } finally { db.close() }
  },sql)
}

export async function seed(app:ElectronApplication, date = DateTime.local().toISODate()) {
  const day = DateTime.fromISO(date!)
  if (!day.isValid) throw new Error('Invalid test date')
  await app.evaluate(({app},events) => {
    const {createRequire}: typeof import('node:module') = process.mainModule!.require('node:module')
    const SQLite:typeof import('better-sqlite3') = createRequire(app.getAppPath()+'/package.json')('better-sqlite3')
    const db = new SQLite(app.getPath('userData')+'/dayflow-v2.sqlite',{fileMustExist:true})
    try {
      db.transaction(() => {
        db.exec('DELETE FROM events')
        const stmt = db.prepare('INSERT INTO events VALUES (@id,@title,@startMin,@endMin,@colorKey,0,@notes,@createdAtMs,@updatedAtMs)')
        for (const event of events) stmt.run({...event,completed:0})
      })()
    } finally { db.close() }
  },sampleDay(day))
}

export async function launchSample(profile:string) {
  const app = await launchDayFlow(profile)
  try {
    const page = await app.firstWindow()
    await page.waitForLoadState()
    await seed(app)
    const ready = page.waitForEvent('load')
    await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.reload())
    await ready
    return app
  } catch (error) { await app.close(); throw error }
}

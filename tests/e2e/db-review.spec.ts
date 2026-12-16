import { test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import electron from 'electron'

test.beforeAll(() => {
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'-p','tests/db'],{stdio:'inherit'})
})

for (const name of ['R01','R03-task','R03-step','R03-multi','R04-view','R04-table','R04-column','R05']) {
  test('M3-'+name+' SQLite regression',async ({},info) => {
    const profile = info.outputPath('isolated')
    execFileSync(electron as unknown as string,[
      '--user-data-dir='+profile,resolve('test-results/store/tests/db/review.js'),name,profile
    ],{stdio:'inherit',timeout:15000})
  })
}

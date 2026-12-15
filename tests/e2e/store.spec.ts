import { test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import electron from 'electron'

test('Electron main process storage contract', async ({}, info) => {
  execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', 'tests/db'], {stdio:'inherit'})
  execFileSync(electron as unknown as string, ['--user-data-dir=' + info.outputPath('store'), resolve('test-results/store/tests/db/main.js')], {stdio:'inherit', timeout:15000})
})

import {register,root} from '../../tools/workspace/records'
import { test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import electron from 'electron'

const build=root?resolve('test-results/store',process.env.DAYFLOW_RUN_ID!,process.env.TEST_WORKER_INDEX??'discovery'):resolve('test-results/store')

test('Electron main process storage contract', async ({}, info) => {
  execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', 'tests/db','--outDir',build], {stdio:'inherit'})
  register(info.outputPath('store'),true)
  execFileSync(electron as unknown as string, ['--user-data-dir=' + info.outputPath('store'), resolve(build,'tests/db/main.js')], {stdio:'inherit', timeout:15000})
})

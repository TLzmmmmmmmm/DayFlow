import {defineConfig} from '@playwright/test'
export default defineConfig({
  testDir:'.',testMatch:'probes.spec.ts',workers:1,timeout:15000,
  reporter:[['list'],['../../tools/workspace/reporter.ts']],
  use:{trace:'retain-on-failure',screenshot:'only-on-failure'}
})

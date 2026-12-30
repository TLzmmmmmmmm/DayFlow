import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 30_000,
  ...(process.env.DAYFLOW_RUN?{use:{trace:'retain-on-failure' as const,screenshot:'only-on-failure' as const}}:{}),
  reporter: process.env.DAYFLOW_RUN?[['list'],['./tools/workspace/reporter.ts']]:'list'
})

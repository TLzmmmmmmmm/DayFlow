import { test as base } from '@playwright/test'
import { recordOutput,root } from '../tools/workspace/records'

export {expect,type ElectronApplication,type Page,type TestInfo,type Locator} from '@playwright/test'

// Runs before beforeEach and ordinary fixture setup, even without Electron.
export const test=root?base.extend<{managedOutput:void}>({
  // eslint-disable-next-line no-empty-pattern
  managedOutput:[async({},use,info)=>{
    recordOutput(info)
    await use()
  },{auto:true}]
}):base

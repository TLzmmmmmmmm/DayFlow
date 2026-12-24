import {test,expect} from '@playwright/test'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launchDayFlow} from './window'

test('12-A protect an unrelated V1 file and initialize V2 only',async({},info)=>{
  const dir=info.outputPath('legacy')
  mkdirSync(dir,{recursive:true})
  const old=join(dir,'dayflow.sqlite')
  const bytes=Buffer.from('synthetic V1 sentinel')
  writeFileSync(old,bytes)
  const app=await launchDayFlow(dir)
  try {
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    await expect(p.locator('.agenda-row,.entry')).toHaveCount(0)
    expect(readFileSync(join(dir,'dayflow-v2.sqlite')).length).toBeGreaterThan(0)
  } finally { await app.close() }
  expect(readFileSync(old)).toEqual(bytes)
})

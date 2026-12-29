import {test,expect} from '@playwright/test'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import electron from 'electron'
import {launchDayFlow} from './window'
import {launchSample} from './fixtures'

test.use({trace:'retain-on-failure'})

async function duplicate(profile:string){
  const exe=process.env.DAYFLOW_TEST_EXE
  const child=spawn(exe||electron as unknown as string,[
    '--user-data-dir='+profile,...(exe?[]:[resolve('out/main/index.js')])
  ],{stdio:'ignore',windowsHide:true})
  console.log('duplicate',child.pid)
  expect(await once(child,'exit')).toEqual([0,null])
}

test('restore and focus the same editor, isolate profiles and skip migration',async({},info)=>{
  const profile=info.outputPath('primary')
  const first=await launchSample(profile)
  try{
    const p=await first.firstWindow()
    const row=p.locator('.agenda [data-id]').first()
    await row.click()
    await row.dblclick()
    await p.getByLabel('Notes').fill('Unsaved')
    const date=p.locator('.month [aria-pressed=true]')
    const selected=await date.getAttribute('data-date')
    const other=await launchDayFlow(info.outputPath('other'))
    try{
      await expect((await other.firstWindow()).locator('.agenda p')).toHaveText('No events')
      const state=()=>first.evaluate(({BrowserWindow})=>{
        const [win]=BrowserWindow.getAllWindows()
        return [win.isMinimized(),win.isFocused(),BrowserWindow.getAllWindows().length]
      })
      // Migration starts with BEGIN IMMEDIATE. A second initializer could not
      // finish until we release this write lock.
      await first.evaluate(({app})=>{
        const load=process.mainModule!.require('node:module').createRequire(app.getAppPath()+'/package.json')
        const db=new (load('better-sqlite3'))(app.getPath('userData')+'/dayflow-v2.sqlite',{fileMustExist:true})
        db.exec('BEGIN IMMEDIATE')
        Reflect.set(app,'unlockProbe',()=>db.close())
      })
      try{
        await duplicate(profile)
        await expect.poll(state).toEqual([false,true,1])
      }finally{await first.evaluate(({app})=>Reflect.get(app,'unlockProbe')())}
      await first.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].minimize())
      await expect.poll(state).toEqual([true,false,1])
      await Promise.all(Array.from({length:3},()=>duplicate(profile)))
      await expect.poll(state).toEqual([false,true,1])
      await expect(p.getByLabel('Notes')).toHaveValue('Unsaved')
      await expect(row).toHaveAttribute('aria-pressed','true')
      await expect(date).toHaveAttribute('data-date',selected!)
    }finally{await other.close()}
  }finally{await first.close()}
})

test('abrupt main exit releases the profile for restart',async({},info)=>{
  const profile=info.outputPath('restart')
  const app=await launchSample(profile)
  const child=app.process()
  const closed=app.waitForEvent('close')
  await app.evaluate(()=>{setImmediate(()=>process.exit(93))}).catch(()=>{})
  await closed
  expect(child.exitCode).toBe(93)
  const next=await launchDayFlow(profile)
  try{
    expect(await next.evaluate(({app})=>app.hasSingleInstanceLock())).toBe(true)
    await expect((await next.firstWindow()).locator('.agenda [data-id]')).toHaveCount(6)
  }finally{await next.close()}
})

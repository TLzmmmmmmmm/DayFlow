import {test,expect} from '../managed'
import {bounds,localText,today} from '../../src/shared/civil'
import {historyFixture} from '../fixtures/history'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'

test('Clear History reviews current targets, cancels safely and commits once',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('history'))
  try{
    const p=await app.firstWindow()
    await p.getByPlaceholder('Add a task…').waitFor()
    const date=today(),at=bounds(date).startMin
    const day=(d:number)=>localText(at+1440*d).slice(0,10)
    await testSQL(app,historyFixture(date))
    await p.reload()
    await expect(p.locator('input[title="Carried forward"]').first()).toBeVisible()
    expect(await p.evaluate(async future=>[
      (await window.dayflow['history:preview'](future)).ok,
      (await window.dayflow['history:preview']('2026-02-29')).ok,
      (await window.dayflow['history:commit'](future,crypto.randomUUID())).ok
    ],day(1))).toEqual([false,false,false])
    const entry=p.getByRole('button',{name:'Clear History',exact:true})
    const modal=p.locator('dialog.history'),field=modal.getByLabel('Before')
    const review=modal.getByRole('button',{name:'Delete History',exact:true})
    const remove=modal.getByRole('button',{name:'Delete',exact:true})
    const cancel=modal.getByRole('button',{name:'Cancel'})
    const count=modal.getByRole('status')
    const add=p.getByPlaceholder('Add a task…').first()
    await add.fill('Keep draft')
    await entry.click()
    await expect(modal).not.toBeVisible()
    await expect(add).toHaveValue('Keep draft')
    await add.fill('')
    await entry.click()
    await expect(field).toHaveValue(date)
    await expect(field).toHaveAttribute('max',date)
    await expect(count).toContainText('12 Events · 13 Tasks')
    await field.fill(day(-30))
    await expect(count).toContainText('0 Events · 0 Tasks')
    await expect(review).toBeDisabled()
    await field.fill(day(1))
    await expect(review).toBeDisabled()
    await field.fill('')
    await expect(review).toBeDisabled()
    await app.evaluate(({ipcMain})=>{
      const map=Reflect.get(ipcMain,'_invokeHandlers')
      const original=map.get('history:preview')
      let i=0
      map.set('history:preview',async(...args:unknown[])=>{
        const result=await original(...args)
        if(++i===1)await new Promise(ok=>setTimeout(ok,350))
        if(i===3){map.set('history:preview',original);return {ok:false,error:{code:'STORAGE'}}}
        return result
      })
    })
    await field.fill(day(-7))
    await expect(review).toBeDisabled()
    await field.fill(date)
    await expect(count).toContainText('12 Events · 13 Tasks')
    await p.waitForTimeout(400)
    await expect(count).toContainText('12 Events · 13 Tasks')
    await field.fill(day(-1))
    await expect(modal.getByRole('alert')).toContainText('Could not count')
    await expect(review).toBeDisabled()
    await field.fill(day(-7))
    await expect(count).toContainText('4 Events · 4 Tasks')
    await cancel.click()
    await entry.click()
    await expect(count).toContainText('12 Events · 13 Tasks')
    await p.screenshot({path:info.outputPath('history-preview.png')})
    await review.click()
    await expect(cancel).toBeFocused()
    await expect(modal).toContainText('12 events and 13 tasks')
    await expect(modal).toContainText(new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(at*60000))
    await p.screenshot({path:info.outputPath('history-confirm.png')})
    await p.keyboard.press('Escape')
    await expect(modal).not.toBeVisible()
    await entry.click()
    await review.click()
    await cancel.click()
    await entry.click()
    await review.click()
    await testSQL(app,"UPDATE events SET title='Changed' WHERE title='Studio review'")
    await remove.click()
    await expect(modal.getByRole('alert')).toContainText('History changed')
    await expect(count).toContainText('12 Events · 13 Tasks')
    await review.click()
    await app.evaluate(({ipcMain})=>{
      const map=Reflect.get(ipcMain,'_invokeHandlers')
      const original=map.get('history:commit'),list=map.get('tasks:list')
      Reflect.set(ipcMain,'deletions',0)
      map.set('history:commit',async(...args:unknown[])=>{
        Reflect.set(ipcMain,'deletions',1+Reflect.get(ipcMain,'deletions'))
        const result=await original(...args)
        map.set('tasks:list',()=>{map.set('tasks:list',list);return {ok:false,error:{code:'STORAGE'}}})
        return result
      })
    })
    await remove.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click()})
    await expect(modal).not.toBeVisible()
    await expect(p.locator('.tool-receipt')).toContainText('History deleted. Reload')
    expect(await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'deletions'))).toBe(1)
    await p.reload()
    await expect(p.locator('input[title="Carried forward"]').first()).toBeVisible()
    await entry.click()
    await expect(count).toContainText('0 Events · 0 Tasks')
    await expect(review).toBeDisabled()
  }finally{await app.close()}
})

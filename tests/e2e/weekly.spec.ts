import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {drag} from './drag'
import {testSQL} from './fixtures'
test('13 R5 R6 repeated drag, resize, tooltip and rollback',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
 const p=await app.firstWindow()
 await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
 await p.getByRole('button',{name:'New event'}).click()
 await p.getByLabel('Title',{exact:true}).fill('训练')
 for(const name of ['Mo','Tu','We','Th','Fr','Sa','Su'])await p.getByRole('button',{name,exact:true}).click()
 await p.getByRole('button',{name:'Save',exact:true}).click()
 const row=p.locator('.agenda [data-id]'),block=p.locator('.fc-event .event')
 await expect(row.locator('.repeat-icon')).toBeVisible()
 await expect(block.locator('.repeat-icon')).toBeVisible()
 await block.hover()
 await expect(p.getByRole('tooltip')).toContainText('Every Mon')
 await p.screenshot({path:info.outputPath('weekly.png')})
 const id=await row.getAttribute('data-id')
 await testSQL(app,"CREATE TRIGGER fail BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'detach'); END")
 await drag(p,block,1)
 await expect(p.locator('.save-state')).toHaveText('Save failed')
 await expect(row).toHaveAttribute('data-id',id!)
 await expect(block).toContainText('09:00')
 await testSQL(app,'DROP TRIGGER fail')
 await drag(p,block,1)
 await expect(row).toContainText('10:00 – 10:30')
 await expect(row.locator('.repeat-icon')).toHaveCount(0)
 await expect(block.locator('.repeat-icon')).toHaveCount(0)
 await p.getByLabel('Next day').click()
 await expect(row).toContainText('09:00 – 09:30')
 await block.click()
 await drag(p,p.locator('.fc-event-resizer-end'),.5)
 await expect(row).toContainText('09:00 – 10:00')
 await expect(row.locator('.repeat-icon')).toHaveCount(0)
 }finally{await app.close()}
})
test('13 R5 daily 26h overlaps independently and persists across restart',async({},info)=>{
 const profile=info.outputPath('profile')
 let app=await launchDayFlow(profile)
 try{
 let p=await app.firstWindow()
 await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
 const day=(await p.locator('.month [aria-pressed=true]').getAttribute('data-date'))!
 const start=Date.parse(day+'T09:00Z')/60000
 const result=await p.evaluate(({start,day})=>window.dayflow['events:series']({
   action:'repeat',days:[1,2,3,4,5,6,7],draft:{title:'26h',startMin:start,endMin:start+1560,notes:'Overlap'}
 },day),{start,day})
 if(!result.ok)throw Error(result.error.message)
 await p.reload()
 const advance=async()=>{
   await p.getByLabel('Next day').click()
   await expect(p.locator('.agenda-row')).toHaveCount(2)
   await expect(p.locator('.fc-event .event')).toHaveCount(2)
   await expect(p.locator('.agenda [data-id]').first()).toHaveAttribute('data-id',result.data.item!.id)
 }
 await advance()
 await p.locator('.agenda input').first().check()
 await expect(p.locator('.agenda-row').first()).toHaveClass(/event-done/)
 await expect(p.locator('.agenda input').last()).not.toBeChecked()
 await p.locator('.agenda [data-id]').first().hover()
 await expect(p.getByRole('tooltip')).toContainText('Overlap')
 await expect(p.getByRole('tooltip')).toContainText('Every Mon')
 await p.screenshot({path:info.outputPath('overlap.png')})
 await app.close()
 app=await launchDayFlow(profile)
 p=await app.firstWindow()
 await expect(p.locator('.agenda input')).toBeChecked()
 await advance()
 await expect(p.locator('.agenda input').first()).toBeChecked()
 await p.locator('.agenda [data-id]').last().dblclick()
 await p.getByRole('button',{name:'Delete event'}).click()
 await expect(p.locator('.agenda-row')).toHaveCount(1)
 await p.getByLabel('Next day').click()
 await expect(p.locator('.agenda time')).toHaveText('09:00 – 11:00 +1d')
 }finally{await app.close()}
})

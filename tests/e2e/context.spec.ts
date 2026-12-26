import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {prompt} from '../../src/shared/context'
import {rangeFor} from '../../src/shared/context'
import {testSQL} from './fixtures'

test('Context destinations, final clipboard payloads, saved preferences, narrow access and read-only prompt',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('context'))
 try{
 const p=await app.firstWindow()
 // Capture the final argument at the OS boundary, never read or overwrite the user's clipboard.
 await app.evaluate(({clipboard})=>{
   clipboard.writeText=async text=>{process.env.TEST_CLIP=text}
 })
 const clip=()=>app.evaluate(()=>process.env.TEST_CLIP)
 await p.getByPlaceholder('Add a task…').waitFor()
 await p.evaluate(async()=>{
   const api=window.dayflow
   const d=await api['events:today']()
   if(!d.ok)throw Error()
   const startMin=Date.parse(d.data+'T11:00Z')/60000
   await api['events:create']({title:'Project',startMin,endMin:startMin+60,notes:'private memo'})
   await api['tasks:create']({title:'private task',planDate:d.data})
 })
 const day=await p.evaluate(async()=>{const r=await window.dayflow['events:today']();if(!r.ok)throw Error();return r.data})
 const event={title:'Project',start:day+' 11:00',end:day+' 12:00'}
 const task={title:'private task',planDate:day}
 const button=(name:string)=>p.getByRole('button',{name,exact:true})
 const copy=async()=>{await expect(button('Copy')).toBeEnabled();await button('Copy').click();await expect(p.getByRole('status').filter({hasText:'Copied'})).toBeVisible()}
 await button('Copy Context').click({timeout:3000})
 await button('AI Planning').click()
 await p.getByText('Personal Planning Preferences').click()
 const pref=p.getByLabel('Planning preferences',{exact:true})
 await pref.fill('午休\nNo meetings')
 await button('Save').click()
 await expect(p.getByText('Saved', {exact:true})).toBeVisible()
 await p.screenshot({path:info.outputPath('planning.png')})
 await copy()
 expect(await clip()).toBe(prompt('planning',rangeFor(day,'day'),{events:[{...event,completed:false}],tasks:[task],currentGoals:[],preferences:'午休\nNo meetings'}))
 expect(await clip()).toContain('午休')
 expect(await clip()).toContain('private task')
 expect(await clip()).not.toContain('private memo')
 await button('Copy Context').click()
 await button('Google Calendar').click()
 const notes=p.getByLabel('Include Notes')
 await notes.check()
 await expect(p.getByText(/calendar descriptions/)).toBeVisible()
 await copy()
 expect(await clip()).toBe(prompt('calendar',rangeFor(day,'day'),{events:[{...event,notes:'private memo'}]}))
 expect(await clip()).toContain('private memo')
 expect(await clip()).not.toMatch(/午休|private task/)
 await button('Tasks').click()
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(600,650))
 await button('Copy Context').click()
 await button('AI Analysis').click()
 await expect(notes).not.toBeChecked()
 await expect(p.getByLabel('Date range')).toHaveValue('past')
 await copy()
 expect(await clip()).toBe(prompt('analysis',rangeFor(day,'past'),{events:[{...event,completed:false}],tasks:[{...task,originalDate:day,completed:false}],currentGoals:[]}))
 expect(await clip()).toContain('Reply in English')
 expect(await clip()).not.toMatch(/午休|private memo/)
 await button('Open schedule').click()
 await button('Quick Input').click()
 const text=p.getByLabel('Event text')
 await text.fill('DRAFT')
 await button('Import Schedule').click()
 await p.getByLabel('Date range').selectOption('next')
 await button('Copy prompt').click()
 await expect.poll(clip).toContain('CALENDAR_READ_INCOMPLETE')
 expect(await clip()).toBe(prompt('read',rangeFor(day,'next')))
 expect(await clip()).not.toMatch(/Project|private|DRAFT|午休/)
 await expect(text).toHaveValue('DRAFT')
 await text.press('Escape')
 await button('Discard').click()
 await testSQL(app,"CREATE TRIGGER reject_save BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT,'failure'); END")
 await button('Copy Context').click()
 await button('AI Planning').click()
 await p.getByText('Personal Planning Preferences').click()
 await expect(pref).toHaveValue('午休\nNo meetings')
 await pref.fill('retain draft')
 await button('Save').click()
 await expect(p.getByRole('alert')).toBeVisible()
 await expect(pref).toHaveValue('retain draft')
 }finally{await app.close()}
})
test('clipboard rejection and changed data never report success',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('reject'))
 try{
 const p=await app.firstWindow()
 await app.evaluate(({clipboard})=>{ clipboard.writeText=async()=>{throw Error('Unavailable')} })
 await p.getByRole('button',{name:'Copy Context'}).click()
 await p.getByRole('button',{name:'AI Planning'}).click()
 const copy=p.getByRole('button',{name:'Copy',exact:true})
 await expect(copy).toBeEnabled()
 await testSQL(app,"INSERT INTO settings VALUES ('personalPlanningPreferences','\"changed\"')")
 await copy.click()
 await expect(p.getByRole('alert')).toContainText('Data changed')
 await copy.click()
 await expect(p.getByRole('alert')).toContainText('Copy failed',{timeout:2000})
 await expect(copy).toBeVisible()
 }finally{await app.close()}
})

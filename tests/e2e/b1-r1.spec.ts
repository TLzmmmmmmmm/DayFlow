import {expect,test,type ElectronApplication,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {holdReads,pending,release} from './read-gate'

test.use({trace:'retain-on-failure',screenshot:'only-on-failure'})

// The transaction runs normally. Only its first reply is delayed.
async function delay(app:ElectronApplication,channel:string){
  await app.evaluate(({ipcMain},channel)=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const run=handlers.get(channel)
    handlers.set(channel,async(...args:unknown[])=>{
      handlers.set(channel,run)
      const result=await run(...args)
      await new Promise<void>(resolve=>Reflect.set(ipcMain,'resumeReply',resolve))
      return result
    })
  },channel)
  return async()=>{
    await expect.poll(()=>app.evaluate(({ipcMain})=>!!Reflect.get(ipcMain,'resumeReply'))).toBe(true)
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resumeReply')())
  }
}

async function add(p:Page,label:string,title:string){
  const input=p.getByPlaceholder(label+'…')
  await input.fill(title)
  await input.press('Enter')
}
async function setup(app:ElectronApplication,kind:string){
  const p=await app.firstWindow()
  if(kind==='Task')await add(p,'Add a task','A')
  else{
    await p.getByLabel('New goal').click()
    await add(p,'Add a goal','A')
    if(kind==='Step')await add(p,'Add step','A')
  }
  const field=p.getByLabel(kind+' name',{exact:true})
  await expect(field).toHaveValue('A')
  return {p,field}
}

for(const [kind,table,channel] of [
  ['Task','tasks','tasks:update'],['Goal','goals','goals:rename'],['Step','goal_steps','goals:renameStep']
]){
  test('R01 '+kind+' refresh after challenge and IME',async({},info)=>{
    const app=await launchDayFlow(info.outputPath('refresh'))
    try{
      const {p,field}=await setup(app,kind)
      const input=field.first()
      const alert=p.getByRole('alert')
      await input.fill('Unsent')
      await testSQL(app,"UPDATE "+table+" SET title='B'")
      await input.press('Enter')
      await expect(alert).toContainText('“B”')
      await expect(input).toHaveAttribute('title','B')
      await testSQL(app,"UPDATE "+table+" SET title='C'")
      await add(p,kind==='Task'?'Add a task':'Add step','Unrelated')
      await expect(input).toHaveAttribute('title','C')
      await expect(alert).toContainText('“B”')
      await input.focus()
      await input.dispatchEvent('compositionstart')
      await input.press('Enter')
      await input.press('Escape')
      await expect(input).toBeFocused()
      await expect(input).toHaveValue('Unsent')
      await input.dispatchEvent('compositionend')
      await input.blur()
      await expect(alert).toContainText('“B”')
      await input.press('Enter')
      await expect(alert).toContainText('“C”')
      await expect(input).toHaveValue('Unsent')
      await testSQL(app,"UPDATE "+table+" SET title='D' WHERE title='C'")
      await add(p,kind==='Task'?'Add a task':'Add step','Refresh again')
      await expect(input).toHaveAttribute('title','D')
      await input.press('Escape')
      await expect(input).toHaveValue('D')
      await expect(alert).toHaveCount(0)
    }finally{await app.close()}
  })

  test('R01 '+kind+' pins each retry to the displayed conflict',async({},info)=>{
    const app=await launchDayFlow(info.outputPath('retry'))
    try{
      const {p,field}=await setup(app,kind)
      const alert=p.getByRole('alert')
      const stored=()=>p.evaluate(async kind=>{
        if(kind==='Task'){
          const r=await window.dayflow['tasks:list']('2000-01-01','2099-01-01')
          if(r.ok)return r.data[0].title
        }else{
          const r=await window.dayflow['goals:list']()
          if(r.ok)return kind==='Goal'?r.data[0].title:r.data[0].steps[0].title
        }
        throw Error()
      },kind)
      const resume=await delay(app,channel)
      await field.fill('Draft')
      await testSQL(app,"UPDATE "+table+" SET title='B'")
      await field.press('Enter')
      await expect.poll(()=>app.evaluate(({ipcMain})=>!!Reflect.get(ipcMain,'resumeReply'))).toBe(true)
      expect(await stored()).toBe('B')
      await testSQL(app,"UPDATE "+table+" SET title='C'")
      await resume()
      await expect(alert).toContainText('“B”')
      await expect(field).toHaveAttribute('title','C')
      await expect(field).toHaveValue('Draft')
      await field.focus()
      await field.blur()
      expect(await stored()).toBe('C')
      await holdReads(p)
      await field.press('Enter')
      await pending(p,1)
      const after=await stored()
      console.log(kind,'after retry against B',after)
      expect(after).toBe('C')
      await expect(alert).toContainText('“C”')
      await expect(field).toHaveValue('Draft')
      await field.press('Enter')
      await pending(p,2)
      await release(p,1)
      await release(p)
      expect(await stored()).toBe('Draft')
      await expect(field).toHaveAttribute('title','Draft')
      await expect(alert).toHaveCount(0)

      await field.fill('Discard')
      await testSQL(app,"UPDATE "+table+" SET title='Latest'")
      await field.press('Enter')
      await pending(p,1)
      await release(p)
      await expect(field).toHaveValue('Discard')
      await field.press('Escape')
      await expect(field).toHaveValue('Latest')
      expect(await stored()).toBe('Latest')
    }finally{await app.close()}
  })
}

for(const mode of ['rename','check','twice','goal','goal-check','confirmed-late','external','external-goal','external-late','failed']){
  test('R02 delayed Step write then delete '+mode,async({},info)=>{
    const app=await launchDayFlow(info.outputPath('delete'))
    try{
      const {p,field}=await setup(app,'Step')
      const parent=['goal','goal-check','confirmed-late','external-goal'].includes(mode)
      const check=mode.includes('check')
      const read=()=>p.evaluate(async()=>{
        const r=await window.dayflow['goals:list']()
        if(!r.ok)throw Error()
        return r.data
      })
      const resume=await delay(app,check?'goals:setStepCompleted':'goals:renameStep')
      if(mode==='external')await testSQL(app,'UPDATE goal_steps SET completed_at_ms=123')
      if(mode==='external-goal')await testSQL(app,"UPDATE goals SET title='Unseen'")
      if(mode==='failed')await testSQL(app,"UPDATE goal_steps SET title='Other'")
      if(check)await p.getByRole('checkbox',{name:'A',exact:true}).click()
      else{
        await field.fill('Local')
        await field.press('Enter')
        if(mode==='twice'){
          await field.fill('Second')
          await field.press('Enter')
        }
      }
      await expect.poll(()=>app.evaluate(({ipcMain})=>!!Reflect.get(ipcMain,'resumeReply'))).toBe(true)
      if(parent){
        await p.getByRole('button',{name:'Delete goal',exact:true}).click()
        if(mode==='confirmed-late'){
          await resume()
          await expect(field).toHaveAttribute('title','Local')
        }
        await p.getByRole('dialog').getByText('Delete',{exact:true}).click()
      }else await p.getByLabel('Delete step').click()
      if(mode==='external-late')await testSQL(app,"UPDATE goal_steps SET title='Concurrent'")
      if(mode!=='confirmed-late')await resume()
      if(mode.startsWith('external')||mode==='failed'){
        await expect(p.getByRole('alert')).toContainText('changed')
        const [goal]=await read()
        if(mode==='external')expect(goal.steps[0]).toMatchObject({title:'Local',completedAtMs:123})
        if(mode==='external-goal')expect(goal).toMatchObject({title:'Unseen',steps:[{title:'Local'}]})
        if(mode==='external-late')expect(goal.steps[0].title).toBe('Concurrent')
        if(mode==='failed')expect(goal.steps[0].title).toBe('Other')
      }else{
        await expect.poll(read).toMatchObject(parent?[]:[{title:'A',steps:[],progress:0}])
        await expect(field).toHaveCount(0)
        await expect(p.getByRole('alert')).toHaveCount(0)
      }
    }finally{await app.close()}
  })
}

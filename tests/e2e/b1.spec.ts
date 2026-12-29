import {test,expect} from '@playwright/test'
import {launchSample,testSQL} from './fixtures'
import {launchDayFlow} from './window'

test.use({trace:'retain-on-failure',screenshot:'only-on-failure'})

test('duplicate launch must not open another planner',async({},info)=>{
  const profile=info.outputPath('primary')
  const first=await launchDayFlow(profile)
  try{
    await first.firstWindow()
    expect(await first.evaluate(({app})=>app.hasSingleInstanceLock())).toBe(true)
  }finally{await first.close()}
})

for(const change of ["notes='external'",'start_min=start_min+1']){
  test('stale event delete after '+change,async({},info)=>{
    const profile=info.outputPath('editor')
    let app=await launchSample(profile)
    try{
      const p=await app.firstWindow()
      const id='a0000000-0000-4000-8000-000000000001'
      await p.locator('.agenda [data-id="'+id+'"]').dblclick()
      await p.getByLabel('Notes').fill('Local draft')
      await testSQL(app,`UPDATE events SET ${change} WHERE id='${id}'`)
      const read=()=>app.evaluate(({app},key)=>{
        const SQLite=process.mainModule!.require('node:module').createRequire(app.getAppPath()+'/package.json')('better-sqlite3')
        const db=new SQLite(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true})
        try{return db.prepare('SELECT * FROM events WHERE id=?').get(key)}finally{db.close()}
      },id)
      const saved=await read()
      await p.getByText('Delete event',{exact:true}).click()
      await expect(p.locator('dialog [role=alert]')).toContainText(/changed|removed/)
      await expect(p.getByLabel('Notes')).toHaveValue('Local draft')
      expect(await read()).toEqual(saved)
      await app.close()
      app=await launchDayFlow(profile)
      await app.firstWindow()
      expect(await read()).toEqual(saved)
    }finally{await app.close()}
  })
}

for(const mode of ['rename','check','missing']){
  test('stale task '+mode,async({},info)=>{
    const app=await launchDayFlow(info.outputPath('task'))
    try{
      const p=await app.firstWindow()
      const add=p.getByPlaceholder('Add a task…')
      await add.fill('First')
      await add.press('Enter')
      const field=p.getByLabel('Task name',{exact:true})
      await expect(field).toHaveValue('First')
      if(mode==='rename'){
        await field.fill('My draft')
        await testSQL(app,"UPDATE tasks SET title='External'")
        await field.press('Enter')
      }else if(mode==='check'){
        await testSQL(app,'UPDATE tasks SET completed=1')
        await p.getByRole('checkbox',{name:'First'}).click()
      }else{
        await testSQL(app,'DELETE FROM tasks')
        await p.getByLabel('Delete task',{exact:true}).click()
      }
      await expect(p.getByRole('alert')).toContainText(/changed|removed/)
      if(mode==='rename'){
        await expect(p.getByRole('alert')).toContainText('External')
        await expect(field).toHaveValue('My draft')
        await expect(field).toHaveAttribute('title','External')
        await field.focus()
        await field.blur()
        await expect(field).toHaveValue('My draft')
        await field.press('Enter')
        await expect(field).toHaveAttribute('title','My draft')
        await expect(p.getByRole('alert')).toHaveCount(0)
      }else if(mode==='check')await expect(p.getByRole('checkbox',{name:'First'})).toBeChecked()
      else await expect(field).toHaveCount(0)
    }finally{await app.close()}
  })
}
test('old list cannot delete a rolled task',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('roll'))
  try{
    const p=await app.firstWindow()
    const add=p.getByPlaceholder('Add a task…')
    await add.fill('Carry')
    await add.press('Enter')
    await expect(p.getByLabel('Task name')).toHaveValue('Carry')
    const tomorrow=await app.evaluate(()=>{
      const now=Date.now()+86400000
      Date.now=()=>now
      return new Date(now).toLocaleDateString('sv-SE')
    })
    expect(await p.evaluate(()=>window.dayflow['tasks:rollover']())).toMatchObject({ok:true,data:{moved:1}})
    await p.getByLabel('Delete task',{exact:true}).click()
    await expect(p.getByRole('alert')).toContainText('changed')
    expect(await p.evaluate(day=>window.dayflow['tasks:list'](day,'2099-01-01'),tomorrow)).toMatchObject({data:[{title:'Carry',planDate:tomorrow}]})
  }finally{await app.close()}
})

for(const target of ['step','goal']){
  test('changed child prevents deleting '+target,async({},info)=>{
    const app=await launchDayFlow(info.outputPath('goals'))
    try{
      const p=await app.firstWindow()
      await p.getByLabel('New goal').click()
      for(const [label,text] of [['Add a goal','Parent'],['Add step','Child']]){
        const add=p.getByPlaceholder(label+'…')
        await add.fill(text)
        await add.press('Enter')
      }
      await expect(p.getByLabel('Step name')).toHaveValue('Child')
      if(target==='goal')await p.getByRole('button',{name:'Delete goal',exact:true}).click()
      await testSQL(app,"UPDATE goal_steps SET title='Changed'")
      if(target==='goal')await p.getByRole('dialog').getByText('Delete',{exact:true}).click()
      else await p.getByLabel('Delete step').click()
      await expect(p.getByRole('alert')).toContainText('changed')
      await expect(p.getByLabel('Step name')).toHaveValue('Changed')
    }finally{await app.close()}
  })
}

test('rapid edits use the submitted title and checkbox state while the first reply is held',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('rapid'))
  try{
    const p=await app.firstWindow()
    const add=p.getByPlaceholder('Add a task…')
    await add.fill('Start')
    await add.press('Enter')
    const field=p.getByLabel('Task name',{exact:true})
    const box=p.locator('.task-list input[type=checkbox]')
    await expect(field).toHaveValue('Start')
    await app.evaluate(({ipcMain})=>{
      const handlers=Reflect.get(ipcMain,'_invokeHandlers')
      const original=handlers.get('tasks:update')
      handlers.set('tasks:update',(...args:unknown[])=>{
        handlers.set('tasks:update',original)
        const result=original(...args)
        return new Promise(resolve=>Reflect.set(ipcMain,'ack',()=>resolve(result)))
      })
    })
    for(const name of ['Middle','Final']){
      await field.fill(name)
      await field.press('Enter')
    }
    await box.click()
    await box.click()
    const read=()=>p.evaluate(()=>window.dayflow['tasks:list']('2000-01-01','2099-01-01'))
    await expect.poll(read).toMatchObject({data:[{title:'Final',completed:false}]})
    await p.getByLabel('Delete task',{exact:true}).click()
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'ack')())
    await expect(field).toHaveCount(0)
    expect(await read()).toEqual({ok:true,data:[]})
    await expect(p.getByRole('alert')).toHaveCount(0)
  }finally{await app.close()}
})

test('guarded IPC rejects missing expectations, wrong identity and stale goal edits',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('ipc'))
  try{
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    const results=await p.evaluate(async()=>{
      const api=window.dayflow
      const goal=await api['goals:create']('Goal')
      if(!goal.ok)throw Error()
      const id=goal.data.id
      const saved=await api['goals:addStep'](id,'Step')
      if(!saved.ok)throw Error()
      const step=saved.data.steps[0]
      const event=await api['events:create']({title:'Event',notes:'',startMin:1,endMin:2})
      if(!event.ok)throw Error()
      const key=event.data.id
      const valid=[
        await api['goals:rename'](id,'Other','Goal'),
        await api['goals:renameStep'](id,step.id,'Updated','Step'),
        await api['goals:setStepCompleted'](id,step.id,true,false)
      ]
      const invalid=[
        await api['goals:rename'](id,'Stale','Goal'),
        await api['goals:renameStep'](id,step.id,'Old','Step'),
        await api['goals:setStepCompleted'](id,step.id,true,false),
        await api['events:update'](key,{notes:'unguarded'},{}),
        await api['events:delete'](key,{...event.data,id:crypto.randomUUID()}),
        await Reflect.apply(api['events:delete'],null,[key])
      ]
      return {valid:valid.map(r=>r.ok),invalid:invalid.map(r=>r.ok),goals:await api['goals:list'](),events:await api['events:list'](0,3)}
    })
    expect(results).toMatchObject({valid:[true,true,true],invalid:Array(6).fill(false),
      goals:{data:[{title:'Other',progress:100,steps:[{title:'Updated'}]}]},events:{data:[{title:'Event',notes:''}]}})
  }finally{await app.close()}
})

test('missing row leaves a recoverable rename draft after refresh',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('missing'))
  try{
    const p=await app.firstWindow()
    const add=p.getByPlaceholder('Add a task…')
    await add.fill('First')
    await add.press('Enter')
    const field=p.getByLabel('Task name',{exact:true})
    await field.fill('Unsent title')
    await testSQL(app,'DELETE FROM tasks')
    await field.press('Enter')
    await expect(field).toHaveCount(0)
    await expect(p.getByRole('alert')).toContainText('Unsent title')
  }finally{await app.close()}
})

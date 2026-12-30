import {test,expect,type ElectronApplication,type Page,type TestInfo} from '@playwright/test'
import {appendFileSync} from 'node:fs'
import {launchDayFlow} from './window'
import {snapshot} from './b21'
import {testSQL} from './fixtures'

test.use({trace:'retain-on-failure',screenshot:'only-on-failure'})
const day='2036-12-21', next='2036-12-22', later='2036-12-25'
const selected='.month [aria-pressed=true]'
const midnight=new Date(next+'T00:00:00')
const date=(app:ElectronApplication,d:string)=>app.evaluate((_,d)=>{Date.now=()=>Date.parse(d+'T12:00')},d)
const rows=(p:Page)=>p.evaluate(async()=>{
  const r=await window.dayflow['tasks:list']('2036-12-15','2036-12-31')
  if(!r.ok)throw Error()
  return r.data
})
const wake=(p:Page)=>p.evaluate(()=>{
  for(const name of ['focus','dayflow-resume','focus'])window.dispatchEvent(new Event(name))
})
type Call={ok:boolean,moved?:number,date?:string,lost?:boolean}
const calls=(app:ElectronApplication)=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'a05') as Call[])
async function record(app:ElectronApplication,p:Page,info:TestInfo){
  const view=await p.evaluate(()=>({
    now:new Date().toISOString(),selected:document.querySelector<HTMLElement>('.month [aria-pressed=true]')?.dataset.date,
    alert:document.querySelector('[role=alert]')?.textContent,
    names:[...document.querySelectorAll<HTMLInputElement>('.task-list .item-title')].map(e=>e.value)
  }))
  const {integrity,foreignKeys}=await snapshot(app)
  const report={view,calls:await calls(app),rows:await rows(p),integrity,foreignKeys}
  appendFileSync(info.outputPath('a05.jsonl'),JSON.stringify(report)+'\n')
  return report
}
async function start(app:ElectronApplication,lose=false){
  const p=await app.firstWindow()
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  await date(app,day)
  await p.clock.install({time:new Date(midnight.getTime()-60000)})
  await p.clock.pauseAt(new Date(midnight.getTime()-1000))
  await p.reload()
  await expect(p.locator(selected)).toHaveAttribute('data-date',day)
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  await p.evaluate(async day=>{
    const api=window.dayflow
    for(const title of ['One','Two','Done']){
      const r=await api['tasks:create']({planDate:day,title})
      if(!r.ok)throw Error()
      if(title==='Done'&&!(await api['tasks:setCompleted'](r.data.id,true,{planDate:day,completed:false})).ok)throw Error()
    }
    const startMin=Date.parse(day+'T09:00Z')/60000
    if(!(await api['events:create']({startMin,endMin:startMin+90,title:'Move',notes:''})).ok)throw Error()
    if(!(await api['tasks:recurring']({action:'create',date:day,planDate:day,title:'Weekly',days:[7]})).ok)throw Error()
  },day)
  await p.reload()
  await expect(p.locator('[data-task-id]')).toHaveCount(4)
  await rows(p)
  await app.evaluate(({ipcMain},lose)=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const original=handlers.get('tasks:rollover')
    const log:Call[]=[]
    Reflect.set(ipcMain,'a05',log)
    handlers.set('tasks:rollover',async(...args:unknown[])=>{
      const result=await original(...args)
      const lost=lose&&log.length===0
      log.push({ok:result.ok,...result.data,lost})
      if(lost)throw Error('Synthetic response loss')
      return result
    })
  },lose)
  return p
}
const block=(app:ElectronApplication)=>testSQL(app,"CREATE TRIGGER blocked BEFORE UPDATE ON tasks WHEN OLD.title='Two' BEGIN SELECT RAISE(ABORT,'stop'); END")
const unblock=(app:ElectronApplication)=>testSQL(app,'DROP TRIGGER blocked')
const advance=async(p:Page,ms:number)=>{
  await p.clock.runFor(ms)
  await rows(p)
  await p.evaluate(()=>new Promise<void>(r=>queueMicrotask(r)))
}
for(const failures of [1,2,3,4,0])test('A05 midnight failures '+failures,async({},info)=>{
  const profile=info.outputPath('clock')
  let app=await launchDayFlow(profile)
  try{
    const p=await start(app)
    const before=await rows(p)
    if(failures)await block(app)
    await date(app,next)
    await advance(p,1000)
    await record(app,p,info)
    expect(await calls(app)).toHaveLength(1)
    for(let i=0;i<Math.min(failures,3);i++){
      expect(await rows(p)).toEqual(before)
      if(i===failures-1)await unblock(app)
      if(failures!==1)await wake(p)
      await advance(p,[1000,3000,10000][i]-1)
      expect(await calls(app)).toHaveLength(i+1)
      await advance(p,1)
      const state=await record(app,p,info)
      expect(state.calls).toHaveLength(i+2)
    }
    if(failures===4){
      await wake(p)
      await advance(p,30000)
      expect(await calls(app)).toHaveLength(4)
      expect(await rows(p)).toEqual(before)
      await expect(p.getByRole('alert')).toContainText('Could not carry over unfinished tasks. Please retry.')
      await unblock(app)
      await p.getByRole('button',{name:'Retry',exact:true}).evaluate(button=>{
        for(let i=0;i<10;i++)(button as HTMLButtonElement).click()
      })
    }
    await expect(p.locator(selected)).toHaveAttribute('data-date',next)
    await expect(p.locator('.carry')).toHaveCount(2)
    await advance(p,16000)
    const saved=await record(app,p,info)
    expect(saved.calls.map(c=>c.ok)).toEqual([...Array(failures).fill(false),true])
    expect(saved.calls.at(-1)).toMatchObject({date:next,moved:2})
    expect(saved.view.names).toEqual(['One','Two'])
    expect(saved.view.alert).toBeUndefined()
    const moved=saved.rows.filter(r=>r.planDate===next)
    expect(moved.map(r=>r.id)).toEqual(before.filter(r=>!r.completed&&!r.repeat).map(r=>r.id))
    expect(moved.every(r=>r.originalDate===day)).toBe(true)
    expect(saved.rows.filter(r=>r.completed||r.repeat)).toEqual(before.filter(r=>r.completed||r.repeat))
    await app.close()
    app=await launchDayFlow(profile)
    expect(await rows(await app.firstWindow())).toEqual(saved.rows)
    await snapshot(app)
  }finally{await app.close()}
})


const browse=async(p:Page,d:string)=>{
  await p.locator('.month [data-date="'+d+'"]').evaluate(el=>(el as HTMLElement).click())
  await expect(p.locator(selected)).toHaveAttribute('data-date',d)
}
for(const burst of [false,true])test('A05 lost IPC after commit refreshes the already selected destination burst '+burst,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('lost'))
  try{
    const p=await start(app,true)
    await browse(p,next)
    await expect(p.locator('[data-task-id]')).toHaveCount(0)
    await date(app,next)
    await advance(p,1000)
    await expect(p.getByRole('alert')).toContainText('carry over')
    const committed=await record(app,p,info)
    expect(committed.calls).toEqual([{ok:true,moved:2,date:next,lost:true}])
    expect(committed.view.names).toEqual([])
    await advance(p,999)
    if(burst)await wake(p)
    else await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await advance(p,1)
    const recovered=await record(app,p,info)
    expect(recovered.calls.map(c=>c.moved)).toEqual([2,0])
    expect(recovered.rows).toEqual(committed.rows)
    await expect(p.locator('.carry')).toHaveCount(2)
    await expect(p.getByRole('alert')).toHaveCount(0)
  }finally{await app.close()}
})

for(const view of [day,'2036-12-18','2036-12-29'])test('A05 multi-day resume during recovery from '+view,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('wake'))
  try{
    const p=await start(app)
    if(view!==day)await browse(p,view)
    await block(app)
    await date(app,next)
    await advance(p,1000)
    await unblock(app)
    await date(app,later)
    await p.clock.setSystemTime(new Date(later+'T12:00:00'))
    await app.evaluate(({powerMonitor})=>{powerMonitor.emit('resume')})
    await wake(p)
    await advance(p,999)
    expect(await calls(app)).toHaveLength(1)
    await advance(p,1)
    await expect(p.locator(selected)).toHaveAttribute('data-date',view===day?later:view)
    const after=await record(app,p,info)
    expect(after.calls.map(c=>c.ok)).toEqual([false,true])
    expect(after.calls[1]).toMatchObject({date:later,moved:2})
    expect(after.rows.filter(t=>!t.repeat&&!t.completed).map(t=>[t.originalDate,t.planDate])).toEqual([[day,later],[day,later]])
  }finally{await app.close()}
})

test('A05 failed refresh after successful rollover only retries the read',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('read'))
  try{
    const p=await start(app)
    await browse(p,next)
    await expect(p.locator('[data-task-id]')).toHaveCount(0)
    await app.evaluate(({ipcMain})=>{
      const handlers=Reflect.get(ipcMain,'_invokeHandlers')
      const read=handlers.get('goals:list')
      handlers.set('goals:list',()=>{
        handlers.set('goals:list',read)
        return {ok:false,error:{code:'IPC',message:'Synthetic read failure'}}
      })
    })
    await date(app,next)
    await advance(p,1000)
    await expect(p.getByRole('alert')).toContainText('Could not refresh')
    await expect(p.getByRole('button',{name:'Retry',exact:true})).toHaveCount(0)
    await advance(p,20000)
    const committed=await record(app,p,info)
    expect(committed.calls).toHaveLength(1)
    expect(committed.calls[0]).toMatchObject({ok:true,moved:2})
    await p.getByRole('button',{name:'Reload'}).evaluate(b=>(b as HTMLElement).click())
    await expect(p.locator('.carry')).toHaveCount(2)
    await expect(p.getByRole('alert')).toHaveCount(0)
    expect(await calls(app)).toEqual(committed.calls)
  }finally{await app.close()}
})

for(const mode of ['event','dialog','ime'])test('A05 midnight protects '+mode,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('active'))
  try{
    const p=await start(app)
    await advance(p,200)
    const input=p.getByPlaceholder('Add a task…')
    if(mode==='event'){
      const box=(await p.locator('.fc .event').boundingBox())!
      const x=box.x+box.width/2,y=box.y+box.height/2
      const grid=(await p.locator('.fc-timegrid-slots tr').first().boundingBox())!
      await p.mouse.move(x,y)
      await p.mouse.down()
      await p.mouse.move(x,y+grid.height*2,{steps:8})
      await expect(p.locator('.fc-event-mirror time')).toHaveText('09:30 – 11:00')
    }else if(mode==='dialog'){
      await p.getByRole('button',{name:'Quick Input'}).evaluate(e=>(e as HTMLElement).click())
      await expect(p.locator('dialog[open]')).toBeVisible()
    }else{
      await input.focus()
      await input.dispatchEvent('compositionstart')
    }
    await date(app,next)
    await advance(p,3000)
    await wake(p)
    await expect(p.locator(selected)).toHaveAttribute('data-date',day)
    expect(await calls(app)).toEqual([])
    if(mode==='event'){
      await p.mouse.up()
      await advance(p,200)
      await expect(p.locator('.agenda time')).toHaveText('09:30 – 11:00')
    }else if(mode==='dialog'){
      await p.keyboard.press('Escape')
      await expect(p.locator('dialog[open]')).toHaveCount(0)
    }else{
      await p.keyboard.insertText('中文草稿')
      await input.dispatchEvent('compositionend')
      await advance(p,2000)
      await expect(input).toHaveValue('中文草稿')
      expect(await calls(app)).toEqual([])
      await input.press('Enter')
      await expect(p.locator('[data-task-id]')).toHaveCount(5)
    }
    await advance(p,2000)
    await expect(p.locator(selected)).toHaveAttribute('data-date',next)
    const result=await record(app,p,info)
    expect(result.calls).toHaveLength(1)
    if(mode==='ime')expect(result.view.names).toContain('中文草稿')
    if(mode==='event')expect((await snapshot(app)).events[0].start_min).toBe(Date.parse(day+'T09:30Z')/60000)
  }finally{await app.close()}
})

test('A05 held failure starts backoff at response and ignores duplicate signals',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('held'))
  try{
    const p=await start(app)
    await block(app)
    await app.evaluate(({ipcMain})=>{
      const handlers=Reflect.get(ipcMain,'_invokeHandlers')
      const run=handlers.get('tasks:rollover')
      handlers.set('tasks:rollover',async(...args:unknown[])=>{
        handlers.set('tasks:rollover',run)
        const result=await run(...args)
        return new Promise(resolve=>Reflect.set(ipcMain,'releaseA05',()=>resolve(result)))
      })
    })
    await date(app,next)
    await advance(p,1000)
    await wake(p)
    await advance(p,4321)
    expect(await calls(app)).toHaveLength(1)
    await unblock(app)
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'releaseA05')())
    await expect(p.getByRole('alert')).toContainText('Retrying')
    await wake(p)
    await advance(p,999)
    expect(await calls(app)).toHaveLength(1)
    await advance(p,1)
    await expect(p.locator('.carry')).toHaveCount(2)
    expect((await record(app,p,info)).calls.map(c=>c.ok)).toEqual([false,true])
  }finally{await app.close()}
})

test('A05 page exit cancels pending recovery',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('exit'))
  try{
    const p=await start(app)
    await block(app)
    await date(app,next)
    await advance(p,1000)
    await expect(p.getByRole('alert')).toContainText('Retrying')
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')))
    await unblock(app)
    await wake(p)
    await advance(p,30000)
    expect((await record(app,p,info)).calls.map(c=>c.ok)).toEqual([false])
  }finally{await app.close()}
})

const past='2036-12-19'
async function history(app:ElectronApplication){
  const p=await start(app)
  await p.clock.setSystemTime(new Date(day+'T12:00'))
  const id=await p.evaluate(async planDate=>{
    const api=window.dayflow
    const task=await api['tasks:create']({planDate,title:'Reopen'})
    if(!task.ok||!(await api['tasks:setCompleted'](task.data.id,true,{planDate,completed:false})).ok)throw Error()
    return task.data.id
  },past)
  await browse(p,past)
  await expect(p.locator('[data-task-id="'+id+'"] input[type=checkbox]')).toBeChecked()
  return p
}

// Hold only the first real handler's reply. Other requests, including the
// list refresh from saving a new task, remain free to complete.
async function holdFirst(app:ElectronApplication,p:Page,channel:string){
  await app.evaluate(({ipcMain},channel)=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const run=handlers.get(channel)
    handlers.set(channel,async(...args:unknown[])=>{
      handlers.set(channel,run)
      const result=await run(...args)
      if(!result.ok)throw Error('Gate requires a successful transaction or read')
      return new Promise(resolve=>Reflect.set(ipcMain,'releaseR01',()=>resolve(result)))
    })
  },channel)
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect.poll(()=>app.evaluate(({ipcMain})=>Reflect.has(ipcMain,'releaseR01'))).toBe(true)
  expect((await calls(app)).map(c=>c.moved)).toEqual([0])
  return async()=>{
    await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'releaseR01')())
    await rows(p)
  }
}
async function addPast(p:Page,title:string){
  const input=p.getByPlaceholder('Add a task…')
  await input.focus()
  await p.keyboard.insertText(title)
  await input.press('Enter')
  await expect.poll(async()=>(await rows(p)).some(r=>r.title===title)).toBe(true)
}

for(const mode of ['idle','ready','writing','committed','reading','reopen','burst']){
  test('B22-R01 historical save during '+mode,async({},info)=>{
    const profile=info.outputPath('history')
    let app=await launchDayFlow(profile)
    try{
      const p=await history(app)
      const original=await rows(p)
      const input=p.getByPlaceholder('Add a task…')
      const channel=mode==='reading'?'tasks:list':mode==='reopen'?'events:list':mode==='burst'?'goals:list':'tasks:rollover'
      const gated=mode!=='idle'&&mode!=='ready'
      const release=gated?await holdFirst(app,p,channel):undefined
      if(mode==='ready'||mode==='committed'){
        await input.focus()
        await p.keyboard.insertText('Late')
        if(mode==='committed')await release!()
        else await wake(p)
        await advance(p,2000)
        await expect(input).toHaveValue('Late')
        await input.press('Enter')
      }else if(mode==='reopen'){
        await p.getByRole('checkbox',{name:'Reopen'}).evaluate(el=>(el as HTMLElement).click())
      }else await addPast(p,'Late')
      const titles=mode==='burst'?['Late','Next','Last']:mode==='reopen'?['Reopen']:['Late']
      for(const title of titles.slice(1))await addPast(p,title)
      await expect.poll(async()=>(await rows(p)).filter(r=>titles.includes(r.title)&&!r.completed).length).toBe(titles.length)
      const pending=await record(app,p,info)
      const ids=titles.map(title=>pending.rows.find(t=>t.title===title)!.id)
      if(gated){
        await wake(p)
        await advance(p,2000)
        if(mode!=='committed'){
          expect(await calls(app)).toHaveLength(1)
          await release!()
        }
      }
      for(const ms of [1000,1000,1000,57000])await advance(p,ms)
      const saved=await record(app,p,info)
      expect(saved.view.selected).toBe(past)
      expect(saved.calls.map(c=>c.moved)).toEqual(gated?[0,titles.length]:[titles.length])
      expect(saved.rows.filter(t=>ids.includes(t.id)).map(t=>[t.id,t.planDate,t.originalDate,t.completed]))
        .toEqual(ids.map(id=>[id,day,past,false]))
      expect(saved.rows.filter(t=>!ids.includes(t.id))).toEqual(original.filter(t=>!ids.includes(t.id)))
      await expect(p.locator('[data-task-id]')).toHaveCount(mode==='reopen'?0:1)
      await browse(p,day)
      await expect(p.locator('.carry')).toHaveCount(titles.length)
      await app.close()
      app=await launchDayFlow(profile)
      expect(await rows(await app.firstWindow())).toEqual(saved.rows)
      await snapshot(app)
    }finally{await app.close()}
  })
}

test('B22-R01 historical work during backoff and exhaustion waits for manual recovery',async({},info)=>{
  const profile=info.outputPath('manual')
  let app=await launchDayFlow(profile)
  try{
    const p=await history(app)
    await block(app)
    await date(app,next)
    await p.clock.setSystemTime(new Date(next+'T12:00'))
    await advance(p,1000)
    const titles=['First','Second','Third','Exhausted']
    for(const [i,delay] of [1000,3000,10000,60000].entries()){
      await expect(p.getByRole('alert')).toContainText(i===3?'Please retry':'Retrying')
      await addPast(p,titles[i])
      await wake(p)
      await advance(p,delay-1)
      const state=await record(app,p,info)
      expect(state.calls.map(c=>c.ok)).toEqual(Array(i+1).fill(false))
      expect(state.rows.filter(t=>!t.completed&&t.planDate===past).map(t=>t.title)).toEqual(titles.slice(0,i+1))
      await advance(p,1)
    }
    await unblock(app)
    await date(app,later)
    await p.clock.setSystemTime(new Date(later+'T12:00'))
    await wake(p)
    await advance(p,5000)
    expect(await calls(app)).toHaveLength(4)
    await p.getByRole('button',{name:'Retry',exact:true}).evaluate(el=>{
      for(let n=0;n<10;n++)(el as HTMLElement).click()
    })
    await expect(p.getByRole('alert')).toHaveCount(0)
    await advance(p,60000)
    const saved=await record(app,p,info)
    expect(saved.calls.map(c=>c.ok)).toEqual([false,false,false,false,true])
    expect(saved.calls.at(-1)).toMatchObject({date:later,moved:6})
    expect(saved.view.selected).toBe(past)
    expect(saved.rows.filter(t=>t.planDate===later).map(t=>[t.title,t.originalDate]))
      .toEqual([...titles.map(title=>[title,past]),['One',day],['Two',day]])
    expect(saved.rows.filter(t=>t.completed).map(t=>[t.title,t.planDate])).toEqual([['Reopen',past],['Done',day]])
    await app.close()
    app=await launchDayFlow(profile)
    expect(await rows(await app.firstWindow())).toEqual(saved.rows)
    await snapshot(app)
  }finally{await app.close()}
})

test('B22-R01 consecutive saves after completion with no empty follow-up writes',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('after'))
  try{
    const p=await history(app)
    const release=await holdFirst(app,p,'goals:list')
    await release()
    await advance(p,1000)
    const titles=['Apple','Pear','Plum']
    for(const title of titles)await addPast(p,title)
    for(const delay of [1000,1000,1000,60000])await advance(p,delay)
    const saved=await record(app,p,info)
    const moves=saved.calls.map(c=>c.moved!)
    expect(moves[0]).toBe(0)
    expect(moves.slice(1).every(n=>n>0)).toBe(true)
    expect(moves.reduce((a,b)=>a+b,0)).toBe(3)
    expect(saved.rows.filter(r=>r.originalDate===past&&!r.completed).map(r=>[r.title,r.planDate]))
      .toEqual(titles.map(title=>[title,day]))
    expect(saved.view.selected).toBe(past)
    await expect(p.locator('[data-task-id]')).toHaveCount(1)
  }finally{await app.close()}
})

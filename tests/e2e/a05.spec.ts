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

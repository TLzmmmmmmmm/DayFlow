import {test,expect,type Page,type TestInfo,type ElectronApplication} from '@playwright/test'
import {appendFileSync} from 'node:fs'
import {log,snapshot,trace as gesture,watch,writes,label} from './b21'
import {testSQL,launchSample} from './fixtures'
import {launchDayFlow} from './window'
import {observe} from './resize-log'
import {drag,expectGridLayout} from './drag'

const a='a0000000-0000-4000-8000-000000000001'
const b='d0000000-0000-4000-8000-000000000001'
const block=(p:Page,id=a)=>p.locator('.event[data-id="'+id+'"]')
const row=(p:Page,id=a)=>p.locator('.agenda [data-id="'+id+'"]')
const time=(n:number)=>new Date(n*60000).toISOString().slice(11,16)
async function verify(p:Page,start:number,id=a,duration=120){
 const label=time(start)+' – '+time(start+duration)
 await expect(row(p,id).locator('time')).toHaveText(label)
 await expect(block(p,id).locator('time')).toHaveText(label)
 const saved=await p.evaluate(async ({id,start})=>{
   const result=await window.dayflow['events:list'](start,start+1)
   if(!result.ok)throw Error()
   const e=result.data.find(item=>item.id===id)
   return [e?.startMin,e?.endMin]
 },{id,start})
 expect(saved).toEqual([start,start+duration])
}

async function trace(p:Page,info:TestInfo,phase:string){
 const record=await p.evaluate(()=>({
   trace:Reflect.get(window,'resizeTrace')?.splice(0),
   decisions:Reflect.get(window,'dayflowDragProbe')?.splice(0),
   error:document.querySelector('[role=alert]')?.textContent
 }))
 appendFileSync(info.outputPath('r2.jsonl'),JSON.stringify({phase,...record})+'\n')
}
async function instrument(app:ElectronApplication,p:Page){
 await observe(app,p)
 await p.evaluate(()=>Reflect.set(window,'dayflowDragProbe',[]))
}

for(const [width,height,dpi,zoom] of [[1421,941,1,0],[1050,760,1.25,1],[1200,810,1.5,2]]){
 test('R2 snap, preview and repeated moves '+width,async({},info)=>{
  const profile=info.outputPath('snap')
  let app=await launchSample(profile)
  try{
   const p=await app.firstWindow()
   const cdp=await p.context().newCDPSession(p)
   await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpi,mobile:false})
   for(let i=0;i<zoom;i++)await p.getByRole('button',{name:'Zoom in'}).click()
   await expectGridLayout(p,zoom)
   await expect(block(p)).toBeVisible()
   await instrument(app,p)
   let start=Number(await row(p).getAttribute('data-start-min'))
   for(const [index,steps] of [1,2,-3,4,-4,3,-2,-1,8,-8].entries()){
    const lanes=p.locator('.fc-timegrid-slot-lane')
    const slot=Math.floor(start%1440/15)+[1,4,6,3,5,2,1,6,4,3][index]
    const r=(await lanes.nth(slot).boundingBox())!
    const box=(await block(p).boundingBox())!
    const x=box.x+box.width/2
    // Land near the opposite raw edge but within the same anchored snap.
    const y=steps>0?Math.ceil(r.y)+1:Math.floor(r.y+r.height)-1
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x,y+steps*r.height-Math.sign(steps)*r.height*.24,{steps:10})
    const mirror=p.locator('.fc-event-mirror .event')
    const expected=start+steps*15
    try{
     await expect(mirror.locator('time')).toHaveText(time(expected)+' – '+time(expected+120))
    }finally{await p.mouse.up();await trace(p,info,`release ${index}`)}
    await expect(mirror).toHaveCount(0)
    await trace(p,info,'step '+index)
    await verify(p,expected)
    start=expected
   }
   await app.close();app=await launchDayFlow(profile)
   await verify(await app.firstWindow(),start)
  }finally{await app.close()}
 })
}
for(const phase of ['before','during','release','after']){
 test('R2 prior acknowledgement '+phase,async({},info)=>{
  const profile=info.outputPath('rapid')
  let app=await launchSample(profile)
  try{
   const p=await app.firstWindow()
   await expect(block(p)).toBeVisible()
   await instrument(app,p)
   const start=Number(await row(p).getAttribute('data-start-min'))
   await app.evaluate(({ipcMain})=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const original=handlers.get('events:update')
    handlers.set('events:update',(...args:unknown[])=>{
     handlers.set('events:update',original)
     const result=original(...args)
     return new Promise(resolve=>Reflect.set(ipcMain,'resumeRange',()=>resolve(result)))
    })
   })
   const resume=()=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resumeRange')())
   await drag(p,block(p),.5,undefined,-9)
   await expect(block(p).locator('time')).toHaveText('09:30 – 11:30')
   await expect(row(p).locator('time')).toHaveText('09:00 – 11:00')
   if(phase==='before'){await resume();await verify(p,start+30)}
   if(phase==='release'){
    await p.exposeFunction('releaseAtUp',resume)
    await p.evaluate(()=>document.addEventListener('mouseup',()=>Reflect.get(window,'releaseAtUp')(),{once:true,capture:true}))
   }
   try{
    await drag(p,block(p),.75,async()=>{
     await expect(p.locator('.fc-event-mirror time')).toHaveText('10:15 – 12:15')
     if(phase==='during'){
      await resume()
      await expect(row(p).locator('time')).toHaveText('09:30 – 11:30')
     }
    },11)
    if(phase==='after'){
     await expect(block(p).locator('time')).toHaveText('10:15 – 12:15')
     await resume()
    }
    await verify(p,start+75)
    await expect(p.getByRole('alert')).toHaveCount(0)
   }finally{await trace(p,info,phase)}
   await app.close();app=await launchDayFlow(profile)
   await verify(await app.firstWindow(),start+75)
  }finally{await app.close()}
 })
}

for(const pattern of ['alternating','net','same','opposites']){
test(pattern==='alternating'?'R2 alternating targets and seeded random grabs':'B08 rapid '+pattern,async({},info)=>{
 const profile=info.outputPath('alternate')
 let app=await launchSample(profile)
 try{
  const p=await app.firstWindow()
  await expect(block(p)).toBeVisible()
  await watch(app,p)
  const day=(await p.locator('.month [aria-pressed=true]').getAttribute('data-date'))!
  const steps=[]
  const negative=pattern==='opposites'&&process.env.DAYFLOW_B08_CONTROL==='1'
  // Both real writes fail. An end-only oracle still sees the initial range.
  if(negative)await testSQL(app,"CREATE TRIGGER skip_pair BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'negative control'); END")
  const starts=[Number(await row(p).getAttribute('data-start-min')),Number(await row(p,b).getAttribute('data-start-min'))]
  let random=116
  const count=pattern==='alternating'?16:pattern==='opposites'?2:17
  for(let n=0;n<count;n++){
   random=(random*16807)%2147483647
   const i=pattern==='same'||pattern==='opposites'?0:n%2
   const delta=pattern==='alternating'?(n%4<2?1:-1):pattern==='net'?(n%4<2?.5:-.5):(n%2===0?1:-1)
   const target=block(p,i?b:a)
   const height=(await target.boundingBox())!.height
   await drag(p,target,delta,undefined,(random/2147483647-.5)*(height-16))
   const before=starts[i],duration=i?90:120
   starts[i]+=delta*60
   const data=await gesture(p)
   const up=data.events.find(e=>e.name==='mouseup')
   const record={sequence:n+1,id:i?b:a,before,duration,minutes:delta*60,expected:starts[i],
     preview:up?.preview,release:up,...data}
   log(info,record)
   steps.push(record)
  }
  await expect.poll(async()=>(await writes(app)).length).toBe(count)
  const calls=await writes(app)
  const timeline=steps.map((step,i)=>({...step,request:calls[i].args,result:calls[i].ok,
    rejection:calls[i].error??null,persisted:calls[i].persisted}))
  log(info,{timeline})
  if(negative){
    const final=(await snapshot(app)).events.find(e=>e.id===a)!
    expect(final.start_min).toBe(starts[0])
    expect(final.end_min).toBe(starts[0]+120)
    console.log('B08 control: end-only check passed',final.start_min,calls.map(c=>c.ok))
  }
  for(const step of timeline){
    const {sequence,id,before,expected,duration}=step
    const patch={startMin:expected,endMin:expected+duration}
    expect(step.result,'saved step '+sequence).toBe(true)
    expect(step.request).toEqual([id,patch,{startMin:before,endMin:before+duration}])
    expect(step.preview).toBe(label(day,expected,expected+duration))
    expect(step.events.find(e=>e.name==='mousedown')?.id).toBe(id)
    expect(step.decisions.some(d=>d.reason==='matched')).toBe(true)
    expect(step.persisted).toEqual({id,start_min:expected,end_min:expected+duration})
  }
  const saved=await snapshot(app)
  for(let i=0;i<2;i++){
   const active=await app.firstWindow()
   await verify(active,starts[0])
   await verify(active,starts[1],b,90)
   expect(await snapshot(app)).toEqual(saved)
   if(i===0){await app.close();app=await launchDayFlow(profile)}
  }
 }finally{await app.close()}
})

}

test('R2 scroll while pressed uses the final live grid',async({},info)=>{
 const profile=info.outputPath('scroll')
 let app=await launchSample(profile)
 try{
  const p=await app.firstWindow()
  await expect(block(p)).toBeVisible()
  await instrument(app,p)
  const scroller=p.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
  const top=await scroller.evaluate(el=>el.scrollTop)
  const end=await scroller.evaluate(el=>el.getBoundingClientRect().bottom-12)
  const start=Number(await row(p).getAttribute('data-start-min'))
  const box=(await block(p).boundingBox())!
  const x=box.x+box.width/2
  await p.mouse.move(x,box.y+box.height/2)
  await p.mouse.down()
  await p.mouse.move(x,end,{steps:10})
  await expect.poll(()=>scroller.evaluate(el=>el.scrollTop)).toBeGreaterThan(top+18)
  await p.mouse.move(x,end-100,{steps:6})
  const mirror=p.locator('.fc-event-mirror time')
  await expect(mirror).toBeVisible()
  const label=await mirror.innerText()
  await p.mouse.up()
  await trace(p,info,'autoscroll')
  const minute=Number(label.slice(0,2))*60+Number(label.slice(3,5))
  expect(minute).toBeGreaterThan(16*60)
  expect(minute%15).toBe(0)
  const next=start-540+minute
  await verify(p,next)
  await app.close();app=await launchDayFlow(profile)
  await verify(await app.firstWindow(),next)
 }finally{await app.close()}
})

for(const slots of [1,3])test(slots===1?'R2 one conflicting slot before mouseup is rejected exactly':'B12 three conflicting slots',async({},info)=>{
 const app=await launchSample(info.outputPath('conflict'))
 try{
  const p=await app.firstWindow()
  await instrument(app,p)
  const start=Number(await row(p).getAttribute('data-start-min'))
  const box=(await block(p).boundingBox())!
  const hour=(await p.locator('.fc-timegrid-slots tr').first().boundingBox())!.height*4
  await drag(p,block(p),1,async()=>{
   await app.evaluate(({BrowserWindow},point)=>{
    BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({type:'mouseMove',...point})
   },{x:Math.floor(box.x+box.width/2),y:Math.floor(box.y+box.height/2+hour*(1-slots/4))})
   await expect(p.locator('.fc-event-mirror time')).toHaveText(slots===1?'09:45 – 11:45':'09:15 – 11:15')
  })
  const decisions=await p.evaluate(()=>Reflect.get(window,'dayflowDragProbe'))
  const extra=await p.evaluate(()=>Reflect.get(window,'resizeTrace').filter((e:MouseEvent&{name:string})=>e.name==='mousemove'&&!e.buttons))
  await trace(p,info,slots+' slot interference')
  expect(extra.length).toBeGreaterThan(0)
  expect(decisions).toContainEqual(expect.objectContaining({reason:'delta-mismatch',expected:3600000,actual:slots===1?2700000:900000}))
  await expect(p.getByRole('alert')).toContainText('Drop position changed')
  await verify(p,start)
  expect(await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resizeCalls')
   .filter((v:{channel:string})=>v.channel==='events:update'))).toEqual([])
 }finally{await app.close()}
})

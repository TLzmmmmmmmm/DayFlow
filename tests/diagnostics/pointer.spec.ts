import {test,expect} from '@playwright/test'
import {appendFileSync} from 'node:fs'
import {seed} from '../e2e/fixtures'
import {launchDayFlow} from '../e2e/window'
import {observe} from '../e2e/resize-log'

// Separate from normal regression. Collect only the synthetic application's gesture.
test('R04 shared desktop pointer experiment',async({browserName},info)=>{
 expect(browserName).toBe('chromium')
 test.setTimeout(180000)
 const app=await launchDayFlow(info.outputPath('isolated'))
 try{
  const p=await app.firstWindow()
  await p.setViewportSize({width:1421,height:941})
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  const id='a0000000-0000-4000-8000-000000000001'
  const results:Record<string,number>={}
  for(let i=0;i<40;i++){
   const group=i%2?'extra':'standard'
   await seed(app)
   await p.getByLabel('Next day',{exact:true}).click()
   await expect(p.locator('.agenda-row')).toHaveCount(0)
   await p.getByLabel('Previous day',{exact:true}).click()
   await expect(p.locator('.agenda-row')).toHaveCount(6)
   const block=p.locator('.event[data-id="'+id+'"]')
   await expect(block.locator('time')).toHaveText('09:00 – 11:00')
   await p.waitForTimeout(180)
   await app.evaluate(({ipcMain})=>{
     const map=Reflect.get(ipcMain,'_invokeHandlers')
     if(!Reflect.has(ipcMain,'originals'))Reflect.set(ipcMain,'originals',new Map(map))
     for(const k of ['events:list','events:update'])map.set(k,Reflect.get(ipcMain,'originals').get(k))
   })
   await observe(app,p)
   await app.evaluate(({ipcMain})=>{Reflect.get(ipcMain,'resizeCalls').length=0})

   const plan=await block.evaluate(el=>{
     const box=el.getBoundingClientRect()
     const slots=[...document.querySelectorAll('.fc-timegrid-slot-lane')].map(e=>e.getBoundingClientRect().top)
     const x=box.x+box.width/2,y=box.y+box.height/2,hour=slots[40]-slots[36]
     if(Reflect.has(window,'points'))Reflect.get(window,'points').length=0
     const points:unknown[]=Reflect.get(window,'points')??[]
     if(!Reflect.has(window,'points')){Reflect.set(window,'points',points)
     for(const name of ['pointerdown','pointermove','pointerup','focus','blur'])window.addEventListener(name,e=>{
       const ev=e as PointerEvent
       points.push({name,t:Date.now(),x:ev.clientX,y:ev.clientY,buttons:ev.buttons,focus:document.hasFocus()})
     })
     }
     return {x,y,end:y+hour*5,hour,slots,dpr:devicePixelRatio,width:innerWidth,height:innerHeight,scroll:el.closest('.fc-scroller')?.scrollTop}
   })
   await p.mouse.move(plan.x,plan.y)
   await p.mouse.down()
   await p.mouse.move(plan.x,plan.end,{steps:18})
   if(group==='extra')await app.evaluate(({BrowserWindow},xy)=>{
     BrowserWindow.getAllWindows()[0].webContents.sendInputEvent({type:'mouseMove',...xy})
   },{x:Math.floor(plan.x),y:Math.floor(plan.end-plan.hour/4)})
   await p.mouse.up()
   await expect(p.locator('.fc-event-mirror')).toHaveCount(0)
   await p.waitForTimeout(200)
   const trace=await p.evaluate(()=>({events:Reflect.get(window,'resizeTrace'),points:Reflect.get(window,'points')}))
   const calls=await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resizeCalls'))
   const db=await app.evaluate(({app},key)=>{
     const req=process.mainModule!.require('node:module').createRequire(app.getAppPath()+'/package.json')
     const conn=new (req('better-sqlite3'))(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true,fileMustExist:true})
     try{return conn.prepare('SELECT start_min,end_min FROM events WHERE id=?').get(key)}
     finally{conn.close()}
   },id)
   const actual=db.start_min%1440
   expect(trace.events.find((v:{name:string})=>v.name==='mouseup')?.mounted).toBe(true)
   const k=group+'-'+actual
   results[k]=(results[k]??0)+1
   appendFileSync(info.outputPath('gestures.jsonl'),JSON.stringify({i,group,plan,trace,calls,db,actual})+'\n')
  }
  console.log('R04 RESULTS',JSON.stringify(results))
 }finally{await app.close()}
})

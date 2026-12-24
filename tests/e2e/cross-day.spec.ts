import {testSQL} from './fixtures'
import {holdReads,pending,release} from './read-gate'
import {test,expect,type Page,type ElectronApplication} from '@playwright/test'
import {writeFileSync} from 'node:fs'
import {launchDayFlow} from './window'
import {observe,capture} from './resize-log'
import {rows} from './r2-storage'
import {drag} from './drag'
import {bounds,localText} from '../../src/shared/civil'

const base=bounds('2026-12-23').startMin
async function open(app:ElectronApplication){
  const p=await app.firstWindow()
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  await p.addInitScript(()=>{ Date.now=()=>Date.parse('2026-12-23T12:00') })
  await p.reload()
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  return p
}
async function select(p:Page,offset:number){
  await p.locator('.month [data-date="2026-12-'+(23+offset)+'"]').click()
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
}
const cases:[string,number,number,number,number,number,string,number][]=[
  ['Title selected',1380,1500,0,-30,0,'body',0],
  ['Title unselected',1380,1500,0,-30,0,'body',0],
  ['Center unselected',1380,1500,0,-30,0,'body',0],
  ['Top',1380,1500,0,-30,0,'body',0],
  ['Bottom',1380,1500,1,30,0,'body',0],
  ['A',1380,1500,0,-30,0,'body',0],
  ['B',1380,1500,0,-120,1,'body',-8],
  ['C',1380,1500,1,120,0,'body',0],
  ['D',1380,1500,1,30,2,'body',8],
  ['E',1380,1500,0,-30,0,'start',0],
  ['F',1380,1500,1,30,0,'end',0],
  ['G',540,2100,0,30,0,'body',-120],
  ['H',540,3660,1,60,0,'body',0],
  ['I',1380,1500,0,-30,0,'body',8]
]
for(const [name,a,b,day,delta,zoom,kind,grab] of cases)test('U01 '+name+' existing cross-day '+kind,async({},info)=>{
  const profile=info.outputPath('profile')
  let app=await launchDayFlow(profile)
  try{
    let p=await open(app)
    const item=await p.evaluate(async([startMin,endMin])=>{
      const r=await window.dayflow['events:create']({title:'Night',notes:'Keep',startMin,endMin})
      if(!r.ok)throw Error()
      return r.data
    },[base+a,base+b])
    if(name==='I')await p.evaluate(id=>window.dayflow['events:update'](id,{completed:true},{completed:false}),item.id)
    await p.reload()
    await expect(p.locator('.agenda-row')).toHaveCount(1)
    if(day)await select(p,day)
    for(let i=0;i<zoom;i++)await p.getByLabel('Zoom in').click()
    const block=p.locator('.fc-event .event')
    await expect(block).toHaveCount(1)
    await p.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate((el,y)=>{el.scrollTop=y},day?0:100000)
    await p.waitForTimeout(200)
    if(!name.endsWith('unselected')){
      await block.click()
      await expect(p.locator('.chosen .fc-event-resizer')).toHaveCount(name==='H'?0:1)
    }
    await observe(app,p)
    await p.screenshot({path:info.outputPath('before.png')})
    const edge=name==='Top'||name==='Bottom'
    const target=name.startsWith('Title')?block.locator('strong b'):edge?p.locator('.fc-event.chosen'):kind==='body'?block:p.locator('.chosen .fc-event-resizer-'+kind)
    const offset=edge?((await target.boundingBox())!.height/2-2)*(day?1:-1):grab
    await drag(p,target,delta/60,async()=>{
      if(kind==='body'){
        const from=localText(base+a+delta).replace('T',' ')
        const to=localText(base+b+delta).replace('T',' ')
        await expect(p.locator('.move-preview')).toHaveText('Moving · '+from+' → '+to+' · '+(b-a)+' min')
        await expect(p.locator('.move-preview')).toBeVisible()
      }else await expect(p.locator('.move-preview')).toHaveCount(0)
      const feedback=await p.evaluate(()=>({
        mirror:document.querySelector('.fc-event-mirror .event')?.getAttribute('aria-label'),
        right:document.querySelector('.agenda time')?.textContent,
        movement:document.querySelector('.move-preview')?.textContent,
        segments:[...document.querySelectorAll('.fc-event .event')].map(el=>{
          const {top,bottom}=el.getBoundingClientRect()
          return {top,bottom}
        })
      }))
      writeFileSync(info.outputPath('feedback.json'),JSON.stringify(feedback))
      await p.screenshot({path:info.outputPath('moving.png')})
    },offset)
    await expect(p.locator('.move-preview')).toHaveCount(0)
    await p.waitForTimeout(250)
    const result=await capture(app,p,info,'gesture')
    const start=base+a+(kind==='end'?0:delta),end=base+b+(kind==='start'?0:delta)
    const saved=await rows(app)
    const views:{day:number,time:string,total:string|null|undefined,grid:(string|null)[][],agenda:(string|null|undefined)[][]}[]=[]
    async function scan(){
      for(let i=0;i<=Math.floor(b/1440);i++){
        await select(p,i)
        const left=base+i*1440
        const length=Math.max(0,Math.min(end,left+1440)-Math.max(start,left))
        const time=Math.floor(length/60)+'h '+String(length%60).padStart(2,'0')+'m'
        const read=await p.evaluate(()=>({
          grid:[...document.querySelectorAll('.fc-event .event')].map(el=>[el.getAttribute('data-id'),el.getAttribute('aria-label')]),
          agenda:[...document.querySelectorAll('.agenda [data-id]')].map(el=>[el.getAttribute('data-id'),el.querySelector('time')?.textContent]),
          total:document.querySelector('.scheduled strong')?.textContent
        }))
        views.push({day:i,...read,time})
      }
    }
    await scan()
    const trace=result.trace.filter((v:{name:string})=>!['mousemove','eventsSet'].includes(v.name))
    console.log(name,JSON.stringify({trace,saved,views}))
    writeFileSync(info.outputPath('days.json'),JSON.stringify({item,day,visible:[Math.max(item.startMin,base+day*1440),Math.min(item.endMin,base+(day+1)*1440)],kind,delta,saved,views}))
    expect(trace.filter((v:{name:string})=>v.name==='eventDrop'||v.name==='eventResize').map((v:{name:string})=>v.name)).toEqual([kind==='body'?'eventDrop':'eventResize'])
    expect(result.calls.filter((v:{channel:string})=>v.channel==='events:update').map((v:{args:unknown})=>v.args))
      .toEqual([[item.id,{startMin:start,endMin:end},{startMin:item.startMin,endMin:item.endMin}]])
    expect(saved).toEqual([{id:item.id,start_min:start,end_min:end,color_key:item.colorKey,completed:Number(name==='I'),notes:'Keep',title:'Night'}])
    await app.close()
    app=await launchDayFlow(profile)
    p=await open(app)
    expect(await rows(app)).toEqual(saved)
    await scan()
    const days=Math.floor(end/1440)-Math.floor(start/1440)
    const label=localText(start).slice(11)+' – '+localText(end).slice(11)+(days?' +'+days+'d':'')
    for(const v of views){
      expect(v.total).toBe(v.time)
      expect(v.grid).toEqual(v.time==='0h 00m'?[]:[[item.id,'Night '+label+' · Keep']])
      expect(v.agenda).toEqual(v.time==='0h 00m'?[]:[[item.id,label]])
    }
  }finally{await app.close()}
})

for(const scenario of ['J rapid','external conflict','refresh','write failure']){
  test('U01 cross-day '+scenario,async({},info)=>{
    const profile=info.outputPath('race')
    let app=await launchDayFlow(profile)
    try{
      let p=await open(app)
      await p.evaluate(async startMin=>{
        const r=await window.dayflow['events:create']({title:'Train',notes:'Stay',startMin,endMin:startMin+120})
        if(!r.ok)throw Error()
      },base+1380)
      await p.reload()
      const block=p.locator('.fc-event .event')
      await expect(block).toHaveCount(1)
      await p.locator('.fc-scroller:has(.fc-timegrid-slots)').last().evaluate(el=>{el.scrollTop=100000})
      await block.click()
      await observe(app,p)
      const [original]=await rows(app)
      let start=1380,end=1500
      if(scenario==='J rapid'){
        await app.evaluate(({ipcMain})=>{
          const map=Reflect.get(ipcMain,'_invokeHandlers')
          const original=map.get('events:update')
          map.set('events:update',(...args:unknown[])=>{
            const result=original(...args)
            map.set('events:update',original)
            return new Promise(resolve=>Reflect.set(ipcMain,'finish',()=>resolve(result)))
          })
        })
        await drag(p,block,-.5)
        await expect(block).toHaveAttribute('aria-label',/22:30 – 00:30/)
        // Start inside a slot. At an exact seam integer mouse rounding can
        // turn a one-slot movement into a two-slot release, correctly rejected.
        await drag(p,block,.25,undefined,-6)
        await capture(app,p,info,'second')
        await expect(block).toHaveAttribute('aria-label',/22:45 – 00:45/)
        await drag(p,p.locator('.chosen .fc-event-resizer-start'),-.25)
        await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'finish')())
        await expect(p.locator('.agenda time')).toHaveText('22:30 – 00:45 +1d')
        start=1350
        end=1485
      }else if(scenario==='external conflict'){
        await drag(p,block,-.5,()=>testSQL(app,'UPDATE events SET start_min=start_min-15'))
        await expect(p.getByRole('alert')).toBeVisible()
        start=1365
      }else if(scenario==='write failure'){
        await testSQL(app,"CREATE TRIGGER reject BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'blocked'); END")
        await drag(p,block,-.5)
        await expect(p.getByRole('alert')).toBeVisible()
        await testSQL(app,'DROP TRIGGER reject')
      }else{
        await holdReads(p)
        const field=p.getByPlaceholder('Add a task…')
        await field.fill('Refresh')
        await field.press('Enter')
        await pending(p,1)
        await drag(p,block,-.5,()=>release(p))
        const released=await capture(app,p,info,'released')
        // A remounted receiver is not a valid transfer in the single grid.
        if(released.trace.some((v:{name:string})=>v.name==='eventReceive')){
          expect(released.calls.filter((v:{channel:string})=>v.channel==='events:update')).toHaveLength(0)
          expect(await rows(app)).toEqual([original])
          await expect(block).toHaveAttribute('aria-label',/23:00 – 01:00/)
          await drag(p,block,-.5)
        }
        await pending(p,1)
        await release(p)
        start-=30
        end-=30
      }
      await capture(app,p,info,'race')
      const label=localText(base+start).slice(11)+' – '+localText(base+end).slice(11)+' +1d'
      const expected=[{...original,start_min:base+start,end_min:base+end}]
      for(let pass=0;pass<2;pass++){
        expect(await rows(app)).toEqual(expected)
        for(const [i,n] of [1440-start,end-1440].entries()){
          if(i && !pass && scenario==='refresh'){
            await p.getByLabel('Next day').click()
            await pending(p,1)
            await release(p)
          }else if(i)await select(p,i)
          await expect(p.locator('.agenda time')).toHaveText(label)
          await expect(p.locator('.fc-event .event')).toHaveAttribute('aria-label','Train '+label+' · Stay')
          await expect(p.locator('.scheduled strong')).toHaveText(Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m')
        }
        if(!pass){
          await app.close()
          app=await launchDayFlow(profile)
          p=await open(app)
        }
      }
    }finally{await app.close()}
  })
}

import {test,expect,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {drag} from './drag'
import {agenda,block,label,log,scroll,seed,snapshot,trace,verify,watch,writes} from './b21'

test.use({trace:'retain-on-failure',screenshot:'only-on-failure'})
const nextWeek=(p:Page,base:number)=>p.evaluate(async base=>{
  const r=await window.dayflow['events:list'](base+10080,base+11520)
  if(!r.ok)throw Error()
  return r.data
},base)

for(const mode of ['before','pressed','moving','release','after','triple','resize-last','resize-first','other','night','completed','fail','external','deleted','future','fast','resize-moving']){
  test('A02 delayed detach '+mode,async({},info)=>{
    const profile=info.outputPath('series')
    let app=await launchDayFlow(profile)
    try{
      const p=await app.firstWindow()
      const night=mode==='night',other=mode==='other'
      const {items,day,base}=await seed(p,[night?[1350,1500,1]:[540,660,1,Number(mode==='completed')],...(other?[[840,960,1]]:[])],mode==='future')
      const future=await nextWeek(p,base)
      const [first]=items
      if(night)await scroll(p).evaluate(el=>{el.scrollTop=100000})
      if(mode==='fail')await testSQL(app,"CREATE TRIGGER blocked BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT,'blocked'); END")
      await watch(app,p,true)
      const resume=()=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'resumeSeries')())
      const d=night?-30:30
      const resizeFirst=mode==='resize-first',resizeLast=mode==='resize-last'||mode==='resize-moving'
      let a=first.startMin+(resizeFirst?0:d),b=first.endMin+d
      const target=block(p,first.id)
      if(resizeFirst)await target.click()
      await drag(p,resizeFirst?p.locator('.chosen .fc-event-resizer-end'):target,d/60)
      await expect(target.locator('time')).toHaveText(label(day,a,b))
      await expect.poll(async()=>(await writes(app)).length).toBe(1)
      const [one]=await writes(app)
      expect(one.ok).toBe(mode!=='fail')
      const detached=one.item?.id
      if(mode==='external')await testSQL(app,'UPDATE events SET start_min=start_min+7,end_min=end_min+7')
      if(mode==='deleted')await testSQL(app,'DELETE FROM events')
      if(mode==='before'){
        await resume()
        await verify(p,detached!,day,a,b)
      }
      const id=other?items[1].id:mode==='before'?detached!:first.id
      const second=resizeLast?p.locator('.chosen .fc-event-resizer-end'):block(p,id)
      if(mode==='release'){
        await p.exposeFunction('atRelease',resume)
        await p.evaluate(()=>document.addEventListener('mouseup',()=>Reflect.get(window,'atRelease')(),{capture:true,once:true}))
      }
      if(other){a=items[1].startMin;b=items[1].endMin}
      a+=resizeLast?0:d
      b+=d
      const box=(await second.boundingBox())!
      const x=box.x+box.width/2,y=box.y+box.height/2
      const slot=(await p.locator('.fc-timegrid-slots tr').first().boundingBox())!.height
      await p.mouse.move(x,y)
      await p.mouse.down()
      const handoff=async()=>{
        await resume()
        await expect(agenda(p,detached!)).toHaveCount(1)
      }
      try{
        if(mode==='pressed')await handoff()
        await p.mouse.move(x,y+slot*d/15,{steps:mode==='fast'?1:10})
        if(mode!=='fast')await expect(p.locator('.fc-event-mirror time')).toHaveText(label(day,a,b))
        if(mode==='moving'||mode==='resize-moving')await handoff()
      }finally{await p.mouse.up()}
      if(mode==='triple'){
        for(const delta of [15,-30,15,45]){
          await drag(p,target,delta/60)
          a+=delta;b+=delta
          await expect(target.locator('time')).toHaveText(label(day,a,b))
        }
      }
      if(!['before','pressed','moving','resize-moving','release'].includes(mode))await resume()
      const failed=['fail','external','deleted'].includes(mode)
      try{
        await expect(p.locator('.save-state').first()).toHaveText(failed?'Save failed':'Saved')
        if(failed)await expect(p.getByRole('alert')).toBeVisible()
        else await expect.poll(async()=>(await writes(app)).length).toBe(mode==='triple'?6:2)
        const calls=await writes(app)
        const db=await snapshot(app)
        expect(await nextWeek(p,base)).toEqual(future)
        if(mode==='fail'){
          expect(calls).toHaveLength(1)
          expect(db.events).toEqual([])
          expect(db.states).toEqual([])
          expect(db.origins).toEqual([])
          await verify(p,first.id,day,first.startMin,first.endMin)
        }else{
          expect(db.states).toHaveLength(items.length)
          expect(db.events).toHaveLength(mode==='deleted'?0:items.length)
          expect(db.origins).toHaveLength(db.events.length)
          expect(calls.map(c=>c.channel)).toEqual(['events:series',...Array(mode==='triple'?5:1).fill(other?'events:series':'events:update')])
          if(!other)for(const [index,call] of calls.slice(1).entries()){
            const previous=calls[index].item!
            expect(call.args[0]).toBe(detached)
            expect(call.args[2]).toEqual({startMin:previous.startMin,endMin:previous.endMin})
          }
          if(failed){
            expect(calls[1].error?.code).toBe('EVENT_CONFLICT')
            if(mode==='external')await verify(p,detached!,day,first.startMin+d+7,first.endMin+d+7)
            else await expect(p.locator('.agenda [data-id],.fc-event .event')).toHaveCount(0)
          }else{
            expect(calls.every(c=>c.ok)).toBe(true)
            for(const [index,original] of items.entries()){
              const key=calls[index].item!.id
              expect(key).not.toBe(original.id)
              const start=other&&!index?original.startMin+d:a,end=other&&!index?original.endMin+d:b
              expect(db.origins).toContainEqual({event_id:key,series_id:original.id.split('@')[0],start:original.startMin})
              expect(db.events.find(e=>e.id===key)).toMatchObject({title:original.title,notes:original.notes,color_key:original.colorKey,
                completed:Number(original.completed),start_min:start,end_min:end})
              await verify(p,key,day,start,end)
              await expect(block(p,original.id)).toHaveCount(0)
            }
            await expect(p.getByRole('alert')).toHaveCount(0)
          }
        }
      }finally{log(info,{mode,items,calls:await writes(app),db:await snapshot(app),...await trace(p)})}
      const saved=await snapshot(app)
      await app.close()
      app=await launchDayFlow(profile)
      const next=await app.firstWindow()
      if(mode==='future')await next.getByLabel('Next day').click()
      if(mode==='fail')await verify(next,first.id,day,first.startMin,first.endMin)
      await expect(next.locator('.agenda [data-id]')).toHaveCount(mode==='fail'?1:saved.events.length)
      for(const e of saved.events)await verify(next,e.id,day,e.start_min,e.end_min)
      expect(await snapshot(app)).toEqual(saved)
      expect(await nextWeek(next,base)).toEqual(future)
      if(mode==='future'){
        const result=await next.evaluate(async id=>{
          const read=await window.dayflow['ends:read']({kind:'event',id})
          if(!read.ok)throw Error()
          return window.dayflow['ends:delete'](read.data)
        },first.id.split('@')[0])
        expect(result.ok).toBe(true)
        const removed=await snapshot(app)
        log(info,{removed})
        expect(removed.events).toEqual([])
        expect(removed.origins).toEqual([])
        expect(await nextWeek(next,base)).toEqual([])
      }
    }finally{await app.close()}
  })
}

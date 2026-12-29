import {expect,type Page,type ElectronApplication,type TestInfo} from '@playwright/test'
import {appendFileSync} from 'node:fs'
import {observe} from './resize-log'
import {expectGridLayout} from './drag'
import {eventTime,type ScheduleEvent} from '../../src/shared/schedule'
import {minute} from '../../src/shared/civil'

export const block=(p:Page,id:string)=>p.locator('.fc-event:not(.fc-event-mirror) .event[data-id="'+id+'"]')
export const agenda=(p:Page,id:string)=>p.locator('.agenda [data-id="'+id+'"]')
export const scroll=(p:Page)=>p.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
export const label=(day:string,a:number,b:number)=>eventTime({startMin:minute(a),endMin:minute(b)},day)
export const log=(info:TestInfo,data:unknown)=>appendFileSync(info.outputPath('gestures.jsonl'),JSON.stringify(data)+'\n')

export async function seed(p:Page,ranges:number[][],tomorrow=false){
  await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
  if(tomorrow)await p.getByLabel('Next day').click()
  const result=await p.evaluate(async ranges=>{
    const day=document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date!
    const base=Date.parse(day+'T00:00Z')/60000
    const items=[]
    for(const [i,[a,b,repeat,done]] of ranges.entries()){
      const draft={title:'Probe '+i,notes:'Keep '+i,startMin:base+a,endMin:base+b}
      const api=window.dayflow
      if(repeat){
        const days=[new Date(draft.startMin*60000).getUTCDay()||7]
        const r=await api['events:series']({action:'repeat',days,draft},day)
        if(!r.ok||!r.data.item)throw Error('repeat')
        let item=r.data.item
        if(done){
          const c=await api['events:series']({action:'complete',seed:item,done:true},day)
          if(!c.ok||!c.data.item)throw Error('complete')
          item=c.data.item
        }
        items.push(item)
      }else{
        const r=await api['events:create'](draft)
        if(!r.ok)throw Error('create')
        items.push(r.data)
      }
    }
    return {day,base,items}
  },ranges)
  await p.reload()
  if(tomorrow)await p.getByLabel('Next day').click()
  await expect(p.locator('.agenda [data-id]')).toHaveCount(ranges.length)
  await expectGridLayout(p)
  return result
}

export async function snapshot(app:ElectronApplication){
  return app.evaluate(async({app})=>{
    await new Promise<void>(resolve=>setImmediate(resolve))
    const load=process.mainModule!.require('node:module').createRequire(app.getAppPath()+'/package.json')
    const SQLite:typeof import('better-sqlite3')=load('better-sqlite3')
    const db=new SQLite(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true,fileMustExist:true})
    try{
      const integrity=db.pragma('integrity_check',{simple:true})
      if(integrity!=='ok'||(db.pragma('foreign_key_check') as unknown[]).length)throw Error('Integrity')
      return {integrity,foreignKeys:[],events:db.prepare('SELECT * FROM events ORDER BY id').all() as
        {id:string,title:string,notes:string,start_min:number,end_min:number,completed:number,color_key:number}[],
        origins:db.prepare('SELECT * FROM event_origins ORDER BY event_id').all() as {event_id:string,series_id:string,start:number}[],
        states:db.prepare('SELECT * FROM occurrence_state ORDER BY series_id,start').all()}
    }finally{db.close()}
  })
}

export async function watch(app:ElectronApplication,p:Page,delay=false){
  await observe(app,p)
  await app.evaluate(({app,ipcMain},delay)=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    const writes:unknown[]=[]
    Reflect.set(ipcMain,'b21',writes)
    for(const channel of ['events:series','events:update']){
      const run=handlers.get(channel)
      handlers.set(channel,async(sender:unknown,...args:unknown[])=>{
        const result=await run(sender,...args)
        const item=channel==='events:series'?result.data?.item:result.data
        const load=process.mainModule!.require('node:module').createRequire(app.getAppPath()+'/package.json')
        const db=new (load('better-sqlite3'))(app.getPath('userData')+'/dayflow-v2.sqlite',{readonly:true,fileMustExist:true})
        try{
          const persisted=db.prepare('SELECT id,start_min,end_min FROM events WHERE id=?').get(item?.id??(channel==='events:update'?args[0]:''))
          writes.push({channel,args,ok:result.ok,item,error:result.error,persisted,at:Date.now()})
        }finally{db.close()}
        if(delay&&channel==='events:series'){
          delay=false
          await new Promise<void>(resolve=>Reflect.set(ipcMain,'resumeSeries',resolve))
        }
        return result
      })
    }
  },delay)
}

export type Write={channel:string,args:unknown[],ok:boolean,item?:ScheduleEvent,error?:{code:string},persisted?:{id:string,start_min:number,end_min:number}}
export const writes=(app:ElectronApplication)=>app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'b21') as Write[])
export async function trace(p:Page){
  return p.evaluate(()=>({events:Reflect.get(window,'resizeTrace')?.splice(0) as
    {name:string,buttons:number,id:string,x:number,y:number,preview?:string}[],
    decisions:Reflect.get(window,'dayflowDragProbe')?.splice(0) as {reason:string,slot?:number,press?:number}[],
    alert:document.querySelector('[role=alert]')?.textContent}))
}
export async function verify(p:Page,id:string,day:string,a:number,b:number){
  await expect(block(p,id).locator('time')).toHaveText(label(day,a,b))
  await expect(agenda(p,id).locator('time')).toHaveText(label(day,a,b))
  await expect(agenda(p,id)).toHaveAttribute('data-start-min',String(a))
}

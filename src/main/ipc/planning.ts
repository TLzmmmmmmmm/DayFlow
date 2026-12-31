import {EndDates} from '../db/end-dates'
import {History,HistoryConflict} from '../db/history'
import {ordinaryTask,ordinaryEvent,goalSnapshot,stepSnapshot,seriesKey,seriesEnd} from '../../shared/schemas'
import {clipboard} from 'electron'
import {Contexts} from '../services/contexts'
import {calendarPrompt} from '../../shared/context'
import {RangeCapacity} from '../db/series'
import {Imports} from '../services/imports'
import {today,bounds} from '../../shared/civil'
import { ipcMain, type BrowserWindow } from 'electron'
import type Database from 'better-sqlite3'
import { z } from 'zod'
import { recurringTask,seriesCommand,dateRange, eventRange, taskDraft, eventDraft, patchFields, title, day, id } from '../../shared/schemas'
import { TitleConflict } from '../db/rows'
import { GoalConflict } from '../db/goal-repository'
import { EventConflict } from '../db/event-repository'
import { TaskConflict, OrderConflict } from '../db/task-repository'
import { PlanningService } from '../services/planning-service'

function validated<A extends unknown[], T>(schema: z.ZodType<A>, run: (...args:A) => T) {
  return (...args:A) => run(...schema.parse(args))
}

function handlers(db: Database.Database) {
  const service = new PlanningService(db)
  const ends=new EndDates(db)
  const history=new History(db)
  const contexts=new Contexts(db)
  const range=z.strictObject({from:day,to:day})
  const query=range.extend({notes:z.boolean(),purpose:z.enum(['planning','analysis','calendar'])})
  const imports=new Imports(db)
  const key = z.literal('timeFormat')
  const format = z.enum(['12h','24h'])
  return {
    'history:preview':validated(z.tuple([day]),date=>history.preview(date)),
    'history:cancel':validated(z.tuple([id]),token=>history.cancel(token)),
    'history:commit':validated(z.tuple([day,id]),(date,token)=>history.commit(date,token)),
    'preferences:get':validated(z.tuple([]),()=>contexts.get()),
    'preferences:save':validated(z.tuple([z.string()]),s=>contexts.save(s)),
    'context:summary':validated(z.tuple([query]),q=>{
      const {counts,token}=contexts.build(q)
      return {counts,token}
    }),
    'context:copy':validated(z.tuple([query,z.string()]),async(q,token)=>{
      const result=contexts.build(q)
      if(result.token!==token)return false
      await clipboard.writeText(result.text)
      return true
    }),
    'prompt:copy':validated(z.tuple([range]),r=>clipboard.writeText(calendarPrompt(r))),
    'import:inspect': validated(z.tuple([z.string()]),raw=>imports.inspect(raw)),
    'import:commit': validated(z.tuple([z.string(),z.string(),z.record(z.string().regex(/^[1-9]\d*$/),z.strictObject({basis:z.string(),action:z.enum(['skip','create'])}))]),
      (raw,token,choices)=>imports.commit(raw,token,choices)),
    'tasks:rollover': validated(z.tuple([]),()=>service.write(s=>{
      const date=today()
      return {date,moved:s.tasks.rollover(date)}
    })),
    'tasks:recurring':validated(z.tuple([recurringTask]),cmd=>service.write(s=>s.tasks.recurring(cmd))),
    'tasks:list': validated(dateRange,(a,b) => service.lists.tasks.list(a,b)),
    'tasks:create': validated(z.tuple([taskDraft]),draft => service.write(s => s.tasks.create(draft))),
    'tasks:update': validated(z.tuple([id,taskDraft.pick({title:true}),taskDraft]),(k,p,e) => service.write(s => s.tasks.update(k,p,e))),
    'tasks:delete': validated(z.tuple([id,ordinaryTask]),(k,e) => service.write(s => s.tasks.delete(k,e))),
    'tasks:setCompleted': validated(z.tuple([id,z.boolean(),ordinaryTask.pick({planDate:true,completed:true})]),(k,v,e) => service.write(s => s.tasks.setCompleted(k,v,e))),
    'tasks:reorder': validated(z.tuple([day,z.array(id),z.array(id)]),
      (d,ids,expected) => service.write(s => s.tasks.reorder(d,ids,expected))),
    'ends:delete':validated(z.tuple([seriesEnd]),seed=>ends.remove(seed)),
    'ends:list':validated(z.tuple([]),()=>ends.list()),
    'ends:read':validated(z.tuple([seriesKey]),key=>db.transaction(()=>ends.read(key))()),
    'ends:save':validated(z.tuple([seriesEnd,day.nullable()]),(seed,date)=>ends.save(seed,date)),
    'events:today': validated(z.tuple([]),()=>today()),
    'events:series': validated(z.tuple([seriesCommand,day]),(command,date)=>service.write(s=>{
      const item=s.events.series(command)
      const {startMin,endMin}=bounds(date)
      return {item,events:s.events.list(startMin,endMin)}
    })),
    'events:list': validated(eventRange,(a,b) => service.lists.events.list(a,b)),
    'events:create': validated(z.tuple([eventDraft]),d => service.write(s => s.events.create(d))),
    'events:update': validated(z.tuple([id,patchFields,patchFields]),(...args) => service.write(s => s.events.update(args[0],args[1],args[2]))),
    'events:delete': validated(z.tuple([id,ordinaryEvent]),(k,e) => service.write(s => s.events.delete(k,e))),
    'goals:list': validated(z.tuple([]),() => service.lists.goals.list()),
    'goals:create': validated(z.tuple([title]),name => service.write(s => s.goals.create(name))),
    'goals:delete': validated(z.tuple([id,goalSnapshot]),(k,e) => service.write(s => s.goals.delete(k,e))),
    'goals:rename': validated(z.tuple([id,title,title]),(k,name,e) => service.write(s => s.goals.rename(k,name,e))),
    'goals:addStep': validated(z.tuple([id,title]),(g,name) => service.write(s => s.goals.addStep(g,name))),
    'goals:renameStep': validated(z.tuple([id,id,title,title]),(g,k,name,e) => service.write(s => s.goals.renameStep(g,k,name,e))),
    'goals:removeStep': validated(z.tuple([id,id,stepSnapshot]),(g,k,e) => service.write(s => s.goals.removeStep(g,k,e))),
    'goals:setStepCompleted': validated(z.tuple([id,id,z.boolean(),z.boolean()]),(g,k,v,e) => service.write(s => s.goals.setStepCompleted(g,k,v,e))),
    'settings:get': validated(z.tuple([key]),k => {
      const value = db.prepare('SELECT value_json FROM settings WHERE key=?').pluck().get(k)
      return value ? format.parse(JSON.parse(String(value))) : null
    }),
    'settings:set': validated(z.tuple([key,format]),(k,v) => {
      db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(k,JSON.stringify(v))
    })
  }
}

export type Handlers = ReturnType<typeof handlers>

export function registerPlanning(win:BrowserWindow, trusted:string, db:Database.Database) {
  for (const [channel,run] of Object.entries(handlers(db))) {
    ipcMain.handle(channel,async(event,...args:unknown[]) => {
      if (win.isDestroyed() || event.sender !== win.webContents ||
          event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== trusted) {
        return {ok:false,error:{code:'DENIED',message:'Untrusted sender.'}}
      }
      try {
        return {ok:true,data:await Reflect.apply(run,undefined,args)}
      } catch (error) {
        if(error instanceof HistoryConflict)return {ok:false,error:{code:'HISTORY_CONFLICT',message:'History changed. Review the new counts and confirm again.'}}
        if(error instanceof RangeCapacity)return {ok:false,error:{code:'CAPACITY',message:'More than 20,000 events or tasks. Use a smaller range.'}}
        if (error instanceof TitleConflict) {
          return {ok:false,error:{code:'TITLE_CONFLICT',currentTitle:error.current,
            message:'Title changed to “'+error.current+'”. Review it, then press Enter to retry or Esc to discard.'}}
        }
        if (error instanceof TaskConflict) {
          return {ok:false,error:{code:'TASK_CONFLICT',message:'Task changed or was removed. Review the list and try again.'}}
        }
        if (error instanceof GoalConflict) {
          return {ok:false,error:{code:'GOAL_CONFLICT',message:'Goal or steps changed or were removed. Review the latest values and try again.'}}
        }
        if (error instanceof EventConflict) {
          return {ok:false,error:{code:'EVENT_CONFLICT',message:'Event changed or was removed. Copy your draft and reopen the event to review the latest values.'}}
        }
        if (error instanceof OrderConflict) {
          return {ok:false,error:{code:'ORDER_CONFLICT',message:'The list changed. Check its order and try again.'}}
        }
        const invalid = error instanceof z.ZodError
        return {ok:false,error:{
          code: invalid ? 'INVALID' : 'STORAGE',
          message: invalid ? 'Invalid planning data.' : 'Could not access local data. Please retry.'
        }}
      }
    })
  }
}

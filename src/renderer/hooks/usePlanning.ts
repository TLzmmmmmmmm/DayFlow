import {progressPercent} from '../../shared/progress'
import type {SeriesCommand,TaskCommand} from '../../shared/schemas'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { DateTime } from 'luxon'
import type { Goal, GoalStep, Task, Result } from '../../shared/types'
import type { EventDraft, ScheduleEvent } from '../../shared/schedule'
import { bounds, today } from '../../shared/civil'
import { latestOnly } from './latest'

const rangeConflict = 'Event time changed. Check the latest schedule and drag again.'

interface Snapshot { fullyLoaded:boolean, day:string, tasks:Task[], events:ScheduleEvent[], goals:Goal[] }
type Commit<T> = (data:Snapshot,value:T) => Snapshot

function upsert<T extends {id:string}>(rows:T[], value:T) {
  return rows.some(row => row.id === value.id)
    ? rows.map(row => row.id === value.id ? value : row)
    : [...rows,value]
}

const taskSaved:Commit<Task> = (data,task) => task.planDate === data.day
  ? {...data,tasks:upsert(data.tasks,task)}
  : data
const goalSaved:Commit<Goal> = (data,goal) => ({...data,goals:upsert(data.goals,goal)})

export function usePlanning(date: DateTime<true>) {
  const api = window.dayflow
  const [data,setData] = useState<Snapshot>()
  const [failedDay,setFailedDay] = useState<string>()
  const [pendingWrites,setPendingWrites] = useState(0)
  const [lastWrite,setLastWrite] = useState('')
  const feedbackEpoch = useRef(0)
  const [timeError,setTimeError] = useState('')
  const [error,setError] = useState<{message:string,titleId?:string}>()
  const [selected,setSelected] = useState<string>()
  const current = useRef(date)
  const [requests] = useState(() => latestOnly<Snapshot>())
  const acknowledgements = useRef(Promise.resolve())
  const day = date.toISODate()

  const refresh = useCallback((canApply?:()=>boolean) => requests.run(async () => {
    const selectedDate = current.current
    const day = selectedDate.toISODate()
    const {startMin,endMin} = bounds(day)
    const [tasks,events,goals] = await Promise.all([
      api['tasks:list'](day,selectedDate.plus({days:1}).toISODate()),
      api['events:list'](startMin,endMin),
      api['goals:list']()
    ])
    if (!tasks.ok || !events.ok || !goals.ok) throw new Error()
    return {fullyLoaded:true,day,tasks:tasks.data,events:events.data,goals:goals.data}
  }, snapshot => {
    if(canApply&&!canApply())return
    setFailedDay(undefined)
    setData(snapshot)
  }, () => {
    setFailedDay(current.current.toISODate())
  }), [api,requests])

  useLayoutEffect(() => {
    current.current = date
    setSelected(undefined)
    setFailedDay(undefined)
    void refresh()
    return requests.cancel
  },[date,refresh,requests])

  // Dispatch immediately, consume acknowledgements in submission order. An unrelated
  // refresh can be superseded without losing the entity confirmed by SQLite.
  const save = useCallback(<T,>(request:Promise<Result<T>>, commit:Commit<T>, draft?:{id:string,name:string}) => {
    requests.cancel()
    const epoch = feedbackEpoch.current
    setPendingWrites(n => n+1)
    const response = request.catch(():Result<T> =>
      ({ok:false,error:{code:'IPC',message:'Lost connection to DayFlow.'}}))
    const acknowledged = acknowledgements.current.then(async () => {
      const result = await response
      setPendingWrites(n => n-1)
      // Only the success label expires. Always process the actual transaction.
      if (!result.ok) setLastWrite('Save failed')
      else if (epoch === feedbackEpoch.current) setLastWrite('Saved')
      requests.cancel()
      if (!result.ok) {
        // The refreshed list may no longer contain the input (rollover or removal).
        setError({titleId:draft?.id,message:draft
          ? result.error.message+' Unsaved title “'+draft.name+'”.'
          : result.error.message})
      } else {
        if(draft)setError(previous=>previous?.titleId===draft.id ? undefined : previous)
        const activeDay = current.current.toISODate()
        setData(previous => commit(previous ?? {fullyLoaded:false,day:activeDay,tasks:[],events:[],goals:[]},result.data))
      }
      void refresh()
      return result
    })
    acknowledgements.current = acknowledged.then(() => undefined)
    return acknowledged
  },[requests,refresh])

  // Goal confirmations can exist before the first successful full read.
  const visible = data?.fullyLoaded && data.day === day ? data : undefined
  async function refreshAfterRollover(canApply:()=>boolean){
    // Editing can start while the snapshot is in flight. Defer only the read,
    // never repeat a committed write on a read failure.
    let deferred=false
    await refresh(()=>{
      deferred=!canApply()
      return !deferred
    })
    return !deferred
  }
  function reload() {
    setFailedDay(undefined)
    return refresh()
  }
  const readError = failedDay === day
  async function saveTask(request:Promise<Result<Task>>){
    const result=await save(request,taskSaved)
    if(result.ok && !result.data.completed && result.data.planDate<today())
      window.dispatchEvent(new Event('dayflow-overdue-task'))
    return result
  }
  // A blur can submit a rename just before the delete click. Carry forward only
  // fields submitted here, never unrelated changes returned in the database row.
  type PendingTask = {patch:Partial<Pick<Task,'title'|'completed'>>, result:Promise<Result<Task>>}
  const taskWrites=useRef(new Map<string,Set<PendingTask>>())
  function track(task:Task,write:PendingTask) {
    const writes=taskWrites.current.get(task.id) ?? new Set<PendingTask>()
    taskWrites.current.set(task.id,writes)
    writes.add(write)
    return write.result.finally(()=>{
      writes.delete(write)
      if(!writes.size)taskWrites.current.delete(task.id)
    })
  }
  async function removeTask(task:Task) {
    const expected={...task}
    for(const write of [...taskWrites.current.get(task.id) ?? []]) {
      const result=await write.result
      if(!result.ok)return result
      Object.assign(expected,write.patch)
    }
    return save(api['tasks:delete'](task.id,expected),view =>
      ({...view,tasks:view.tasks.filter(t => t.id !== task.id)}))
  }
  function discardTitle(id:string) {
    setError(previous=>previous?.titleId===id ? undefined : previous)
  }

  type GoalWrite = {goalId:string,result:Promise<Result<Goal>>} & (
    {stepId?:string,title:string} | {stepId:string,done:boolean}
  )
  const goalWrites=useRef(new Set<GoalWrite>())
  function trackGoal(write:GoalWrite) {
    goalWrites.current.add(write)
    return write.result.finally(()=>goalWrites.current.delete(write))
  }

  // Freeze the pending set when the user opens the confirmation, not when
  // they confirm it. Replies can arrive while the dialog is still open.
  function prepareRemoval(goal:Goal,target?:GoalStep) {
    const writes=[...goalWrites.current].filter(w=>w.goalId===goal.id &&
      (!target || w.stepId===target.id))
    let title=goal.title
    for(const w of writes)if(!w.stepId && 'title' in w)title=w.title
    async function remove() {
      const steps=goal.steps.map(step=>({...step}))
      for(const write of writes) {
        const result=await write.result
        if(!result.ok)return result
        if(!write.stepId)continue
        const step=steps.find(s=>s.id===write.stepId)
        if(!step)continue // An unseen addition must still fail the full comparison.
        if('title' in write)step.title=write.title
        else {
          // SQLite assigns the timestamp. Never adopt the rest of a returned
          // Step or Goal, which can include unrelated external edits.
          const saved=result.data.steps.find(s=>s.id===step.id)
          if(!saved || (saved.completedAtMs!==null)!==write.done) {
            setError({message:'Step changed or was removed. Review the list and try again.'})
            void refresh()
            return
          }
          step.completedAtMs=saved.completedAtMs
        }
      }
      if(target) {
        const expected=steps.find(s=>s.id===target.id)!
        return save(api['goals:removeStep'](goal.id,target.id,expected),goalSaved)
      }
      const expected={...goal,title,steps,progress:progressPercent(steps)}
      return save(api['goals:delete'](goal.id,expected),view =>
        ({...view,goals:view.goals.filter(item => item.id !== goal.id)}))
    }
    return {title,count:goal.steps.length,remove}
  }

  const eventSaved:Commit<ScheduleEvent> = (view,event) => {
    const {startMin,endMin} = bounds(view.day)
    const events = upsert(view.events,event)
      .filter(item => item.startMin < endMin && item.endMin > startMin)
      .sort((a,b) => a.startMin-b.startMin || a.id.localeCompare(b.id))
    return {...view,events}
  }
  function series(command:SeriesCommand) {
    return save(api['events:series'](command,day),(view,result)=>
      view.day===day?{...view,events:result.events}:view
    ).then(result=>result.ok?{ok:true as const,data:result.data.item}:result)
  }
  function saveEvent(draft:EventDraft,seed?:ScheduleEvent,days:number[]=[],endDate?:string) {
    if(days.length)return series({action:'repeat',draft,days,seed,endDate:endDate||null})
    if(seed?.repeat)return series({action:'edit',draft,seed})
    if (!seed) return save(api['events:create'](draft),eventSaved)
    // Compare against what opened the dialog, never the latest React snapshot.
    // The repository merges with the current row inside the write transaction.
    const patch:Partial<EventDraft> = {}
    const expected:Partial<EventDraft> = {}
    const compare = <K extends keyof EventDraft,>(field:K) => {
      if (draft[field] !== seed[field]) {
        patch[field] = draft[field]
        expected[field] = seed[field]
      }
    }
    compare('title')
    compare('notes')
    compare('startMin')
    compare('endMin')
    return save(api['events:update'](seed.id,patch,expected),eventSaved)
  }
  function deleteEvent(id:string,seed=visible?.events.find(item=>item.id===id)) {
    if(seed?.repeat)return series({action:'delete',seed})
    if(!seed)return Promise.resolve({ok:false as const,error:{code:'EVENT_CONFLICT',message:'Event changed or was removed.'}})
    return save(api['events:delete'](id,seed),view =>
      ({...view,events:view.events.filter(event => event.id !== id)}))
  }
  function onRangeChange(original:ScheduleEvent,startMin:number,endMin:number) {
    setTimeError('')
    setError(previous => previous?.message === rangeConflict ? undefined : previous)
    if(original.repeat){
      const draft={title:original.title,notes:original.notes,startMin,endMin}
      return series({action:'edit',seed:original,draft}).then(result=>{
        if(result.ok && current.current.toISODate()===day){
          setSelected(id=>id===original.id?result.data?.id:id)
        }
        return result
      })
    }
    const expected = {startMin:original.startMin,endMin:original.endMin}
    const request = api['events:update'](original.id,{startMin,endMin},expected).then(result => {
      if (result.ok || result.error.code !== 'EVENT_CONFLICT') return result
      return {ok:false as const,error:{...result.error,
        message:rangeConflict}}
    })
    return save(request,eventSaved)
  }
  function recurring(cmd:TaskCommand){
    return save(api['tasks:recurring'](cmd),(view,tasks)=>view.day===day?{...view,tasks}:view)
  }
  function reorder(ids:string[],snapshot:Task[],date:string) {
    if(snapshot.some(t=>t.repeat)||visible?.tasks.some(t=>t.repeat)){
      return recurring({action:'order',ids,expected:snapshot,planDate:day,date})
    }
    const expected = snapshot.map(task => task.id)
    return save(api['tasks:reorder'](day,ids,expected),view => {
      if (view.day !== day) return view
      const positions = new Map(ids.map((id,i) => [id,i]))
      const tasks = view.tasks.map(t => ({...t,sortOrder:positions.get(t.id) ?? t.sortOrder}))
      return {...view,tasks:tasks.sort((a,b) => a.sortOrder-b.sortOrder)}
    })
  }
  return {
    afterHistory:()=>{
      setSelected(undefined)
      setData(undefined)
      setLastWrite('')
      return reload()
    },
    refresh:reload,refreshAfterRollover,writing:pendingWrites>0,
    status:pendingWrites ? 'Saving…' : lastWrite,
    error:error?.message || timeError || (visible && readError ? 'Could not refresh local data. Reload to check the latest state.' : ''),
    dismiss:() => { setError(undefined); setTimeError(''); if (visible) setFailedDay(undefined) },
    series,saveEvent,deleteEvent,
    calendar: {
      complete:(event:ScheduleEvent,done:boolean)=>event.repeat?series({action:'complete',seed:event,done}):save(api['events:update'](event.id,{completed:done},{completed:!done}),eventSaved),
      events:visible?.events ?? [],selected:visible?.events.some(e => e.id===selected) ? selected : undefined,
      setSelected,onRangeChange,reportTimeError:setTimeError,
      clearSaved:() => {
        feedbackEpoch.current++
        setLastWrite(previous => previous === 'Saved' ? '' : previous)
      } },
    checklist: {
      tasks:visible?.tasks ?? [],date:day,
      ready:Boolean(visible), loadFailed:!visible && readError, reload,
      add:(title:string) => visible && current.current.toISODate() === day
        ? saveTask(api['tasks:create']({title,planDate:day}))
        : Promise.resolve({ok:false as const,error:{code:'NOT_READY',message:'Load tasks first.'}}),
      rename:(task:Task,name:string,title:string) => track(task,{
        patch:{title:name},
        result:save(api['tasks:update'](task.id,{title:name},{title,planDate:task.planDate}),taskSaved,{id:task.id,name})
      }),
      remove:removeTask,
      check:(task:Task,value:boolean) => track(task,{
        patch:{completed:value},
        result:saveTask(api['tasks:setCompleted'](task.id,value,{planDate:task.planDate,completed:!value}))
      }),
      reorder,recurring,discardTitle
    },
    goals:data?.goals ?? [],
    goalActions: {
      prepareRemoval,discardTitle,
      create:(name:string) => save(api['goals:create'](name),goalSaved),
      rename:(key:string,name:string,expected:string) => trackGoal({
        goalId:key,title:name,result:save(api['goals:rename'](key,name,expected),goalSaved,{id:key,name})
      }),
      addStep:(g:string,name:string) => save(api['goals:addStep'](g,name),goalSaved),
      renameStep:(g:string,k:string,name:string,expected:string) => trackGoal({
        goalId:g,stepId:k,title:name,result:save(api['goals:renameStep'](g,k,name,expected),goalSaved,{id:k,name})
      }),
      removeStep:(goal:Goal,step:GoalStep) => prepareRemoval(goal,step).remove(),
      check:(g:string,k:string,value:boolean) => trackGoal({
        goalId:g,stepId:k,done:value,result:save(api['goals:setStepCompleted'](g,k,value,!value),goalSaved)
      })
    }
  }
}

export type Planning = ReturnType<typeof usePlanning>

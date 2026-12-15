import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { DateTime } from 'luxon'
import type { Goal, Task, Result } from '../../shared/types'
import type { ScheduleEvent } from '../../shared/schedule'
import { dayRange } from '../../shared/time'
import { latestOnly } from './latest'

interface Snapshot { day:string, tasks:Task[], events:ScheduleEvent[], goals:Goal[] }

export function usePlanning(date: DateTime<true>) {
  const api = window.dayflow
  const [data,setData] = useState<Snapshot>()
  const [error,setError] = useState('')
  const [selected,setSelected] = useState<string>()
  const current = useRef(date)
  const [requests] = useState(() => latestOnly<Snapshot>())
  const day = date.toISODate()

  const refresh = useCallback(() => requests.run(async () => {
    const date = current.current
    const day = date.toISODate()
    const {startMs,endMs} = dayRange(day,date.zoneName)
    const [tasks,events,goals] = await Promise.all([
      api['tasks:list'](day,date.plus({days:1}).toISODate()),
      api['events:list'](startMs,endMs),
      api['goals:list']()
    ])
    if (!tasks.ok || !events.ok || !goals.ok) throw new Error()
    return {day,tasks:tasks.data,events:events.data,goals:goals.data}
  },setData,() => setError('Could not load local data. Please retry.')), [api,requests])

  useLayoutEffect(() => {
    current.current = date
    void refresh()
    return requests.cancel
  },[date,refresh,requests])

  // Send individual commands in submission order. Never save a renderer snapshot.
  async function save<T>(request:Promise<Result<T>>) {
    requests.cancel()
    let result:Result<T>
    try { result = await request }
    catch { result = {ok:false,error:{code:'IPC',message:'Lost connection to DayFlow.'}} }
    if (!result.ok) setError(result.error.message)
    await refresh()
    return result
  }
  const undo = useCallback(() => {
    setError('')
    void save(api['planning:undo']())
  },[api,refresh,requests])
  const visible = data?.day === day ? data : undefined
  function onRangeChange(id:string,startAtMs:number,endAtMs:number) {
    setSelected(id)
    void save(api['events:update'](id,{startAtMs,endAtMs}))
  }
  return {
    undo,error,dismiss:() => setError(''),refresh,
    calendar: { events:visible?.events ?? [],selected,setSelected,onRangeChange },
    checklist: {
      tasks:visible?.tasks ?? [],date:day,
      add:(title:string) => save(api['tasks:create']({title,planDate:day})),
      rename:(key:string,name:string) => save(api['tasks:update'](key,{title:name})),
      remove:(key:string) => save(api['tasks:delete'](key)),
      check:(key:string,value:boolean) => save(api['tasks:setCompleted'](key,value)),
      reorder:(ids:string[]) => save(api['tasks:reorder'](day,ids))
    },
    goals:data?.goals ?? [],
    goalActions: {
      create:(name:string) => save(api['goals:create'](name)),
      rename:(key:string,name:string) => save(api['goals:rename'](key,name)),
      addStep:(g:string,name:string) => save(api['goals:addStep'](g,name)),
      renameStep:(g:string,k:string,name:string) => save(api['goals:renameStep'](g,k,name)),
      removeStep:(g:string,k:string) => save(api['goals:removeStep'](g,k)),
      check:(g:string,k:string,value:boolean) => save(api['goals:setStepCompleted'](g,k,value))
    }
  }
}

export type Planning = ReturnType<typeof usePlanning>

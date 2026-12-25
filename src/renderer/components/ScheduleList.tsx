import {useLayoutEffect,useRef} from 'react'
import { RepeatIcon, NoteIcon, PanelAdd } from './EventDetails'
import {appearance} from '../../shared/schedule'
import {Completion} from './TitleFields'
import { crossesDay,eventTime, type ScheduleEvent } from '../../shared/schedule'

type Props = {
  date:string
  selection:number
  complete:(item:ScheduleEvent,done:boolean)=>Promise<import('../../shared/types').Result<unknown>>
  create: () => void
  edit: (id:string) => void
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({date,selection,events,complete,selected, setSelected,create,edit}: Props) {
  const list=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=list.current
    const row=box?.querySelector('.agenda-row:has([aria-pressed=true])')
    if(!box||!row)return
    const area=box.getBoundingClientRect(), rect=row.getBoundingClientRect()
    if(rect.top<area.top)box.scrollTop+=Math.floor(rect.top-area.top)
    else if(rect.bottom>area.bottom)box.scrollTop+=Math.ceil(rect.bottom-area.bottom)
  },[selected,selection])
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule<PanelAdd label="New event" add={create}/></h3>
    <div ref={list} className="agenda-items">
    {events.map(item =>
      <div key={item.id} className={'agenda-row '+appearance(item)}>
        <Completion name={'Complete '+item.title+(crossesDay(item)?' '+eventTime(item,date):'')} done={item.completed} save={done=>complete(item,done)}/>
        <button data-id={item.id} data-cross-day={crossesDay(item)||undefined}
        data-start-min={item.startMin} data-end-min={item.endMin}
        title={crossesDay(item)||item.repeat||item.notes.trim()?undefined:item.title+' '+eventTime(item,date)} onDoubleClick={() => edit(item.id)}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><div className="agenda-title"><span>{item.title}</span><RepeatIcon item={item}/><NoteIcon notes={item.notes}/></div>
        <time>{eventTime(item,date)}</time>
      </button></div>
    )}
    {!events.length && <p>No events</p>}
    </div>
  </section>
}

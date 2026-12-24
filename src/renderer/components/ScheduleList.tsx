import { NoteIcon, PanelAdd } from './EventDetails'
import {appearance} from '../../shared/schedule'
import {Completion} from './TitleFields'
import { eventTime, type ScheduleEvent } from '../../shared/schedule'

type Props = {
  duration?:number
  complete:(item:ScheduleEvent,done:boolean)=>Promise<import('../../shared/types').Result<unknown>>
  create: () => void
  edit: (id:string) => void
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({events, duration,complete,selected, setSelected,create,edit}: Props) {
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule<PanelAdd label="New event" add={create}/></h3>
    <div className="scheduled">Scheduled Time <strong>{duration===undefined?'—':Math.floor(duration/60)+'h '+String(duration%60).padStart(2,'0')+'m'}</strong></div>
    {events.map(item =>
      <div key={item.id} className={'agenda-row '+appearance(item)}>
        <Completion name={'Complete '+item.title} done={item.completed} save={done=>complete(item,done)}/>
        <button data-id={item.id}
        data-start-min={item.startMin} data-end-min={item.endMin}
        title={item.notes.trim()?undefined:item.title+' '+eventTime(item)} onDoubleClick={() => edit(item.id)}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><div className="agenda-title"><span>{item.title}</span><NoteIcon notes={item.notes}/></div>
        <time>{eventTime(item)}</time>
      </button></div>
    )}
    {!events.length && <p>No events</p>}
  </section>
}

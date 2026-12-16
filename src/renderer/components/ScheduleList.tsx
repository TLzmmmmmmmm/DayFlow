import { NoteIcon, PanelAdd } from './EventDetails'
import { DateTime } from 'luxon'
import { eventTime, type ScheduleEvent } from '../../shared/schedule'

function repeatedOffset(ms:number) {
  const time = DateTime.fromMillis(ms)
  return time.getPossibleOffsets().length > 1 ? time.toFormat("HH:mm 'UTC'ZZ") : ''
}

type Props = {
  create: () => void
  edit: (id:string) => void
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({events, selected, setSelected,create,edit}: Props) {
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule<PanelAdd label="New event" add={create}/></h3>
    {events.map(item =>
      <button key={item.id} data-id={item.id} className={item.category}
        data-start-ms={item.startAtMs} data-end-ms={item.endAtMs}
        title={item.notes.trim()?undefined:item.title+' '+eventTime(item)} onDoubleClick={() => edit(item.id)}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><div className="agenda-title"><span>{item.title}</span><NoteIcon notes={item.notes}/></div>
        <time>{eventTime(item)}</time>
        {[item.startAtMs,item.endAtMs].map(repeatedOffset).filter(Boolean).map(text =>
          <small key={text} className="fold-offset">{text}</small>)}
      </button>
    )}
    {!events.length && <p>No events</p>}
  </section>
}

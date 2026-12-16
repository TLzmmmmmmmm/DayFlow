import { eventTime, type ScheduleEvent } from '../../shared/schedule'

type Props = {
  create: () => void
  edit: (id:string) => void
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({events, selected, setSelected,create,edit}: Props) {
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule<button className="new-event" aria-label="New event" onClick={create}>＋</button></h3>
    {events.map(item =>
      <button key={item.id} data-id={item.id} className={item.category}
        data-start-ms={item.startAtMs} data-end-ms={item.endAtMs}
        title={item.title+' '+eventTime(item)} onDoubleClick={() => edit(item.id)}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><span>{item.title}</span><time>{eventTime(item)}</time>
      </button>
    )}
    {!events.length && <p>No events</p>}
  </section>
}

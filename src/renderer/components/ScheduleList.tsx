import { eventTime, type ScheduleEvent } from '../../shared/schedule'

type Props = {
  events: ScheduleEvent[]
  selected?: string
  setSelected: (id: string) => void
}

export function ScheduleList({events, selected, setSelected}: Props) {
  return <section className="agenda panel">
    <h3><span>▣</span>Schedule</h3>
    {events.map(item =>
      <button key={item.id} data-id={item.id} className={item.category}
        data-start-ms={item.startAtMs} data-end-ms={item.endAtMs}
        aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}>
        <i/><span>{item.title}</span><time>{eventTime(item)}</time>
      </button>
    )}
    {!events.length && <p>No events</p>}
  </section>
}

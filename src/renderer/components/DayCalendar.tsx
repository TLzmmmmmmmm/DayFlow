import { useLayoutEffect, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import { eventTime, type ScheduleEvent } from '../../shared/schedule'

const plugins = [timeGridPlugin, interactionPlugin]
const icons = { study: '◫', work: '‹/›', personal: '♨', health: '↔', project: '◇', other: '○' }

type Props = { date: string, events: ScheduleEvent[], zoom: number }

export function DayCalendar({ date, events, zoom }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  const hour = Math.max(26, Math.ceil(height / 17 * Math.pow(1.25, zoom)))
  return <div className="calendar" ref={container} style={{ '--hour': hour + 'px' } as React.CSSProperties}>
    {height > 0 && <FullCalendar key={date + ':' + hour}
      plugins={plugins} initialView="timeGridDay" initialDate={date}
      headerToolbar={false} dayHeaders={false} allDaySlot={false}
      height="100%" scrollTime="07:00" nowIndicator
      nowIndicatorClassNames={arg => arg.isAxis ? [] : ['now']}
      slotDuration="01:00" slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      slotEventOverlap={false} eventMinHeight={22} eventShortHeight={24}
      events={events.map(event => ({
        id: event.id, start: event.startAtMs, end: event.endAtMs, title: event.title,
        classNames: [event.category], extendedProps: { item: event }
      }))}
      eventContent={({event}) => {
        const item: ScheduleEvent = event.extendedProps.item
        const label = event.title + ' ' + eventTime(item)
        return <div className="event" data-id={event.id} title={label}>
          <span aria-hidden="true">{icons[item.category]}</span>
          <strong>{event.title}</strong><time>{eventTime(item)}</time>
        </div>
      }}
    />}
  </div>
}

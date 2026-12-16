import { useLayoutEffect, useRef, useState } from 'react'
import type { EventChangeArg } from '@fullcalendar/core'
import { matchesRelease, resizeOrigin } from './resize-guard'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import { eventTime, type ScheduleEvent } from '../../shared/schedule'

const plugins = [timeGridPlugin, interactionPlugin]
const icons = { study: '◫', work: '‹/›', personal: '♨', health: '↔', project: '◇', other: '○' }

type Props = {
  create: (start:string,end?:string) => void
  edit: (id:string) => void
  date: string
  events: ScheduleEvent[]
  zoom: number
  selected?: string
  setSelected: (id: string) => void
  onRangeChange: (id: string, startAtMs: number, endAtMs: number) => void
}

export function DayCalendar({ date, events, zoom, selected, setSelected, onRangeChange,create,edit }: Props) {
  const origin = useRef<ReturnType<typeof resizeOrigin>>(undefined)
  const container = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  function commit({ event, oldEvent, revert }: EventChangeArg, moving: boolean) {
    if (!event.start || !event.end || event.end <= event.start) return revert()
    const start = event.start.getTime()
    // A body drag preserves elapsed time even when local clocks change.
    const end = moving && oldEvent.start && oldEvent.end
      ? start + (oldEvent.end.getTime() - oldEvent.start.getTime())
      : event.end.getTime()
    onRangeChange(event.id, start, end)
  }
  // Match the 15-minute hit grid so centered drags stay on their intended snap.
  const hour = Math.max(26, Math.ceil(height / 17 * Math.pow(1.25, zoom)))
  return <div className="calendar" ref={container}
    onDoubleClick={e => {
      const key = (e.target as Element).closest('.fc-event')?.querySelector<HTMLElement>('[data-id]')?.dataset.id
      if (key) edit(key)
    }}
    onMouseDownCapture={e => {
      origin.current = resizeOrigin(e.currentTarget,e.target,e.clientX,e.clientY)
    }}
    onTouchStartCapture={e => {
      const touch = e.changedTouches[0]
      origin.current = resizeOrigin(e.currentTarget,e.target,touch.clientX,touch.clientY)
    }} style={{ '--hour': hour + 'px' } as React.CSSProperties}>
    {height > 0 && <FullCalendar key={date + ':' + hour}
      plugins={plugins} initialView="timeGridDay" initialDate={date}
      headerToolbar={false} dayHeaders={false} allDaySlot={false}
      height="100%" scrollTime="07:00" nowIndicator
      nowIndicatorClassNames={arg => arg.isAxis ? [] : ['now']}
      slotDuration="00:15" slotLabelInterval="01:00" slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
      editable eventResizableFromStart snapDuration="00:15" dragRevertDuration={0}
      selectable selectMinDistance={5}
      dateClick={arg => create(arg.dateStr.slice(0,16))}
      select={arg => {
        arg.view.calendar.unselect()
        create(arg.startStr.slice(0,16),arg.endStr.slice(0,16))
      }}
      eventClick={({event}) => setSelected(event.id)}
      eventDrop={change => commit(change, true)}
      eventResize={change => {
        const press = origin.current
        origin.current = undefined
        const item = events.find(row => row.id === change.event.id)
        if (!matchesRelease(press,change,item)) return change.revert()
        commit(change, false)
      }}
      slotEventOverlap={false} eventMinHeight={1} eventShortHeight={24}
      events={events.map(event => ({
        id: event.id, start: event.startAtMs, end: event.endAtMs, title: event.title,
        classNames: event.id === selected ? [event.category, 'chosen'] : [event.category], extendedProps: { item: event }
      }))}
      eventContent={({event}) => {
        const item: ScheduleEvent = { ...event.extendedProps.item, startAtMs: event.start!.getTime(), endAtMs: event.end!.getTime() }
        const label = event.title + ' ' + eventTime(item)
        return <div className="event" data-id={event.id} title={label}>
          <span aria-hidden="true">{icons[item.category]}</span>
          <strong>{event.title}</strong><time>{eventTime(item)}</time>
        </div>
      }}
    />}
  </div>
}

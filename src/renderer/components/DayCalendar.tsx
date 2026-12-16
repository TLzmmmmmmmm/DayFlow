import { NoteIcon } from './EventDetails'
import { DateTime } from 'luxon'
import { useLayoutEffect, useRef, useState } from 'react'
import type { EventChangeArg } from '@fullcalendar/core'
import { matchesDrop, matchesRelease, gestureOrigin, wall } from './resize-guard'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import { eventTime, type ScheduleEvent } from '../../shared/schedule'

const plugins = [timeGridPlugin, interactionPlugin]
const icons = { study: '◫', work: '‹/›', personal: '♨', health: '↔', project: '◇', other: '○' }

function repeated(ms:number) {
  return DateTime.fromMillis(ms).getPossibleOffsets().length > 1
}

// FullCalendar has a single row per local minute. A second occurrence can be
// normalized to the first, or even yield a null end for a backward wall range.
function needsOffsetRow(item:ScheduleEvent) {
  if (wall(item.endAtMs) <= wall(item.startAtMs)) return true
  return [item.startAtMs,item.endAtMs].some(ms =>
    DateTime.fromMillis(ms).getPossibleOffsets().some(candidate => candidate.toMillis() < ms))
}

function offsetLabel(ms:number) {
  return DateTime.fromMillis(ms).toFormat("HH:mm 'UTC'ZZ")
}

type Props = {
  create: (start:string,end?:string) => void
  edit: (id:string) => void
  date: string
  events: ScheduleEvent[]
  zoom: number
  selected?: string
  setSelected: (id: string) => void
  reportTimeError: (message:string) => void
  onRangeChange: (original: ScheduleEvent, startAtMs: number, endAtMs: number) => Promise<{ok:boolean}>
}

export function DayCalendar({ date, events, zoom, selected, setSelected, onRangeChange,create,edit,reportTimeError }: Props) {
  const day = DateTime.fromISO(date)
  const fall = day.plus({days:1}).offset < day.offset
  // FullCalendar needs the last attempted range for a second gesture while
  // IPC is pending. Never promote a preview into the shared database snapshot.
  const [previews,setPreviews] = useState<Map<string,Pick<ScheduleEvent,'startAtMs'|'endAtMs'>>>(new Map())
  const displayed = events.map(item => {
    const range = previews.get(item.id)
    return range ? {...item,...range} : item
  })
  const offsetRows:ScheduleEvent[] = []
  const gridRows:ScheduleEvent[] = []
  for (const item of displayed) {
    if (needsOffsetRow(item)) offsetRows.push(item)
    else gridRows.push(item)
  }
  const origin = useRef<ReturnType<typeof gestureOrigin>>(undefined)
  const pending = useRef(new Map<string,Promise<{ok:boolean}>>())
  const container = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height))
    observer.observe(container.current!)
    return () => observer.disconnect()
  }, [])
  function commit({event,oldEvent,revert}:EventChangeArg,moveBy?:number) {
    const original:ScheduleEvent = oldEvent.extendedProps.item
    if (!event.start || !event.end) return revert()
    const start = event.start.getTime()
    const end = moveBy === undefined ? event.end.getTime() : start + (original.endAtMs-original.startAtMs)
    if (end <= start) return revert()
    // FullCalendar can normalize a nonexistent wall time into the next hour.
    // Reject that move, but preserve elapsed duration on valid DST crossings.
    if (moveBy !== undefined && wall(start)-wall(original.startAtMs) !== moveBy) {
      revert()
      reportTimeError('The drop time changed. Choose a valid local time in the editor.')
      return
    }
    // Only the first occurrence exists in the grid. Never infer an offset
    // for a resized edge. A body drop keeps the documented first-slot rule.
    if (moveBy === undefined && ((start !== original.startAtMs && repeated(start)) ||
        (end !== original.endAtMs && repeated(end)))) {
      revert()
      reportTimeError('Repeated hour. Choose the UTC offset in the event editor.')
      return
    }
    const request = onRangeChange(original,start,end)
    setPreviews(current => new Map(current).set(event.id,{startAtMs:start,endAtMs:end}))
    pending.current.set(event.id,request)
    void request.then(result => {
      if (pending.current.get(event.id) !== request) return
      pending.current.delete(event.id)
      setPreviews(current => {
        const next = new Map(current)
        next.delete(event.id)
        return next
      })
      if (!result.ok && container.current) revert()
    })
  }
  // Match the 15-minute hit grid so centered drags stay on their intended snap.
  const hour = Math.max(26, Math.ceil(height / 17 * Math.pow(1.25, zoom)))
  return <div className="calendar">
    {(fall || offsetRows.length > 0) && <div className="fold-rows">
      <small>Repeated hour · Grid moves use the first occurrence. Double-click to choose an offset.</small>
      {offsetRows.map(item => <button key={item.id} className={'event '+item.category} data-id={item.id}
        aria-pressed={item.id===selected} onClick={() => setSelected(item.id)} onDoubleClick={() => edit(item.id)}>
        <strong>{item.title}</strong><NoteIcon notes={item.notes}/>
        <time>{offsetLabel(item.startAtMs)} – {offsetLabel(item.endAtMs)}</time>
      </button>)}
    </div>}
    <div className="calendar-grid" ref={container}
    onDoubleClick={e => {
      const key = (e.target as Element).closest('.fc-event')?.querySelector<HTMLElement>('[data-id]')?.dataset.id
      if (key) edit(key)
    }}
    onMouseDownCapture={e => {
      origin.current = gestureOrigin(e.currentTarget,e.target,e.clientX,e.clientY)
    }}
    onTouchStartCapture={e => {
      const touch = e.changedTouches[0]
      origin.current = gestureOrigin(e.currentTarget,e.target,touch.clientX,touch.clientY)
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
      eventDrop={change => {
        const press = origin.current
        origin.current = undefined
        if (!matchesDrop(press,change,displayed.find(row => row.id === change.event.id))) {
          change.revert()
          reportTimeError('Drop position changed. Try again or edit the time directly.')
          return
        }
        commit(change,change.delta.days*86400000+change.delta.milliseconds)
      }}
      eventResize={change => {
        const press = origin.current
        origin.current = undefined
        const item = displayed.find(row => row.id === change.event.id)
        if (!matchesRelease(press,change,item)) return change.revert()
        commit(change)
      }}
      slotEventOverlap={false} eventMinHeight={1} eventShortHeight={24}
      events={gridRows.map(event => ({
        id: event.id, start: event.startAtMs, end: event.endAtMs, title: event.title,
        classNames: event.id === selected ? [event.category, 'chosen'] : [event.category], extendedProps: { item: event }
      }))}
      eventContent={({event}) => {
        const original:ScheduleEvent = event.extendedProps.item
        const item = { ...original, startAtMs: event.start?.getTime() ?? original.startAtMs,
          endAtMs: event.end?.getTime() ?? original.endAtMs }
        const label = event.title + ' ' + eventTime(item)
        const tiny = hour*(item.endAtMs-item.startAtMs)/3600000 < 9
        return <div className={tiny ? 'event tiny-event' : 'event'} data-id={event.id} title={item.notes.trim()?undefined:label}>
          <span aria-hidden="true">{icons[item.category]}</span>
          <strong>{event.title}</strong><NoteIcon notes={item.notes}/><time>{eventTime(item)}</time>
        </div>
      }}
    />}
    </div>
  </div>
}

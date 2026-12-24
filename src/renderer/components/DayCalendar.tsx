import { CalendarEdges, type Locator } from './CalendarEdges'
import type { Ref } from 'react'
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
const icons = {
  study: <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>,
  work: <path d="M9 7V4h6v3M2 9q0-2 2-2h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 12q10 4 20 0M12 13v3"/>,
  health: <path d="M12 21 4 13C-2 6 7 0 12 6c5-6 14 0 8 7ZM6 12h3l2-3 2 6 2-3h3"/>,
  other: <g fill="currentColor" stroke="none">{[5,12,19].map(x => <circle key={x} cx={x} cy="12" r="2"/>)}</g>
}

function CategoryIcon({category}:{category:ScheduleEvent['category']}) {
  return <span className="category-icon" aria-hidden="true">
    {category === 'personal' ? '♨' : category === 'project' ? '◇' :
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinejoin="round" strokeLinecap="round">{icons[category]}</svg>}
  </span>
}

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
  locate: Ref<Locator>
  editing: boolean
  create: (start:string,end?:string) => void
  edit: (id:string) => void
  date: string
  events: ScheduleEvent[]
  zoom: number
  selected?: string
  setSelected: (id: string) => void
  clearSaved: () => void
  reportTimeError: (message:string) => void
  onRangeChange: (original: ScheduleEvent, startAtMs: number, endAtMs: number) => Promise<{ok:boolean}>
}

export function DayCalendar({ locate, editing, date, events, zoom, selected, setSelected, onRangeChange,create,edit,clearSaved,reportTimeError }: Props) {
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
  const hour = Math.max(26, Math.ceil(height / 14 * Math.pow(1.25, zoom)))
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
    }} style={{ '--hour': hour + 'px',
      '--block-title': (zoom < 0 ? 12 : zoom > 0 ? 16 : 14) + 'px',
      '--block-time': (zoom < 0 ? 11 : zoom > 0 ? 13 : 12) + 'px' } as React.CSSProperties}>
    {height > 0 && <FullCalendar key={date + ':' + hour}
      plugins={plugins} initialView="timeGridDay" initialDate={date}
      headerToolbar={false} dayHeaders={false} allDaySlot={false}
      height="100%" scrollTime="08:00" nowIndicator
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
      eventResizeStop={clearSaved}
      eventDragStop={clearSaved}
      eventReceive={change => {
        // A mid-drag refresh can replace FullCalendar's receiving context.
        // This single grid never accepts transfers. Restore the controlled rows.
        origin.current = undefined
        change.revert()
        setPreviews(current => new Map(current))
      }}
      eventDrop={change => {
        const press = origin.current
        origin.current = undefined
        if (!matchesDrop(press,change,displayed.find(row => row.id === change.event.id))) {
          change.revert()
          setPreviews(current => new Map(current))
          reportTimeError('Drop position changed. Try again or edit the time directly.')
          return
        }
        commit(change,change.delta.days*86400000+change.delta.milliseconds)
      }}
      eventResize={change => {
        const press = origin.current
        origin.current = undefined
        const item = displayed.find(row => row.id === change.event.id)
        if (!matchesRelease(press,change,item)) {
          change.revert()
          // FullCalendar restores the press-time event, which may predate
          // a conflict refresh. Reapply the current controlled event list.
          setPreviews(current => new Map(current))
          return
        }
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
        return <div className="event" data-id={event.id} role="button" tabIndex={0}
          aria-label={label + (item.notes.trim() ? ' · '+item.notes : '')}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); edit(event.id) }
          }} title={item.notes.trim()?undefined:label}>
          <CategoryIcon category={item.category}/>
          <strong>{event.title}</strong><NoteIcon notes={item.notes}/><time>{eventTime(item)}</time>
        </div>
      }}
    />}
    {height > 0 && <CalendarEdges key={'edges:'+date+':'+hour} grid={container} locate={locate}
      events={gridRows} select={setSelected} editing={editing}/>}
    </div>
  </div>
}

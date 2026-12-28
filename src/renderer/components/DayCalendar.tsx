import {ruleText} from '../../shared/recurrence'
import {createPortal} from 'react-dom'
import { fitEvent } from './event-fit'
import { CalendarEdges, type Locator } from './CalendarEdges'
import type { ReactElement, Ref } from 'react'
import { RepeatIcon, NoteIcon } from './EventDetails'
import { minute, localClock, localText, firstMinute, afterLastMinute } from '../../shared/civil'
import { appearance } from '../../shared/schedule'
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { EventChangeArg } from '@fullcalendar/core'
import { dragProbe, matchesDrop, matchesRelease, gestureOrigin } from './resize-guard'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import { crossesDay,eventTime, type ScheduleEvent } from '../../shared/schedule'

// resetOptions during a body drag can make FullCalendar treat the same
// grid as a foreign receiving calendar. Defer parent updates only while
// the grabbed range is unchanged. Never mask an external move or deletion.
type FrameProps={children:ReactElement,rows:ScheduleEvent[],dragging?:string}
const DragFrame=memo(function DragFrame({children}:FrameProps){return children},(previous,next)=>{
  if(!next.dragging)return false
  const before=previous.rows.find(r=>r.id===next.dragging)
  const after=next.rows.find(r=>r.id===next.dragging)
  return !!before&&!!after&&before.startMin===after.startMin&&before.endMin===after.endMin
})

const plugins = [timeGridPlugin, interactionPlugin]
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
  onRangeChange: (original: ScheduleEvent, startMin: number, endMin: number) => Promise<{ok:boolean}>
}

export function DayCalendar({ locate, editing, date, events, zoom, selected, setSelected, onRangeChange,create,edit,clearSaved,reportTimeError }: Props) {
  // FullCalendar needs the last attempted range for a second gesture while
  // IPC is pending. Never promote a preview into the shared database snapshot.
  const [previews,setPreviews] = useState<Map<string,Pick<ScheduleEvent,'startMin'|'endMin'>>>(new Map())
  const displayed = events.map(item => {
    const range = previews.get(item.id)
    return range ? {...item,...range} : item
  })
  const [dragging,setDragging]=useState<string>()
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
    if (!event.start || !event.end) { dragProbe('commit-missing-range');return revert() }
    const first = event.start.getTime()/60000
    const last = moveBy === undefined ? event.end.getTime()/60000 : first + original.endMin-original.startMin
    if (last<=first || first<firstMinute || last>=afterLastMinute ||
        !Number.isInteger(first)||!Number.isInteger(last)) { dragProbe('invalid-range');return revert() }
    const start=minute(first),end=minute(last)
    if (moveBy !== undefined && (start-original.startMin !== moveBy/60000 ||
        event.end.getTime()-original.endMin*60000 !== moveBy)) {
      dragProbe('commit-delta-mismatch',{moveBy})
      revert()
      reportTimeError('Drop position changed. Try again or edit the time directly.')
      return
    }
    dragProbe('submit',{pending:pending.current.has(event.id),moveBy})
    const request = onRangeChange(original,start,end)
    setPreviews(current => new Map(current).set(event.id,{startMin:start,endMin:end}))
    pending.current.set(event.id,request)
    void request.then(result => {
      dragProbe('ack',{latest:pending.current.get(event.id)===request,ok:result.ok,pressed:!!origin.current})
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
  // A remounted calendar may not deliver the old drag-stop callback.
  useLayoutEffect(()=>{
    setDragging(undefined)
    origin.current=undefined
  },[date,hour])
  return <div className="calendar">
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
    {height > 0 && <DragFrame key={date + ':' + hour} rows={displayed} dragging={dragging}>
    <FullCalendar
      plugins={plugins} initialView="timeGridDay" initialDate={date} timeZone="UTC" now={()=>localClock()}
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
      eventDragStart={({event})=>setDragging(event.id)}
      eventDragStop={()=>{setDragging(undefined);clearSaved()}}
      eventReceive={change => {
        // A mid-drag refresh can replace FullCalendar's receiving context.
        // This single grid never accepts transfers. Restore the controlled rows.
        origin.current = undefined
        dragProbe('context-replaced')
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
      events={displayed.map(event => ({
        id: event.id, start: event.startMin*60000, end: event.endMin*60000, title: event.title,
        classNames: event.id === selected ? [appearance(event), 'chosen'] : [appearance(event)], extendedProps: { item: event }
      }))}
      eventContent={({event,isMirror,isDragging}) => {
        const original:ScheduleEvent = event.extendedProps.item
        const item = { ...original, startMin: event.start ? minute(event.start.getTime()/60000) : original.startMin,
          endMin: event.end ? minute(event.end.getTime()/60000) : original.endMin }
        const label = event.title + ' ' + eventTime(item,date)
        // The visible edge can stay clipped to midnight even though both
        // endpoints are moving. Show the whole proposed range outside the
        // clipped segment, without changing the committed agenda or snapshot.
        const spanning = crossesDay(original)
        const preview = isMirror && isDragging && spanning && container.current
          ? createPortal(
            <span className="move-preview" data-side={localText(original.startMin).startsWith(date)?'top':'bottom'}>
              Moving · {localText(item.startMin).replace('T',' ')} → {localText(item.endMin).replace('T',' ')} · {item.endMin-item.startMin} min
            </span>,container.current)
          : null
        return <div className="event" ref={el=>fitEvent(el,zoom)} data-id={event.id} role="button" tabIndex={0}
          aria-label={label + (item.repeat?' · '+ruleText(item.repeat.days,item.repeat.stop):'') + (item.notes.trim() ? ' · '+item.notes : '')}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); edit(event.id) }
          }} title={crossesDay(item)||item.repeat||item.notes.trim()?undefined:label}>
          <strong><b><i/>{event.title}</b></strong><RepeatIcon item={item}/><NoteIcon notes={item.notes}/><time>{eventTime(item,date)}</time>{preview}
        </div>
      }}
    /></DragFrame>}
    {height > 0 && <CalendarEdges date={date} key={'edges:'+date+':'+hour} grid={container} locate={locate}
      events={displayed} select={setSelected} editing={editing}/>}
    </div>
  </div>
}

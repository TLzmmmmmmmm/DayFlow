import { NotePreview } from '../components/EventDetails'
import { eventTime } from '../../shared/schedule'
import { EventEditor, type EditorSeed } from '../components/EventEditor'
import type { Locator } from '../components/CalendarEdges'
import { useRef, useState } from 'react'
import type { DateSelection } from '../components/WeekPicker'
import { DateHeader } from '../components/DateNavigator'
import { DayCalendar } from '../components/DayCalendar'
import type { Planning } from '../hooks/usePlanning'
import { TaskList } from '../components/TaskList'
import { GoalPanel } from '../components/GoalPanel'
import { ScheduleList } from '../components/ScheduleList'

type Props = DateSelection & { planning: Planning, openGoal: (id?: string) => void }

export function Schedule({date, select, planning, openGoal}: Props) {
  const locate = useRef<Locator>(null)
  const [selection,setSelection]=useState(0)
  const [zoom, setZoom] = useState(0)
  const [fitVersion, resetView] = useState(0)
  const [editor,setEditor] = useState<EditorSeed>()
  const selected = planning.calendar.events.find(event => event.id === planning.calendar.selected)
  function create(start:string,end?:string,defaultMinutes:30|60=30) {
    if (!planning.checklist.ready) {
      planning.calendar.reportTimeError('Load this day before adding an event.')
      return
    }
    planning.calendar.setSelected(undefined)
    setEditor({start,end,defaultMinutes})
  }
  function edit(id:string) {
    const item = planning.calendar.events.find(e => e.id === id)
    if (item) setEditor({item})
  }
  return <section className="workspace" onPointerDownCapture={e => {
    if ((e.target as Element).matches('.fc-scroller')) return
    if (!(e.target as Element).closest('.fc-event,.agenda-row,dialog,.zoom,.edge-chip')) {
      planning.calendar.setSelected(undefined)
    }
  }}>
    {!editor && <NotePreview date={planning.checklist.date} key={date.toISODate()} events={planning.calendar.events}/>}
    {editor && <EventEditor seed={editor} planning={planning}
      close={() => setEditor(undefined)}/>}
    <section className="center">
      <div className="toolbar">
        <DateHeader date={date} select={select}/>
        <div className="zoom">
          <button aria-label="Zoom out" disabled={zoom <= -3} onClick={() => setZoom(zoom - 1)}>−</button>
          <button onClick={() => { setZoom(0); resetView(v => v + 1) }}>Fit day</button>
          <button aria-label="Zoom in" disabled={zoom >= 7} onClick={() => setZoom(zoom + 1)}>+</button>
        </div>
      </div>
      <DayCalendar locate={locate} editing={!!editor} create={(start,end)=>create(start,end,60)} edit={edit} key={fitVersion} date={date.toISODate()} {...planning.calendar} zoom={zoom}
        setSelected={id=>{planning.calendar.setSelected(id);setSelection(n=>n+1)}}/>
      <footer>
        <span className="save-state" aria-live="polite">{planning.status || 'Local SQLite'}</span>
        {selected && selected.endMin-selected.startMin <= 15
          ? <span className="selected-time" title={selected.title}>{eventTime(selected,planning.checklist.date)} · {selected.title}</span>
          : <span>Drag to create · Double-click to edit</span>}
      </footer>
    </section>
    <div className="panels">
      <section className="panel todos">
        <h3><span>☑</span>To do list</h3>
        <TaskList key={planning.checklist.date} {...planning.checklist}/>
      </section>
      <ScheduleList date={planning.checklist.date} selection={selection} key={planning.checklist.date} create={() => create(date.toISODate()+'T09:00')} edit={edit} {...planning.calendar}
        setSelected={id => { planning.calendar.setSelected(id); locate.current?.(id) }}/>
      <GoalPanel goals={planning.goals} open={openGoal}/>
    </div>
  </section>
}

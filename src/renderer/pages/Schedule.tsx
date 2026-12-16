import { EventEditor, type EditorSeed } from '../components/EventEditor'
import { useState } from 'react'
import type { DateSelection } from '../components/WeekPicker'
import { DateHeader } from '../components/DateNavigator'
import { DayCalendar } from '../components/DayCalendar'
import type { Planning } from '../hooks/usePlanning'
import { TaskList } from '../components/TaskList'
import { GoalPanel } from '../components/GoalPanel'
import { ScheduleList } from '../components/ScheduleList'

type Props = DateSelection & { planning: Planning, openGoal: (id?: string) => void }

export function Schedule({date, select, planning, openGoal}: Props) {
  const [zoom, setZoom] = useState(0)
  const [fitVersion, resetView] = useState(0)
  const [editor,setEditor] = useState<EditorSeed>()
  function create(start = date.toISODate()+'T09:00',end?:string) {
    planning.calendar.setSelected(undefined)
    setEditor({start,end})
  }
  function edit(id:string) {
    const item = planning.calendar.events.find(e => e.id === id)
    if (item) setEditor({item})
  }
  return <section className="workspace">
    {editor && <EventEditor seed={editor} zone={date.zoneName} planning={planning}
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
      <DayCalendar create={create} edit={edit} key={fitVersion} date={date.toISODate()} {...planning.calendar} zoom={zoom}/>
      <footer><span>Local SQLite</span><span>Drag to move · Select to resize</span></footer>
    </section>
    <div className="panels">
      <section className="panel todos">
        <h3><span>☑</span>To do list</h3>
        <TaskList key={planning.checklist.date} {...planning.checklist}/>
      </section>
      <ScheduleList create={() => create()} edit={edit} {...planning.calendar}/>
      <GoalPanel goals={planning.goals} open={openGoal}/>
    </div>
  </section>
}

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
  return <section className="workspace">
    <section className="center">
      <div className="toolbar">
        <DateHeader date={date} select={select}/>
        <div className="zoom">
          <button aria-label="Zoom out" disabled={zoom <= -3} onClick={() => setZoom(zoom - 1)}>−</button>
          <button onClick={() => { setZoom(0); resetView(v => v + 1) }}>Fit day</button>
          <button aria-label="Zoom in" disabled={zoom >= 7} onClick={() => setZoom(zoom + 1)}>+</button>
        </div>
      </div>
      <DayCalendar key={fitVersion} date={date.toISODate()} {...planning.calendar} zoom={zoom}/>
      <footer><span>Preview · In memory only</span><span>Drag to move · Select to resize</span></footer>
    </section>
    <div className="panels">
      <section className="panel todos">
        <h3><span>☑</span>To do list</h3>
        <TaskList key={planning.checklist.date} {...planning.checklist}/>
      </section>
      <ScheduleList {...planning.calendar}/>
      <GoalPanel goals={planning.goals} open={openGoal}/>
    </div>
  </section>
}

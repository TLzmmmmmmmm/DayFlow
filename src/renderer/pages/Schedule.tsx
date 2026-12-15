import { useState } from 'react'
import type { DateTime } from 'luxon'
import { DateHeader } from '../components/DateNavigator'
import { DayCalendar } from '../components/DayCalendar'
import { usePlanning } from '../hooks/usePlanning'
import { TodoPreview, GoalPreview, ScheduleList } from '../components/ScheduleList'

export function Schedule({date, select}: {date: DateTime<true>, select: (date: DateTime<true>) => void}) {
  const [zoom, setZoom] = useState(0)
  const [fitVersion, resetView] = useState(0)
  const planning = usePlanning(date)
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
      <DayCalendar key={fitVersion} date={date.toISODate()} {...planning} zoom={zoom}/>
      <footer><span>Preview · In memory only</span><span>Drag to move · Select to resize</span></footer>
    </section>
    <div className="panels">
      <TodoPreview/>
      <ScheduleList {...planning}/>
      <GoalPreview/>
    </div>
  </section>
}

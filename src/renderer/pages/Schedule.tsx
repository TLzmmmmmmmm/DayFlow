import { useState } from 'react'
import type { DateTime } from 'luxon'
import { DateHeader, localToday } from '../components/DateNavigator'
import { DayCalendar } from '../components/DayCalendar'
import { sampleDay } from '../../../tests/fixtures/day'

export function Schedule({date, select}: {date: DateTime<true>, select: (date: DateTime<true>) => void}) {
  const [zoom, setZoom] = useState(0)
  const [fitVersion, resetView] = useState(0)
  const [events] = useState(() => sampleDay(localToday()))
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
      <DayCalendar key={fitVersion} date={date.toISODate()} events={events} zoom={zoom}/>
      <footer>In memory only</footer>
    </section>
  </section>
}

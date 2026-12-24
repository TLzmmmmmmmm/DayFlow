import { DateTime } from 'luxon'
import { weekDates } from '../../shared/time'
import { localToday } from './DateNavigator'

export type DateSelection = { date: DateTime<true>, select: (date: DateTime<true>) => void }

export function WeekPicker({ date, select }: DateSelection) {
  const days = weekDates(date.toISODate()).map(iso => DateTime.fromISO(iso, { zone:'utc',locale: 'en-US' }))
  const [first, last] = [days[0], days[6]]
  const from = first.toFormat(first.year === last.year ? 'MMM d' : 'MMM d, yyyy')
  const to = last.toFormat(first.month === last.month ? 'd, yyyy' : 'MMM d, yyyy')
  return <>
    <header className="week-toolbar">
      <button className="today" onClick={() => select(localToday())}>This week</button>
      <button aria-label="Previous week" onClick={() => select(date.minus({ weeks: 1 }))}>‹</button>
      <span>{from} – {to}</span>
      <button aria-label="Next week" onClick={() => select(date.plus({ weeks: 1 }))}>›</button>
    </header>
    <div className="week">
      {days.map((day, index) =>
        <button key={day.toISODate()} data-date={day.toISODate()} aria-pressed={day.hasSame(date, 'day')}
          onClick={() => select(date.startOf('week').plus({ days: index }))}>
          {day.toFormat('ccc')}<strong>{day.day}</strong>
        </button>
      )}
    </div>
  </>
}

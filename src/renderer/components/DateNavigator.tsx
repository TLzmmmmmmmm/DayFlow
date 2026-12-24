import { DateTime } from 'luxon'

type Navigation = { date: DateTime<true>, select: (date: DateTime<true>) => void }

export function DateNavigator({ date, select }: Navigation) {
  const first = date.startOf('month')
  return <section className="month">
    <header>
      <strong>{date.toFormat('MMM yyyy')}</strong>
      <button aria-label="Previous month" onClick={() => select(date.minus({ months: 1 }))}>‹</button>
      <button aria-label="Next month" onClick={() => select(date.plus({ months: 1 }))}>›</button>
    </header>
    <div className="days">
      {'Mon Tue Wed Thu Fri Sat Sun'.split(' ').map(day => <small key={day}>{day}</small>)}
      {Array.from({ length: date.daysInMonth! }, (_, i) => {
        const day = first.plus({ days: i })
        return <button key={i} data-date={day.toISODate()} aria-label={day.toISODate()!}
          style={{ gridColumn: day.weekday }} aria-pressed={day.day === date.day}
          onClick={() => select(day)}>{day.day}</button>
      })}
    </div>
  </section>
}

export function DateHeader({ date, select }: Navigation) {
  return <header className="date-header">
    <button aria-label="Previous day" onClick={() => select(date.minus({ days: 1 }))}>‹</button>
    <h2>{date.toFormat('ccc, MMM d, yyyy')}</h2>
    <button aria-label="Next day" onClick={() => select(date.plus({ days: 1 }))}>›</button>
    <button onClick={() => select(localToday())}>Today</button>
  </header>
}

export function localToday() {
  const now=DateTime.local()
  const day=DateTime.utc(now.year,now.month,now.day).setLocale('en-US')
  if(!day.isValid)throw Error('Invalid clock')
  return day
}

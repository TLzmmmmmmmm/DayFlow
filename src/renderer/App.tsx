import { useState } from 'react'
import { DateHeader, DateNavigator, localToday } from './components/DateNavigator'

export function App() {
  const [date, select] = useState(localToday)
  return <main>
    <aside>
      <h1><svg viewBox="0 0 56 36" aria-hidden="true">
        <defs><linearGradient id="flow"><stop stopColor="#9e24ec"/><stop offset="1" stopColor="#939cff"/></linearGradient></defs>
        <path d="M6 24C16 24 19 -3 32 15S45 13 50 13M50 13C42 13 38 41 24 22" stroke="url(#flow)" strokeWidth="10" fill="none" strokeLinecap="round"/>
      </svg>DayFlow</h1>
      <nav>
        <span aria-current="page"><b>▣</b> Schedule</span>
        <span><b>☑</b> Tasks</span>
        <span><b>◎</b> Insights</span>
      </nav>
      <DateNavigator date={date} select={select}/>
      <span className="settings"><b>⚙</b> Settings</span>
    </aside>
    <section className="workspace">
      <DateHeader date={date} select={select}/>
      {date.hasSame(localToday(), 'day') && <div className="now"/>}
    </section>
  </main>
}

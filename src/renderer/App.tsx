import {useRollover} from './hooks/useRollover'
import logo from '../../build/dayflow-logo-final.svg?no-inline'
import { Tasks } from './pages/Tasks'
import { usePlanning } from './hooks/usePlanning'
import { Schedule } from './pages/Schedule'
import { useShortcuts } from './hooks/useShortcuts'
import { useState } from 'react'
import { DateNavigator, localToday } from './components/DateNavigator'

export function App() {
  const [date, select] = useState(localToday)
  const planning = usePlanning(date)
  const [page, navigate] = useState<'schedule' | 'tasks'>('schedule')
  const [goalEntry, setGoalEntry] = useState<{id?: string}>()
  function openTasks(goal?: {id?: string}) {
    setGoalEntry(goal)
    navigate('tasks')
  }
  useRollover({date,select},planning)
  useShortcuts(planning,page === 'schedule')
  return <main>
    {planning.error && <div role="alert" className="storage-error">
      {planning.error}
      <button onClick={() => { planning.dismiss(); void planning.refresh() }}>Reload</button>
      <button aria-label="Dismiss" onClick={planning.dismiss}>×</button>
    </div>}
    <aside>
      <h1><img src={logo} alt=""/>DayFlow</h1>
      <nav>
        <button aria-current={page === 'schedule' ? 'page' : undefined} onClick={() => navigate('schedule')}>
          <b aria-hidden="true">▣</b> Schedule
        </button>
        <button aria-current={page === 'tasks' ? 'page' : undefined} onClick={() => openTasks()}>
          <b aria-hidden="true">☑</b> Tasks
        </button>
        <span><b>◎</b> Insights</span>
      </nav>
      <DateNavigator date={date} select={select}/>
      <span className="settings"><b>⚙</b> Settings</span>
    </aside>
    {page === 'schedule'
      ? <Schedule openGoal={id => openTasks({id})} date={date} select={select} planning={planning}/>
      : <Tasks goalEntry={goalEntry} planning={planning} date={date} select={select} openSchedule={() => navigate('schedule')}/>}
  </main>
}

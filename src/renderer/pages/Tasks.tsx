import type { Planning } from '../hooks/usePlanning'
import { TaskList } from '../components/TaskList'
import { WeekPicker, type DateSelection } from '../components/WeekPicker'

type Props = DateSelection & { planning: Planning, openSchedule: () => void }

export function Tasks({date, select, openSchedule, planning}: Props) {
  const count = planning.checklist.tasks.length
  return <section className="tasks-page">
    <h2>Tasks</h2>
    <WeekPicker date={date} select={select}/>
    <header className="day-heading">
      <h3>{date.toFormat('cccc, MMM d')}</h3>
      <span>{count} {count === 1 ? 'task' : 'tasks'}</span>
      <button onClick={openSchedule}>Open schedule <span aria-hidden="true">→</span></button>
    </header>
    <TaskList key={planning.checklist.date} {...planning.checklist}/>
  </section>
}

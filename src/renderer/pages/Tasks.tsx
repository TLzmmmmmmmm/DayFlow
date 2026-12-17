import { useState } from 'react'
import type { Planning } from '../hooks/usePlanning'
import { TaskList } from '../components/TaskList'
import { GoalEditor } from '../components/GoalEditor'
import { WeekPicker, type DateSelection } from '../components/WeekPicker'

type Props = DateSelection & {
  planning: Planning
  openSchedule: () => void
  goalEntry?: { id?: string }
}

export function Tasks({ date, select, openSchedule, planning, goalEntry }: Props) {
  const [showGoals, setShowGoals] = useState(Boolean(goalEntry))
  const count = planning.checklist.tasks.length
  return <section className="tasks-page">
    <div className="tasks-content">
      <header className="tasks-heading">
        <h2>Tasks</h2>
        <div className="view-picker">
          <button aria-pressed={!showGoals} onClick={() => setShowGoals(false)}>Week plan</button>
          <button aria-pressed={showGoals} onClick={() => setShowGoals(true)}>Goals</button>
        </div>
      </header>
      {showGoals ?
        <GoalEditor goals={planning.goals} initialId={goalEntry?.id} actions={planning.goalActions}/> :
        <>
          <WeekPicker date={date} select={select}/>
          <header className="day-heading">
            <h3>{date.toFormat('cccc, MMM d')}</h3>
            {planning.checklist.ready && <span>{count} {count === 1 ? 'task' : 'tasks'}</span>}
            <button onClick={openSchedule}>Open schedule <span aria-hidden="true">→</span></button>
          </header>
          <TaskList key={planning.checklist.date} {...planning.checklist}/>
        </>}
    </div>
    <span className="save-state" aria-live="polite">{planning.status || 'Local SQLite'}</span>
  </section>
}

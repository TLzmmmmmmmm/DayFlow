import { WeekPicker, type DateSelection } from '../components/WeekPicker'

type Props = DateSelection & { openSchedule: () => void }

export function Tasks({date, select, openSchedule}: Props) {
  return <section className="tasks-page">
    <h2>Tasks</h2>
    <WeekPicker date={date} select={select}/>
    <header className="day-heading">
      <h3>{date.toFormat('cccc, MMM d')}</h3>
      <span>0 tasks</span>
      <button onClick={openSchedule}>Open schedule <span aria-hidden="true">→</span></button>
    </header>
  </section>
}

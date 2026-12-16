import { PanelAdd } from './EventDetails'
import type { Goal } from '../../shared/types'

type Items = { goals: Goal[], selected?: string, open: (id: string) => void }

export function GoalItems({ goals, selected, open }: Items) {
  return <div className="goal-items">
    {goals.map(goal => {
      const percent = goal.progress
      return <button key={goal.id} aria-pressed={selected === goal.id} onClick={() => open(goal.id)}>
        <span>{goal.title}</span><small>{percent}%</small>
        <progress aria-label={goal.title} value={percent} max={100}/>
      </button>
    })}
  </div>
}

export function GoalPanel({ goals, open }: { goals: Goal[], open: (id?: string) => void }) {
  return <section className="panel goals">
    <h3><span>◎</span>Goal<PanelAdd label="New goal" add={() => open()}/></h3>
    <GoalItems goals={goals} open={open}/>
    {!goals.length && <button className="empty-goals" onClick={() => open()}>Add a goal</button>}
  </section>
}

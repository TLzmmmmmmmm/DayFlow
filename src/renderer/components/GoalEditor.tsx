import type { Goal, GoalStep } from '../../shared/types'
import { progressPercent, setStepDone } from '../../shared/progress'
import { GoalItems } from './GoalPanel'
import { AddTitle, TitleField } from './TitleFields'
import { useState } from 'react'

type Props = {
  goals: Goal[]
  initialId?: string
  save: (goal: Goal) => void
}

export function GoalEditor({ goals, initialId, save }: Props) {
  const [selected, select] = useState(initialId)
  const goal = goals.find(item => item.id === selected)
  function create(title: string) {
    const id = crypto.randomUUID()
    save({ id, title, steps: [], progress: 0 })
    select(id)
  }
  return <div className="goal-editor">
    <section className="goal-index">
      <AddTitle label="Add a goal" add={create}/>
      <GoalItems goals={goals} selected={selected} open={select}/>
    </section>
    {goal ? <GoalDetail key={goal.id} goal={goal} save={save}/> :
      <div className="goal-empty">
        <span aria-hidden="true">◎</span>
        <h3>{goals.length ? 'Choose a goal' : 'Add your first goal'}</h3>
        <p>Break it into steps and check them off as you go.</p>
      </div>}
  </div>
}

function GoalDetail({goal, save}: {goal: Goal, save: (goal: Goal) => void}) {
  const {steps} = goal
  const percent = progressPercent(steps)
  function replace(next: GoalStep[]) {
    save({...goal, steps: next.map((step, sortOrder) => ({...step, sortOrder}))})
  }
  return <section className="goal-detail panel">
    <TitleField label="Goal name" title={goal.title} rename={title => save({...goal, title})}/>
    <div className="progress-summary">
      <span>{steps.filter(step => step.completedAtMs !== null).length} of {steps.length} steps</span>
      <strong>{percent}%</strong>
    </div>
    <progress aria-label="Goal progress" value={percent} max={100}/>
    {steps.map(step => <div className="entry" key={step.id}>
      <input type="checkbox" aria-label={step.title} checked={step.completedAtMs !== null}
        onChange={e => replace(setStepDone(steps, step.id, e.target.checked ? Date.now() : null))}/>
      <TitleField label="Step name" title={step.title}
        rename={title => replace(steps.map(item => item.id === step.id ? {...item, title} : item))}/>
      <button className="remove" aria-label="Delete step"
        onClick={() => replace(steps.filter(item => item.id !== step.id))}>×</button>
    </div>)}
    <AddTitle label="Add step" add={title => replace([...steps, {
      title, goalId: goal.id, id: crypto.randomUUID(), sortOrder: steps.length, completedAtMs: null
    }])}/>
  </section>
}

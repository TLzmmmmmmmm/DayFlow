import type { Goal } from '../../shared/types'
import type { Planning } from '../hooks/usePlanning'
import { GoalItems } from './GoalPanel'
import { AddTitle, TitleField, Completion } from './TitleFields'
import { useState } from 'react'

type Props = {
  goals: Goal[]
  initialId?: string
  actions: Planning['goalActions']
}

export function GoalEditor({ goals, initialId, actions }: Props) {
  const [selected, select] = useState(initialId)
  const goal = goals.find(item => item.id === selected)
  async function create(title: string) {
    const result = await actions.create(title)
    if (result.ok) select(result.data.id)
    return result
  }
  return <div className="goal-editor">
    <section className="goal-index">
      <AddTitle label="Add a goal" add={create}/>
      <GoalItems goals={goals} selected={selected} open={select}/>
    </section>
    {goal ? <GoalDetail key={goal.id} goal={goal} actions={actions}/> :
      <div className="goal-empty">
        <span aria-hidden="true">◎</span>
        <h3>{goals.length ? 'Choose a goal' : 'Add your first goal'}</h3>
        <p>Break it into steps and check them off as you go.</p>
      </div>}
  </div>
}

function GoalDetail({goal, actions}: {goal: Goal, actions: Props['actions']}) {
  const {steps, progress:percent, id} = goal
  return <section className="goal-detail panel">
    <TitleField label="Goal name" title={goal.title} rename={title => actions.rename(id,title)}/>
    <div className="progress-summary">
      <span>{steps.filter(step => step.completedAtMs !== null).length} of {steps.length} steps</span>
      <strong>{percent}%</strong>
    </div>
    <progress aria-label="Goal progress" value={percent} max={100}/>
    {steps.map(step => <div className="entry" key={step.id}>
      <Completion name={step.title} done={step.completedAtMs !== null} save={v => actions.check(id,step.id,v)}/>
      <TitleField label="Step name" title={step.title}
        rename={title => actions.renameStep(id,step.id,title)}/>
      <button className="remove" aria-label="Delete step"
        onClick={() => actions.removeStep(id,step.id)}>×</button>
    </div>)}
    <AddTitle label="Add step" add={title => actions.addStep(id,title)}/>
  </section>
}

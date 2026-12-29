import type { Goal } from '../../shared/types'
import type { Planning } from '../hooks/usePlanning'
import { GoalItems } from './GoalPanel'
import { AddTitle, TitleField, Completion } from './TitleFields'
import { useRef, useState } from 'react'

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
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirmation,setConfirmation] = useState<ReturnType<Props['actions']['prepareRemoval']>>()
  const [deleting,setDeleting] = useState(false)
  async function remove() {
    if (!confirmation || deleting) return
    setDeleting(true)
    await confirmation.remove()
    dialog.current?.close()
    setDeleting(false)
  }
  return <section className="goal-detail panel">
    <TitleField discard={()=>actions.discardTitle(id)} label="Goal name" title={goal.title} rename={(title,expected) => actions.rename(id,title,expected)}/>
    <div className="progress-summary">
      <span>{steps.filter(step => step.completedAtMs !== null).length} of {steps.length} steps</span>
      <strong>{percent}%</strong>
    </div>
    <progress aria-label="Goal progress" value={percent} max={100}/>
    {steps.map(step => <div className="entry" key={step.id}>
      <Completion name={step.title} done={step.completedAtMs !== null} save={v => actions.check(id,step.id,v)}/>
      <TitleField discard={()=>actions.discardTitle(step.id)} label="Step name" title={step.title}
        rename={(title,expected) => actions.renameStep(id,step.id,title,expected)}/>
      <button className="remove" aria-label="Delete step"
        onClick={() => actions.removeStep(goal,step)}>×</button>
    </div>)}
    <AddTitle label="Add step" add={title => actions.addStep(id,title)}/>
    <button className="delete-goal" onClick={() => {
      setConfirmation(actions.prepareRemoval(goal))
      dialog.current?.showModal()
    }}>Delete goal</button>
    <dialog className="event-editor confirm-goal" ref={dialog} aria-label="Delete goal"
      onCancel={e => { if (deleting) e.preventDefault() }}>
      <h2>Delete goal?</h2>
      {confirmation && <p>“{confirmation.title}” and its {confirmation.count} {confirmation.count===1?'step':'steps'} will be removed.</p>}
      <div className="editor-actions">
        <button disabled={deleting} onClick={() => dialog.current?.close()}>Cancel</button>
        <button disabled={deleting} className="confirm-delete" onClick={() => void remove()}>Delete</button>
      </div>
    </dialog>
  </section>
}

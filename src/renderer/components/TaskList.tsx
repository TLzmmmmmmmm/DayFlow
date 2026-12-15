import { useState } from 'react'
import type { Task } from '../../shared/types'
import { AddTitle, TitleField } from './TitleFields'

type Props = { date: string, tasks: Task[], onChange: (tasks: Task[]) => void }

export function TaskList({ date, tasks, onChange }: Props) {
  const [source, setSource] = useState<number>()
  const [target, setTarget] = useState<number>()
  function clearDrag() {
    setSource(undefined)
    setTarget(undefined)
  }
  function update(id: string, change: Partial<Pick<Task,'completed' | 'title'>>) {
    onChange(tasks.map(task => task.id === id ? {...task, ...change} : task))
  }
  function reorder(id: string, index: number) {
    clearDrag()
    const from = tasks.findIndex(task => task.id === id)
    if (from < 0 || from === index) return
    const next = tasks.slice()
    next.splice(index, 0, ...next.splice(from, 1))
    onChange(next)
  }
  return <div className="task-list">
    <div className="task-rows">
      {tasks.map((task, index) =>
        <div key={task.id} data-task-id={task.id} className="entry" data-target={target === index && source !== undefined && source !== index
            ? (source > index ? 'before' : 'after') : undefined}
          onDragOver={e => { e.preventDefault(); setTarget(index) }}
          onDrop={e => { e.preventDefault(); reorder(e.dataTransfer.getData('application/x-dayflow-task'), index) }}>
          <span draggable aria-label="Drag to reorder" className="grip"
            onDragStart={e => {
              setSource(index)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-dayflow-task', task.id)
            }} onDragEnd={clearDrag}>⠿</span>
          <input type="checkbox" checked={task.completed} aria-label={task.title}
            onChange={e => update(task.id, { completed: e.currentTarget.checked })}/>
          <TitleField label="Task name" title={task.title} rename={title => update(task.id, {title})}/>
          <button aria-label="Delete task" className="remove"
            onClick={() => onChange(tasks.filter(t => t.id !== task.id))}>×</button>
        </div>
      )}
    </div>
    <AddTitle label="Add a task" add={title => onChange([...tasks, {
      id: crypto.randomUUID(), planDate: date, title, completed: false, sortOrder: tasks.length
    }])}/>
  </div>
}

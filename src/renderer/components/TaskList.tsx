import { useState } from 'react'
import type { Planning } from '../hooks/usePlanning'
import { AddTitle, TitleField, Completion } from './TitleFields'

export function TaskList({ ready,loadFailed,reload,tasks,add,rename,check,remove,reorder }: Planning['checklist']) {
  const [source, setSource] = useState<number>()
  const [target, setTarget] = useState<number>()
  function clearDrag() {
    setSource(undefined)
    setTarget(undefined)
  }
  function drop(id: string, index: number) {
    clearDrag()
    const from = tasks.findIndex(task => task.id === id)
    if (from < 0 || from === index) return
    const next = tasks.slice()
    next.splice(index, 0, ...next.splice(from, 1))
    void reorder(next.map(item => item.id))
  }
  return <div className="task-list">
    <div className="task-rows">
      {!ready && (loadFailed
        ? <div role="alert">Could not load tasks. <button onClick={() => void reload()}>Reload</button></div>
        : <span role="status">Loading tasks…</span>)}
      {tasks.map((task, index) =>
        <div key={task.id} data-task-id={task.id} className="entry" data-target={target === index && source !== undefined && source !== index
            ? (source > index ? 'before' : 'after') : undefined}
          onDragOver={e => { e.preventDefault(); setTarget(index) }}
          onDrop={e => { e.preventDefault(); drop(e.dataTransfer.getData('application/x-dayflow-task'), index) }}>
          <span draggable aria-label="Drag to reorder" className="grip"
            onDragStart={e => {
              setSource(index)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-dayflow-task', task.id)
            }} onDragEnd={clearDrag}>⠿</span>
          <Completion name={task.title} done={task.completed} save={v => check(task.id,v)}/>
          <TitleField label="Task name" title={task.title} rename={title => rename(task.id,title)}/>
          <button aria-label="Delete task" className="remove"
            onClick={() => remove(task.id)}>×</button>
        </div>
      )}
    </div>
    <AddTitle disabled={!ready} label="Add a task" add={add}/>
  </div>
}

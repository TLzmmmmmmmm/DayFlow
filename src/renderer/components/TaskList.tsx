import {bounds} from '../../shared/civil'
import type {Task} from '../../shared/types'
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
          {task.originalDate<task.planDate && <Carry task={task}/>}
          <button aria-label="Delete task" className="remove"
            onClick={() => remove(task.id)}>×</button>
        </div>
      )}
    </div>
    <AddTitle disabled={!ready} label="Add a task" add={add}/>
  </div>
}

function Carry({task}:{task:Task}){
  const days=(bounds(task.planDate).startMin-bounds(task.originalDate).startMin)/1440
  const date=new Date(task.originalDate+'T00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
  const label='Originally scheduled for '+date
  const elapsed='Carried over '+days+(days===1?' day':' days')
  const [position,show]=useState<{top:number,left:number}>()
  function open(target:HTMLElement){
    const box=target.getBoundingClientRect()
    show({left:Math.max(8,Math.min(innerWidth-251,box.right-222)),top:box.bottom+78<innerHeight?box.bottom+4:box.top-78})
  }
  return <span onFocus={e=>open(e.currentTarget)} onBlur={()=>show(undefined)}
    onPointerEnter={e=>open(e.currentTarget)} onPointerLeave={()=>show(undefined)}
    onKeyDown={e=>{if(e.key==='Escape')show(undefined)}} className="carry" tabIndex={0} role="img" aria-label={['Carried over',label,elapsed].join('. ')}>
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 4h6a4 4 0 0 1 0 8H3m3-3-3 3 3 3"/>
    </svg>
    {position && <span style={position} role="tooltip"><strong>Carried over</strong><br/>{label}<br/>{elapsed}</span>}
  </span>
}

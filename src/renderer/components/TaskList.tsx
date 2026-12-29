import {groupedTasks,moveWithinGroup} from '../../shared/task-order'
import {useTaskMotion} from '../hooks/useTaskMotion'
import {TaskRepeatEditor,TaskRepeatButton,type EditTask} from './TaskRepeat'
import {CycleIcon} from './EventDetails'
import {ruleText} from '../../shared/recurrence'
import {bounds,today} from '../../shared/civil'
import type {Task} from '../../shared/types'
import { useState,useRef } from 'react'
import type { Planning } from '../hooks/usePlanning'
import { AddTitle, TitleField, Completion } from './TitleFields'

export function TaskList({ ready,loadFailed,reload,tasks,add,rename,discardTitle,check,remove,reorder,date,recurring }: Planning['checklist']) {
  const [editing,edit]=useState<EditTask>()
  const [pattern,set]=useState<{days:number[],end:string}>({days:[],end:''})
  const {days,end}=pattern
  const adding=useRef(false)
  const rows=groupedTasks(tasks)
  const container=useTaskMotion(tasks,date)
  const [drag,start]=useState<{tasks:Task[],date:string,day:string,id:string,index:number,completed:boolean}>()
  const [target,setTarget]=useState<number>()
  function clearDrag(){
    start(undefined)
    setTarget(undefined)
  }
  function drop(id:string,targetId:string){
    clearDrag()
    if(!drag||drag.id!==id||drag.day!==date||drag.tasks.length!==tasks.length||
       tasks.some((t,i)=>t.id!==drag.tasks[i].id||t.completed!==drag.tasks[i].completed))return
    const next=moveWithinGroup(drag.tasks,id,targetId)
    if(next)void reorder(next,drag.tasks,drag.date)
  }
  return <div className="task-list">
    <div className="task-rows" ref={container}>
      {!ready && (loadFailed
        ? <div role="alert">Could not load tasks. <button onClick={() => void reload()}>Reload</button></div>
        : <span role="status">Loading tasks…</span>)}
      {rows.map((task, index) =>
        <div key={task.id} data-task-id={task.id} className="entry" data-target={target === index && drag && drag.index !== index && drag.completed===task.completed
            ? (drag.index > index ? 'before' : 'after') : undefined}
          onDragOver={e => { if(!drag||drag.completed!==task.completed){setTarget(undefined);return}
            e.preventDefault()
            setTarget(index) }}
          onDrop={e => { e.preventDefault(); drop(e.dataTransfer.getData('application/x-dayflow-task'), task.id) }}>
          <span draggable aria-label="Drag to reorder" className="grip"
            onDragStart={e => {
              start({tasks,date:today(),day:date,id:task.id,index,completed:task.completed})
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('application/x-dayflow-task', task.id)
            }} onDragEnd={clearDrag}>⠿</span>
          <Completion name={task.title} done={task.completed} save={v => task.repeat?recurring({action:'complete',date:today(),seed:task,done:v}):check(task,v)}/>
          {task.repeat?<button className="item-title task-instance" onClick={()=>edit({task})}>{task.title}</button>:
            <TitleField discard={()=>discardTitle(task.id)} label="Task name" title={task.title} rename={(title,expected) => rename(task,title,expected)}/>}
          {task.originalDate<task.planDate && <Carry task={task}/>}
          {(task.repeat||date>=today())&&<TaskRepeatButton task={task} open={()=>edit({task})}/>}
          <button aria-label={task.repeat?'Delete this task':'Delete task'} className="remove"
            onClick={() => task.repeat?edit({task,remove:true}):remove(task)}>×</button>
        </div>
      )}
    </div>
    <AddTitle disabled={!ready} label="Add a task" add={async title=>{
      if(!days.length)return add(title)
      if(adding.current)return {ok:false as const,error:{code:'PENDING',message:'Still saving.'}}
      adding.current=true
      try{
        const result=await recurring({action:'create',title,days,endDate:end||null,planDate:date,date:today()})
        if(result.ok)set(current=>current===pattern?{days:[],end:''}:current)
        return result
      }finally{adding.current=false}
    }}>
      <button className="task-repeat" disabled={!ready} aria-label="Repeat new task" data-active={!!days.length}
        title={days.length?ruleText(days)+(end?' · Ends '+end:''):'Repeat new task'} onClick={()=>edit({})}><CycleIcon/></button>
    </AddTitle>
    {editing&&<TaskRepeatEditor {...editing} recurring={recurring} date={date} initial={days} end={end} reload={reload} apply={(days,end)=>set({days,end})} close={()=>edit(undefined)}/>}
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

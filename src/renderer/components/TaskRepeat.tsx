import {SeriesEnds,EndField} from './SeriesEnds'
import {checkEnd} from '../../shared/end-date'
import {ScopeDialog} from './ScopeDialog'
import {sameTask,hasMatch,type Choice} from '../../shared/following'
import {useLayoutEffect,useRef,useState} from 'react'
import type {Task} from '../../shared/types'
import {bounds,today} from '../../shared/civil'
import {earlierStop,ruleText,weekday} from '../../shared/recurrence'
import type {Planning} from '../hooks/usePlanning'
import {useComposition} from '../hooks/useShortcuts'
import {Weekdays} from './Weekdays'
import {CycleIcon} from './EventDetails'

export function TaskRepeatButton({task,open}:{task:Task,open:()=>void}){
 const [pos,set]=useState<{top:number,left:number}>()
 if(!task.repeat)return <button className="task-convert" aria-label="Make task recurring" onClick={open}>Repeat</button>
 const label=ruleText(task.repeat.days,task.repeat.stop)
 function show(el:HTMLElement){
   const box=el.getBoundingClientRect()
   set({left:Math.max(8,Math.min(innerWidth-233,box.left-120)),top:box.top>92?box.top-80:box.bottom+4})
 }
 return <button className="task-repeat" data-active="true" aria-label={'Edit recurring task · '+label}
   onClick={()=>{set(undefined);open()}} onMouseEnter={e=>show(e.currentTarget)} onMouseLeave={()=>set(undefined)}
   onFocus={e=>show(e.currentTarget)} onBlur={()=>set(undefined)} onKeyDown={e=>{if(e.key==='Escape')set(undefined)}}>
   <CycleIcon/>{pos&&<span role="tooltip" style={pos}>{label}</span>}
 </button>
}

export type EditTask={task?:Task,remove?:boolean}
type Props=EditTask&Pick<Planning['checklist'],'recurring'|'date'|'reload'>&{
 close:()=>void,initial:number[],end:string,apply:(days:number[],end:string)=>void
}
export function TaskRepeatEditor({task,remove,date,close,initial,apply,recurring,reload,end}:Props){
 const [until,limit]=useState(task?'':end)
 const ref=useRef<HTMLDialogElement>(null)
 const ime=useComposition()
 const [clock]=useState(today)
 const when=bounds(date).startMin,day=weekday(when),rule=task?.repeat
 const [title,edit]=useState(task?.title??'')
 const [days,set]=useState(rule?.days??(initial.length?initial:[day]))
 const [ends,manage]=useState(false)
 const [following,scope]=useState(false)
 const [confirm,ask]=useState<'delete'|'stop'|undefined>(remove?'delete':undefined)
 const [error,report]=useState('')
 const [busy,lock]=useState(false)
 const sending=useRef(false)
 const [asking,showScope]=useState(false)
 const canEdit=rule&&!rule.singleOnly&&date>=clock&&(rule.stop===null||when<rule.stop)
 const canStop=rule&&!rule.deleted&&earlierStop(when,clock,rule.stop)!==null
 const changed=rule&&days.join()!==rule.days.join()
 const valid=!!days.length&&(!task||title.trim()&&(rule||days.includes(day)))
 useLayoutEffect(()=>{
   const el=ref.current!
   el.showModal()
   return ()=>el.close()
 },[])
 function request(action:'delete'|'stop'){
   if(changed||title!==task?.title){report('Save or discard your edits before changing the series.');return}
   report('')
   ask(action)
 }
 function cancel(){
   if(sending.current)return
   if(confirm&&!remove){ask(undefined);report('')}
   else close()
 }
 async function save(choice?:Choice){
   if(sending.current||(!confirm&&!valid))return
   if(!rule&&days.length){
     const problem=checkEnd(until,when,days)
     if(problem){report(problem);return}
   }
   if(!task){apply(days,until);close();return}
   if(!confirm&&rule){
     if(sameTask(task,title,following?days:undefined)){close();return}
     if(following&&rule.next!==undefined&&!choice){showScope(true);return}
   }
   showScope(false)
   sending.current=true
   lock(true)
   const base={seed:task,date:clock}
   const result=await recurring(confirm?{...base,action:confirm}:
     !rule?{...base,action:'convert',title,days,endDate:until||null}:
     following?{...base,action:'following',...(choice?{choice}:{}),title,days}:{...base,action:'rename',title})
   if(result.ok)close()
   else{report(result.error.message);sending.current=false;lock(false)}
 }
 const heading=confirm==='delete'?'Delete this task?':confirm?'Stop repeating?':
   !task?'Repeat task':rule?'Edit recurring task':'Make task recurring'
 return <dialog ref={ref} className="event-editor task-dialog" aria-labelledby="task-heading" {...ime.handlers}
   onCancel={e=>{e.preventDefault();if(!ime.composing(e.nativeEvent as KeyboardEvent))cancel()}}
   onKeyDown={e=>{
     if(e.key==='Enter'&&!e.repeat&&!ime.composing(e.nativeEvent)&&e.target instanceof HTMLInputElement){
       e.preventDefault();void save()
     }
   }}>
   <header><h2 id="task-heading">{heading}</h2><button disabled={busy} aria-label="Close" onClick={cancel}>×</button></header>
   {confirm?<p>{confirm==='delete'?'Remove only this occurrence?':
     date<clock?'Remove unfinished tasks from today? Completed tasks and exceptions stay.':
     'Keep this task and remove later unfinished tasks? Completed tasks and exceptions stay.'}</p>:<>
     {task&&<label>Task title<input autoFocus value={title} onChange={e=>edit(e.target.value)}/></label>}
     {rule&&<p>{ruleText(rule.days,rule.stop)}</p>}
     {rule&&!rule.singleOnly&&<button className="end-link" disabled={busy} onClick={()=>{
       if(changed||title!==task?.title){report('Save or discard your edits before changing the end date.');return}
       report('');manage(true)
     }}>End date</button>}
     {canEdit&&<div className="weekdays">
       <button disabled={changed} aria-pressed={!following} onClick={()=>scope(false)}>This task</button>
       <button aria-pressed={following} onClick={()=>scope(true)}>This and following tasks</button>
     </div>}
     {(!rule||following)&&<>
       <Weekdays days={days} set={set}/>
       <button className="every-day" onClick={()=>set([1,2,3,4,5,6,7])}>Every day</button>
       {!task&&days.length>0&&!days.includes(day)&&<p>Starts on the next matching day.</p>}
       {task&&!rule&&!days.includes(day)&&<p>Include the current day to keep this task.</p>}
       {following&&<p>Completed tasks and exceptions stay unchanged.</p>}
     </>}
     {!rule&&<EndField value={until} set={v=>{limit(v);report('')}} disabled={busy}/>}
     {rule&&<div className="repeat-summary">
       <button onClick={()=>request('delete')}>Delete this task</button>
       {canStop?<button onClick={()=>request('stop')}>Stop repeating</button>:<span>Stopped</span>}
     </div>}
   </>}
   {following&&rule?.stop!=null&&days.length>0&&!hasMatch(when,days,rule.stop)&&
     <p role="alert">No selected weekday falls before the stop date. This rule will create no tasks.</p>}
   {error&&<p role="alert">{error}</p>}
   <div className="editor-actions">
     {!task&&<button className="discard" onClick={()=>{apply([],'');close()}}>Only once</button>}
     <button disabled={busy} onClick={cancel}>Cancel</button>
     <button disabled={busy||(!confirm&&!valid)} className={confirm?'confirm-delete':'save-event'} onClick={()=>void save()}>
       {confirm==='delete'?'Delete this task':confirm?'Stop repeating':task?'Save':'Apply'}
     </button>
   </div>
   {ends&&task&&rule&&<SeriesEnds target={{kind:'task',id:task.id.split('@')[0],revision:rule.revision,stop:rule.stop}}
     cancel={()=>manage(false)} saved={()=>{close();void reload()}}/>}
   {asking&&rule?.next!==undefined&&<ScopeDialog kind="tasks" start={when} next={rule.next} days={days}
     cancel={()=>showScope(false)} choose={choice=>void save(choice)}/>}
 </dialog>
}

import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {bounds,localText,parseMinute,today} from '../../shared/civil'
import {ruleText} from '../../shared/recurrence'
import {endDate} from '../../shared/end-date'
import type {SeriesEnd,SeriesKey} from '../../shared/schemas'

type Field={value:string,set:(value:string)=>void,disabled?:boolean}
export function EndField({value,set,disabled}:Field){
 const picker=useRef<HTMLInputElement>(null)
 return <div className="end-field">
   <label>Repeat ends
     <input placeholder="Optional · YYYY-MM-DD" value={value} disabled={disabled}
       onChange={e=>set(e.target.value)}/>
   </label>
   <button type="button" disabled={disabled} aria-label="Pick end date" title="Pick end date"
     onClick={()=>picker.current?.showPicker()}>
     <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
       <rect x="2" y="4" width="16" height="14" rx="3"/><path d="M6 2v5m8-5v5M2 9h16"/>
     </svg>
   </button>
   <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" max="9999-12-31"
     value={parseMinute(value+'T00:00')===undefined?'':value} onChange={e=>{if(e.target.value)set(e.target.value)}}/>
   <button type="button" disabled={disabled||!value} onClick={()=>set('')}>Clear</button>
 </div>
}

type Summary=Pick<SeriesEnd,'kind'|'id'|'title'|'first'|'stop'>&{days:number[]}
const collator=new Intl.Collator('zh-CN',{sensitivity:'base',numeric:true})
function Catalogue({rows,busy,edit}:{rows:Summary[],busy:boolean,edit:(row:Summary,remove?:boolean)=>void}){
 const [query,search]=useState('')
 const keyword=query.trim().toLowerCase()
 const shown=rows.filter(r=>r.title.toLowerCase().includes(keyword))
 return <>
   <div className="series-search">
     <input aria-label="Search series" placeholder="Search series..." value={query}
       onChange={e=>search(e.target.value)}/>
     {query&&<button aria-label="Clear search" onClick={()=>search('')}>×</button>}
   </div>
   {!shown.length&&<p role="status">{rows.length?'No matching series.':'No repeating series.'}</p>}
   <div className="series-scroll">
     {(['event','task'] as const).map(kind=>{
       const group=shown.filter(r=>r.kind===kind).sort((a,b)=>collator.compare(a.title,b.title)||a.first-b.first||a.id.localeCompare(b.id))
       const event=kind==='event'
       return <section key={kind} aria-labelledby={kind+'-group'}>
         <h3 id={kind+'-group'}>
           <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
             <rect x="2" y="3" width="16" height="15" rx="3"/>
             <path d={event?'M6 1v5m8-5v5M2 8h16M6 12h3':'M5 10l4 4 6-8'}/>
           </svg>
           {event?'Events':'Tasks'} <span>{group.length}</span>
         </h3>
         {!group.length&&<small>{keyword?'No matches':'No active series'}</small>}
         {group.map(row=><div key={row.id} className="series-item">
           <button className="series-row" disabled={busy} title={row.title} onClick={()=>edit(row)}>
             <strong>{row.title}</strong>
             <span>{ruleText(row.days)} · {endDate(row.stop)??'No end'}</span>
           </button>
           <button type="button" className="series-trash" disabled={busy} aria-label={'Delete series '+row.title}
             title="Delete series" onClick={()=>edit(row,true)}>
             <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor"
               strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
               <path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8.5 8v6m3-6v6"/>
             </svg>
           </button>
         </div>)}
       </section>
     })}
   </div>
 </>
}
function DeleteSeries({seed,cancel,done}:{seed:SeriesEnd,cancel:()=>void,done:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 const pending=useRef(false)
 const [busy,lock]=useState(false)
 const [failed,fail]=useState(false)
 useLayoutEffect(()=>{
   const el=dialog.current!
   el.showModal()
   return ()=>el.close()
 },[])
 async function remove(){
   if(pending.current||failed)return
   pending.current=true;lock(true)
   try{
     const result=await window.dayflow['ends:delete'](seed)
     if(result.ok){done();return}
   }catch{/* The window may have lost its IPC connection. */}
   fail(true);lock(false);pending.current=false
 }
 return <dialog className="event-editor series-confirm" ref={dialog} aria-labelledby="delete-heading"
   aria-describedby="delete-description" onKeyDown={e=>e.stopPropagation()}
   onCancel={e=>{e.preventDefault();e.stopPropagation();if(!pending.current)cancel()}}>
   <h2 id="delete-heading">Delete series?</h2>
   <p className="series-name">{seed.title}</p>
   <p id="delete-description">Today’s and past occurrences will be kept. Future occurrences will be removed, except those already completed.</p>
   {failed&&<p role="alert">Could not delete. Check the series and reopen to try again.</p>}
   <div className="editor-actions">
     <button disabled={busy} onClick={cancel}>Cancel</button>
     <button className="series-delete" disabled={busy||failed} onClick={()=>void remove()}>Delete</button>
   </div>
 </dialog>
}
type Target=SeriesKey&Pick<SeriesEnd,'revision'|'stop'>
const day=(n:number)=>localText(n).slice(0,10)
export function SeriesEnds({target,cancel,saved,refresh}:{refresh?:()=>void,target?:Target,cancel:()=>void,saved:()=>void}){
 const [source]=useState(target)
 const dialog=useRef<HTMLDialogElement>(null)
 const [list,show]=useState<Summary[]>()
 const [deleting,confirm]=useState<SeriesEnd>()
 const [seed,select]=useState<SeriesEnd>()
 const [value,set]=useState('')
 const [error,report]=useState('')
 const [busy,lock]=useState(false)
 const pending=useRef(false)
 const original=seed?endDate(seed.stop)??'':''
 const invalid=value&&parseMinute(value+'T00:00')===undefined
 const changing=seed&&original!==value
 const earlier=changing&&value&&(!original||value<original)
 const extending=changing&&original&&(!value||value>original)
 const issue=invalid?'Enter a valid date (YYYY-MM-DD).':
   earlier&&value<seed.date?'Choose today or later to keep existing history.':
   changing&&value&&seed.minimum===null?'No matching date. Clear the end date.':
   changing&&value&&seed.minimum!==null&&value<day(seed.minimum)?
     'Choose '+day(seed.minimum)+' or later for the first occurrence.':''
 const history=extending&&seed.stop!==null&&seed.stop<bounds(seed.date).startMin
 useLayoutEffect(()=>{
   const el=dialog.current!
   el.showModal()
   return ()=>el.close()
 },[])
 async function read(row:SeriesKey,expected?:Target,remove=false){
   lock(true)
   const r=await window.dayflow['ends:read']({kind:row.kind,id:row.id})
   lock(false)
   if(!r.ok){report(r.error.message);return}
   if(expected&&(r.data.revision!==expected.revision||r.data.stop!==expected.stop)){
     report('Series changed. Reopen the editor.');return
   }
   report('')
   if(remove){confirm(r.data);return}
   select(r.data);set(endDate(r.data.stop)??'')
 }
 useEffect(()=>{
   if(source){void read(source,source);return}
   let active=true,current=today()
   const load=()=>void window.dayflow['ends:list']().then(r=>{
     if(active){
       if(r.ok)show(r.data)
       else report(r.error.message)
     }
   })
   load()
   const timer=setInterval(()=>{
     const date=today()
     if(current!==date){current=date;load()}
   },1000)
   return ()=>{active=false;clearInterval(timer)}
 },[source])
 useLayoutEffect(()=>{
   if(seed)dialog.current?.querySelector<HTMLInputElement>('.end-field label input')?.focus()
 },[seed])
 function close(){if(!pending.current)cancel()}
 async function submit(){
   if(!seed||issue||pending.current)return
   if(!changing){saved();return}
   pending.current=true;lock(true)
   const result=await window.dayflow['ends:save'](seed,value||null)
   pending.current=false;lock(false)
   if(result.ok)saved()
   else report('Could not save. The series or day may have changed. Check your draft and reopen the series.')
 }
 return <dialog className={'event-editor series-ends'+(!seed?' catalogue':'')} ref={dialog} aria-labelledby="ends-heading"
   onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}
   onKeyDown={e=>{
     e.stopPropagation()
     if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing){e.preventDefault();void submit()}
   }}>
   <header><h2 id="ends-heading">{seed?'End date':'Manage Series'}</h2>
     <button aria-label="Close" disabled={busy} onClick={close}>×</button></header>
   {seed?<><p><strong>{seed.title}</strong> · {seed.kind} · from {day(seed.first)}</p>
     <EndField value={value} set={v=>{set(v);report('')}} disabled={busy}/>
     <p>Includes the selected day. Leave blank to repeat indefinitely. Extending or clearing restores the original rules.</p>
     {history&&!issue&&<p className="history-note">Matching dates from {day(seed.stop!)} through {day(Math.min(bounds(seed.date).startMin,value?bounds(value).endMin:Infinity)-1440)} will also return in your history.</p>}
     {issue&&<p role="alert">{issue}</p>}
   </>:list&&<Catalogue rows={list} busy={busy} edit={(row,remove)=>void read(row,undefined,remove)}/>}
   {deleting&&<DeleteSeries seed={deleting} cancel={()=>confirm(undefined)} done={()=>{
     show(rows=>rows?.filter(r=>r.id!==deleting.id||r.kind!==deleting.kind))
     confirm(undefined);refresh?.()
   }}/>}
   {error&&<p role="alert">{error}</p>}
   <div className="editor-actions">
     <button disabled={busy} onClick={close}>Cancel</button>
     {seed&&<button className="save-event" disabled={busy||!!issue} onClick={()=>void submit()}>Save</button>}
   </div>
 </dialog>
}

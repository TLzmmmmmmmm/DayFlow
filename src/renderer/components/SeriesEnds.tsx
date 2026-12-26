import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {bounds,localText,parseMinute} from '../../shared/civil'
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

type Summary=Pick<SeriesEnd,'kind'|'id'|'title'|'first'|'stop'>
type Target=SeriesKey&Pick<SeriesEnd,'revision'|'stop'>
const day=(n:number)=>localText(n).slice(0,10)
export function SeriesEnds({target,cancel,saved}:{target?:Target,cancel:()=>void,saved:()=>void}){
 const [source]=useState(target)
 const dialog=useRef<HTMLDialogElement>(null)
 const [list,show]=useState<Summary[]>()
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
 async function read(row:SeriesKey,expected?:Target){
   lock(true)
   const r=await window.dayflow['ends:read']({kind:row.kind,id:row.id})
   lock(false)
   if(!r.ok){report(r.error.message);return}
   if(expected&&(r.data.revision!==expected.revision||r.data.stop!==expected.stop)){
     report('Series changed. Reopen the editor.');return
   }
   report('');select(r.data);set(endDate(r.data.stop)??'')
 }
 useEffect(()=>{
   if(source)void read(source,source)
   else void window.dayflow['ends:list']().then(r=>r.ok?show(r.data):report(r.error.message))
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
 return <dialog className="event-editor series-ends" ref={dialog} aria-labelledby="ends-heading"
   onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}
   onKeyDown={e=>{
     e.stopPropagation()
     if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&!e.nativeEvent.isComposing){e.preventDefault();void submit()}
   }}>
   <header><h2 id="ends-heading">{seed?'End date':'Series ends'}</h2>
     <button aria-label="Close" disabled={busy} onClick={close}>×</button></header>
   {seed?<><p><strong>{seed.title}</strong> · {seed.kind} · from {day(seed.first)}</p>
     <EndField value={value} set={v=>{set(v);report('')}} disabled={busy}/>
     <p>Includes the selected day. Leave blank to repeat indefinitely. Extending or clearing restores the original rules.</p>
     {history&&!issue&&<p className="history-note">Matching dates from {day(seed.stop!)} through {day(Math.min(bounds(seed.date).startMin,value?bounds(value).endMin:Infinity)-1440)} will also return in your history.</p>}
     {issue&&<p role="alert">{issue}</p>}
   </>:list&&<>
     <p>{list.length?'Choose a series, including those with no visible occurrences.':'No repeating series.'}</p>
     {list.map(row=><button className="series-row" disabled={busy} key={row.kind+row.id} onClick={()=>void read(row)}>
       <strong>{row.title}</strong>
       <span>{row.kind} · {day(row.first)} – {endDate(row.stop)??'No end'} · {row.id.slice(0,6)}</span>
     </button>)}
   </>}
   {error&&<p role="alert">{error}</p>}
   <div className="editor-actions">
     <button disabled={busy} onClick={close}>Cancel</button>
     {seed&&<button className="save-event" disabled={busy||!!issue} onClick={()=>void submit()}>Save</button>}
   </div>
 </dialog>
}

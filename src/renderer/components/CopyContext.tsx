import {useEffect,useRef,useState} from 'react'
import {rangeFor,type Purpose,type Preset,type Range} from '../../shared/context'
import {bounds} from '../../shared/civil'
import {useComposition} from '../hooks/useShortcuts'

const labels={planning:'AI Planning',calendar:'Google Calendar',analysis:'AI Analysis'}
const api=window.dayflow

export function CopyMenu({trigger,select,close}:{trigger:HTMLElement,select:(p:Purpose)=>void,close:()=>void}){
 const menu=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
   const el=menu.current!
   el.showModal()
   const r=trigger.getBoundingClientRect()
   el.style.left=Math.min(r.left,innerWidth-el.offsetWidth-8)+'px'
   el.style.top=Math.min(r.bottom+4,innerHeight-el.offsetHeight-8)+'px'
   function resize(){el.close()}
   window.addEventListener('resize',resize)
   return ()=>window.removeEventListener('resize',resize)
 },[trigger])
 return <dialog className="copy-menu" aria-label="Choose purpose" ref={menu} onClose={close}
   onClick={e=>{if(e.target===menu.current)close()}}>
   {(Object.keys(labels) as Purpose[]).map(k=><button key={k} onClick={()=>select(k)}>{labels[k]}</button>)}
 </dialog>
}

function useRange(date:string,initial:Preset){
 const [preset,set]=useState(initial)
 const [custom,change]=useState<Range>({from:date,to:date})
 let range:Range|undefined
 try{
   const r=preset==='custom'?custom:rangeFor(date,preset)
   if(bounds(r.from).startMin<bounds(r.to).endMin)range=r
 }catch{ /* incomplete native date input */ }
 const controls=<>
   <label>Date range<select value={preset} onChange={e=>set(e.target.value as Preset)}>
     <option value="day">Selected day</option><option value="past">Past 7 days</option>
     <option value="next">Next 7 days</option><option value="custom">Custom range</option>
   </select></label>
   {preset==='custom'&&<div className="event-times">{(['from','to'] as const).map(k=>
     <label key={k}>{k==='from'?'From':'To'}<input type="date" value={custom[k]}
       onChange={e=>change({...custom,[k]:e.target.value})}/></label>)}</div>}
   {range?<p>{range.from} → {range.to}</p>:<p role="alert">Choose a valid date range.</p>}
 </>
 return {range,controls}
}

export function ReadPrompt({date}:{date:string}){
 const [open,toggle]=useState(false)
 const [status,set]=useState('')
 const {range,controls}=useRange(date,'day')
 async function copy(){
   if(!range)return
   const r=await api['prompt:copy'](range).catch(()=>null)
   set(r?.ok?'Copied read-only prompt':'Could not copy. Try again.')
 }
 return <div className="read-prompt">
   <button type="button" aria-expanded={open} onClick={()=>{toggle(!open);set('')}}>Import Schedule <span aria-hidden="true">▾</span></button>
   {open&&<section onChange={()=>set('')}>
     <p>Copy the prompt into Gemini to get your timed Google Calendar events. Paste the result below, then select Import.<br/>No DayFlow data is included.</p>
     {controls}
     <button disabled={!range} onClick={()=>void copy()}>Copy prompt</button> {status}
   </section>}
 </div>
}

type Summary={counts:{events:number,tasks:number,completedRepeats:number,goals:number,candidates:number,preferences:boolean},token:string}
type Props={purpose:Purpose,date:string,close:()=>void,done:(message:string)=>void}
export function CopyContext({purpose,date,close,done}:Props){
 const dialog=useRef<HTMLDialogElement>(null)
 const {range,controls}=useRange(date,purpose==='analysis'?'past':'day')
 const [notes,include]=useState(false),[busy,lock]=useState(false)
 const [summary,show]=useState<Summary>()
 const [error,report]=useState(''),[revision,reload]=useState(0)
 const [prefs,edit]=useState<string>(),[saved,saveStatus]=useState(false)
 const planning=purpose==='planning',calendar=purpose==='calendar'
 const from=range?.from,to=range?.to
 const ime=useComposition()
 useEffect(()=>{dialog.current?.showModal()},[])
 useEffect(()=>{
   let active=true
   if(planning)void api['preferences:get']().then(r=>{
     if(active&&r.ok)edit(r.data)
     else if(active)report('Could not load preferences.')
   }).catch(()=>{if(active)report('Could not load preferences.')})
   return ()=>{active=false}
 },[planning])
 useEffect(()=>{
   let active=true
   show(undefined)
   if(from&&to)void api['context:summary']({purpose,from,to,notes}).then(r=>{
     if(!active)return
     if(r.ok)show(r.data)
     else report(r.error.message)
   }).catch(()=>{if(active)report('Could not load data.')})
   return ()=>{active=false}
 },[purpose,notes,from,to,revision])
 async function save(){
   if(prefs===undefined||busy)return
   lock(true)
   report('')
   const result=await api['preferences:save'](prefs).catch(()=>null)
   lock(false)
   if(!result?.ok){report('Save failed. Your draft is still here.');return}
   saveStatus(true)
   show(undefined)
   reload(n=>n+1)
 }
 async function copy(){
   if(!summary||!range||busy)return
   lock(true)
   const result=await api['context:copy']({...range,notes,purpose},summary.token).catch(()=>null)
   lock(false)
   if(result?.ok&&result.data){done('Copied · '+labels[purpose]);return}
   report(result?.ok?'Data changed. Check the updated counts and copy again.':'Copy failed. Try again.')
   reload(n=>n+1)
 }
 const c=summary?.counts
 return <dialog className="event-editor tools context" ref={dialog} aria-label={labels[purpose]} {...ime.handlers}
   onCancel={e=>{e.preventDefault();if(!busy&&!ime.composing(e.nativeEvent as KeyboardEvent))close()}}>
   <header><h2>{labels[purpose]}</h2><button aria-label="Close" disabled={busy} onClick={close}>×</button></header>
   <fieldset disabled={busy} onChange={()=>report('')}>
     {controls}
     {c&&<div className="counts">
       <div>Schedule <b>{c.events}</b></div>
       {!calendar&&<><div>{planning?'Open tasks':'Tasks'} <b>{c.tasks}</b></div>
       <div>{planning?'Open goals':'Current goals'} <b>{c.goals}</b></div></>}
       {c.completedRepeats>0&&<div>Completed repeats <b>{c.completedRepeats}</b></div>}
       {c.candidates>0&&<div>Today’s candidates <b>{c.candidates}</b></div>}
     </div>}
     <label className="include"><input type="checkbox" checked={notes} onChange={e=>include(e.target.checked)}/>Include Notes</label>
     {calendar&&notes&&<p>Notes may be written to external calendar descriptions.</p>}
     {planning&&<details>
       <summary>Personal Planning Preferences</summary>
       <textarea rows={4} aria-label="Planning preferences" disabled={prefs===undefined} value={prefs??''}
         onChange={e=>{edit(e.target.value);saveStatus(false)}}/>
       <div className="choices">
         <button disabled={prefs===undefined} onClick={()=>void save()}>Save</button>
         <button disabled={prefs===undefined} onClick={()=>{edit('');saveStatus(false)}}>Clear</button>
         {saved&&<span>Saved</span>}
       </div>
     </details>}
     {planning&&<p>{c?.preferences?'Includes saved preferences.':'No saved preferences included.'} Only saved changes apply.</p>}
   </fieldset>
   {error&&<div role="alert">{error}</div>}
   <div className="editor-actions">
     <button disabled={busy} onClick={close}>Cancel</button>
     <button className="save-event" disabled={!summary||!range||busy||(planning&&prefs===undefined)} onClick={()=>void copy()}>Copy</button>
   </div>
 </dialog>
}

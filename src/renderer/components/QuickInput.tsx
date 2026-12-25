import {ReadPrompt} from './CopyContext'
import {useEffect,useRef,useState} from 'react'
import {compare,parseBatch,type Slot,type Decisions} from '../../shared/quick-input'
import {localText} from '../../shared/civil'
import {useComposition} from '../hooks/useShortcuts'

type Snapshot={token:string,existing:Slot[]}
type Props={date:string,close:()=>void,done:(message:string)=>void}
function period(s:Slot){
 return localText(s.startMin).replace('T',' ')+' → '+localText(s.endMin).replace('T',' ')
}

export function QuickInput({date,close,done}:Props){
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLTextAreaElement>(null)
 const gutter=useRef<HTMLPreElement>(null),locked=useRef(false)
 const [raw,edit]=useState(date)
 const [discard,confirm]=useState(false)
 const [busy,setBusy]=useState(false)
 const [snapshot,setSnapshot]=useState<Snapshot>()
 const [votes,vote]=useState<Decisions>({})
 const [message,report]=useState('')
 const ime=useComposition()
 const parsed=parseBatch(raw)
 const plan=snapshot?compare(parsed.rows,snapshot.existing,votes):undefined
 useEffect(()=>{
   dialog.current?.showModal()
   input.current?.focus()
   input.current?.select()
 },[])
 function cancel(){
   if(locked.current)return
   if(discard){confirm(false);requestAnimationFrame(()=>input.current?.focus());return}
   if(raw.trim()&&raw.trim()!==date)confirm(true)
   else close()
 }
 function decide(line:number,value:'skip'|'create'){
   const next:Decisions={}
   for(const [k,v] of Object.entries(votes))if(+k<line)next[+k]=v
   vote({...next,[line]:value})
 }
 async function submit(){
   if(locked.current||discard||parsed.errors.length||plan?.pending)return
   locked.current=true
   setBusy(true)
   report('')
   try{
     let current=snapshot
     if(!current){
       const check=await window.dayflow['import:inspect'](raw)
       if(!check.ok){report(check.error.message);return}
       current=check.data
       if(compare(parsed.rows,current.existing,{}).pending){setSnapshot(current);return}
     }
     const result=await window.dayflow['import:commit'](raw,current.token,votes)
     if(!result.ok){report(result.error.message);return}
     if(result.data.status!=='done'){
       vote({})
       setSnapshot(undefined)
       const next=await window.dayflow['import:inspect'](raw)
       if(next.ok)setSnapshot(next.data)
       report(next.ok?'Schedule changed. Review the new comparison before importing.':next.error.message)
       return
     }
     const {created,duplicates,skipped}=result.data
     done('Created '+created+' · Duplicates '+duplicates+' · Skipped '+skipped)
   }catch{report('Result unconfirmed. Retry to check for duplicates.')}
   finally{locked.current=false;setBusy(false)}
 }
 return <dialog className="event-editor tools" aria-label="Quick Input" ref={dialog} {...ime.handlers}
   onCancel={e=>{e.preventDefault();if(!ime.composing(e.nativeEvent as KeyboardEvent))cancel()}}
   onKeyDown={e=>{
     if(ime.composing(e.nativeEvent)){if(e.key==='Escape')e.preventDefault();return}
     if(!(e.target as HTMLElement).closest('.read-prompt')&&e.ctrlKey&&e.key==='Enter'&&!e.repeat){e.preventDefault();void submit()}
   }}>
   <header><h2>{discard?'Discard draft?':plan?'Review conflicts':'Quick Input'}</h2>
     <button aria-label="Close" disabled={busy} onClick={cancel}>×</button></header>
   {discard&&<div className="editor-actions">
     <button onClick={close} className="discard">Discard</button>
     <button className="save-event" onClick={cancel}>Keep editing</button>
   </div>}
   <div hidden={discard}>
   {plan&&<div className="conflicts">
     <p>Decide in input order. Changing an earlier choice resets later choices.</p>
     {plan.conflicts.map(({row,pairs})=><section key={row.line}>
       <strong>Line {row.line} · {row.title}</strong>
       <div>{period(row)}</div>
       {pairs.map(({other,same,minutes},i)=><div key={i} className="pair">
         <b>{other.title}</b> · {[same?'Same name, different time':'',minutes?minutes+' min overlap':''].filter(Boolean).join(' · ')}
         <div>{period(other)}</div>
       </div>)}
       <div className="choices">{(['skip','create'] as const).map(v=>
         <button key={v} disabled={busy} aria-pressed={votes[row.line]===v}
           onClick={()=>decide(row.line,v)}>{v==='skip'?'Skip':'Create anyway'}</button>)}</div>
     </section>)}
     <div>{plan.accepted.length} to create · {plan.duplicates} duplicates · {plan.skipped} skipped</div>
   </div>}
   <div hidden={!!plan}>
     <p>YYYY-MM-DD &nbsp; / &nbsp; HH:MM-HH:MM[+N] Title</p>
     <ReadPrompt date={date}/>
     <div className="draft">
       <pre ref={gutter} aria-hidden="true">{raw.split('\n').map((_,i)=>i+1).join('\n')}</pre>
       <textarea ref={input} aria-label="Event text" readOnly={busy} wrap="off" spellCheck={false}
         onScroll={e=>{if(gutter.current)gutter.current.scrollTop=e.currentTarget.scrollTop}}
         value={raw} onChange={e=>{edit(e.target.value);report('')}}/>
     </div>
     <p>{parsed.rows.length} events · {parsed.dates} dates</p>
     {raw.trim()!==date&&parsed.errors.map(({line,reason},i)=>
       <div role="alert" key={i}><button onClick={()=>{
         const lines=raw.split('\n'),offset=lines.slice(0,line-1).reduce((n,s)=>n+s.length+1,0)
         input.current?.focus()
         input.current?.setSelectionRange(offset,offset+lines[line-1].length)
       }}>Line {line} · {reason}</button></div>)}
   </div>
   {message&&<p role="alert">{message}</p>}
   <div className="editor-actions">
     {plan&&<button disabled={busy} onClick={()=>{setSnapshot(undefined);vote({});report('')}}>Back</button>}
     <button disabled={busy} onClick={cancel}>Cancel</button>
     <button title="Ctrl+Enter" className="save-event" disabled={busy||!!parsed.errors.length||!!plan?.pending}
       onClick={()=>void submit()}>Import</button>
   </div></div>
 </dialog>
}

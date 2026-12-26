import {useLayoutEffect,useRef} from 'react'
import {localText} from '../../shared/civil'
import {hasMatch,type Choice} from '../../shared/following'

export function ScopeDialog({kind,start,next,days,cancel,choose}:{
 kind:'tasks'|'events',start:number,next:number,days:number[],cancel:()=>void,choose:(choice:Choice)=>void
}){
 const ref=useRef<HTMLDialogElement>(null)
 const initial=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{
   const el=ref.current!
   el.showModal()
   initial.current!.focus()
   return ()=>el.close()
 },[])
 const date=localText(next).slice(0,10)
 return <dialog ref={ref} className="event-editor range-choice" aria-labelledby="scope-heading"
   aria-describedby="scope-description" onCancel={e=>{e.preventDefault();e.stopPropagation();cancel()}}
   onKeyDown={e=>e.stopPropagation()}>
   <header><h2 id="scope-heading">Apply changes</h2><button aria-label="Close" onClick={cancel}>×</button></header>
   <div id="scope-description">
     <p>The next rule starts on <strong>{date}</strong>.</p>
     <p>Choose “Until next change” to edit only the dates before {date}.</p>
     {!hasMatch(start,days,next)&&<p role="alert">No selected weekday falls before {date}. This rule will create no {kind} in that interval.</p>}
     <p>Choose “All following {kind}” to replace later rules. Completed {kind}, exceptions and the stop date stay unchanged.</p>
   </div>
   <div className="editor-actions">
     <button ref={initial} className="save-event" onClick={()=>choose('until')}>Until next change</button>
     <button onClick={()=>choose('all')}>All following {kind}</button>
     <button onClick={cancel}>Cancel</button>
   </div>
 </dialog>
}

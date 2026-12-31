import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {parseMinute,today} from '../../shared/civil'

type Preview={date:string,events:number,tasks:number,token:string}

export function ClearHistory({close,saved}:{close:()=>void,saved:()=>Promise<void>}){
  const [date,setDate]=useState(today)
  const [preview,setPreview]=useState<Preview>()
  const [confirming,confirm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,report]=useState('')
  const [iteration,recheck]=useState(0)
  const pending=useRef(false)
  const modal=useRef<HTMLDialogElement>(null)
  const cancel=useRef<HTMLButtonElement>(null)
  const valid=parseMinute(date+'T00:00')!==undefined&&date<=today()
  const ready=valid&&preview?.date===date&&!!(preview.events||preview.tasks)

  useLayoutEffect(()=>{
    const el=modal.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useLayoutEffect(()=>{
    if(confirming)cancel.current?.focus()
  },[confirming])
  useEffect(()=>{
    if(!valid)return
    let active=true,token:string|undefined
    const api=window.dayflow
    function failed(){if(active)report('Could not count history. Reopen to try again.')}
    void api['history:preview'](date).then(r=>{
      if(!r.ok){failed();return}
      token=r.data.token
      if(active)setPreview(r.data)
      else void api['history:cancel'](token)
    },failed)
    return ()=>{
      active=false
      if(token)void api['history:cancel'](token)
    }
  },[date,iteration,valid])

  function dismiss(){
    if(!pending.current)close()
  }
  async function remove(){
    if(!preview||!ready||pending.current)return
    pending.current=true
    setBusy(true)
    const result=await window.dayflow['history:commit'](date,preview.token).catch(()=>undefined)
    if(result?.ok){await saved();return}
    pending.current=false
    setBusy(false)
    confirm(false)
    setPreview(undefined)
    if(result?.error.code==='HISTORY_CONFLICT'){
      report(result.error.message)
      recheck(i=>i+1)
    }else report(result?'Deletion failed. Reopen to review history.':'Connection lost. Reload to check history before trying again.')
  }
  return <dialog className="event-editor history" ref={modal} aria-labelledby="history-heading"
    onCancel={e=>{e.preventDefault();e.stopPropagation();dismiss()}} onKeyDown={e=>e.stopPropagation()}>
    <h2 id="history-heading">{confirming?'Delete History?':'Clear History'}</h2>
    {confirming&&preview?
      <p>This will permanently delete <strong>{preview.events} events</strong> and <strong>{preview.tasks} tasks</strong> before <strong>{
        new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date+'T00:00Z'))
      }</strong>.</p>:
      <>
        <p>Delete all events and tasks before the selected date, regardless of completion status.</p>
        <label>Before
          <input type="date" value={date} required min="0001-01-01" max={today()} onChange={e=>{
            setPreview(undefined)
            report('')
            setDate(e.currentTarget.value)
          }}/>
        </label>
        <p role="status" className="counts">{!valid?'Choose today or an earlier date.':preview?
          preview.events+' Events · '+preview.tasks+' Tasks will be deleted.':error?'':'Counting…'}</p>
      </>}
    {error&&<p role="alert">{error}</p>}
    <p className="warning">This action cannot be undone.</p>
    <div className="editor-actions">
      <button ref={cancel} disabled={busy} onClick={dismiss}>Cancel</button>
      {confirming?<button key="delete" className="destroy" disabled={!ready||busy}
        onClick={e=>{if(e.detail<2)void remove()}}>{busy?'Deleting…':'Delete'}</button>:
        <button key="review" className="destroy" disabled={!ready} onClick={()=>{report('');confirm(true)}}>Delete History</button>}
    </div>
  </dialog>
}

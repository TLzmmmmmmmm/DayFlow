import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {DateTime} from 'luxon'
import {eventTime,type ScheduleEvent} from '../../shared/schedule'

export function PanelAdd({label,add}:{label:string,add:()=>void}) {
  return <button className="panel-add" aria-label={label} onClick={add}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 8h10M8 3v10"/></svg>
  </button>
}

export function NoteIcon({notes}:{notes:string}) {
  if (!notes.trim()) return null
  return <svg className="note-icon" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"
    stroke="currentColor" fill="none" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
    <path d="M2.5 2.5h11v8l-3 3h-8zM10 13v-3h3M5.5 6h5M5.5 8.5h2.5"/>
  </svg>
}

type Hover = {id:string,x:number,y:number}
export function NotePreview({events}:{events:ScheduleEvent[]}) {
  const [hover,setHover]=useState<Hover>()
  const tip=useRef<HTMLDivElement>(null)
  const item=events.find(e=>e.id===hover?.id)
  // Keep hover state outside FullCalendar. A preview never handles input.
  useEffect(()=>{
    let target:Element|null=null
    let timer:number|undefined
    function close() {
      window.clearTimeout(timer)
      target=null
      setHover(undefined)
    }
    function move(e:PointerEvent) {
      const el=e.target instanceof Element && !e.buttons && e.pointerType==='mouse'
        ? e.target.closest<HTMLElement>('.calendar .event[data-id],.agenda [data-id]') : null
      if (el===target) return
      close()
      const id=el?.dataset.id
      if (!el || !id) return
      target=el
      timer=window.setTimeout(()=>{
        if (el.isConnected && el.matches(':hover')) setHover({id,x:e.clientX,y:e.clientY})
      },400)
    }
    document.addEventListener('pointermove',move)
    document.addEventListener('pointerdown',close,true)
    document.addEventListener('pointerleave',close)
    document.addEventListener('scroll',close,true)
    window.addEventListener('blur',close)
    window.addEventListener('resize',close)
    return ()=>{
      window.clearTimeout(timer)
      document.removeEventListener('pointermove',move)
      document.removeEventListener('pointerdown',close,true)
      document.removeEventListener('pointerleave',close)
      document.removeEventListener('scroll',close,true)
      window.removeEventListener('blur',close)
      window.removeEventListener('resize',close)
    }
  },[])
  useLayoutEffect(()=>{
    const el=tip.current
    if (!el || !hover) return
    const {width,height}=el.getBoundingClientRect()
    el.style.left=Math.max(8,Math.min(hover.x+14,innerWidth-width-8))+'px'
    el.style.top=Math.max(8,hover.y+height+22<=innerHeight?hover.y+14:hover.y-height-12)+'px'
  },[hover,item])
  if (!item?.notes.trim()) return null
  const format=(ms:number)=>DateTime.fromMillis(ms).toFormat("MMM d HH:mm 'UTC'ZZ")
  const start=DateTime.fromMillis(item.startAtMs)
  const end=DateTime.fromMillis(item.endAtMs)
  const range=start.hasSame(end,'day') && start.getPossibleOffsets().length===1 && end.getPossibleOffsets().length===1
    ? eventTime(item) : format(item.startAtMs)+' – '+format(item.endAtMs)
  return <div ref={tip} role="tooltip" className="note-preview">
    <strong>{item.title}</strong>
    <small>{range} · {item.category[0].toUpperCase()+item.category.slice(1)}</small>
    <p>{item.notes.slice(0,600)}{item.notes.length>600?'…':''}</p>
  </div>
}

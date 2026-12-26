import {ruleText} from '../../shared/recurrence'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {crossesDay,hoverTime,type ScheduleEvent} from '../../shared/schedule'

export function PanelAdd({label,add}:{label:string,add:()=>void}) {
  return <button className="panel-add" aria-label={label} onClick={add}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 8h10M8 3v10"/></svg>
  </button>
}

export function RepeatIcon({item}:{item:ScheduleEvent}){
  return item.repeat?<CycleIcon/>:null
}
export function CycleIcon(){
  return <svg className="repeat-icon" aria-hidden="true" width="16" height="16"
    viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9V8a3 3 0 0 1 3-3h10m-3-3 3 3-3 3M17 11v1a3 3 0 0 1-3 3H4m3 3-3-3 3-3"/>
  </svg>
}

export function NoteIcon({notes}:{notes:string}) {
  if (!notes.trim()) return null
  return <svg className="note-icon" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"
    stroke="currentColor" fill="none" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
    <path d="M2.5 2.5h11v8l-3 3h-8zM10 13v-3h3M5.5 6h5M5.5 8.5h2.5"/>
  </svg>
}

type Hover = {id:string,x:number,y:number}
export function NotePreview({events,date}:{date:string,events:ScheduleEvent[]}) {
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
  if (!item||(!crossesDay(item)&&!item.repeat&&!item.notes.trim())) return null
  return <div ref={tip} role="tooltip" className="note-preview">
    <strong>{item.title}</strong>
    <small>{hoverTime(item,date)}</small>
    {item.repeat&&<small>{ruleText(item.repeat.days,item.repeat.stop)}</small>}
    {item.notes.trim()&&<p>{item.notes.slice(0,600)}{item.notes.length>600?'…':''}</p>}
  </div>
}

import {useEffectEvent,useImperativeHandle,useLayoutEffect,useRef,useState,type Ref,type RefObject} from 'react'
import {eventTime,type ScheduleEvent} from '../../shared/schedule'

export type Locator = (id:string) => void
type Side = 'earlier'|'later'
type Groups = Record<Side,string[]>
type Props = {
  grid: RefObject<HTMLDivElement|null>
  locate: Ref<Locator>
  events: ScheduleEvent[]
  select: Locator
  editing: boolean
}

// Use the interval harness, not the card inset or its resize handles.
// The harness is already clipped to the local day by FullCalendar.
function intervals(view:HTMLElement) {
  const boxes = new Map<string,DOMRect>()
  for (const el of view.querySelectorAll<HTMLElement>('.fc-timegrid-event-harness .event[data-id]')) {
    if (el.closest('.fc-event-mirror')) continue
    const rect = el.closest('.fc-timegrid-event-harness')!.getBoundingClientRect()
    if (rect.height && rect.width) boxes.set(el.dataset.id!,rect)
  }
  return boxes
}

const epsilon = .5
function reveal(view:HTMLElement,rect:DOMRect) {
  const top = view.getBoundingClientRect().top + view.clientTop
  const bottom = top + view.clientHeight
  view.scrollTo({top:view.scrollTop,behavior:'instant'})
  if (rect.top >= top-epsilon && rect.bottom <= bottom+epsilon) return
  const padding = rect.height > view.clientHeight ? 40 : Math.min(40,(view.clientHeight-rect.height)/2)
  const shift = rect.top < top || rect.height > view.clientHeight
    ? rect.top-top-padding : rect.bottom-bottom+padding
  view.scrollTo({top:view.scrollTop+shift,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}

export function CalendarEdges({grid,locate,events,select,editing}:Props) {
  const [groups,setGroups] = useState<Groups>({earlier:[],later:[]})
  const [hover,setHover] = useState<Side>()
  const [busy,setBusy] = useState(false)
  const timer = useRef<number>(undefined)
  const scroller = useRef<HTMLElement|null>(null)
  function close() {
    clearTimeout(timer.current)
    setHover(undefined)
  }
  function jump(id:string) {
    close()
    const view = scroller.current
    const rect = view && intervals(view).get(id)
    if (view && rect) reveal(view,rect)
    else {
      const folds = grid.current?.parentElement?.querySelector<HTMLElement>('.fold-rows')
      const row = folds?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)
      if (folds && row) reveal(folds,row.getBoundingClientRect())
    }
  }
  useImperativeHandle(locate,()=>jump)

  useLayoutEffect(()=>{
    if (editing) close()
  },[editing])

  const currentEvents = useEffectEvent(()=>events)
  useLayoutEffect(()=>{
    const root = grid.current!
    const view = root.querySelector<HTMLElement>('.fc-timegrid-slots')?.closest<HTMLElement>('.fc-scroller')
    if (!view) return
    scroller.current = view
    let frame = 0
    let pressed = false
    let last = ''
    function measure() {
      frame = 0
      if (pressed || !view?.isConnected) return
      const top = view.getBoundingClientRect().top + view.clientTop
      const bottom = top + view.clientHeight
      const boxes = intervals(view)
      const next:Groups = {earlier:[],later:[]}
      for (const item of currentEvents()) {
        const rect = boxes.get(item.id)
        if (!rect) continue
        if (rect.bottom <= top+epsilon) next.earlier.push(item.id)
        else if (rect.top >= bottom-epsilon) next.later.push(item.id)
      }
      const signature = next.earlier.join(',')+'|'+next.later.join(',')
      if (signature !== last) {
        last = signature
        setGroups(next)
      }
    }
    function schedule() {
      if (!frame && !pressed) frame = requestAnimationFrame(measure)
    }
    function press(e:PointerEvent) {
      if (!(e.target as Element).closest('.fc')) return
      view?.scrollTo({top:view.scrollTop,behavior:'instant'})
      pressed = true
      close()
      setBusy(true)
    }
    function release() {
      if (!pressed) return
      pressed = false
      setBusy(false)
      schedule()
    }
    const resize = new ResizeObserver(()=>{close(); schedule()})
    resize.observe(view)
    const observer = new MutationObserver(schedule)
    observer.observe(view,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']})
    view.addEventListener('scroll',schedule,{passive:true})
    root.addEventListener('pointerdown',press,true)
    window.addEventListener('pointerup',release,true)
    window.addEventListener('pointercancel',release,true)
    window.addEventListener('blur',release)
    window.addEventListener('blur',close)
    document.addEventListener('scroll',close,true)
    schedule()
    return ()=>{
      cancelAnimationFrame(frame)
      clearTimeout(timer.current)
      resize.disconnect()
      observer.disconnect()
      view.removeEventListener('scroll',schedule)
      root.removeEventListener('pointerdown',press,true)
      window.removeEventListener('pointerup',release,true)
      window.removeEventListener('pointercancel',release,true)
      window.removeEventListener('blur',release)
      window.removeEventListener('blur',close)
      document.removeEventListener('scroll',close,true)
      view.scrollTo({top:view.scrollTop,behavior:'instant'})
      scroller.current = null
    }
  },[grid])

  if (busy || editing) return null
  function chip(side:Side) {
    const earlier = side==='earlier'
    const ids = new Set(groups[side])
    const items = events.filter(item=>ids.has(item.id)).sort((a,b)=>a.startAtMs-b.startAtMs)
    if (!items.length) return null
    const target = earlier ? items.reduce((a,b)=>a.endAtMs>b.endAtMs?a:b) : items[0]
    return <div className={'edge-anchor '+side}>
      <button type="button" className={'edge-chip '+side}
        onPointerEnter={()=>{close(); timer.current=window.setTimeout(()=>setHover(side),400)}}
        onPointerLeave={close} onClick={()=>{select(target.id);jump(target.id)}}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 14V2M3 7l5-5 5 5"/></svg>
        {items.length} {side} event{items.length===1?'':'s'}
      </button>
      {hover===side && <div role="tooltip" className="note-preview edge-preview">
        <strong>{earlier?'Earlier':'Later'} events</strong>
        {items.slice(0,5).map(item=><div key={item.id} className={item.category}>
          <i/><time>{eventTime(item)}</time><span>{item.title}</span>
        </div>)}
        {items.length>5 && <small>+{items.length-5} more</small>}
      </div>}
    </div>
  }
  return <>{(['earlier','later'] as const).map(side=>
    <Fade key={side} content={chip(side)}/>)}</>
}

// Keep only the last painted chip during its brief exit. Inert immediately
// removes it from hit testing and keyboard navigation.
function Fade({content}:{content:React.ReactElement|null}) {
  const last = useRef<React.ReactElement|null>(null)
  const [exit,setExit] = useState<React.ReactElement|null>(null)
  useLayoutEffect(()=>{
    if (!content && last.current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setExit(last.current)
    } else if (content) setExit(null)
    last.current = content
  },[content])
  if (content) return content
  return exit && <div inert className="edge-exit" onAnimationEnd={()=>setExit(null)}>{exit}</div>
}

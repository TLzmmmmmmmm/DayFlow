import type { EventDropArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import type { ScheduleEvent } from '../../shared/schedule'

// Only the isolated Playwright observer installs this in-memory sink.
export function dragProbe(reason:string,details:Record<string,unknown>={}){
  const sink=Reflect.get(window,'dayflowDragProbe')
  if(Array.isArray(sink))sink.push({reason,at:performance.now(),...details})
}

// Day view has one 15-minute snap per row. Client rects include current scroll
// and zoom. Save the row at press time, never the original pixel offset.
function slotAt(grid:Element, x:number, y:number) {
  const viewport = grid.closest('.fc-scroller')?.getBoundingClientRect()
  if (!viewport || y < viewport.top || y >= viewport.bottom) return -1
  return [...grid.querySelectorAll('tr')].findIndex(row => {
    const rect = row.getBoundingClientRect()
    return y >= rect.top && y < rect.bottom && x >= rect.left && x < rect.right
  })
}

export function gestureOrigin(container:HTMLElement, target:EventTarget, x:number, y:number) {
  const handle = target instanceof Element && target.closest('.fc-event-resizer')
  const grid = container.querySelector('.fc-timegrid-slots')
  if (!(target instanceof Element) || !grid) return
  const subject=target.closest('.fc-event')
  const id=subject?.querySelector<HTMLElement>('[data-id]')?.dataset.id
  const slot=slotAt(grid,x,y)
  if(!id||!subject||slot<0){
    if(subject)dragProbe('press-missing',{slot,identified:!!id})
    return
  }
  // FullCalendar anchors body drags at the centre of the intersection
  // of the subject and the initial hit, NOT at the raw pointer position.
  // Save a relative offset so the release can use live (scrolled) rows.
  const rect=subject.getBoundingClientRect()
  const row=grid.querySelectorAll('tr')[slot].getBoundingClientRect()
  const top=Math.max(rect.top,row.top), bottom=Math.min(rect.bottom,row.bottom)
  if(!handle&&bottom<=top){dragProbe('empty-intersection');return}
  const offset=handle?0:(top+bottom)/2-y
  dragProbe('press',{slot,y,offset,top,bottom})
  return {id,grid,slot,offset,start:handle ? handle.classList.contains('fc-event-resizer-start') : undefined}
}

type Origin = ReturnType<typeof gestureOrigin>

function releaseDelta(origin:Origin, change:EventResizeDoneArg | EventDropArg, item?:ScheduleEvent) {
  const {event,oldEvent,jsEvent} = change
  function reject(reason:string){dragProbe(reason);return undefined}
  if(!origin)return reject('missing-origin')
  if(!origin.grid.isConnected)return reject('detached-grid')
  if(origin.id!==event.id||!item)return reject('identity-changed')
  if(item.startMin*60000!==oldEvent.start?.getTime()||item.endMin*60000!==oldEvent.end?.getTime())
    return reject('displayed-range-changed')
  if(!event.start||!event.end)return reject('missing-range')
  const point = jsEvent instanceof TouchEvent ? jsEvent.changedTouches[0] : jsEvent
  if(!point)return reject('missing-release')
  const raw=slotAt(origin.grid,point.clientX,point.clientY)
  if(raw<0)return reject('pointer-outside')
  const slot=origin.offset===0?raw:slotAt(origin.grid,point.clientX,point.clientY+origin.offset)
  if(slot<0)return reject('release-outside')
  dragProbe('release',{raw,slot,press:origin.slot,y:point.clientY,offset:origin.offset})
  if(slot===origin.slot)return reject('same-hit')
  return (slot-origin.slot)*15*60000
}

export function matchesDrop(origin:Origin,change:EventDropArg,item?:ScheduleEvent) {
  if(origin?.start!==undefined){dragProbe('handle-as-body');return false}
  const expected=releaseDelta(origin,change,item)
  if(expected===undefined)return false
  const actual=change.delta.days*86400000+change.delta.milliseconds
  dragProbe(expected===actual?'matched':'delta-mismatch',{expected,actual})
  return expected===actual
}

export function matchesRelease(origin:Origin,change:EventResizeDoneArg,item?:ScheduleEvent) {
  const delta = releaseDelta(origin,change,item)
  const {event} = change
  if (delta === undefined || origin?.start === undefined || !event.start || !event.end || !item) return false
  const start = event.start.getTime()
  const end = event.end.getTime()
  return origin.start
    ? end === item.endMin*60000 && start-item.startMin*60000 === delta
    : start === item.startMin*60000 && end-item.endMin*60000 === delta
}

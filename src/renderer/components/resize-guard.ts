import type { EventDropArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import type { ScheduleEvent } from '../../shared/schedule'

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
  const id = target.closest('.fc-event')?.querySelector<HTMLElement>('[data-id]')?.dataset.id
  const slot = slotAt(grid,x,y)
  if (slot >= 0 && id) return {id,grid,slot,start:handle ? handle.classList.contains('fc-event-resizer-start') : undefined}
}

// The calendar snaps in local civil time, not elapsed UTC time. Include the date
// so crossing midnight and a change of UTC offset are handled independently.
export function wall(ms:number) {
  return ms - new Date(ms).getTimezoneOffset()*60000
}

type Origin = ReturnType<typeof gestureOrigin>

function releaseDelta(origin:Origin, change:EventResizeDoneArg | EventDropArg, item?:ScheduleEvent) {
  const {event,oldEvent,jsEvent} = change
  if (!origin || !origin.grid.isConnected || origin.id !== event.id || !item ||
      item.startAtMs !== oldEvent.start?.getTime() || item.endAtMs !== oldEvent.end?.getTime() ||
      !event.start || !event.end) return
  const point = jsEvent instanceof TouchEvent ? jsEvent.changedTouches[0] : jsEvent
  if (!point) return
  const slot = slotAt(origin.grid,point.clientX,point.clientY)
  if (slot < 0 || slot === origin.slot) return
  return (slot-origin.slot)*15*60000
}

export function matchesDrop(origin:Origin,change:EventDropArg,item?:ScheduleEvent) {
  return origin?.start === undefined &&
    releaseDelta(origin,change,item) === change.delta.days*86400000+change.delta.milliseconds
}

export function matchesRelease(origin:Origin,change:EventResizeDoneArg,item?:ScheduleEvent) {
  const delta = releaseDelta(origin,change,item)
  const {event} = change
  if (delta === undefined || origin?.start === undefined || !event.start || !event.end || !item) return false
  const start = event.start.getTime()
  const end = event.end.getTime()
  return origin.start
    ? end === item.endAtMs && wall(start)-wall(item.startAtMs) === delta
    : start === item.startAtMs && wall(end)-wall(item.endAtMs) === delta
}

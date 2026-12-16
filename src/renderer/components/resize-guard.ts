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

export function resizeOrigin(container:HTMLElement, target:EventTarget, x:number, y:number) {
  const handle = target instanceof Element && target.closest('.fc-event-resizer')
  const grid = container.querySelector('.fc-timegrid-slots')
  if (!handle || !grid) return
  const id = handle.closest('.fc-event')?.querySelector<HTMLElement>('[data-id]')?.dataset.id
  const slot = slotAt(grid,x,y)
  if (slot >= 0 && id) return {id,grid,slot,start:handle.classList.contains('fc-event-resizer-start')}
}

// The calendar snaps in local civil time, not elapsed UTC time. Include the date
// so crossing midnight and a change of UTC offset are handled independently.
export function wall(ms:number) {
  return ms - new Date(ms).getTimezoneOffset()*60000
}

export function matchesRelease(origin:ReturnType<typeof resizeOrigin>, change:EventResizeDoneArg, item?:ScheduleEvent) {
  const {event,oldEvent,jsEvent} = change
  if (!origin || !origin.grid.isConnected || origin.id !== event.id || !item ||
      item.startAtMs !== oldEvent.start?.getTime() || item.endAtMs !== oldEvent.end?.getTime() ||
      !event.start || !event.end) return false
  const point = jsEvent instanceof TouchEvent ? jsEvent.changedTouches[0] : jsEvent
  if (!point) return false
  const slot = slotAt(origin.grid,point.clientX,point.clientY)
  if (slot < 0 || slot === origin.slot) return false
  const delta = (slot-origin.slot)*15*60000
  const start = event.start.getTime()
  const end = event.end.getTime()
  return origin.start
    ? end === item.endAtMs && wall(start)-wall(item.startAtMs) === delta
    : start === item.startAtMs && wall(end)-wall(item.endAtMs) === delta
}

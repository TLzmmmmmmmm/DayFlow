import type { DateTime } from 'luxon'
import { bounds, localText, type PlanMinute } from './civil'

export interface ScheduleEvent {
  repeat?: {days:number[],revision:number,stop:number|null}
  id: string
  title: string
  colorKey: number
  completed: boolean
  startMin: PlanMinute
  endMin: PlanMinute
  notes: string
  createdAtMs: number
  updatedAtMs: number
}

export function eventTime(event: ScheduleEvent) {
  const start=localText(event.startMin), end=localText(event.endMin)
  const days=Math.floor(event.endMin/1440)-Math.floor(event.startMin/1440)
  return start.slice(11)+' – '+end.slice(11)+(days?' +'+days+'d':'')
}

export function visibleEvents(events: ScheduleEvent[], date: DateTime) {
  const { startMin, endMin } = bounds(date.toISODate()!)
  return events.filter(item => item.startMin < endMin && item.endMin > startMin)
    .sort((a,b) => a.startMin - b.startMin)
}

export type EventDraft = {title:string,notes:string,startMin:number,endMin:number}

export function appearance(event:ScheduleEvent){
  return event.completed?'event-done':'tone-'+event.colorKey
}

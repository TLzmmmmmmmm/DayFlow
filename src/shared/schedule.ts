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

type Range=Pick<ScheduleEvent,'startMin'|'endMin'>
export function crossesDay(event:Range){
  return Math.floor(event.startMin/1440)!==Math.floor(event.endMin/1440)
}

export function eventTime(event:Range,date:string) {
  const origin=bounds(date).startMin
  function endpoint(value:number){
    const days=Math.floor((value-origin)/1440)
    const suffix=days===0?'':days>0?' +'+days+'d':' −'+Math.abs(days)+'d'
    return localText(value).slice(11)+suffix
  }
  return endpoint(event.startMin)+' – '+endpoint(event.endMin)
}

export function hoverTime(event:Range,date:string){
  if(!crossesDay(event))return eventTime(event,date)
  return localText(event.startMin).replace('T',' ')+' → '+localText(event.endMin).replace('T',' ')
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

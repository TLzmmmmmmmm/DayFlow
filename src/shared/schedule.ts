import type { DateTime } from 'luxon'
import { dayRange } from './time'

export interface ScheduleEvent {
  id: string
  title: string
  category: 'study' | 'project' | 'work' | 'health' | 'personal' | 'other'
  startAtMs: number
  endAtMs: number
  notes: string
  createdAtMs: number
  updatedAtMs: number
}

export function eventTime(event: ScheduleEvent) {
  const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
  return clock(event.startAtMs) + ' – ' + clock(event.endAtMs)
}

export function visibleEvents(events: ScheduleEvent[], date: DateTime) {
  const { startMs, endMs } = dayRange(date.toISODate()!, date.zoneName!)
  return events.filter(item => item.startAtMs < endMs && item.endAtMs > startMs)
    .sort((a,b) => a.startAtMs - b.startAtMs)
}

export type EventDraft = Omit<ScheduleEvent,'id'|'createdAtMs'|'updatedAtMs'>

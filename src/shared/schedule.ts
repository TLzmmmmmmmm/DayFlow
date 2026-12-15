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

import type { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../src/shared/schedule'

export function sampleDay(date: DateTime): ScheduleEvent[] {
  const items: [string, string, ScheduleEvent['category'], number, number][] = [
    ['ml', 'Machine Learning', 'study', 9, 11],
    ['code', 'LeetCode', 'work', 11, 12],
    ['lunch', 'Lunch', 'personal', 12, 13],
    ['gym', '健身', 'health', 14, 15.5],
    ['ai', 'AI Project', 'project', 16, 19],
    ['read', 'Reading', 'study', 20, 21]
  ]
  const at = (hour: number) => date.set({ hour: Math.floor(hour), minute: hour % 1 * 60 }).toMillis()
  return items.map(([id, title, category, start, end]) => ({
    id, title, category, notes: '', startAtMs: at(start), endAtMs: at(end),
    createdAtMs: date.toMillis(), updatedAtMs: date.toMillis()
  }))
}

import type { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../src/shared/schedule'

export function sampleDay(date: DateTime): ScheduleEvent[] {
  const items: [string, string, ScheduleEvent['category'], number, number][] = [
    ['a0000000-0000-4000-8000-000000000001', 'Machine Learning', 'study', 9, 11],
    ['b0000000-0000-4000-8000-000000000001', 'LeetCode', 'work', 11, 12],
    ['c0000000-0000-4000-8000-000000000001', 'Lunch', 'personal', 12, 13],
    ['d0000000-0000-4000-8000-000000000001', '健身', 'health', 14, 15.5],
    ['e0000000-0000-4000-8000-000000000001', 'AI Project', 'project', 16, 19],
    ['f0000000-0000-4000-8000-000000000001', 'Reading', 'study', 20, 21]
  ]
  const at = (hour: number) => date.set({ hour: Math.floor(hour), minute: hour % 1 * 60 }).toMillis()
  return items.map(([id, title, category, start, end]) => ({
    id, title, category, notes: '', startAtMs: at(start), endAtMs: at(end),
    createdAtMs: date.toMillis(), updatedAtMs: date.toMillis()
  }))
}

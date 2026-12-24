import {minute,bounds} from '../../src/shared/civil'
import type { DateTime } from 'luxon'
import type { ScheduleEvent } from '../../src/shared/schedule'

export function sampleDay(date: DateTime): ScheduleEvent[] {
  const items: [string, string, number, number, number][] = [
    ['a0000000-0000-4000-8000-000000000001', 'Machine Learning', 0, 9, 11],
    ['b0000000-0000-4000-8000-000000000001', 'LeetCode', 3, 11, 12],
    ['c0000000-0000-4000-8000-000000000001', 'Lunch', 2, 12, 13],
    ['d0000000-0000-4000-8000-000000000001', '健身', 4, 14, 15.5],
    ['e0000000-0000-4000-8000-000000000001', 'AI Project', 1, 16, 19],
    ['f0000000-0000-4000-8000-000000000001', 'Reading', 0, 20, 21]
  ]
  const at = (hour: number) => minute(bounds(date.toISODate()!).startMin+hour*60)
  return items.map(([id, title, colorKey, start, end]) => ({
    id, title, colorKey, completed:false, notes: '', startMin: at(start), endMin: at(end),
    createdAtMs: date.toMillis(), updatedAtMs: date.toMillis()
  }))
}

import { DateTime } from 'luxon'

export function dayRange(date: string, zone: string) {
  const start = DateTime.fromISO(date, { zone }).startOf('day')
  if (!start.isValid) throw new RangeError('Invalid local date or zone')
  return { startMs: start.toMillis(), endMs: start.plus({ days: 1 }).startOf('day').toMillis() }
}

export function weekDates(date: string): string[] {
  const monday = DateTime.fromISO(date).startOf('week')
  if (!monday.isValid) throw new RangeError('Invalid week date')
  return Array.from({length: 7}, (_, i) => monday.plus({days: i}).toISODate())
}

// HTML datetime-local supplies a wall clock with no offset. Luxon otherwise
// normalizes a missing spring hour and chooses one side of the fall fold.
export function resolveLocal(local:string,zone:string):number[] {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) return []
  const parsed = DateTime.fromISO(local,{zone})
  if (!parsed.isValid || parsed.toFormat("yyyy-MM-dd'T'HH:mm") !== local) return []
  return parsed.getPossibleOffsets().map(t => t.toMillis()).sort((a,b) => a-b)
}

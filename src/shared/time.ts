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

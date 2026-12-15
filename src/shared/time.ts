import { DateTime } from 'luxon'

export function dayRange(date: string, zone: string) {
  const start = DateTime.fromISO(date, { zone }).startOf('day')
  if (!start.isValid) throw new RangeError('Invalid local date or zone')
  return { startMs: start.toMillis(), endMs: start.plus({ days: 1 }).startOf('day').toMillis() }
}

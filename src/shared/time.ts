import { DateTime } from 'luxon'

export function weekDates(date: string): string[] {
  const monday = DateTime.fromISO(date,{zone:'utc'}).startOf('week')
  if (!monday.isValid) throw new RangeError('Invalid week date')
  return Array.from({length: 7}, (_, i) => monday.plus({days: i}).toISODate())
}

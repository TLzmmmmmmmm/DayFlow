import { expect, test } from 'vitest'
import { dayRange } from '../../src/shared/time'

test.each([
  ['2026-03-08', '2026-03-08T08:00Z', '2026-03-09T07:00Z', 23],
  ['2026-11-01', '2026-11-01T07:00Z', '2026-11-02T08:00Z', 25],
  ['2026-04-30', '2026-04-30T07:00Z', '2026-05-01T07:00Z', 24],
  ['2026-12-31', '2026-12-31T08:00Z', '2027-01-01T08:00Z', 24]
] as const)('Los Angeles day %s', (date, start, end, hours) => {
  const range = dayRange(date, 'America/Los_Angeles')
  expect(range).toEqual({ startMs: Date.parse(start), endMs: Date.parse(end) })
  expect(range.endMs - range.startMs).toBe(hours * 3600000)
})

import { expect, test } from 'vitest'
import { weekDates } from '../../src/shared/time'

test('Sunday belongs to the week starting on Monday', () => {
  expect(weekDates('2026-12-13')).toEqual([7,8,9,10,11,12,13].map(day =>
    '2026-12-' + String(day).padStart(2, '0')))
})

test('a week can span two years', () => {
  expect(weekDates('2027-01-01')).toEqual([
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03'
  ])
})

import {minute,bounds} from '../../src/shared/civil'
import { expect, test } from 'vitest'
import { DateTime } from 'luxon'
import { visibleEvents } from '../../src/shared/schedule'
import { sampleDay } from '../fixtures/day'

test('a single overnight event appears on both days with exclusive end', () => {
  const date = DateTime.fromISO('2026-03-07', { zone: 'America/Los_Angeles' })
  const next = date.plus({ days: 1 })
  const night = { ...sampleDay(date)[0], startMin: minute(bounds(date.toISODate()!).startMin+23*60),
    endMin: minute(bounds(next.toISODate()!).startMin+1*60) }
  expect(visibleEvents([night], date)).toEqual([night])
  expect(visibleEvents([night], next)).toEqual([night])
  expect(visibleEvents([{...night, endMin: bounds(next.toISODate()!).startMin}], next)).toEqual([])
})

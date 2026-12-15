import { expect, test } from 'vitest'
import { DateTime } from 'luxon'
import { visibleEvents } from '../../src/shared/schedule'
import { sampleDay } from '../../src/renderer/data/sampleDay'

test('a single overnight event appears on both days with exclusive end', () => {
  const date = DateTime.fromISO('2026-03-07', { zone: 'America/Los_Angeles' })
  const next = date.plus({ days: 1 })
  const night = { ...sampleDay(date)[0], startAtMs: date.set({hour:23}).toMillis(),
    endAtMs: next.set({hour:1}).toMillis() }
  expect(visibleEvents([night], date)).toEqual([night])
  expect(visibleEvents([night], next)).toEqual([night])
  expect(visibleEvents([{...night, endAtMs: next.toMillis()}], next)).toEqual([])
})

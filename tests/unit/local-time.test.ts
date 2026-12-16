import {describe,it,expect} from 'vitest'
import {resolveLocal} from '../../src/shared/time'

describe('local event input',() => {
  const zone = 'America/Los_Angeles'
  it('rejects missing times, invalid dates and offsets in local input',() => {
    for (const t of ['2026-03-08T02:30','2026-02-29T12:00','2026-03-01T24:00','2026-12-01T14:00Z','']) {
      expect(resolveLocal(t,zone)).toEqual([])
    }
    expect(resolveLocal('2026-02-28T12:00','invalid')).toEqual([])
  })
  it('orders both fall instants by UTC',() => {
    expect(resolveLocal('2026-11-01T01:30',zone)).toEqual([
      Date.parse('2026-11-01T08:30:00Z'),Date.parse('2026-11-01T09:30:00Z')])
  })
  it('preserves minute precision in other zones',() => {
    expect(resolveLocal('2026-09-23T14:37','Asia/Shanghai')).toEqual([Date.parse('2026-09-23T06:37Z')])
  })
})

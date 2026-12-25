import {test,expect} from 'vitest'
import {parseMinute} from '../../src/shared/civil'
import {eventTime} from '../../src/shared/schedule'

test.each([
  ['2027-01-05T09:00','2027-01-05T10:00','2027-01-05','09:00 – 10:00'],
  ['2027-01-05T23:00','2027-01-06T00:00','2027-01-05','23:00 – 00:00 +1d'],
  ['2027-01-05T23:00','2027-01-06T01:00','2027-01-06','23:00 −1d – 01:00'],
  ['2026-12-31T09:00','2027-01-05T16:00','2027-01-02','09:00 −2d – 16:00 +3d'],
  ['2028-02-28T22:00','2028-03-01T07:00','2028-03-01','22:00 −2d – 07:00'],
  ['1969-12-31T23:59','1970-01-01T00:01','1970-01-01','23:59 −1d – 00:01']
])('V113-R02 %s to %s on %s',(a,b,date,label)=>{
  const event={id:'single',title:'A',notes:'',colorKey:0,completed:true,createdAtMs:1,updatedAtMs:2,
    startMin:parseMinute(a)!,endMin:parseMinute(b)!}
  expect(eventTime(event,date)).toBe(label)
})

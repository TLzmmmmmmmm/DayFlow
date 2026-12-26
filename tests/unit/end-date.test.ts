import {test,expect} from 'vitest'
import {afterLastMinute,bounds} from '../../src/shared/civil'
import {endDate,endBoundary} from '../../src/shared/end-date'
test('D01/D02 inclusive civil days and explicit unlimited',()=>{
 for(const date of ['0001-01-01','2028-02-29','2027-12-31','9999-12-31']){
   const n=endBoundary(date)
   expect(n).toBe(bounds(date).endMin)
   expect(endDate(n)).toBe(date)
 }
 expect(endBoundary('9999-12-31')).toBe(afterLastMinute)
 expect(endDate(endBoundary(null))).toBeNull()
 for(const d of ['','2027-02-29','2027-04-31','0000-01-01','03/20/2027'])expect(()=>endBoundary(d)).toThrow()
 expect(()=>endBoundary('2027-01-01',bounds('2027-01-02').startMin)).toThrow()
})

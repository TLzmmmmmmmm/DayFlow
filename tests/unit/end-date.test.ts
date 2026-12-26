import {test,expect} from 'vitest'
import {afterLastMinute,bounds} from '../../src/shared/civil'
import {endDate,endBoundary,firstRuleDay} from '../../src/shared/end-date'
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

test('R07 first valid slot respects replacement rules, gaps and the calendar limit',()=>{
 const tue=bounds('2027-01-26').startMin
 const wed=tue+1440
 const thu=wed+1440
 expect(firstRuleDay(tue,[{since:tue,days:'[3]'}])).toBe(wed)
 expect(firstRuleDay(tue,[{since:tue,days:'[5]'},{since:wed,days:'[4]'}])).toBe(thu)
 expect(firstRuleDay(tue+540,[{since:wed,days:'[4]'}])).toBe(tue)
 expect(firstRuleDay(tue+540,[{since:tue,days:'[4]'}])).toBe(thu)
 expect(firstRuleDay(afterLastMinute-1440,[{since:afterLastMinute-1440,days:'[1]'}])).toBeNull()
})

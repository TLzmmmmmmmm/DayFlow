import {test,expect} from 'vitest'
import {bounds,localText} from '../../src/shared/civil'
import {expand,firstMatch,weekday} from '../../src/shared/recurrence'
const all=[1,2,3,4,5,6,7]
const at=(day:string)=>bounds(day).startMin
test('13 R1 weekday from start, calendar boundaries and stable clock',()=>{
 for(const [day,next,d] of [['2026-12-31','2027-01-01',5],['2028-02-28','2028-02-29',2],['2026-03-07','2026-03-08',7],['2026-10-31','2026-11-01',7]] as const){
 expect(localText(firstMatch(at(day)+545,[d]))).toBe(next+'T09:05')
 expect(weekday(at(next))).toBe(d)
 expect(firstMatch(at(next),[1,d])).toBe(at(next))
 }
 expect(()=>firstMatch(0,[])).toThrow()
})
test('13 R5 half-open intervals, middle days, same occurrence identity',()=>{
 const start=at('2026-12-20')+23*60
 const list=(day:string,duration:number)=>expand({id:'S',first:start,days:all,duration},at(day),at(day)+1440)
 expect(list('2026-12-21',60)).toHaveLength(1)
 expect(list('2026-12-21',120)[0]).toEqual(list('2026-12-20',120)[0])
 expect(list('2026-12-22',26*60)).toHaveLength(3)
 const long=list('2026-12-23',55*60)
 expect(long).toHaveLength(4)
 expect(new Set(long.map(x=>x.id)).size).toBe(4)
 expect(long[0].endMin-long[0].startMin).toBe(3300)
 expect(expand({id:'S',first:start,days:[1,3,5],duration:1440},start,start+7*1440)).toHaveLength(3)
})

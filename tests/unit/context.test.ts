import {test,expect} from 'vitest'
import {rangeFor,calendarPrompt} from '../../src/shared/context'

test('inclusive seven days, selected day and fixed civil boundaries',()=>{
 expect(rangeFor('2028-03-01','past')).toEqual({from:'2028-02-24',to:'2028-03-01'})
 expect(rangeFor('2027-12-28','next')).toEqual({from:'2027-12-28',to:'2028-01-03'})
 expect(rangeFor('2027-01-01','day')).toEqual({from:'2027-01-01',to:'2027-01-01'})
 expect(()=>rangeFor('9999-12-31','next')).toThrow()
})
test('calendar read prompt carries dates and status contract only',()=>{
 const s=calendarPrompt({from:'2027-01-02',to:'2027-01-03'})
 for(const word of ['2027-01-02','2027-01-03','CALENDAR_READ_INCOMPLETE','NO_EVENTS','RANGE_TOO_LARGE','Do not create, edit or delete anything'])expect(s).toContain(word)
 expect(s).not.toContain('{{')
})

import {expect,test} from 'vitest'
import {parseBatch,compare as compute,windows,type ImportRow,type Decisions} from '../../src/shared/quick-input'
function compare(rows:ImportRow[],existing:ImportRow[],actions:Record<number,'skip'|'create'>){
 const votes:Decisions={}
 for(const [k,action] of Object.entries(actions)){
   const item=compute(rows,existing,votes).conflicts.find(c=>c.row.line===+k)!
   votes[+k]={basis:item.basis,action}
 }
 return compute(rows,existing,votes)
}
const date='2027-01-05\n'
const batch=(s:string)=>parseBatch(date+s).rows
test('calendar grammar keeps title and actual duration',()=>{
 const x=parseBatch('2028-02-29\r\n9：00 – 11:00 +1   项目 | A：–\r\n\r\n2027-12-31\n09:00-16:00+2 Field')
 expect(x.errors).toEqual([])
 expect(x.rows.map(r=>[r.line,r.endMin-r.startMin,r.title])).toEqual([[2,1560,'项目 | A：–'],[5,3300,'Field']])
 expect(windows(x.rows)).toHaveLength(2)
})
test('invalid groups and out-of-domain end dates never silently normalize',()=>{
 for(const s of ['2027-02-29','2027-01-05\n2027-01-06','9999-12-31'])expect(parseBatch(s+'\n9:00-10:00+1 X').errors.length).toBeGreaterThan(0)
 for(const s of ['9:00-8:00 X','9:00-9:00 X','9:00-11:00+0 A','9:00-11:00+999999999999999999 A','10:00-11:00','24:00-25:00 X','~~~','NO_EVENTS','RANGE_TOO_LARGE','CALENDAR_READ_INCOMPLETE'])
 expect(parseBatch(date+'09:00-10:00 OK\n\n'+s).errors[0].line).toBe(4)
 expect(parseBatch('09:00-10:00 X').errors[0].line).toBe(1)
 expect(parseBatch(date+'9:00-10:00 A\n'.repeat(100)).errors).toEqual([])
 expect(parseBatch(date+'9:00-10:00 A\n'.repeat(101)).errors[0].line).toBe(102)
})
test('Q110 skipped first match promotes the next, accepted first makes it duplicate',()=>{
 const rows=batch('9:00-10:00 Study\n09:00-10:00 STUDY')
 const db=batch('09:30-10:30 Meeting')
 expect(compare(rows,db,{2:'skip'}).pending?.line).toBe(3)
 expect(compare(rows,db,{2:'create'}).duplicates).toBe(1)
 expect(compare(rows,db,{2:'skip',3:'create'}).accepted.map(r=>r.line)).toEqual([3])
 expect(compare(rows,rows,{}).duplicates).toBe(2)
})
test('skip removes downstream blocking, touching only conflicts on same start day and name',()=>{
 const rows=batch('9:00-10:00 A\n9:30-10:30 B\n10:15-11:00 C')
 expect(compare(rows,[],{3:'skip'}).accepted.map(r=>r.line)).toEqual([2,4])
 expect(compare(rows,[],{3:'create'}).pending?.line).toBe(4)
 const c=compare(batch('10:00-11:00 A'),batch('9:00-10:00 a\n11:00-12:00 B\n9:30-10:20 A'),{})
 expect(c.conflicts[0].page(0).map(p=>[p.same,p.minutes])).toEqual([[true,0],[true,20]])
})

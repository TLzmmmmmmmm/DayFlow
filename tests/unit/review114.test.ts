import {expect,test} from 'vitest'
import {parseBatch,compare} from '../../src/shared/quick-input'

const date='2027-01-05\n'
const rows=(s:string)=>parseBatch(date+s).rows
test.each(['+1','+ 1','+1.5 Gym','+1d Gym','+0 Gym'])('R01 never backtrack %s into a title',s=>{
 const bad=parseBatch(date+'8:00-8:30 OK\r\n\n09:00-11:00 '+s)
 expect(bad.errors.map(e=>e.line)).toEqual([4])
})
test('R01 preserves title punctuation and tolerant prefix',()=>{
 const result=parseBatch(date+'9：00 – 11:00 C++ Study | 中文 +1\n9:00-11:00 + 1 Gym\n9:00-16:00+2 Field')
 expect(result.errors).toEqual([])
 expect(result.rows.map(x=>[x.title,x.endMin-x.startMin])).toEqual([['C++ Study | 中文 +1',120],['Gym',1560],['Field',3300]])
})
test('Q112 scan past unresolved conflicts, block only dependent chain',()=>{
 const db=rows('9:00-10:00 x\n11:00-12:00 y\n15:00-16:00 z')
 const input=rows('9:30-10:30 A\n10:00-10:45 B\n11:30-12:30 D\n15:30-16:30 E')
 const p=compare(input,db,{})
 expect(p.conflicts.map(c=>c.row.line)).toEqual([2,4,5])
 expect(p.waiting.map(c=>c.lines)).toEqual([[2]])
})
test('Q113 lazy details for the 100 by 20,000 dense case',()=>{
 const a=rows('9:00-10:00 x')[0]
 const many=Array.from({length:20000},(_,i)=>({...a,title:'DB '+i}))
 const input=Array.from({length:100},(_,i)=>({...a,line:i+2,startMin:a.startMin+i*2,endMin:a.startMin+i*2+1,title:'In '+i}))
 const db=many.map(r=>({...r,endMin:r.endMin+200}))
 const t=performance.now(),start=process.memoryUsage().heapUsed
 const plan=compare(input,db,{})
 expect(plan.conflicts).toHaveLength(100)
 expect(plan.conflicts.every(c=>c.count===20000&&!('pairs' in c))).toBe(true)
 expect(plan.conflicts[99].page(19990).map(p=>p.other.title)).toEqual(db.slice(-10).map(r=>r.title))
 console.log('Q113 dense',performance.now()-t,process.memoryUsage().heapUsed-start,process.memoryUsage().rss)
})
test('Q112 stale decisions only expire on a changed basis',()=>{
 const db=rows('9:00-10:00 X\n11:00-12:00 Y')
 const input=rows('9:30-10:30 A\n10:00-10:45 B\n10:30-11:15 C\n11:30-12:30 D')
 const first=compare(input,db,{},'snapshot')
 const [a,d]=first.conflicts
 const third={action:'skip' as const,basis:d.basis}
 const changed=compare(input,db,{2:{action:'skip',basis:a.basis},5:third},'snapshot')
 expect(changed.valid[5]).toEqual(third)
 expect(changed.conflicts[1].row.line).toBe(4)
 const stale=compare(input,db,{5:third},'other')
 expect(stale.valid[5]).toBeUndefined()
})

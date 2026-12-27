import {expect,test} from 'vitest'
import {groupedTasks,moveWithinGroup,preservesGroups} from '../../src/shared/task-order'

const rows=Array.from('ABCDE',id=>({id,completed:'BD'.includes(id),title:'Same'}))
test('F115 stable display does not mutate persisted positions or merge matching titles',()=>{
  expect(groupedTasks(rows).map(t=>t.id).join('')).toBe('ACEBD')
  expect(groupedTasks(rows.map(t=>({...t,completed:false}))).map(t=>t.id).join('')).toBe('ABCDE')
  expect(moveWithinGroup(rows,'E','A')?.join('')).toBe('EBADC')
  expect(moveWithinGroup(rows,'B','D')?.join('')).toBe('ADCBE')
  expect(moveWithinGroup(rows,'A','B')).toBeUndefined()
  expect(moveWithinGroup(rows,'A','missing')).toBeUndefined()
  expect(preservesGroups(rows,Array.from('BACDE'))).toBe(false)
  expect(preservesGroups(rows,Array.from('ABCDC'))).toBe(false)
})
test('F115 drag preserves the other group and every task identity',()=>{
  for(let mask=0;mask<32;mask++){
    const mixed=rows.map((t,i)=>({...t,completed:Boolean(mask&(1<<i))}))
    for(const a of mixed)for(const b of mixed){
      const ids=moveWithinGroup(mixed,a.id,b.id)
      if(a===b||a.completed!==b.completed){expect(ids).toBeUndefined();continue}
      expect(preservesGroups(mixed,ids!)).toBe(true)
      expect(ids![mixed.indexOf(b)]).toBe(a.id)
      mixed.forEach((row,i)=>{if(row.completed!==a.completed)expect(ids![i]).toBe(row.id)})
    }
  }
})

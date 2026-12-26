import {test,expect} from 'vitest'
import {templates} from '../../src/shared/templates'
import {prompt} from '../../src/shared/context'
import {parseBatch} from '../../src/shared/quick-input'
import {readFileSync} from 'node:fs'

test('Q117 approved English wording and single-pass expansion',()=>{
 const expected=JSON.parse(readFileSync('tests/fixtures/prompts.json','utf8'))
 expect(templates).toEqual(expected)
 const sample=expected.format.split('Example of the format only:\n')[1].split('\n\n')[0]
 expect(parseBatch(sample).errors).toEqual([])
 expect(parseBatch(sample).rows.map(r=>r.endMin-r.startMin)).toEqual([90,120,3300])
 const data={title:'{{format}}中文',notes:'"\\\n{{data}}'}
 for(const key of ['planning','analysis','calendar','read'] as const){
  expect(prompt(key,{from:'2028-02-29',to:'2028-03-01'},data)).toBe(
    expected[key].replace('{{from}}','2028-02-29').replace('{{to}}','2028-03-01')
      .replace('{{format}}',expected.format).replace('{{data}}',JSON.stringify(data)))
 }
})

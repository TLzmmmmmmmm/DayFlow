import {test,expect} from 'vitest'
import {parseMinute,localText,minute} from '../../src/shared/civil'
for(const text of ['2026-03-08T02:30','2026-11-01T01:30','2028-02-29T23:59','0001-01-01T00:00','9999-12-31T23:59']){
  test('fixed round trip '+text,()=>expect(localText(parseMinute(text)!)).toBe(text))
}
test('reject invalid dates and milliseconds',()=>{
  for(const bad of ['2026-02-29T12:00','2028-02-29T24:00','2026-01-01T00:00Z'])expect(parseMinute(bad)).toBeUndefined()
  expect(()=>minute(Date.now())).toThrow()
})

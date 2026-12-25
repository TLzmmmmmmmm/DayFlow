import {expect,test} from 'vitest'
import {bounds} from '../../src/shared/civil'

for(const day of ['2026-03-08','2026-11-01','2028-02-29','2026-12-31']){
  test(day+' has exactly 1440 planning minutes',()=>{
    const {startMin,endMin}=bounds(day)
    expect(endMin-startMin).toBe(1440)
  })
}

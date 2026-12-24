import {expect,test} from 'vitest'
import {bounds,scheduledMinutes} from '../../src/shared/civil'

for(const day of ['2026-03-08','2026-11-01','2028-02-29','2026-12-31']){
  test(day+' has exactly 1440 planning minutes',()=>{
    const {startMin,endMin}=bounds(day)
    expect(endMin-startMin).toBe(1440)
    expect(scheduledMinutes(day,[{startMin:startMin+60,endMin:startMin+240}])).toBe(180)
  })
}
test('12-D union clips long events and agrees with an independent bitmap',()=>{
  const day='1970-01-01'
  const duration=(...pairs:number[][])=>scheduledMinutes(day,pairs.map(([startMin,endMin])=>({startMin,endMin})))
  expect(duration()).toBe(0)
  expect(duration([540,660],[600,720],[840,960])).toBe(300)
  expect(duration([0,60],[60,120],[0,60],[1,18])).toBe(120)
  expect(duration([-10,0],[1440,1500])).toBe(0)
  expect(duration([540,2100])).toBe(900)
  expect(duration([-900,660])).toBe(660)
  expect(duration([0,1440])).toBe(1440)
  expect(duration([-80000,80000])).toBe(1440)
  let seed=112
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%2400)
  for(let pass=0;pass<500;pass++){
    const bitmap=Array<boolean>(1440).fill(false)
    const pairs=Array.from({length:pass%24},()=>{
      const start=random()-480,end=start+random()%400+1
      for(let i=0;i<1440;i++)if(i>=start && i<end)bitmap[i]=true
      return [start,end]
    })
    expect(duration(...pairs)).toBe(bitmap.filter(Boolean).length)
  }
})

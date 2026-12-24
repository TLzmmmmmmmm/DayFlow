import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {rows} from './r2-storage'
import {bounds} from '../../src/shared/civil'

test('R01 count the entire start day before breaking ties by adjacency',async({},info)=>{
  const profile=info.outputPath('colors')
  let app=await launchDayFlow(profile)
  try{
    const p=await app.firstWindow()
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    // Force the first candidate, so the old query always reuses key zero.
    await app.evaluate(()=>{Math.random=()=>0})
    const result=await p.evaluate(async (base:number)=>{
      const api=window.dayflow
      async function add(start:number,end:number,done=false){
        const r=await api['events:create']({title:'Color',notes:'',startMin:base+start,endMin:base+end})
        if(!r.ok)throw Error()
        if(done&&!(await api['events:update'](r.data.id,{completed:true},{completed:false})).ok)throw Error()
        return r.data.colorKey
      }
      const asc=Array.from({length:12},(_,i)=>i)
      const groups:number[][]=[]
      for(const order of [asc,asc.slice().reverse(),[5,2,7,1,11,4,8,10,6,9,0,3]]){
        const keys=[]
        for(const i of order){
          const start=groups.length*1440+600+i*40
          keys.push(await add(start,start+20))
        }
        groups.push(keys)
      }
      base+=5*1440
      const late=[]
      for(let i=0;i<11;i++)late.push(await add(660+i*60,690+i*60,i===0))
      const morning=await add(540,600)
      // All used once. Overlap zero, touch one => first available is two.
      const tie=await add(680,720)
      for(let i=0;i<10;i++)await add(60,90)
      const minimum=await add(600,630)
      base+=4*1440
      const prior=await add(-60,60,true)
      const next=await add(600,630)
      const long=await add(1200,4500)
      const middle=await add(2880,2910)
      return {groups,late,morning,tie,minimum,prior,next,long,middle}
    },bounds('2031-01-01').startMin)
    console.log(result)
    const expected=Array.from({length:12},(_,i)=>i)
    expect.soft(result.late).toEqual(expected.slice(0,11))
    expect.soft(result.morning).toBe(11)
    for(const group of result.groups)expect.soft(group).toEqual(expected)
    expect(result.tie).toBe(2)
    expect(result.minimum).toBe(11)
    expect([result.prior,result.next,result.long,result.middle]).toEqual([0,1,2,0])
    const saved=await rows(app)
    await app.close()
    app=await launchDayFlow(profile)
    await expect((await app.firstWindow()).getByPlaceholder('Add a task…')).toBeEnabled()
    expect(await rows(app)).toEqual(saved)
  }finally{await app.close()}
})

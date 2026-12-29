import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {startRollover} from '../../src/renderer/hooks/rollover'

beforeEach(()=>{vi.useFakeTimers()})
afterEach(()=>{vi.useRealTimers()})
function harness(){
  let date='2036-12-21',busy=false
  const pending:((d:string|undefined)=>void)[]=[]
  const write=vi.fn(()=>new Promise<string|undefined>(resolve=>pending.push(resolve)))
  const status=vi.fn()
  const refresh=vi.fn(async()=>true)
  const control=startRollover({today:()=>date,busy:()=>busy,write,refresh,status})
  return {control,write,status,refresh,setDay:(d:string)=>{date=d},edit:(value:boolean)=>{busy=value},
    finish:async(success=false)=>{
      expect(pending).toHaveLength(1)
      pending.shift()!(success?date:undefined)
      await vi.advanceTimersByTimeAsync(0)
    }}
}

test('A05 intervals begin at failure completion and concurrent signals share one budget',async()=>{
  const {control,write,status,finish,refresh}=harness()
  for(const [i,delay] of [1000,3000,10000].entries()){
    await vi.advanceTimersByTimeAsync(4321)
    control.request()
    control.retry()
    expect(write).toHaveBeenCalledTimes(i+1)
    await finish()
    control.retry()
    control.request()
    await vi.advanceTimersByTimeAsync(delay-1)
    expect(write).toHaveBeenCalledTimes(i+1)
    await vi.advanceTimersByTimeAsync(1)
    expect(write).toHaveBeenCalledTimes(i+2)
  }
  await finish()
  expect(status).toHaveBeenLastCalledWith('exhausted')
  for(let n=0;n<20;n++)control.request()
  await vi.advanceTimersByTimeAsync(60000)
  expect(write).toHaveBeenCalledTimes(4)
  for(let n=0;n<20;n++)control.retry()
  expect(write).toHaveBeenCalledTimes(5)
  await finish()
  await vi.advanceTimersByTimeAsync(1000)
  expect(write).toHaveBeenCalledTimes(6)
  await finish(true)
  expect(refresh).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60000)
  expect(write).toHaveBeenCalledTimes(6)
  control.stop()
  expect(vi.getTimerCount()).toBe(0)
})

for(const phase of ['pending','backoff'])test('A05 cleanup during '+phase,async()=>{
  const {control,write,status,finish,refresh}=harness()
  if(phase==='backoff')await finish()
  control.stop()
  if(phase==='pending')await finish()
  control.retry()
  control.request()
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(60000)
  expect(write).toHaveBeenCalledTimes(1)
  expect(status).toHaveBeenCalledTimes(phase==='pending'?0:1)
  expect(refresh).not.toHaveBeenCalled()
})

test('A05 editing defers a due retry and a confirmed read without repeating the write',async()=>{
  const {control,edit,write,refresh,finish,setDay}=harness()
  await finish()
  edit(true)
  setDay('2036-12-25')
  await vi.advanceTimersByTimeAsync(10000)
  expect(write).toHaveBeenCalledTimes(1)
  edit(false)
  await vi.advanceTimersByTimeAsync(1000)
  edit(true)
  await finish(true)
  expect(refresh).not.toHaveBeenCalled()
  edit(false)
  refresh.mockResolvedValueOnce(false)
  await vi.advanceTimersByTimeAsync(3000)
  expect(write).toHaveBeenCalledTimes(2)
  expect(refresh).toHaveBeenCalledTimes(2)
  expect(refresh).toHaveBeenLastCalledWith('2036-12-21',expect.any(Function))
  control.stop()
})

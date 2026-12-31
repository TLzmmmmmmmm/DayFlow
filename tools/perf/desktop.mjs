/* global process, window */
import {_electron} from '@playwright/test'
import {fixture,openDatabase,Events,Tasks,log,day,base,root,verify,sizes} from './fixture.mjs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {install} from './renderer.mjs'
const [build='source',size='y5',mode='bench',samples='30']=process.argv.slice(2)
const matrix=mode==='matrix'
assert(['matrix','paths','confirm','bench','density','soak'].includes(mode))
assert(Number.isSafeInteger(+samples)&&+samples>0)
assert(!process.env.B41_DATE,'Desktop runs use the local application date')
assert(!process.env.ELECTRON_RENDERER_URL,'Only the built renderer is benchmarked')
assert(!process.env.B41_REFERENCE,'Select before/after by executable for desktop runs')
assert(['before','after','source'].includes(build)&&(matrix?['0','10','100','500','1000','5000'].includes(size):Object.hasOwn(sizes,size)))
const executablePath=build==='source'?undefined:join(root,build,'win-unpacked','DayFlow.exe')
const entry=resolve('out/main/index.js')
log({buildHash:createHash('sha256').update(readFileSync(executablePath?join(root,build,'win-unpacked/resources/app.asar'):entry)).digest('hex')})
const {profile,file}=fixture(size,matrix?'deleted':'mixed')
const db=openDatabase(file)
// Leave future import windows completely free. All eight roots are still active today.
db.prepare('UPDATE series SET stop=? WHERE stop IS NULL').run(base+15*1440)
const expected={}
const targets=mode==='paths'?[-12,-60,-62,2].map(offset=>{
 const t=new Date(base*60000)
 t.setUTCDate(t.getUTCDate()===15?12:15)
 t.setUTCMonth(t.getUTCMonth()+offset)
 return t.getTime()/86400000-base/1440
}):[]
for(const d of [-1,0,1,...targets]){
 const ids=rows=>rows.map(r=>r.id).sort().join()
 expected[day(d)]={events:ids(new Events(db).list(base+d*1440,base+(d+1)*1440)),tasks:ids(new Tasks(db).inclusive(day(d),day(d)))}
}
db.close()
const now=()=>performance.now()
let imports=0
function batch(i,n){
 const clock=m=>new Date((m+360)*60000).toISOString().slice(11,16)
 return day(i+30)+'\n'+Array.from({length:n},(_,j)=>clock(j*5)+'-'+clock(j*5+4)+' Item '+i+'-'+j).join('\n')
}
async function launch(boot,run){
 const start=now()
 const app=await _electron.launch({executablePath,args:['--disable-gpu-shader-disk-cache','--user-data-dir='+profile,...(executablePath?[]:[entry])]})
 try{
  const info=await app.evaluate(({app})=>({paths:['userData','sessionData'].map(k=>app.getPath(k)),versions:process.versions,packaged:app.isPackaged}))
  assert.deepEqual(info.paths.map(p=>resolve(p)),[profile,profile])
  assert.equal(info.packaged,!!executablePath)
  const page=await app.firstWindow()
  if(mode==='soak')await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false))
  page.on('pageerror',e=>log({pageError:e.message}))
  await page.waitForLoadState('domcontentloaded')
  const screen=await page.evaluate(install,{base,date:day(0),expected})
  log({boot,startup:now()-start,screen,versions:info.versions})
  if(!run)return
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const begin=now()
  async function memory(i){
   const processes=await app.evaluate(async({app,powerMonitor})=>({rss:app.getAppMetrics().map(p=>[p.type,p.memory.workingSetSize]),heap:process.memoryUsage().heapUsed,focus:app.listenerCount('browser-window-focus'),resume:powerMonitor.listenerCount('resume'),timers:process.getActiveResourcesInfo().filter(x=>x==='Timeout').length}))
   const metrics=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
   log({i,elapsed:now()-begin,...processes,rendererHeap:metrics.JSHeapUsedSize,dom:await cdp.send('Memory.getDOMCounters')})
  }
  const act=async(name,params={})=>page.evaluate(([name,p])=>window.runBench(name,p),[name,{next:day(1),...params}])
  await memory(-2)
  if(mode==='paths'){
   log({paths:await act('paths',{targets:targets.map(day)})})
   return
  }
  if(matrix||mode==='confirm'||mode==='density'){
   await app.evaluate(({ipcMain})=>{
    const handlers=Reflect.get(ipcMain,'_invokeHandlers')
    ipcMain.timings=[]
    for(const [channel,fn] of handlers){
     handlers.set(channel,(...args)=>{
      const start=globalThis.performance.now()
      const result=fn(...args)
      ipcMain.timings.push([channel,globalThis.performance.now()-start])
      return result
     })
    }
   })
   for(let i=-1;i<Number(samples);i++){
    const read=await act('read')
    const outbound=await act('date',{direction:'Next',target:day(1)})
    const back=await act('date',{direction:'Previous',target:day(0)})
    const confirm=mode==='confirm'?await act('confirm'):undefined
    const handlers=await app.evaluate(({ipcMain})=>ipcMain.timings.splice(0))
    log({i,read,outbound,back,confirm,handlers})
   }
   await memory('end')
   return
  }
  const soak=mode==='soak'
  for(let i=-1;i<Number(samples)||soak&&(i<500||now()-begin<1800000);i++){
   const delta=i%2===0?1:-1
   const move=d=>act('date',{direction:d>0?'Next':'Previous',target:day(d===delta?d:0)})
   const out={i,outbound:await move(delta),back:await move(-delta)}
   if(!soak||i%5===0){
    out.manage=await act('manage')
    out.save=await act('save')
    out.write=await act(soak||i===-1?'mix':'writes')
   }
   log(out)
   if(i%10===0||i===-1)await memory(i)
   if(soak)await pause(800)
  }
  if(mode==='bench'){
   for(const n of [1,10,100]){
    for(let i=-1;i<(n===100?Number(samples):1);i++){
     const raw=batch(imports++,n)
     log({n,i,...await act('import',{raw,n})})
    }
   }
  }
  await pause(3000)
  await memory('settled')
 }finally{await app.close()}
}
await launch(0,true)
if(mode==='paths'){
 const saved=openDatabase(file)
 expected[day(0)].events=new Events(saved).list(base,base+1440).map(e=>e.id).sort().join()
 saved.close()
}
if(mode==='bench')await launch(1,false)
await launch(2,false)
const final=openDatabase(file)
const counts=verify(final)
assert.equal(counts.events,matrix?0:sizes[size][0]+1+(imports?22+100*(Number(samples)+1):0))
final.close()
log({complete:true})

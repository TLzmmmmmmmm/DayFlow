import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import process from 'node:process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {performance} from 'node:perf_hooks'

// Run each implementation in a separate process so no module or SQLite handle is shared.
if(process.argv[2]!=='child'){
 const run=ref=>{
  const file=execFileSync(process.execPath,[fileURLToPath(import.meta.url),'child'],{encoding:'utf8',env:{...process.env,B41_REFERENCE:ref}}).trim()
  process.stdout.write(file+'\n')
  return readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s)).filter(x=>x.digest)
 }
 const before=run('1'),after=run('0')
 assert(before.length>100)
 assert.deepEqual(after,before)
 process.stdout.write(before.length+' matched\n')
}else{
 const {fixture,openDatabase,log,day,base,hash,EndDates,uuid,verify}=await import('./fixture.mjs')
 const {PlanningService}=await import('../../src/main/services/planning-service.ts')
 const {Imports}=await import('../../src/main/services/imports.ts')
 const {file}=fixture('y5')
 let db=openDatabase(file)
 const service=new PlanningService(db),ends=new EndDates(db),date=day(0)
 const events=d=>service.lists.events.list(base+d*1440,base+(d+1)*1440)
 const tasks=d=>service.lists.tasks.inclusive(day(d),day(d))
 const key=(kind,i)=>({kind,id:uuid(kind==='event'?3:4,250+i)})
 const evt=(i,d)=>events(d).find(e=>e.id===key('event',i).id+'@'+day(d))
 const task=(i,d)=>tasks(d).find(e=>e.id===key('task',i).id+'@'+day(d))
 const check=(name,data)=>log({name,digest:hash(data)})
 const time=(op,fn)=>{
  const start=performance.now(),result=fn()
  log({op,ms:performance.now()-start})
  return result
 }
 const event=cmd=>time('event '+cmd.action,()=>service.write(s=>s.events.series(cmd)))
 const recurring=cmd=>time('task '+cmd.action,()=>service.write(s=>s.tasks.recurring({date,...cmd})))
 Date.now=()=>Date.parse(date+'T12:00')
 Math.random=()=>0.37
 for(const d of [0,2,4,8,-30,-28,-26])check('initial'+d,[events(d),tasks(d)])
 const seed=evt(0,0)
 event({action:'complete',seed:evt(0,5),done:true})
 recurring({action:'complete',seed:task(0,5),done:true})
 event({action:'following',date,seed,days:[1,2,3,4,5,6,7],
  draft:{title:'Changed',notes:'多日',startMin:base+1400,endMin:base+4701}})
 recurring({action:'following',seed:task(0,0),days:[1,2,3,4,5,6,7],title:'新规则'})
 assert.throws(()=>event({action:'delete',seed}))
 for(const kind of ['task','event']){
  const current=ends.read(key(kind,0))
  time(kind+' cutoff',()=>ends.save(current,day(2)))
  assert.throws(()=>ends.remove(current))
  time(kind+' remove',()=>ends.remove(ends.read(key(kind,0))))
 }
 assert(evt(0,5).completed&&task(0,5).completed)
 assert(events(2).some(e=>e.id===seed.id&&e.endMin===base+4701))
 event({action:'stop',seed:evt(1,0),date})
 recurring({action:'stop',seed:task(1,0)})
 const detached=event({action:'edit',seed:evt(2,1),draft:{title:'单次',notes:'例外',startMin:base+1800,endMin:base+1875}})
 const range={startMin:detached.startMin,endMin:detached.endMin}
 const resized=service.write(s=>s.events.update(detached.id,{endMin:range.endMin+35},range))
 assert.throws(()=>service.write(s=>s.events.update(detached.id,{startMin:range.startMin+1},range)))
 check('detached',{...resized,id:'generated'})
 const created=time('create',()=>service.write(s=>s.tasks.create({planDate:date,title:'new'})))
 const edited=time('edit',()=>service.write(s=>s.tasks.update(created.id,{title:'edit'},{planDate:date,title:'new'})))
 check('edited',{...edited,id:'generated'})
 service.write(s=>s.tasks.delete(edited.id,edited))
 const expected=tasks(0),ids=expected.map(t=>t.id)
 const [a,b]=expected.flatMap((t,i)=>t.completed?[]:[i])
 ;[ids[a],ids[b]]=[ids[b],ids[a]]
 recurring({action:'order',planDate:date,expected,ids})
 const imports=new Imports(db)
 const raw=day(1)+'\n06:00-07:50 单次\n06:00-07:50 单次\n06:30-07:30 Conflict'
 const review=imports.inspect(raw)
 const pending=imports.commit(raw,review.token,{})
 assert.equal(pending.status,'pending')
 assert.throws(()=>imports.inspect(date+'\n'+'01:00-02:00 Batch\n'.repeat(500)))
 check('conflict',pending)
 const capture=(d,store)=>{
  const data=[store.lists.events.list(base+d*1440,base+(d+1)*1440),store.lists.tasks.inclusive(day(d),day(d))]
  return JSON.parse(JSON.stringify(data).replaceAll(detached.id,'generated'))
 }
 const days=[-1826,-365,-1,0,1,2,3,4,5,6,7,8]
 let x=417
 for(let i=0;i<100;i++){
  x=(Math.imul(x,1664525)+1013904223)>>>0
  days.push(10-x%1850)
 }
 const snapshots=days.map(d=>capture(d,service))
 db.close()
 db=openDatabase(file)
 const restarted=new PlanningService(db)
 days.forEach((d,i)=>{
  const actual=capture(d,restarted)
  assert.deepEqual(actual,snapshots[i])
  check('restart'+d,actual)
 })
 check('ends',new EndDates(db).list())
 for(const table of ['event_origins','occurrence_state','event_pins','task_state','task_order','series','task_series','event_rules','task_rules']){
  check(table,JSON.stringify(db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()).replaceAll(detached.id,'generated'))
 }
 verify(db)
 db.close()
}

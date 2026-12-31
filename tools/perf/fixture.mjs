/* global process, console, URL */
import { registerHooks } from 'node:module'
import ts from 'typescript'
import {readFileSync, mkdirSync, mkdtempSync, appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir,cpus,release,totalmem} from 'node:os'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {relative} from 'node:path'

const approved='2de1c95a5f25f710ae5ef71f2658cd838d9b3d86'
const reference=process.env.B41_REFERENCE==='1'

// Load the repositories directly, with the same native driver as the desktop app.
registerHooks({
 resolve(name,ctx,next){
  return next(name.startsWith('.') && ctx.parentURL?.endsWith('.ts') && !name.endsWith('.ts')?name+'.ts':name,ctx)
 },
 load(url,ctx,next){
  if(!url.endsWith('.ts'))return next(url,ctx)
  const path=relative(process.cwd(),fileURLToPath(url)).replaceAll('\\','/')
  const source=reference&&path.startsWith('src/')?
   execFileSync('git',['--no-replace-objects','show',approved+':'+path],{encoding:'utf8'}):readFileSync(new URL(url),'utf8')
  return {shortCircuit:true,format:'module',source:ts.transpileModule(source,
   {compilerOptions:{target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext}}).outputText}
 }
})
export const {openDatabase}=await import('../../src/main/db/connection.ts')
export const {Events}=await import('../../src/main/db/event-repository.ts')
export const {Tasks}=await import('../../src/main/db/task-repository.ts')
export const {EndDates}=await import('../../src/main/db/end-dates.ts')
const {today,bounds,localText}=await import('../../src/shared/civil.ts')
export const base=bounds(process.env.B41_DATE||today()).startMin
export const day=i=>localText(base+i*1440).slice(0,10)
export const sizes={initial:[100,100,10],y1:[3650,5475,100],y3:[10950,16425,300],y5:[18250,27375,500],y10:[36500,54750,1000],max:[100000,100000,5000],dense:[500,500,0],backlog:[0,5000,0]}
export const root=join(homedir(),'DayFlowB41')
mkdirSync(join(root,'raw'),{recursive:true})
const dir=mkdtempSync(join(root,'run-'))
const output=join(root,'raw',dir.slice(-6)+'.jsonl')
console.log(output)
export const log=data=>appendFileSync(output,JSON.stringify(data)+'\n')
export const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const seed=Number(process.env.B41_SEED??417)
log({args:process.argv.slice(2),sha:reference?approved:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 date:day(0),seed,cpu:cpus()[0].model,win:release(),memory:totalmem(),node:process.version})
export function verify(db){
 assert.equal(db.pragma('integrity_check',{simple:true}),'ok')
 assert.deepEqual(db.pragma('foreign_key_check'),[])
 const counts={}
 for(const table of db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").pluck().all())
  counts[table]=db.prepare('SELECT count(*) FROM '+table).pluck().get()
 for(const table of ['tasks','events','task_state','occurrence_state'])
  counts[table+'Done']=db.prepare('SELECT count(*) FROM '+table+' WHERE '+(table.endsWith('state')?"status='done'":"completed=1")).pluck().get()
 log({integrity:'ok',foreignKeys:0,counts,sqlite:db.prepare('select sqlite_version()').pluck().get()})
 return counts
}
export const uuid=(k,i)=>k+'0000000-0000-4000-8000-'+String(i).padStart(12,'0')
export function fixture(size,kind='mixed'){
 const [ne,nt,n]=sizes[size]??[0,0,Number(size)]
 assert(Number.isSafeInteger(n))
 const profile=mkdtempSync(join(dir,'profile-')),file=join(profile,'dayflow-v2.sqlite')
 const db=openDatabase(file)
 let x=seed
 const random=m=>((x=(Math.imul(x,1664525)+1013904223)>>>0)%m)
 const cache=new Map()
 function put(table,...args){
  if(table==='series'||table==='task_series')args.push(null)
  if(!cache.has(table))cache.set(table,db.prepare('INSERT INTO '+table+' VALUES('+args.map(()=>'?')+')'))
  cache.get(table).run(...args)
 }
 const dense=size==='dense'
 db.transaction(()=>{
  for(let i=0;i<ne;i++){
   const d=dense?0:2-Math.floor(i/10),a=base+d*1440+(i%31===0?1421:300+random(1000))
   put('events',uuid(1,i),'计划 Event '+i,a,a+(i%71===0?1587:47),i%12,Number(i%3!==0),'Notes 记录',1,1)
  }
  for(let i=0;i<nt;i++){
   const d=size==='backlog'?-5:dense?0:2-Math.floor(i/15)
   put('tasks',uuid(2,i),'任务 Task '+i,day(d-(i%10===1?2:0)),day(d),i,Number(size!=='backlog'&&(d<0||i%4===0)))
  }
  for(const k of [3,4]){
   const event=k===3,days='[1,2,3,4,5,6,7]'
   const count=kind==='mixed'?n/2:n
   for(let i=0;i<count+(kind==='mixed'?4:0);i++){
    const key=uuid(k,i),active=i>=count,future=i===count+3
    const mode=kind==='mixed'?['end','stop','deleted'][i%3]:kind
    const offset=active?(future?7:-30):-10-random(Math.max(30,Math.floor(ne/10)))
    const a=base+offset*1440,stop=active?null:a+7*1440
    const deleted=!active&&mode==='deleted'?day(offset+6):null
    const title='系列 Series '+k+'-'+i,rev=mode==='end'?2:3
    if(event)put('series',key,a+1387,1560,days,title,'note',i%12,1,stop,rev,deleted)
    else put('task_series',key,a,day(offset),stop,rev,deleted)
    for(const j of [0,2,4]){
     const since=a+j*1440
     if(event&&j)put('event_rules',key,since,since+1387+j,j===4&&i%3?89:1560,days,title+' v'+j,'修改')
     if(!event)put('task_rules',key,since,days,title+' v'+j)
    }
    if(event)put('occurrence_state',key,a+1387,'excluded',2)
    else put('task_state',key,a,'excluded',null,null)
    if(kind==='mixed'&&i===0){
     if(event){
      put('events',uuid(5,0),'Detached',a+20,a+40,2,0,'edit',1,2)
      put('event_origins',uuid(5,0),key,a+1387)
      for(const j of [2,4])put('occurrence_state',key,base+j*1440+1391,'done',3)
      put('event_pins',key,base+2*1440+1391,3000,days,'Pinned','saved')
     }else put('task_state',key,base+2880,'done','提前',days)
    }
   }
  }
  if(kind==='mixed')put('task_order',day(0),JSON.stringify([uuid(4,n/2+1)+'@'+day(0)]))
 })()
 log({size,kind,ne,nt,n})
 const counts=verify(db)
 assert.equal(counts.tasks,nt)
 assert.equal(counts.events,ne+Number(kind==='mixed'))
 db.close()
 return {profile,file}
}

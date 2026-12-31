import process from 'node:process'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

function stats(values){
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length
 const q=p=>sorted[Math.ceil(n*p)-1]
 return {n,median:(sorted[(n-1)>>1]+sorted[n>>1])/2,p95:q(.95),p99:n>=100?q(.99):undefined,max:q(1)}
}
function collect(file){
 assert(/^[a-zA-Z0-9_-]+\.jsonl$/.test(file))
 const [meta,...data]=readFileSync(join(homedir(),'DayFlowB41','raw',file),'utf8').trim().split('\n').map(s=>JSON.parse(s))
 const db=data.some(r=>r.trace)
 if(!db)assert(data.at(-1).complete,'Incomplete desktop run')
 const measurements=new Map()
 const add=(name,...values)=>{
  const valid=values.filter(Number.isFinite)
  if(valid.length)measurements.set(name,(measurements.get(name)??[]).concat(valid))
 }
 const samples=data.filter(r=>r.outbound&&r.i>=0)
 const memory=[]
 for(const r of data){
  if(r.trace){
   const name=[r.kind,r.size,r.name].join('.')
   add(name,...r.samples)
   for(const k of ['prepare','execute','rows','prepareMs','executeMs','syncMs','residualMs'])add(name+'.'+k,r.trace[k])
  }
  if(r.boot!==undefined)add(r.boot===0?'firstProcess':'restart',r.startup)
  if(r.rss){
   const row={i:r.i,ms:r.elapsed,total:0,mainHeap:r.heap,rendererHeap:r.rendererHeap,...r.dom,resume:r.resume,timers:r.timers}
   for(const [type,n] of r.rss){row[type]=(row[type]??0)+n;row.total+=n}
   memory.push(row)
  }
  if(!(r.i>=0))continue
  if(r.outbound){
   add('date',r.outbound.date,r.back.date)
   add('manage',r.manage?.manage)
   add('feedback',r.save?.feedback)
   add('check',r.confirm?.check)
   add('save',r.confirm?.save)
   for(const [key,values] of Object.entries(r.write??r.read??{}))add('ipc.'+key,...values)
   for(const [key,n] of r.handlers??[])add('sync.'+key,n)
  }
  if(r.import)add('import'+r.n,r.import)
 }
 const statsByKey=Object.fromEntries([...measurements].map(([k,v])=>[k,stats(v)]))
 if(memory.length){
  const phase=[memory[0],memory[1],memory.at(-1)]
  const peak=Object.fromEntries(Object.keys(memory[0]).filter(k=>k!=='i').map(k=>[k,Math.max(...memory.map(r=>r[k]??0))]))
  const quarters=Array.from({length:4},(_,i)=>{
   const section=samples.slice(i*samples.length/4,(i+1)*samples.length/4)
   const m=memory.filter(r=>r.i>=section[0]?.i&&r.i<=section.at(-1)?.i)
   return {date:stats(section.flatMap(r=>[r.outbound.date,r.back.date])),
    rssKiB:m.length?stats(m.map(r=>r.total)):undefined}
  })
  statsByKey.memory={phase,peak,quarters}
 }
 return {file,meta,stats:statsByKey,signature:data.filter(r=>r.digest||r.origins)}
}
const files=process.argv.slice(2)
assert(files.length===1||files.length===2,'Supply one run or a before/after pair')
const [before,after]=files.map(collect)
const delta={}
if(after){
 for(const k of ['date','seed','cpu','node','win'])assert.equal(before.meta[k],after.meta[k])
 assert.deepEqual(before.meta.args.slice(1),after.meta.args.slice(1))
 assert.deepEqual(before.signature,after.signature)
 for(const [key,a] of Object.entries(before.stats)){
  const b=after.stats[key]
  if(key==='memory')continue
  assert.equal(a.n,b.n,key)
  if(a.p95)delta[key]=100*(1-b.p95/a.p95)
 }
}
process.stdout.write(JSON.stringify({before,after,deltaP95Percent:delta},null,2)+'\n')

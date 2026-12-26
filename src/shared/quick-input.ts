import {afterLastMinute,bounds,parseMinute} from './civil'

export type Slot={title:string,startMin:number,endMin:number}
export type ImportRow=Slot & {line:number}
export type Decisions=Record<number,{basis:string,action:'skip'|'create'}>
const statuses:Record<string,string>={
 NO_EVENTS:'No events found. Nothing to import.',
 RANGE_TOO_LARGE:'More than 100 events. Choose a smaller range.',
 CALENDAR_READ_INCOMPLETE:'Calendar read incomplete. Retry before importing.'
}
const prefix=/^(\d\d?)\s*[:：]\s*(\d\d)\s*[-‐‑‒–—−－]\s*(\d\d?)\s*[:：]\s*(\d\d)(.*)$/
export function parseBatch(source:string){
 const rows:ImportRow[]=[],errors:{line:number,reason:string}[]=[]
 const days=new Set<string>()
 let header=0,day='',empty=true
 function finish(){
   if(header&&empty)errors.push({line:header,reason:'Add at least one event under this date.'})
 }
 source.split(/\r\n?|\n/).forEach((raw,i)=>{
   const text=raw.trim(),line=i+1
   const fail=(reason:string)=>{errors.push({line,reason})}
   if(!text)return
   if(/^\d{4}-\d\d-\d\d$/.test(text)){
     finish()
     header=line
     empty=true
     day=parseMinute(text+'T00:00')===undefined?'':text
     if(!day)fail('Invalid calendar date.')
     else days.add(day)
     return
   }
   empty=false
   if(Object.hasOwn(statuses,text))return fail(statuses[text])
   if(!day)return fail('Start with a valid YYYY-MM-DD date.')
   const m=prefix.exec(text)
   if(!m||text.includes('\0'))return fail('Expected HH:MM-HH:MM[+N] Title.')
   const [,h,a,k,b,tail]=m
   // A leading plus reserves the offset token. Never retry it as title text.
   const offset=/^\s*\+/.test(tail)
   const suffix=offset?/^\s*\+\s*(\d+)\s+(.+)$/.exec(tail):null
   if(offset&&!suffix)return fail('Expected +N and a title.')
   if(!offset&&!/^\s+\S/.test(tail))return fail('Add a title after the time.')
   const n=Number(suffix?.[1]??0),title=suffix?.[2]??tail
   if(+h>23||+k>23||+a>59||+b>59)return fail('Invalid clock time.')
   if(offset&&(!Number.isSafeInteger(n)||n<1))return fail('Use a positive day offset.')
   const base=bounds(day).startMin
   const startMin=base+Number(h)*60+Number(a)
   const endMin=base+Number(k)*60+Number(b)+n*1440
   if(endMin>=afterLastMinute)return fail('End date out of range.')
   if(endMin<=startMin)return fail('End must be later. Use +1 for tomorrow.')
   rows.push({line,title:title.trim(),startMin,endMin})
   if(rows.length===101)fail('Maximum 100 events per import.')
 })
 finish()
 if(!header&&!errors.length)errors.push({line:1,reason:'Enter a date and events.'})
 return {rows,errors,dates:days.size}
}

export function windows(rows:ImportRow[]){
 const result:{a:number,b:number}[]=[]
 for(const r of [...rows].sort((a,b)=>a.startMin-b.startMin)){
   const a=Math.floor(r.startMin/1440)*1440,b=Math.max(a+1440,r.endMin)
   const last=result.at(-1)
   if(last&&last.b>=a)last.b=Math.max(last.b,b)
   else result.push({a,b})
 }
 return result
}

const key=(s:string)=>s.trim().replace(/[A-Z]/g,c=>c.toLowerCase())
type Pair={other:Slot,same:boolean,minutes:number}
export const pageSize=10
export type Conflict={
 row:ImportRow,count:number,basis:string,page:(offset:number)=>Pair[]
}
function relation(row:Slot,other:Slot,title=key(row.title),otherTitle=key(other.title)){
 const minutes=Math.min(row.endMin,other.endMin)-Math.max(row.startMin,other.startMin)
 const same=Math.floor(row.startMin/1440)===Math.floor(other.startMin/1440)&&title===otherTitle
 if(same&&row.startMin===other.startMin&&row.endMin===other.endMin)return -1
 return same||minutes>0?1:0
}
function detail(row:Slot,other:Slot):Pair{
 const title=key(row.title),otherTitle=key(other.title)
 const minutes=Math.max(0,Math.min(row.endMin,other.endMin)-Math.max(row.startMin,other.startMin))
 const same=Math.floor(row.startMin/1440)===Math.floor(other.startMin/1440)&&title===otherTitle
 return {other,minutes,same}
}
function details(row:ImportRow,existing:Slot[],prior:ImportRow[]){
 return (offset:number)=>{
   const result:Pair[]=[]
   for(const list of [existing,prior]){
     for(const other of list){
       if(relation(row,other)!==1)continue
       if(offset>0){offset--;continue}
       result.push(detail(row,other))
       if(result.length===pageSize)return result
     }
   }
   return result
 }
}

// The snapshot token covers every stored identity, field and the exact input.
// Within that immutable snapshot only earlier accepted conflicts can change.
export function compare(rows:ImportRow[],existing:Slot[],choices:Decisions,token=''){
 const accepted:ImportRow[]=[],conflicts:Conflict[]=[]
 const unresolved:ImportRow[]=[],waiting:{row:ImportRow,lines:number[]}[]=[]
 const valid:Decisions={}
 const titles=existing.map(r=>key(r.title))
 let duplicates=0,skipped=0
 for(const row of rows){
   let count=0,duplicate=false
   const title=key(row.title)
   for(let i=0;i<existing.length;i++){
     const kind=relation(row,existing[i],title,titles[i])
     if(kind<0){duplicate=true;break}
     count+=kind
   }
   const prior:ImportRow[]=[]
   if(!duplicate)for(const other of accepted){
     const kind=relation(row,other)
     if(kind<0){duplicate=true;break}
     if(kind)prior.push(other)
   }
   if(duplicate){duplicates++;continue}
   const lines=unresolved.filter(other=>relation(row,other)!==0).map(other=>other.line)
   if(lines.length){
     waiting.push({row,lines})
     unresolved.push(row)
     continue
   }
   count+=prior.length
   if(count){
     const basis=JSON.stringify([token,row.line,prior.map(r=>r.line)])
     conflicts.push({row,count,basis,page:details(row,existing,prior)})
     const decision=choices[row.line]
     if(decision?.basis!==basis){unresolved.push(row);continue}
     valid[row.line]=decision
     if(decision.action==='skip'){skipped++;continue}
   }
   accepted.push(row)
 }
 return {accepted,conflicts,duplicates,skipped,pending:unresolved[0],waiting,valid}
}

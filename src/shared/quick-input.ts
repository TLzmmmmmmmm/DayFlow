import {afterLastMinute,bounds,parseMinute} from './civil'

export type Slot={title:string,startMin:number,endMin:number}
export type ImportRow=Slot & {line:number}
export type Decisions=Record<number,'skip'|'create'>
const statuses:Record<string,string>={
 NO_EVENTS:'No events found. Nothing to import.',
 RANGE_TOO_LARGE:'More than 100 events. Choose a smaller range.',
 CALENDAR_READ_INCOMPLETE:'Calendar read incomplete. Retry before importing.'
}
const prefix=/^(\d\d?)\s*[:：]\s*(\d\d)\s*[-‐‑‒–—−－]\s*(\d\d?)\s*[:：]\s*(\d\d)(?:\s*\+\s*(\d+))?\s+(.+)$/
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
   const [,h,a,k,b,n,title]=m
   if(+h>23||+k>23||+a>59||+b>59)return fail('Invalid clock time.')
   if(n!==undefined&&(!Number.isSafeInteger(+n)||+n<1))return fail('Use a positive day offset.')
   const base=bounds(day).startMin
   const startMin=base+Number(h)*60+Number(a)
   const endMin=base+Number(k)*60+Number(b)+Number(n??0)*1440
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
type Conflict={row:ImportRow,pairs:{other:Slot,same:boolean,minutes:number}[]}
// Only a resolved prefix is authoritative. Replaying it also promotes duplicates after Skip.
export function compare(rows:ImportRow[],existing:Slot[],choices:Decisions){
 const accepted:ImportRow[]=[],conflicts:Conflict[]=[]
 let duplicates=0,skipped=0,pending:ImportRow|undefined
 for(const row of rows){
   const pairs:Conflict['pairs']=[]
   let duplicate=false
   const title=key(row.title)
   for(const other of [...existing,...accepted]){
     const same=Math.floor(row.startMin/1440)===Math.floor(other.startMin/1440)&&title===key(other.title)
     if(same&&row.startMin===other.startMin&&row.endMin===other.endMin){duplicate=true;break}
     const minutes=Math.max(0,Math.min(row.endMin,other.endMin)-Math.max(row.startMin,other.startMin))
     if(same||minutes)pairs.push({other,same,minutes})
   }
   if(duplicate){duplicates++;continue}
   if(pairs.length){
     conflicts.push({row,pairs})
     if(!choices[row.line]){pending=row;break}
     if(choices[row.line]==='skip'){skipped++;continue}
   }
   accepted.push(row)
 }
 return {accepted,conflicts,duplicates,skipped,pending}
}

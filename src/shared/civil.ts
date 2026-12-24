// Minutes on a Gregorian calendar. UTC is only a layout/formatting adapter.
// Audit timestamps and the system clock never enter a stored event range.
export type PlanMinute = number & {readonly __planMinute:unique symbol}
export const firstMinute=-1035593280 // 0001-01-01
export const afterLastMinute=4223371680 // 10000-01-01
export function minute(n:number):PlanMinute {
  if (!Number.isSafeInteger(n)||n<firstMinute||n>=afterLastMinute) throw RangeError('Invalid calendar minute')
  return n as PlanMinute
}
export function localText(value:number){
  return new Date(minute(value)*60000).toISOString().slice(0,16)
}
export function parseMinute(s:string){
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s))return
  const n=Date.parse(s+'Z')/60000
  if(Number.isInteger(n)&&n>=firstMinute&&n<afterLastMinute&&localText(n)===s)return minute(n)
}
export function bounds(day:string){
  const startMin=parseMinute(day+'T00:00')
  if(startMin===undefined) throw RangeError('Invalid day')
  return {startMin,endMin:startMin+1440}
}
export function localClock(now=new Date(Date.now())){
  return new Date(now.getTime()-now.getTimezoneOffset()*60000)
}
export function today(){
  return localClock().toISOString().slice(0,10)
}
export function scheduledMinutes(day:string,items:readonly {startMin:number,endMin:number}[]){
  const {startMin,endMin}=bounds(day)
  let tail:number=startMin,total=0
  for(const row of [...items].sort((a,b)=>a.startMin-b.startMin)){
    const end=Math.min(endMin,row.endMin)
    total+=Math.max(0,end-Math.max(tail,row.startMin))
    tail=Math.max(tail,end)
  }
  return total
}

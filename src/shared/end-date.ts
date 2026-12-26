import {afterLastMinute,bounds,localText} from './civil'
import {firstMatch,weekday} from './recurrence'

export function endBoundary(value:string|null,first?:number){
 if(value===null)return null
 const stop=bounds(value).endMin
 if(first!==undefined&&stop<=first)throw RangeError('Ends before the first occurrence')
 return stop
}
export function endDate(stop:number|null){
 return stop===null?null:localText(stop-1440).slice(0,10)
}
export function checkEnd(value:string,start:number,days:number[]){
 if(!value)return ''
 try{
   const first=firstMatch(start,days)
   const stop=endBoundary(value)
   if(stop!==null&&stop<=first)return 'Choose '+localText(first).slice(0,10)+' or later for the first occurrence.'
   return ''
 }catch{return 'Enter a valid date (YYYY-MM-DD).'}
}

// Rule slots, not visible instances: exclusions and pins cannot move this limit.
// Ignore the old stop so an expired series can be extended into a hidden segment.
export function firstRuleDay(first:number,rules:{since:number,days:string}[]):number|null{
 const origin=Math.floor(first/1440)*1440
 if(!rules.length||rules[0].since>origin)return origin // initial event rule
 for(const [i,rule] of rules.entries()){
   const start=Math.max(origin,rule.since)
   const end=Math.min(rules[i+1]?.since??afterLastMinute,start+7*1440)
   const days=JSON.parse(rule.days) as number[]
   for(let n=start;n<end;n+=1440)if(days.includes(weekday(n)))return n
 }
 return null
}

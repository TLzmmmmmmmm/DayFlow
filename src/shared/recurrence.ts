import {afterLastMinute,bounds,localText,minute} from './civil'

export const labels=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export const ruleText=(days:number[],stop?:number|null)=>'Every '+days.map(i=>labels[i-1]).join(', ')+(stop==null?'':' · Ends '+localText(stop-1440).slice(0,10))
export const weekday=(n:number)=>(Math.floor(n/1440)%7+10)%7+1

export function firstMatch(start:number,days:number[]){
  for(let i=0;i<7;i++){
    const n=start+i*1440
    if(days.includes(weekday(n)))return minute(n)
  }
  throw RangeError('Invalid weekdays')
}
export interface Rule {id:string,first:number,duration:number,days:number[]}
export function occurrence(id:string,start:number,duration:number){
  return {id:id+'@'+localText(start).slice(0,10),startMin:minute(start),endMin:minute(start+duration)}
}
export function expand(rule:Rule,a:number,b:number){
  return [...occurrences(rule,a,b)]
}
export function* occurrences(rule:Rule,a:number,b:number){
  const {first,duration,days,id}=rule

  // First start strictly after a-duration, on the series clock.
  const offset=Math.max(0,Math.floor((a-duration-first)/1440)+1)
  for(let n=first+offset*1440;n<b&&n+duration<afterLastMinute;n+=1440){
    if(days.includes(weekday(n)))yield occurrence(id,n,duration)
  }
}

// Exclusive day boundary, always based on the original occurrence start.
export function earlierStop(start:number,date:string,previous:number|null){
  const cutoff=Math.max(bounds(date).startMin,(Math.floor(start/1440)+1)*1440)
  return previous===null||cutoff<previous?cutoff:null
}

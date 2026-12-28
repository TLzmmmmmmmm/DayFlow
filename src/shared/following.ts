import type {ScheduleEvent} from './schedule'
import type {Task} from './types'
import {weekday} from './recurrence'

export type Choice='until'|'all'
export interface RepeatInfo {
 days:number[]
 revision:number
 stop:number|null
 deleted?:true
 singleOnly?:true
 next?:number
 guard?:string
}
export function sameDays(a:number[],b:number[]){
 return a.length===b.length&&a.every(n=>b.includes(n))
}
const lines=(s:string)=>s.replace(/\r\n?/g,'\n')
export function sameEvent(item:ScheduleEvent,draft:{title:string,notes:string,startMin:number,endMin:number},days?:number[]){
 return item.title.trim()===draft.title.trim()&&lines(item.notes)===lines(draft.notes)&&
   item.startMin===draft.startMin&&item.endMin===draft.endMin&&(!days||sameDays(days,item.repeat!.days))
}
export function sameTask(item:Task,title:string,days?:number[]){
 return item.title.trim()===title.trim()&&(!days||sameDays(days,item.repeat!.days))
}
export function hasMatch(start:number,days:number[],end:number){
 for(let n=start;n<end&&n<start+10080;n+=1440)if(days.includes(weekday(n)))return true
 return false
}

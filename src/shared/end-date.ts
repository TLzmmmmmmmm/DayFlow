import {bounds,localText} from './civil'
import {firstMatch} from './recurrence'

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

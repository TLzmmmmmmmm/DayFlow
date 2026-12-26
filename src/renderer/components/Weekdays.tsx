import {labels} from '../../shared/recurrence'

export function Weekdays({days,set,disabled=false}:{days:number[],set:(days:number[])=>void,disabled?:boolean}){
 return <div className="weekdays" role="group" aria-label="Repeat days">
   {labels.map((name,i)=><button key={name} type="button" disabled={disabled} aria-pressed={days.includes(i+1)}
     onClick={()=>set(days.includes(i+1)?days.filter(n=>n!==i+1):[...days,i+1].sort((a,b)=>a-b))}>
     {name.slice(0,2)}</button>)}
 </div>
}

import {bounds,localText} from './civil'
import {templates} from './templates'

export type Range={from:string,to:string}
export type Preset='day'|'past'|'next'|'custom'
export type Purpose='planning'|'calendar'|'analysis'
export type Query=Range & {notes:boolean,purpose:Purpose}
export function rangeFor(date:string,choice:Exclude<Preset,'custom'>):Range{
 const start=bounds(date).startMin
 const shift=(n:number)=>localText(start+n*1440).slice(0,10)
 return {from:shift(choice==='past'?-6:0),to:shift(choice==='next'?6:0)}
}
export function prompt(template:keyof typeof templates,{from,to}:Range,data?:unknown){
 if(bounds(from).startMin>=bounds(to).endMin)throw Error('Invalid range')
 const fields:Record<string,string>={from,to,format:templates.format,data:JSON.stringify(data)}
 return templates[template].replace(/\{\{(from|to|format|data)\}\}/g,(_,k)=>fields[k])
}
export function calendarPrompt(range:Range){return prompt('read',range)}

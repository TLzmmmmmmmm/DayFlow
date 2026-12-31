import {startRollover,type Recovery} from './rollover'
import {useEffect,useRef,useState} from 'react'
import type {DateSelection} from '../components/WeekPicker'
import {localToday} from '../components/DateNavigator'
import {today} from '../../shared/civil'
import type {Planning} from './usePlanning'

// Local date is checked on every wake-up. SQLite obtains its own date in the
// main process. Never derive a write destination from the browsed date.
export function useRollover({date,select}:DateSelection,planning:Planning){
  const current=useRef({date,planning})
  current.current={date,planning}
  const [recovery,setRecovery]=useState<Recovery>('idle')
  const retry=useRef<()=>void>(undefined)
  const canClear=useRef<()=>boolean>(()=>false)
  useEffect(()=>{
    let pressed=false,composing=false,drag=false
    const busy=()=>{
      const el=document.activeElement
      return pressed||drag||composing||current.current.planning.writing||
        !!document.querySelector('dialog[open],.fc-event-mirror,input.item-title[aria-invalid=true]')||
        !!el?.matches('textarea,[contenteditable=true],input.item-title')||
        [...document.querySelectorAll<HTMLInputElement>('.add-title input')].some(input=>input.value.length>0)
    }
    const controller=startRollover({
      today,busy,status:setRecovery,
      write:async()=>{
        const result=await window.dayflow['tasks:rollover']().catch(()=>({ok:false as const}))
        return result.ok?result.data.date:undefined
      },
      refresh:async(from,canApply)=>{
        // Selecting a new day already starts a full read in usePlanning.
        if(today()!==from&&current.current.date.toISODate()===from){
          select(localToday())
          return true
        }
        return current.current.planning.refreshAfterRollover(canApply)
      }
    })
    retry.current=controller.retry
    canClear.current=controller.canClear
    const request=()=>controller.request()
    const begin=()=>{pressed=true}
    const end=()=>{pressed=false}
    const startIme=()=>{composing=true}
    const endIme=()=>{composing=false}
    const startDrag=()=>{drag=true}
    const endDrag=()=>{drag=false;pressed=false}
    const listeners:Record<string,()=>void>={
      focus:request,pointerdown:begin,pointerup:end,pointercancel:end,
      compositionstart:startIme,compositionend:endIme,dragstart:startDrag,dragend:endDrag,
      blur:endDrag,'dayflow-resume':request,pagehide:controller.stop,
      'dayflow-overdue-task':()=>controller.request('task')
    }
    for(const [name,fn] of Object.entries(listeners))window.addEventListener(name,fn)
    return ()=>{
      retry.current=undefined
      controller.stop()
      for(const [name,fn] of Object.entries(listeners))window.removeEventListener(name,fn)
    }
  },[select])
  return {recovery,retry:()=>retry.current?.(),canClear:()=>canClear.current()}
}

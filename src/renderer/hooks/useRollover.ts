import {useEffect,useRef} from 'react'
import type {DateSelection} from '../components/WeekPicker'
import {localToday} from '../components/DateNavigator'
import {today} from '../../shared/civil'
import type {Planning} from './usePlanning'

// Local date is checked on every wake-up. SQLite obtains its own date in the
// main process. Never derive a write destination from the browsed date.
export function useRollover({date,select}:DateSelection,planning:Planning){
  const current=useRef({date,planning})
  current.current={date,planning}
  const previous=useRef(today())
  useEffect(()=>{
    let disposed=false,running=false,requested=true,pressed=false,composing=false,drag=false
    let follow:string|undefined
    const busy=()=>{
      const el=document.activeElement
      return pressed||drag||composing||current.current.planning.writing||
        !!document.querySelector('dialog[open],.fc-event-mirror')||
        !!el?.matches('textarea,[contenteditable=true],input.item-title')||
        [...document.querySelectorAll<HTMLInputElement>('.add-title input')].some(input=>input.value.length>0)
    }
    async function tick(){
      if(disposed||running)return
      const local=today()
      if(local!==previous.current){
        follow??=previous.current
        requested=true
      }
      if(!requested&&!follow)return
      if(busy())return
      if(requested){
        running=true
        requested=false
        const result=await current.current.planning.rollover()
        running=false
        if(disposed)return
        if(!result.ok){previous.current=local;return}
        previous.current=local
        if(today()!==local||busy())return
      }
      if(follow){
        if(current.current.date.toISODate()===follow)select(localToday())
        follow=undefined
      }
    }
    const request=()=>{requested=true;void tick()}
    const begin=()=>{pressed=true}
    const end=()=>{pressed=false}
    const startIme=()=>{composing=true}
    const endIme=()=>{composing=false}
    const startDrag=()=>{drag=true}
    const endDrag=()=>{drag=false;pressed=false}
    const listeners:Record<string,()=>void>={
      focus:request,pointerdown:begin,pointerup:end,pointercancel:end,
      compositionstart:startIme,compositionend:endIme,dragstart:startDrag,dragend:endDrag,
      blur:endDrag,'dayflow-resume':request
    }
    for(const [name,fn] of Object.entries(listeners))window.addEventListener(name,fn)
    const timer=setInterval(tick,1000)
    void tick()
    return ()=>{
      disposed=true
      clearInterval(timer)
      for(const [name,fn] of Object.entries(listeners))window.removeEventListener(name,fn)
    }
  },[select])
}

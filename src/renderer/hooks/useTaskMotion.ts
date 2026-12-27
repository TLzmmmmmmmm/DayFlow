import {useLayoutEffect,useRef} from 'react'
import type {Task} from '../../shared/types'

type Layout={date:string, tops:Map<string,number>, completed:Map<string,boolean>}

export function useTaskMotion(tasks:Task[],date:string){
  const container=useRef<HTMLDivElement>(null)
  const previous=useRef<Layout|null>(null)
  useLayoutEffect(()=>{
    const list=container.current
    if(!list)return
    const old=previous.current
    const same=old?.date===date&&old.completed.size===tasks.length&&tasks.every(t=>old.completed.has(t.id))
    const animate=same&&tasks.some(t=>old.completed.get(t.id)!==t.completed)&&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rows=Array.from(list.querySelectorAll<HTMLElement>('[data-task-id]'))
    const tops=new Map(rows.map(row=>[row.dataset.taskId!,row.offsetTop]))
    previous.current={date,tops,completed:new Map(tasks.map(t=>[t.id,t.completed]))}
    if(!animate||!old){
      // A structural update (including a manual reorder) supersedes any old motion.
      const prior=old?[...old.completed.keys()]:[]
      if(!same||tasks.some((t,i)=>prior[i]!==t.id))
        for(const row of rows)for(const a of row.getAnimations())if(a.id==='task-completion')a.cancel()
      return
    }
    // Include an interrupted animation's current translation before retargeting.
    const moves=rows.map(row=>{
      const id=row.dataset.taskId!
      const transform=getComputedStyle(row).transform
      const shift=transform==='none'?0:new DOMMatrixReadOnly(transform).m42
      return {row,dy:old.tops.get(id)!-tops.get(id)!+shift}
    })
    for(const {row,dy} of moves){
      for(const animation of row.getAnimations())if(animation.id==='task-completion')animation.cancel()
      if(Math.abs(dy)>.5)row.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],
        {id:'task-completion',duration:180,easing:'ease-out'})
    }
  },[tasks,date])
  return container
}

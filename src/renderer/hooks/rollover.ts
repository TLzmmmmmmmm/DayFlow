const delays=[1000,3000,10000]
export type Recovery='idle'|'retrying'|'exhausted'

type Options={
  today:()=>string
  busy:()=>boolean
  write:()=>Promise<string|undefined>
  refresh:(from:string,canApply:()=>boolean)=>Promise<boolean>
  status:(value:Recovery)=>void
}

// The interval only checks the local date and deferred UI work. Only the
// one-shot timeout can make a failed attempt eligible for another write.
export function startRollover({today,busy,write,refresh,status}:Options){
  let phase:'idle'|'ready'|'writing'|'waiting'|'exhausted'|'committed'|'reading'='ready'
  let previous=today()
  let committed=previous
  // A confirmed historical task saved after dispatch may have missed that
  // transaction. Collapse such saves until the next write is actually sent.
  let pendingTask=false
  let failures=0
  let stopped=false
  let retryTimer:ReturnType<typeof setTimeout>|undefined

  async function tick(){
    if(stopped)return
    if(phase==='idle'&&today()!==previous)phase='ready'
    if(phase==='ready'){
      if(busy())return
      phase='writing'
      pendingTask=false
      const startedOn=today()
      const date=await write()
      if(stopped)return
      if(!date){
        const delay=delays[failures++]
        if(delay===undefined){
          phase='exhausted'
          status('exhausted')
        }else{
          phase='waiting'
          status('retrying')
          retryTimer=setTimeout(()=>{
            phase='ready'
            void tick()
          },delay)
        }
        return
      }
      failures=0
      // Compare successive renderer dates. A different clock in the main
      // process must never turn the local date check into database polling.
      committed=date===today()?date:startedOn
      phase='committed'
      status('idle')
    }
    if(phase!=='committed'||busy())return
    // A second midnight during IPC requires a new local-date transaction.
    if(committed!==today()){
      phase='ready'
      return
    }
    phase='reading'
    const settled=await refresh(previous,()=>!stopped&&!busy())
    if(stopped)return
    if(!settled){
      phase='committed'
      return
    }
    previous=committed
    phase=pendingTask?'ready':'idle'
  }
  const timer=setInterval(tick,1000)
  void tick()
  return {
    canClear:()=>phase==='idle'&&today()===previous&&!pendingTask,
    request(source:'wake'|'task'='wake'){
      if(stopped)return
      if(source==='task')pendingTask=true
      // A ready, scheduled or manual retry already covers these saves.
      // Never advance a deadline or start a fresh budget here.
      if(phase!=='idle')return
      phase='ready'
      // Batch synchronous confirmations before establishing the write boundary.
      if(source==='task')queueMicrotask(tick)
      else void tick()
    },
    retry(){
      if(stopped||phase!=='exhausted')return
      failures=0
      phase='ready'
      status('retrying')
      void tick()
    },
    stop(){
      stopped=true
      clearInterval(timer)
      clearTimeout(retryTimer)
    }
  }
}

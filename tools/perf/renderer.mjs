/* global document, window, requestAnimationFrame, performance, Event, innerHeight, innerWidth, devicePixelRatio */
// Executed only inside a Playwright-owned synthetic window.
export function install({date,base,expected}){
 const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
 const frame=()=>new Promise(ok=>requestAnimationFrame(()=>ok()))
 const now=()=>performance.now()
 async function wait(test){
  const t=now()
  while(!test()){
   if(now()-t>60000)throw Error(String(test)+' '+q('[role=alert]')?.textContent)
   await frame()
  }
  await frame()
  await frame()
 }
 function click(s){
  const button=q(s)??all('button').find(b=>b.textContent.trim().endsWith(s))
  if(!button||button.disabled)throw Error('Cannot click '+s)
  button.click()
 }
 function set(s,text){
  const node=q(s)
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),'value').set.call(node,text)
  node.dispatchEvent(new Event('input',{bubbles:true}))
 }
 const ids=(s,k)=>all(s).map(r=>r.dataset[k]).sort().join()
 function ready(d){
  const {tasks,events}=expected[d]
  return q('.month [aria-pressed=true]')?.dataset.date===d&&q('.fc-timegrid-col[data-date="'+d+'"]')&&
    q('[placeholder="Add a task…"]:enabled')&&ids('[data-task-id]','taskId')===tasks&&
    ids('.agenda [data-id]','id')===events&&ids('.calendar .event[data-id]','id')===events
 }
 window.runBench=async function(mode,params={}){
  const values={}
  async function call(name,...args){
   const t=now(),r=await window.dayflow[name](...args)
   if(!r.ok)throw Error(name+JSON.stringify(r.error))
   ;(values[name]??=[]).push(now()-t)
   return r.data
  }
  const list=()=>call('tasks:list',date,params.next)
  if(mode==='ready'){
   await wait(()=>ready(date))
   return {width:innerWidth,height:innerHeight,dpi:devicePixelRatio}
  }
  if(mode==='date'){
   const t=now()
   click('[aria-label="'+params.direction+' day"]')
   await wait(()=>ready(params.target))
   values.date=now()-t
  }
  if(mode==='read'){
   await call('events:list',base,base+1440)
   await list()
  }
  if(mode==='paths'){
   for(const target of params.targets){
    const month=()=>q('.month [aria-pressed=true]').dataset.date.slice(0,7)
    const hops=[]
    while(month()!==target.slice(0,7)){
     if(hops.length>70)throw Error('Navigation failed')
     const previous=month(),t=now()
     click('[aria-label="'+(previous<target?'Next':'Previous')+' month"]')
     await wait(()=>month()!==previous&&q('[placeholder="Add a task…"]:enabled'))
     hops.push(now()-t)
    }
    const t=now()
    click('.month [data-date="'+target+'"]')
    await wait(()=>ready(target))
    values[target]={hops,select:now()-t,empty:!expected[target].events}
   }
   click('.date-header button:last-child')
   await wait(()=>ready(date))
   for(const button of ['[aria-label="Zoom in"]','.zoom button:nth-child(2)']){
    const t=now()
    click(button)
    await wait(()=>ready(date))
    values[button]=now()-t
   }
   for(const delta of [15,0]){
    const seed=(await call('events:list',base,base+1440)).find(e=>e.repeat&&e.startMin>=base)
    const {title,notes,startMin,endMin}=seed
    const draft={title,notes,startMin:startMin+delta,endMin:endMin+15}
    const result=await call('events:series',{action:'edit',seed,draft},date)
    if(result.item.repeat||result.item.endMin!==draft.endMin)throw Error('Detach failed')
    await call('events:delete',result.item.id,result.item)
   }
  }
  if(mode==='confirm'){
   // Observe the real IPC promise that usePlanning.save attaches its rejection
   // handler to. Return that same promise, without delaying the React update.
   async function measure(selector,match){
    const original=Promise.prototype.catch
    let result,elapsed
    const start=now()
    Promise.prototype.catch=function(...args){
     const response=original.apply(this,args)
     response.then(r=>{
      if(r?.ok&&match(r.data)){elapsed=now()-start;result=r.data}
     },()=>{})
     return response
    }
    try{
     click(selector)
     await wait(()=>!!result)
     return {elapsed,result}
    }finally{Promise.prototype.catch=original}
   }
   const task=(await list()).find(t=>!t.repeat)
   const box='[data-task-id="'+task.id+'"] input[type=checkbox]'
   values.check=(await measure(box,t=>t?.id===task.id&&t.completed!==task.completed)).elapsed
   if((await list()).find(t=>t.id===task.id).completed===task.completed)throw Error('Task not persisted')
   click('[aria-label="New event"]')
   await wait(()=>q('.event-title input'))
   set('.event-title input','Timed save')
   await frame()
   const {elapsed,result}=await measure('dialog .save-event',e=>e?.title==='Timed save')
   values.save=elapsed
   await wait(()=>!q('dialog')&&q('.agenda [data-id="'+result.id+'"]'))
   await call('events:delete',result.id,result)
  }
  if(mode==='manage'){
   const t=now()
   click('.series-entry')
   await wait(()=>all('.series-row:enabled').length===8)
   values.manage=now()-t
   for(const word of ['系列','Series 3']){
    const start=now()
    set('[aria-label="Search series"]',word)
    await wait(()=>all('.series-row').length===(word==='系列'?8:4))
    values[word]=now()-start
   }
   click('.series-ends [aria-label="Close"]')
   await wait(()=>!q('dialog'))
  }
  if(mode==='save'){
   click('[aria-label="New event"]')
   await wait(()=>q('.event-title input'))
   set('.event-title input','Perf saved')
   await frame()
   const t=now()
   click('dialog .save-event')
   await wait(()=>!q('dialog')&&all('.agenda-title').some(b=>b.textContent.includes('Perf saved')))
   values.feedback=now()-t
   const e=(await call('events:list',base,base+1440)).find(e=>e.title==='Perf saved')
   await call('events:delete',e.id,e)
  }
  if(mode==='import'){
   click('.tool-action')
   await wait(()=>q('[aria-label="Event text"]'))
   set('[aria-label="Event text"]',params.raw)
   await frame()
   const t=now()
   click('dialog .save-event')
   await wait(()=>!q('dialog')&&q('.tool-receipt')?.textContent.startsWith('Created '+params.n+' ·'))
   values.receipt=now()-t
   // A FIFO IPC barrier after the UI has dispatched the three refresh reads.
   await call('events:today')
   await wait(()=>ready(date))
   values.import=now()-t
  }
  if(mode==='mix'||mode==='writes'){
   const draft={startMin:base+451,endMin:base+490,title:'Perf',notes:'测试'}
   let e=await call('events:create',draft)
   for(const delta of [15,0]){
    const {startMin,endMin}=e
    e=await call('events:update',e.id,{startMin:startMin+delta,endMin:endMin+15},{startMin,endMin})
   }
   await call('events:delete',e.id,e)
   const rows=await list(),task=rows.find(t=>!t.repeat)
   const {planDate,completed}=task
   await call('tasks:setCompleted',task.id,!completed,{planDate,completed})
   await call('tasks:setCompleted',task.id,completed,{planDate,completed:!completed})
   if(mode==='mix'){
    const ids=rows.map(t=>t.id),[i,j]=rows.flatMap((t,i)=>t.completed?[]:[i])
    ;[ids[i],ids[j]]=[ids[j],ids[i]]
    await call('tasks:recurring',{action:'order',date,planDate:date,expected:rows,ids})
    window.dispatchEvent(new Event('focus'))
    click('[aria-label="Zoom in"]')
    await wait(()=>true)
    click('.zoom button:nth-child(2)')
    await wait(()=>true)
    click('Tasks')
    await wait(()=>!q('.calendar'))
    click('Schedule')
    await wait(()=>ready(date))
   }
  }
  return values
 }
 return window.runBench('ready')
}

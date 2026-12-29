import {expect,test} from '@playwright/test'
import {launchDayFlow} from './window'

test('F115 mixed groups, persisted slots, motion and carry layout',async({},info)=>{
 const profile=info.outputPath('mixed')
 let app=await launchDayFlow(profile)
 try{
   let p=await app.firstWindow()
   await p.getByPlaceholder('Add a task…').waitFor()
   const long='Long title · 中文 '+ 'Planning '.repeat(26).trim()
   const date=await p.evaluate(async long=>{
     const api=window.dayflow,now=await api['events:today']()
     if(!now.ok)throw Error()
     const date=now.data,prior=new Date(Date.parse(date)-86400000).toISOString().slice(0,10)
     for(const title of ['A','B','C',long]){
       if(!(await api['tasks:create']({title,planDate:['A','B'].includes(title)?date:prior})).ok)throw Error()
     }
     const rollover=await api['tasks:rollover']()
     if(!rollover.ok||rollover.data.moved!==2)throw Error()
     if(!(await api['tasks:recurring']({action:'create',date,title:'R',planDate:date,days:[1,2,3,4,5,6,7]})).ok)throw Error()
     return date
   },long)
   await p.reload()
   const row=(name:string)=>p.locator('.task-list .entry').filter({has:p.getByRole('checkbox',{name:name==='L'?long:name,exact:true})})
   const toggle=async(name:string)=>row(name).getByRole('checkbox').click()
   const move=async(a:string,b:string)=>row(a).locator('.grip').dragTo(row(b))
   const order=async(value:string)=>{
     await expect.poll(()=>p.locator('.task-list .entry input[type=checkbox]').evaluateAll(
       boxes=>boxes.map(b=>b.getAttribute('aria-label')![0]).join(''))).toBe(value)
     await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.id==='task-completion').map(a=>a.finished.catch(()=>{}))))
   }
   const saved=()=>p.evaluate(async date=>{
     const r=await window.dayflow['tasks:list'](date,new Date(Date.parse(date)+86400000).toISOString().slice(0,10))
     if(!r.ok)throw Error()
     return r.data
   },date)
   await order('RABCL')
   const first=await saved()
   for(const page of ['Tasks','Schedule']){
     await p.getByRole('button',{name:page,exact:true}).click()
     for(const width of [480,1050,1421]){
       await p.setViewportSize({width,height:760})
       await expect(row('L').getByLabel('Task name')).toHaveValue(long)
       await expect.poll(()=>row('L').evaluate(el=>{
         const title=el.querySelector('.item-title')!,carry=el.querySelector('.carry')!,repeat=el.querySelector('.task-convert')!,del=el.querySelector('.remove')!
         const [t,c,r,d]=[title,carry,repeat,del].map(e=>e.getBoundingClientRect())
         return t.width>=22&&t.right<=c.left&&c.right<=r.left&&r.right<=d.left&&d.right<=el.getBoundingClientRect().right+1&&
          title.scrollWidth>title.clientWidth&&getComputedStyle(title).textOverflow==='ellipsis'
       })).toBe(true)
       await row('L').hover()
       const checkboxes=await p.locator('.task-list .entry input[type=checkbox]').evaluateAll(items=>
         items.map(item=>{
           const {width,height,left}=item.getBoundingClientRect()
           return {width,height,left}
         }))
       expect(checkboxes).toHaveLength(5)
       for(const box of checkboxes){
         expect(box.width).toBe(checkboxes[0].width)
         expect(box.height).toBe(box.width)
         expect(box.left).toBe(checkboxes[0].left)
       }
       await expect(row('L').locator('.task-convert')).toHaveCSS('opacity','1')
       await p.screenshot({path:info.outputPath(page+'-'+width+'.png')})
     }
   }
   await p.getByRole('button',{name:'Tasks',exact:true}).click()
   await p.emulateMedia({reducedMotion:'no-preference'})
   await p.evaluate(()=>{
     const original=Element.prototype.animate
     Reflect.set(window,'motionLog',[])
     Element.prototype.animate=function(...args){
       const animation=original.apply(this,args)
       if(animation.id==='task-completion')Reflect.get(window,'motionLog').push(animation.effect!.getTiming().duration)
       return animation
     }
   })
   const log=()=>p.evaluate(()=>Reflect.get(window,'motionLog') as number[])
   await toggle('R');await order('ABCLR')
   expect(await log()).toEqual([180,180,180,180,180])
   await p.emulateMedia({reducedMotion:'reduce'})
   await toggle('B');await order('ACLRB')
   expect(await log()).toHaveLength(5)
   expect((await saved()).map(t=>t.id)).toEqual(first.map(t=>t.id))
   await move('C','A');await order('CALRB')
   await move('B','R');await order('CALBR')
   const before=await saved()
   expect(before.map(t=>t.title[0]).join('')).toBe('BCRAL')
   await move('R','A');await order('CALBR')
   const rejected=await p.evaluate(async({before,date})=>{
     const ids=before.map(t=>t.id)
     ;[ids[0],ids[1]]=[ids[1],ids[0]]
     return window.dayflow['tasks:recurring']({action:'order',date,ids,expected:before,planDate:date})
   },{before,date})
   expect(rejected.ok).toBe(false)
   expect(await saved()).toEqual(before)
   await app.close()
   app=await launchDayFlow(profile);p=await app.firstWindow()
   await order('CALBR')
   expect(await saved()).toEqual(before)
   await toggle('R');await order('CRALB')
   await toggle('B');await order('BCRAL')
   expect((await saved()).map(t=>t.id)).toEqual(before.map(t=>t.id))
 }finally{await app.close()}
})

test('F115 ordinary drag rejects stale cross-group moves without persisting them',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('guard'))
 try{
   const p=await app.firstWindow()
   await p.getByPlaceholder('Add a task…').waitFor()
   const result=await p.evaluate(async()=>{
     const api=window.dayflow,now=await api['events:today']()
     if(!now.ok)throw Error()
     const date=now.data,next=new Date(Date.parse(date)+86400000).toISOString().slice(0,10)
     const ids:string[]=[]
     for(const title of ['Same','Same','Third']){
       const r=await api['tasks:create']({title,planDate:date})
       if(!r.ok)throw Error()
       ids.push(r.data.id)
     }
     const [a,b,c]=ids
     if(!(await api['tasks:setCompleted'](b,true,{planDate:date,completed:false})).ok)throw Error()
     const read=()=>api['tasks:list'](date,next)
     const before=await read()
     const cross=await api['tasks:reorder'](date,[b,a,c],ids)
     const after=await read()
     const within=await api['tasks:reorder'](date,[c,b,a],ids)
     const changed=await read()
     if(!changed.ok)throw Error()
     return {cross,before,after,within,positions:changed.data.map(t=>t.id),expected:[c,b,a]}
   })
   expect(result.before.ok).toBe(true)
   expect(result.cross).toMatchObject({ok:false,error:{code:'ORDER_CONFLICT'}})
   expect(result.after).toEqual(result.before)
   expect(result.within.ok).toBe(true)
   expect(result.positions).toEqual(result.expected)
 }finally{await app.close()}
})

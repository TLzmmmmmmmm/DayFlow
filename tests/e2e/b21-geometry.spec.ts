import {test,expect,type Page} from '@playwright/test'
import {launchDayFlow} from './window'
import {block,log,seed,watch,writes,trace,verify,snapshot,scroll,label} from './b21'
import {expectGridLayout,drag} from './drag'

test.use({trace:'retain-on-failure',screenshot:'only-on-failure'})
async function measure(p:Page,id:string,clip=false){
  return block(p,id).evaluate(async(el,clip)=>{
    const card=el.closest('.fc-event')!
    const view=card.closest('.fc-scroller')!
    const rect=view.getBoundingClientRect()
    const initial=card.getBoundingClientRect()
    view.scrollTop+=initial.top-rect.top+(clip?8:-rect.height/3)
    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
    const box=card.getBoundingClientRect()
    const grid=document.querySelector('.fc-timegrid-slots')!
    const row=grid.querySelector('tr')!.getBoundingClientRect()
    const x=Math.floor(box.left+box.width*.25)
    const ys:number[]=[]
    for(let y=Math.ceil(Math.max(box.top,rect.top));y<Math.min(box.bottom,rect.bottom);y++){
      const hit=document.elementFromPoint(x,y)
      if(hit?.closest('.fc-event')===card&&!hit.closest('.fc-event-resizer'))ys.push(y)
    }
    const boundary=ys.find(y=>Math.abs((y-row.top)/row.height-Math.round((y-row.top)/row.height))<.1)
    return {x,ys,slot:row.height,top:box.top,height:box.height,clip:rect.top-box.top,boundary,
      handles:[...card.querySelectorAll('.fc-event-resizer')].map(h=>h.getBoundingClientRect().height)}
  },clip)
}

const sizes=[[1421,941,1,0],[1050,760,1.25,-2],[1200,810,1.5,3],[1421,941,1.25,7]]
for(const repeat of [0,1])for(const [width,height,dpi,zoom] of sizes){
  test('B09 minute offsets '+repeat+' zoom '+zoom,async({},info)=>{
    test.setTimeout(60000)
    const profile=info.outputPath('geometry')
    let app=await launchDayFlow(profile)
    try{
      const p=await app.firstWindow()
      const cdp=await p.context().newCDPSession(p)
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpi,mobile:false})
      const ranges=[[540,541],[600,605],[660,670],[720,735],[780,800],[840,870],[550,580],[547,623],[1435,1445],[1350,1500]]
      const {items,day}=await seed(p,ranges.map(r=>[...r,repeat]))
      await p.getByText('Fit day',{exact:true}).click()
      for(let i=0;i<Math.abs(zoom);i++)await p.getByLabel(zoom<0?'Zoom out':'Zoom in').click()
      await expectGridLayout(p,zoom)
      await watch(app,p)
      const saved=[]
      for(const [i,item] of items.entries()){
        const id=item.id
        await p.locator('.agenda [data-id="'+id+'"]').click()
        await expect(block(p,id).locator('xpath=ancestor::*[contains(@class,"fc-timegrid-event ")]').first()).toBeAttached()
        await scroll(p).evaluate(el=>el.scrollTo({top:el.scrollTop,behavior:'instant'}))
        const geometry=await measure(p,id)
        const {ys,x,slot,boundary}=geometry
        const pick=(i+sizes.findIndex(v=>v[3]===zoom)+repeat)%4
        const y=[ys[0],ys[Math.floor(ys.length/2)],ys.at(-1),boundary??ys[0]][pick]
        const delta=i>=8?-15:15
        log(info,{id,range:ranges[i],zoom,dpi,geometry,pick,y})
        if(y===undefined){
          // Physical hit testing only: never direct a press at a neighbouring card.
          expect(geometry.height).toBeLessThan(2)
          expect(Math.min(1440,ranges[i][1])-ranges[i][0]).toBeLessThanOrEqual(5)
          expect(i===0&&zoom!==7||i===8&&zoom===-2).toBe(true)
          console.log('B09 unavailable',zoom,repeat,ranges[i],geometry.height)
          continue
        }
        const a=item.startMin+delta,b=item.endMin+delta
        await trace(p)
        await p.mouse.move(x,y)
        await p.mouse.down()
        try{
          await p.mouse.move(x,y+Math.sign(delta)*slot,{steps:5})
          await expect(p.locator('.fc-event-mirror time')).toHaveText(label(day,a,b))
        }finally{await p.mouse.up();log(info,await trace(p))}
        await expect.poll(async()=>(await writes(app)).length).toBe(saved.length+1)
        const call=(await writes(app)).at(-1)!
        log(info,{id,call})
        expect(call.ok).toBe(true)
        expect(call.channel).toBe(repeat?'events:series':'events:update')
        if(repeat)expect(call.args[0]).toMatchObject({action:'edit',seed:{id}})
        else expect(call.args[0]).toBe(id)
        expect(call.persisted).toMatchObject({start_min:a,end_min:b})
        const key=call.item!.id
        await verify(p,key,day,a,b)
        saved.push({key,a,b})
      }
      const db=await snapshot(app)
      expect(db.events).toHaveLength(repeat?saved.length:items.length)
      expect(db.origins).toHaveLength(repeat?saved.length:0)
      expect(saved.length).toBeGreaterThanOrEqual(8)
      if(zoom===7)expect(saved.length).toBe(items.length)
      await app.close()
      app=await launchDayFlow(profile)
      const next=await app.firstWindow()
      for(const {key,a,b} of saved)await verify(next,key,day,a,b)
      expect(await snapshot(app)).toEqual(db)
    }finally{await app.close()}
  })
}

for(const repeat of [0,1])for(const [start,end] of [[547,2103],[-5,5],[547,623]]){
  test('B09 clipped and long '+repeat+' '+start+' '+end,async({},info)=>{
    const app=await launchDayFlow(info.outputPath('clipped'))
    try{
      const p=await app.firstWindow()
      const {items:[item],day}=await seed(p,[[start,end,repeat]])
      await watch(app,p)
      const g=await measure(p,item.id,start>0)
      log(info,{g,item})
      if(start>0)expect(g.clip).toBeGreaterThan(0)
      const x=g.x,y=g.ys[Math.min(14,g.ys.length-1)]
      expect(y).toBeDefined()
      await p.mouse.move(x,y)
      await p.mouse.down()
      try{
        await p.mouse.move(x,y+g.slot,{steps:6})
        await expect(p.locator('.fc-event-mirror time')).toHaveText(label(day,item.startMin+15,item.endMin+15))
      }finally{await p.mouse.up();log(info,await trace(p))}
      await expect.poll(async()=>(await writes(app)).length).toBe(1)
      const key=(await writes(app))[0].item!.id
      await verify(p,key,day,item.startMin+15,item.endMin+15)
      if(end===623){
        await measure(p,key)
        await block(p,key).click()
        await drag(p,p.locator('.chosen .fc-event-resizer-end'),.25)
        await verify(p,key,day,item.startMin+15,item.endMin+30)
        await drag(p,p.locator('.chosen .fc-event-resizer-start'),-.25)
        await verify(p,key,day,item.startMin,item.endMin+30)
      }
      log(info,{db:await snapshot(app),calls:await writes(app)})
    }finally{await app.close()}
  })
}

for(const repeat of [0,1])test('B09 irregular auto-scroll '+repeat,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('auto'))
  try{
    const p=await app.firstWindow()
    const {items:[item],day}=await seed(p,[[547,623,repeat]])
    await watch(app,p)
    const view=scroll(p)
    const top=await view.evaluate(el=>el.scrollTop)
    const edge=await view.evaluate(el=>el.getBoundingClientRect().bottom-12)
    const box=(await block(p,item.id).boundingBox())!
    const x=box.x+box.width/2
    await p.mouse.move(x,box.y+box.height/2)
    await p.mouse.down()
    try{
      await p.mouse.move(x,edge,{steps:10})
      await expect.poll(()=>view.evaluate(el=>el.scrollTop)).toBeGreaterThan(top+18)
      await p.mouse.move(x,edge-100,{steps:6})
      await expect(p.locator('.fc-event-mirror time')).toBeVisible()
    }finally{await p.mouse.up()}
    await expect.poll(async()=>(await writes(app)).length).toBe(1)
    const [call]=await writes(app)
    const data=await trace(p)
    log(info,{data,call,db:await snapshot(app)})
    const release=data.decisions.find(d=>d.reason==='release')
    const shift=(release!.slot!-release!.press!)*15
    expect(shift).toBeGreaterThan(0)
    const a=item.startMin+shift,b=item.endMin+shift
    expect(data.events.find(e=>e.name==='mouseup')?.preview).toBe(label(day,a,b))
    expect(call.persisted).toMatchObject({start_min:a,end_min:b})
    await verify(p,call.item!.id,day,a,b)
  }finally{await app.close()}
})

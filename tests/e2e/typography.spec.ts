import {test,expect} from '@playwright/test'
import {writeFileSync} from 'node:fs'
import {drag} from './drag'
import {launchDayFlow} from './window'

const minutes=[5,10,15,20,25,30,45,60,90]
const titles=['Gym','Jogging','Python Programming','Project Planning','Applying for Internship',
  'gjpqy','学习 Python Programming','Gym','Jogging']

// An empty inline-block marks the alphabetic baseline without expanding the line.
// Compare glyph ink with BOTH clipping ancestors, not just the flex item.
function measure(){
  const ctx=document.createElement('canvas').getContext('2d')!
  const size=(el:Element)=>parseFloat(getComputedStyle(el).fontSize)
  return [...document.querySelectorAll<HTMLElement>('.calendar-grid .event')].map(el=>{
    const strong=el.querySelector('strong')!
    const style=getComputedStyle(strong)
    const title=strong.textContent!
    const rect=el.getBoundingClientRect()
    const row=strong.getBoundingClientRect()
    const note=el.querySelector('.note-icon')?.getBoundingClientRect()
    const baseline=document.createElement('i')
    baseline.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline'
    ;(strong.querySelector('b')??strong).prepend(baseline)
    const y=baseline.getBoundingClientRect().top
    baseline.remove()
    ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily
    const m=ctx.measureText(title)
    const top=y-m.actualBoundingBoxAscent, bottom=y+m.actualBoundingBoxDescent
    const visible=style.visibility==='visible' && row.height>0
    ctx.font=style.fontWeight+' 9px '+style.fontFamily
    const min=ctx.measureText(title)
    const noteCenter=note && note.height ? note.y+note.height/2 : null
    const slot=el.closest('.fc-timegrid-event-harness')!.getBoundingClientRect()
    return {title,visible,h:rect.height,w:rect.width,slot:slot.height,font:size(strong),
      line:parseFloat(style.lineHeight),ink:bottom-top,above:top-rect.top,below:rect.bottom-bottom,
      lineTop:top-row.top,lineBottom:row.bottom-bottom,minimum:min.actualBoundingBoxAscent+min.actualBoundingBoxDescent,
      note:note?.height??0,offset:noteCenter===null?null:noteCenter-(top+bottom)/2,
      ellipsis:strong.scrollWidth>strong.clientWidth && style.textOverflow==='ellipsis',
      time:size(el.querySelector('time')!),id:el.dataset.id}
  })
}

for(const [width,height] of [[1421,941],[1050,760]]){
  test('V111-R01 ink, padding, zoom and notes '+width,async ({},info)=>{
    test.setTimeout(90000)
    const app=await launchDayFlow(info.outputPath('profile'))
    try{
      const page=await app.firstWindow()
      await page.setViewportSize({width,height})
      await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
      const ids=await page.evaluate(async ({minutes,titles})=>{
        const day=document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date
        const at=(time:string)=>Date.parse(day+'T'+time)
        const add=async (title:string,startAtMs:number,duration:number,notes:string)=>{
          const r=await window.dayflow['events:create']({title,startAtMs,endAtMs:startAtMs+duration*60000,category:'study',notes})
          if (!r.ok) throw Error(r.error.message)
          return r.data.id
        }
        const ids=[]
        let start=at('09:00')
        for(const [i,n] of minutes.entries()){
          ids.push(await add(titles[i],start,n,i===7?'':'Notes · 备注'))
          start+=n*60000
        }
        await add('学习 Python Programming '.repeat(12),at('14:30'),25,'Long')
        await add('gjpqy',at('14:35'),20,'')
        await add('Carry',at('23:45'),30,'Overnight')
        return ids
      },{minutes,titles})
      await page.reload()
      await expect(page.locator('.agenda [data-id]')).toHaveCount(12)
      const cdp=await page.context().newCDPSession(page)
      const failures:string[]=[]
      const fixed=()=>page.locator('.agenda-title span,.agenda .note-icon,.zoom button').evaluateAll(nodes=>
        nodes.map(el=>[getComputedStyle(el).fontSize,getComputedStyle(el).height]))
      const initial=await fixed()
      for(const scale of [1,1.25,1.5]){
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
        expect(await page.evaluate(()=>devicePixelRatio)).toBe(scale)
        await page.getByText('Fit day').click()
        for(let i=0;i<3;i++)await page.getByLabel('Zoom out').click()
        let previous=0
        for(let zoom=-3;zoom<=7;zoom++){
          if(zoom>-3)await page.getByLabel('Zoom in').click()
          const grid=page.locator('.calendar-grid .event')
          await expect(grid).toHaveCount(12)
          await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
          const rows=await page.evaluate(measure)
          const sample=ids.map(id=>rows.find(r=>r.id===id)!)
          writeFileSync(info.outputPath('metrics.jsonl'),JSON.stringify({width,height,scale,zoom,rows:[...sample,...rows.filter(row=>!ids.includes(row.id!))]})+'\n',{flag:'a'})
          const check=(ok:boolean,what:string)=>{if(!ok)failures.push([width,scale,zoom,what].join('/'))}
          for(const r of rows){
            const n=minutes[ids.indexOf(r.id!)]??r.title.slice(0,12)
            check(r.h<=r.slot+.1,'height '+n)
            if(r.h>=Math.max(9*1.3,r.minimum+3)&&r.w>100)check(r.visible,'prematurely hidden '+n)
            if(r.h<Math.max(9*1.3,r.minimum+3))check(!r.visible,'too tight '+n)
            if(r.visible){
              check(r.font>=8.99 && r.line>=1.2*r.font-.1,'line '+n)
              check(r.above>=1.45 && r.below>=1.45,'padding '+n)
              check(r.lineTop>=-.5 && r.lineBottom>=-.5,'glyph clip '+n)
              if(r.note){
                check(Math.abs(r.offset!)<=1.5,'note center '+n)
                check(Math.abs(r.note/r.font-1)<.12,'note scale '+n)
              }
            }
          }
          const big=sample[8]
          check(big.visible && big.note>0,'large notes')
          check(big.font>previous && (previous===0 || big.font/previous<1.14),'progression')
          if(zoom===7)check(big.font>20,'cap')
          previous=big.font
          expect(await fixed()).toEqual(initial)
          if(zoom===0 || zoom===2){
            const long=rows.find(r=>r.title.length>100)!
            if(zoom===2)check(long.visible && long.ellipsis,'ellipsis')
            if(scale===1)await page.screenshot({path:info.outputPath('level-'+zoom+'.png'),animations:'disabled'})
          }
        }
      }
      console.log('V111-R01 violations',failures.length,failures.slice(0,10))
      await cdp.send('Emulation.clearDeviceMetricsOverride')
      await page.setViewportSize({width,height})
      await page.getByText('Fit day').click()
      const tiny=page.locator('.calendar-grid .event[data-id="'+ids[0]+'"]')
      await expect(tiny.locator('strong')).toBeHidden()
      await tiny.hover()
      await expect(page.getByRole('tooltip')).toContainText('Gym')
      const row=page.locator('.agenda [data-id="'+ids[8]+'"]')
      await row.click()
      await expect(page.locator('.chosen .note-icon')).toBeVisible()
      await drag(page,page.locator('.chosen .fc-event-resizer-end'),-.5,async()=>{
        await expect(page.locator('.fc-event-mirror .event strong')).toBeVisible()
        await expect(page.locator('.fc-event-mirror .note-icon')).toBeVisible()
        await expect(page.locator('.fc-event-mirror time')).toHaveText('12:30 – 13:30')
        const pixels=await app.evaluate(async ({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG())
        writeFileSync(info.outputPath('resize.png'),Buffer.from(pixels))
      })
      await expect(row.locator('time')).toHaveText('12:30 – 13:30')
      expect(failures.slice(0,25)).toEqual([])
    }finally{await app.close()}
  })
}

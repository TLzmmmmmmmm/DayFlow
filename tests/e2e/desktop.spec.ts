import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'

for (const [width,height] of [[1421,941],[1050,760]]) {
  test('11-C/D clipped segments, zoom typography and keyboard '+width,async ({},info)=>{
    const app=await launchDayFlow(info.outputPath('profile'))
    try {
      const page=await app.firstWindow()
      await page.setViewportSize({width,height})
      await expect(page.getByPlaceholder('Add a task…')).toBeEnabled()
      await page.evaluate(async ()=>{
        const day=document.querySelector<HTMLElement>('.month [aria-pressed=true]')!.dataset.date
        for(const [start,end,title] of [
          ['07:15','07:30','Early'],['07:45','08:15','Partial'],['09:00','09:05','短会'],
          ['09:05','09:15','Read'],['09:15','09:30','复习'],['12:00','12:30','午餐'],
          ['12:30','13:30','Project'],['13:30','14:00','Review'],['14:00','15:00','A'],
          ['14:15','14:45','B'],['22:30','23:00','Late']
        ]) {
          const r=await window.dayflow['events:create']({title,notes:'Notes',category:'study',
            startAtMs:Date.parse(day+'T'+start),endAtMs:Date.parse(day+'T'+end)})
          if(!r.ok) throw Error(r.error.message)
        }
      })
      await page.reload()
      await expect(page.locator('button.earlier')).toHaveText('1 earlier event')
      await expect(page.locator('button.later')).toHaveText('1 later event')
      const project=page.locator('.calendar-grid .event').filter({hasText:'Project'})
      const fixed=()=>page.locator('.agenda button span,.zoom button').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).fontSize))
      const original=await fixed()
      const cdp=await page.context().newCDPSession(page)
      for(const scale of [1,1.25,1.5]){
        await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
        for(const level of [0,-3,7]){
          await page.getByText('Fit day').click()
          for(let i=0;i<Math.abs(level);i++) await page.getByLabel(level>0?'Zoom in':'Zoom out').click()
          for(const [part,size] of [['strong',14],['time',12]] as const){
            await expect.poll(()=>project.locator(part).evaluate(el=>parseFloat(getComputedStyle(el).fontSize)))
              .toBeCloseTo(size*1.1**level,1)
          }
          expect(await fixed()).toEqual(original)
          await project.evaluate(el=>el.scrollIntoView({block:'center'}))
          const errors=await page.locator('.calendar-grid .event strong').evaluateAll(items=>items.filter(el=>
            getComputedStyle(el).visibility==='visible' && el.getBoundingClientRect().height>el.parentElement!.clientHeight+1
          ).map(el=>el.textContent))
          expect(errors).toEqual([])
          if(scale===1) await page.screenshot({path:info.outputPath('zoom-'+level+'.png')})
        }
      }
      await page.getByText('Fit day').click()
      const tiny=page.locator('.calendar-grid .event').filter({hasText:'短会'})
      await expect(tiny).toHaveAccessibleName(/短会.*09:05.*Notes/)
      await tiny.press('Enter')
      await expect(page.getByLabel('Title',{exact:true})).toHaveValue('短会')
    } finally {await app.close()}
  })
}

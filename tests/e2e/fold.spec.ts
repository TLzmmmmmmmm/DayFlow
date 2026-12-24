import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {drag} from './drag'
import {bounds} from '../../src/shared/civil'

test('12-B one wall hour through restart, resize and deletion across zones',async({},info)=>{
  const profile=info.outputPath('isolated')
  const day='2026-11-01'
  const {startMin,endMin}=bounds(day)
  let id=''
  for(const [i,timezoneId] of ['America/Los_Angeles','America/New_York','Asia/Shanghai'].entries()){
    const app=await launchDayFlow(profile)
    try{
      const p=await app.firstWindow()
      await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
      console.log('checking',timezoneId)
      const cdp=await p.context().newCDPSession(p)
      await cdp.send('Emulation.setTimezoneOverride',{timezoneId})
      await p.addInitScript(day=>{Date.now=()=>Date.parse(day+'T12:00')},day)
      await p.reload()
      await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
      expect(await p.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(timezoneId)
      if(!i){
        id=await p.evaluate(async start=>{
          const r=await window.dayflow['events:create']({title:'Civil',notes:'same day',startMin:start+60,endMin:start+240})
          if(!r.ok)throw Error()
          return r.data.id
        },startMin)
        await p.reload()
      }
      await expect(p.locator('.fc-timegrid-slot-lane')).toHaveCount(96)
      await expect(p.locator('.fc-timegrid-slot-lane[data-time="01:30:00"]')).toHaveCount(1)
      const row=p.locator('.agenda [data-id="'+id+'"]')
      await expect(row.locator('time')).toHaveText('01:00 – 04:00')
      await expect(p.locator('.scheduled strong')).toHaveText('3h 00m')
      await row.click()
      if(i===2){
        await p.locator('.fc-timegrid-slots').evaluate(el=>{el.closest('.fc-scroller')!.scrollTop=0})
        await drag(p,p.locator('.chosen .fc-event-resizer-start'),.5)
        await expect(row.locator('time')).toHaveText('01:30 – 04:00')
        await row.dblclick()
        await p.getByRole('button',{name:'Delete event'}).click()
        await expect(row).toHaveCount(0)
        expect(await p.evaluate(([a,b])=>window.dayflow['events:list'](a,b),[startMin,endMin])).toEqual({ok:true,data:[]})
      }
    }finally{await app.close()}
  }
})

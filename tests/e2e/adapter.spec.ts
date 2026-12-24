import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'

test('UTC layout adapter: 96 slots across both DST boundaries',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('profile'))
  try{
    await app.firstWindow()
    const ready=app.waitForEvent('window')
    await app.evaluate(({BrowserWindow})=>{const w=new BrowserWindow({width:1050,height:760});void w.loadURL('about:blank')})
    const page=await ready
    await page.waitForLoadState()
    for(const pkg of ['core','daygrid','timegrid','interaction'])
      await page.addScriptTag({path:'node_modules/@fullcalendar/'+pkg+'/index.global.js'})
    const cdp=await page.context().newCDPSession(page)
    for(const timezoneId of ['America/Los_Angeles','America/New_York','Asia/Shanghai']){
      await cdp.send('Emulation.setTimezoneOverride',{timezoneId})
      for(const day of ['2026-03-08','2026-11-01']){
        await page.evaluate(day=>{
          document.body.replaceChildren()
          const calendar=new (Reflect.get(window,'FullCalendar').Calendar)(document.body,{
            initialView:'timeGridDay',initialDate:day,timeZone:'UTC',slotDuration:'00:15',
            allDaySlot:false,height:'auto',dateClick:({date}:{date:Date})=>document.title=date.toISOString()
          })
          calendar.render()
        },day)
        const slots=page.locator('.fc-timegrid-slot-lane')
        await expect(slots).toHaveCount(96)
        await slots.nth(10).click()
        await expect(page).toHaveTitle(day+'T02:30:00.000Z')
      }
    }
  }finally{await app.close()}
})
import {expect,test,type ElectronApplication} from '@playwright/test'
import {launchDayFlow} from './window'

const date='2027-01-06'
async function setup(app:ElectronApplication){
  const p=await app.firstWindow()
  await p.getByPlaceholder('Add a task…').waitFor()
  await app.evaluate((_,date)=>{Date.now=()=>Date.parse(date+'T12:00')},date)
  await p.addInitScript(date=>{Date.now=()=>Date.parse(date+'T12:00')},date)
  await p.evaluate(async date=>{
    const api=window.dayflow
    const all=[1,2,3,4,5,6,7]
    async function add(title:string,time:string,length:number,days?:number[],notes=''){
      const startMin=Date.parse(time+'Z')/60000
      const draft={startMin,endMin:startMin+length,title,notes}
      const r=days?await api['events:series']({action:'repeat',days,draft},date):await api['events:create'](draft)
      if(!r.ok)throw Error(r.error.message)
    }
    await add('Night train','2027-01-05T23:00',120)
    await add('Lab','2027-01-05T09:00',1560,all,'Check both shifts')
    await add('Long study','2027-01-05T09:00',3300)
    await add('Reading','2027-01-04T18:00',60,all)
    const day=Date.parse('2027-01-12T00:00Z')/60000
    const r=await api['events:list'](day,day+1440)
    if(!r.ok)throw Error()
    const stop=await api['events:series']({action:'stop',date,seed:r.data.find(e=>e.title==='Reading')!},date)
    if(!stop.ok)throw Error(stop.error.message)
  },date)
  await p.reload()
  await expect(p.locator('.agenda-row')).toHaveCount(5)
  await p.setViewportSize({width:1050,height:760})
  await p.getByText('Fit day',{exact:true}).click()
  await expect(p.locator('.fc-event .event')).toHaveCount(5)
  await expect(p.locator('button.earlier')).toHaveText('1 earlier event')
  await expect(p.locator('.event[data-detail]')).toHaveCount(5)
  return p
}
test('V113-R01 allow earlier stop, reject extension and re-confirm midnight',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('profile'))
  try{
    const p=await setup(app)
    const row=p.locator('.agenda [data-id]').filter({hasText:'Reading'})
    const stop=p.getByRole('button',{name:'Stop repeating',exact:true})
    await row.dblclick()
    await p.screenshot({path:info.outputPath('stop.png')})
    await expect(stop).toBeVisible()
    await stop.click()
    await expect(p.locator('.stop-confirm')).toContainText('Keep this occurrence')
    await app.evaluate(()=>{Date.now=()=>Date.parse('2027-01-08T00:01')})
    await stop.click()
    await expect(p.locator('.stop-confirm')).toContainText('starting today')
    await stop.click()
    await expect(p.locator('dialog')).toHaveCount(0)
    await row.dblclick()
    await expect(p.locator('.repeat-summary')).toContainText('Stopped')
    await p.keyboard.press('Escape')
    await p.getByLabel('Next day').click()
    await expect(row).toHaveAttribute('data-id',/@2027-01-07/)
    await p.getByLabel('Next day').click()
    await expect(row).toHaveCount(0)
  }finally{await app.close()}
})

test('V113-R02 relative days, hover, edge and layout at simulated scale factors',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('profile'))
  try{
    const p=await setup(app)
    const agenda=p.locator('.agenda [data-id]')
    await p.screenshot({path:info.outputPath('relative.png')})
    await expect(agenda.filter({hasText:'Lab'}).locator('time')).toHaveText(['09:00 −1d – 11:00','09:00 – 11:00 +1d'])
    await expect(agenda.filter({hasText:'Long study'}).locator('time')).toHaveText('09:00 −1d – 16:00 +1d')
    const tip=p.getByRole('tooltip')
    await agenda.filter({hasText:'Night train'}).hover()
    await expect(tip).toContainText('2027-01-05 23:00 → 2027-01-06 01:00')
    await agenda.filter({hasText:'Lab'}).first().hover()
    await expect(tip).toHaveCount(1)
    await expect(tip).toContainText('2027-01-05 09:00 → 2027-01-06 11:00')
    await expect(tip).toContainText('Every Mon')
    await expect(tip).toContainText('Check both shifts')
    await p.screenshot({path:info.outputPath('tooltip.png')})
    await p.locator('button.earlier').hover()
    await expect(tip.locator('time')).toHaveText('23:00 −1d – 01:00')
    await p.mouse.move(2,2)
    const cdp=await p.context().newCDPSession(p)
    for(const [width,height] of [[1421,941],[1050,760],[820,660],[600,650]])for(const scale of [1,1.25,1.5]){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false})
      await p.getByText('Fit day',{exact:true}).click()
      await expect.poll(()=>p.evaluate(()=>devicePixelRatio)).toBe(scale)
      await expect(p.locator('.fc-timegrid-slot-lane')).toHaveCount(96)
      await expect.poll(()=>agenda.evaluateAll(nodes=>nodes.every(el=>{
        const time=el.querySelector('time')!,title=el.querySelector('.agenda-title')!
        const a=time.getBoundingClientRect(),b=title.getBoundingClientRect()
        return a.right<=el.getBoundingClientRect().right+1&&time.scrollWidth<=time.clientWidth+1&&
          b.width>=55&&(a.left>=b.right-1||a.top>=b.bottom-1)
      }))).toBe(true)
      if(width===820&&scale===1.5)await p.screenshot({path:info.outputPath('narrow.png')})
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    const long=p.locator('.fc-event .event[aria-label^="Long study "]')
    await expect(long).toHaveAttribute('aria-label','Long study 09:00 −1d – 16:00 +1d')
    await p.getByLabel('Previous day').click()
    await expect(long.locator('time')).toHaveText('09:00 – 16:00 +2d')
    await p.getByLabel('Next day').click()
    await p.getByLabel('Next day').click()
    await expect(long.locator('time')).toHaveText('09:00 −2d – 16:00')
  }finally{await app.close()}
})

test('V113-R02 completed detached short event, selected footer, exact midnight and native title suppression',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('profile'))
  try{
    const p=await app.firstWindow()
    await p.getByPlaceholder('Add a task…').waitFor()
    await p.addInitScript(date=>{Date.now=()=>Date.parse(date+'T12:00')},date)
    await p.evaluate(async date=>{
      const api=window.dayflow
      const startMin=Date.parse(date+'T23:55Z')/60000
      const draft={title:'Brief',startMin,endMin:startMin+15,notes:''}
      const r=await api['events:series']({action:'repeat',days:[3],draft},date)
      if(!r.ok)throw Error()
      const c=await api['events:series']({action:'complete',seed:r.data.item!,done:true},date)
      if(!c.ok)throw Error()
      const d=await api['events:series']({action:'edit',seed:c.data.item!,draft:{...draft,title:'Detached'}},date)
      if(!d.ok)throw Error()
      await api['events:create']({...draft,title:'Midnight',startMin:startMin-55,endMin:startMin+5})
    },date)
    await p.reload()
    const row=p.locator('.agenda [data-id]').filter({hasText:'Detached'})
    await expect(p.locator('.agenda time')).toHaveText(['23:00 – 00:00 +1d','23:55 – 00:10 +1d'])
    await expect(row.locator('.repeat-icon')).toHaveCount(0)
    await expect(p.locator('.agenda-row.event-done')).toHaveCount(1)
    await row.click()
    await expect(p.locator('.selected-time')).toContainText('23:55 – 00:10 +1d')
    await p.getByLabel('Next day').click()
    await expect(p.locator('.agenda time')).toHaveText('23:55 −1d – 00:10')
    await row.click()
    await expect(p.locator('.selected-time')).toContainText('23:55 −1d – 00:10')
    await expect(p.locator('.event')).not.toHaveAttribute('title',/.+/)
    await expect(p.locator('.agenda input')).toHaveAccessibleName('Complete Detached 23:55 −1d – 00:10')
    await expect(p.locator('.event')).toHaveAccessibleName('Detached 23:55 −1d – 00:10')
    await row.dblclick()
    await expect(p.getByLabel('Start',{exact:true})).toHaveValue('2027-01-06T23:55')
    await expect(p.getByLabel('End',{exact:true})).toHaveValue('2027-01-07T00:10')
  }finally{await app.close()}
})

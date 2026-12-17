import {test,expect,type Page,type ElectronApplication} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {drag} from './drag'

test.use({trace:'retain-on-failure'})
const grid=(p:Page)=>p.locator('.fc-scroller:has(.fc-timegrid-slots)').last()
const top=(p:Page)=>p.locator('button.earlier')
const bottom=(p:Page)=>p.locator('button.later')
const row=(p:Page,title:string)=>p.locator('.agenda button[data-id]').filter({hasText:title})
const block=(p:Page,title:string)=>p.locator('.fc .event').filter({hasText:title})
const scroll=(p:Page)=>grid(p).evaluate(el=>el.scrollTop)
const zoom=(p:Page)=>p.getByLabel('Zoom in').click()
const fit=(p:Page)=>p.getByText('Fit day',{exact:true}).click()
const next=(p:Page)=>p.getByLabel('Next day').click()
const previous=(p:Page)=>p.getByLabel('Previous day').click()

type Entry=[string,string,string]
async function prepare(app:ElectronApplication,entries:Entry[],date='2026-12-16') {
  const p=await app.firstWindow()
  await p.locator('.calendar-grid').waitFor()
  const ms=(value:string)=>Date.parse(value.includes('T')?value:date+'T'+value)
  await testSQL(app,entries.map(([name,start,end],i)=>
    `INSERT INTO events VALUES ('a0000000-0000-4000-8000-${String(i+1).padStart(12,'0')}','${name}',${ms(start)},${ms(end)},'${['work','study','health'][i%3]}','Private note',1,1)`).join(';'))
  await p.addInitScript(value=>{Date.now=()=>value},ms('12:00'))
  await p.reload()
  await expect(p.locator('.month [aria-pressed=true]')).toHaveAttribute('data-date',date)
  await expect(p.locator('.agenda [data-id]')).toHaveCount(entries.length)
  return p
}

for(const width of [1421,1050]) test('U01 viewport, navigation and gestures '+width,async({},info)=>{
  const app=await launchDayFlow(info.outputPath('isolated'))
  try {
    const p=await prepare(app,[
      ['Late shift','2026-12-15T23:00','00:45'],['Breakfast','04:30','04:55'],
      ['Gym','06:00','07:00'],['Partial','06:30','07:30'],['Start','07:00','08:00'],
      ['Workshop','10:00','11:00'],['Review','16:00','17:00'],['Evening','21:00','22:00']
    ])
    await p.setViewportSize({width,height:width===1421?941:760})
    await fit(p)
    await expect(top(p)).toHaveText('3 earlier events')
    await expect(bottom(p)).toHaveCount(0)
    const initial=await scroll(p)
    const shot=(name:string)=>p.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'})
    await shot('default')
    await top(p).hover()
    const tip=p.getByRole('tooltip')
    await expect(tip).toContainText('Breakfast')
    await expect(tip).not.toContainText('Private note')
    await shot('tooltip')
    await top(p).click()
    await expect(tip).toHaveCount(0)
    await expect(row(p,'Gym')).toHaveAttribute('aria-pressed','true')
    await expect(block(p,'Gym')).toBeInViewport({ratio:.99})
    await shot('located')
    await top(p).click()
    await expect(block(p,'Breakfast')).toBeInViewport({ratio:.99})
    await expect(top(p)).toHaveText('1 earlier event')
    await zoom(p)
    await zoom(p)
    await expect(bottom(p)).toBeVisible()
    await expect(top(p)).toHaveText('3 earlier events')
    await shot('both')
    await bottom(p).click()
    await expect(block(p,'Evening')).toBeInViewport({ratio:.99})
    await expect(row(p,'Evening')).toHaveAttribute('aria-pressed','true')
    await row(p,'Late shift').click()
    await expect(block(p,'Late shift')).toBeInViewport({ratio:.99})
    await expect(p.locator('.chosen .event')).toContainText('Late shift')
    await shot('agenda')
    await row(p,'Evening').dblclick()
    await expect(p.getByRole('dialog')).toHaveCount(1)
    await p.keyboard.press('Escape')
    await fit(p)
    await expect.poll(()=>scroll(p)).toBe(initial)
    await row(p,'Workshop').click()
    expect(await scroll(p)).toBe(initial)
    await row(p,'Partial').click()
    await expect(block(p,'Partial')).toBeInViewport({ratio:.99})
    await fit(p)
    await expect(top(p)).toHaveText('3 earlier events')
    await block(p,'Workshop').click()
    const hidden=async()=>{await expect(top(p)).not.toBeVisible()}
    await drag(p,p.locator('.chosen .fc-event-resizer-end'),.5,hidden)
    await expect(row(p,'Workshop')).toContainText('11:30')
    await drag(p,block(p,'Workshop'),1,hidden)
    await expect(row(p,'Workshop')).toContainText('11:00 – 12:30')
    await expect(top(p)).toBeVisible()
  } finally {await app.close()}
})

test('U01 overlap, tooltip limits, clipping, refresh and date cancellation',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('isolated'))
  try {
    const p=await prepare(app,[
      ['First '+ '很长的标题'.repeat(20),'00:15','00:45'],['Second','02:00','03:00'],
      ['Third','02:00','03:30'],['Fourth','03:00','04:00'],['Fifth','04:00','05:00'],
      ['Sixth','04:00','06:00'],['Nearest','03:00','07:00'],['Night','23:00','2026-12-17T02:00']
    ])
    await p.setViewportSize({width:1050,height:760})
    await expect(top(p)).toHaveText('7 earlier events')
    await top(p).hover()
    const tip=p.getByRole('tooltip')
    await expect(tip.locator('time')).toHaveCount(5)
    await expect(tip).toContainText('+2 more')
    await expect(tip).toBeInViewport({ratio:1})
    expect(await tip.locator('span').first().evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true)
    await grid(p).evaluate(el=>el.scrollBy(0,-10))
    await expect(tip).toHaveCount(0)
    await fit(p)
    await expect(top(p)).toHaveText('7 earlier events')
    await top(p).click()
    await expect(row(p,'Nearest')).toHaveAttribute('aria-pressed','true')
    await next(p)
    await expect(top(p)).toHaveText('1 earlier event')
    await next(p)
    await expect(p.locator('.agenda')).toContainText('No events')
    await expect(p.locator('.edge-chip')).toHaveCount(0)
    for(let n=0;n<3;n++){
      await previous(p)
      await expect(top(p)).toHaveText('1 earlier event')
      await previous(p)
      await expect(top(p)).toHaveText('7 earlier events')
      await next(p)
      await next(p)
      await expect(p.locator('.edge-chip')).toHaveCount(0)
    }
    await previous(p)
    await expect(top(p)).toHaveText('1 earlier event')
    await expect(p.getByText('07:00',{exact:true})).toBeInViewport()
    await p.reload()
    await expect(top(p)).toHaveText('7 earlier events')
    await p.emulateMedia({reducedMotion:'reduce'})
    await row(p,'Second').press('Enter')
    await expect(block(p,'Second')).toBeInViewport({ratio:.99})
    await bottom(p).hover()
    await expect(tip).toContainText('Night')
    await expect(tip).toBeInViewport({ratio:1})
    await p.mouse.move(0,0)
    await expect(tip).toHaveCount(0)
  } finally {await app.close()}
})

test('U01 create, edit, delete, navigation without IPC or undo history',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('isolated'))
  try {
    const p=await app.firstWindow()
    const agenda=p.locator('.agenda [data-id]')
    await expect(p.locator('.agenda')).toContainText('No events')
    const day=await p.locator('.month [aria-pressed=true]').getAttribute('data-date')
    await p.getByLabel('New event').click()
    const fields=p.locator('dialog input[type=datetime-local]')
    await p.getByRole('dialog').getByLabel('Title').fill('Dawn')
    await fields.first().fill(day+'T04:00')
    await fields.last().fill(day+'T05:00')
    await p.locator('.save-event').click()
    await expect(top(p)).toHaveText('1 earlier event')
    await expect(p.locator('.save-state')).toHaveText('Saved')
    await app.evaluate(({ipcMain})=>{
      const handlers=Reflect.get(ipcMain,'_invokeHandlers')
      const calls:string[]=[]
      Reflect.set(ipcMain,'navCalls',calls)
      for(const [name,fn] of handlers){
        handlers.set(name,(...args:unknown[])=>{calls.push(name);return fn(...args)})
      }
    })
    await top(p).press('Enter')
    await expect(block(p,'Dawn')).toBeInViewport({ratio:.99})
    await expect(p.locator('.edge-chip')).toHaveCount(0)
    await fit(p)
    await expect(top(p)).toBeVisible()
    await agenda.click()
    await expect(block(p,'Dawn')).toBeInViewport({ratio:.99})
    expect(await app.evaluate(({ipcMain})=>Reflect.get(ipcMain,'navCalls'))).toEqual([])
    await p.getByLabel('Undo').click()
    await expect(agenda).toHaveCount(0)
    // Recreate so an editor change and its undo can be checked independently.
    await fit(p)
    await p.getByLabel('New event').click()
    await p.getByRole('dialog').getByLabel('Title').fill('Dawn')
    await p.locator('.save-event').click()
    await expect(agenda).toHaveCount(1)
    await expect(p.locator('.edge-chip')).toHaveCount(0)
    await agenda.dblclick()
    await fields.first().fill(day+'T04:00')
    await fields.last().fill(day+'T05:00')
    await p.locator('.save-event').click()
    await expect(top(p)).toHaveText('1 earlier event')
    await agenda.dblclick()
    await p.getByRole('button',{name:'Delete event'}).click()
    await expect(agenda).toHaveCount(0)
    await fit(p)
    await expect(top(p)).toHaveCount(0)
    await p.getByLabel('Undo').click()
    await expect(top(p)).toHaveText('1 earlier event')
    await p.getByLabel('Undo').click()
    await expect(agenda).toContainText('09:00')
    await expect(top(p)).toHaveCount(0)
  } finally {await app.close()}
})

test('U01 repeated-hour row excluded, oversized event reveals start, selection suppresses chips',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('isolated'))
  try {
    const p=await prepare(app,[
      ['Fold','2026-11-01T01:45:00-07:00','2026-11-01T01:15:00-08:00'],
      ['Early','04:00','05:00'],['Long','06:00','23:00']
    ],'2026-11-01')
    await expect(p.locator('.fold-rows .event')).toHaveCount(1)
    await expect(top(p)).toHaveText('1 earlier event')
    await row(p,'Fold').click()
    await expect(p.locator('.fold-rows [aria-pressed=true]')).toContainText('Fold')
    await zoom(p)
    await expect(top(p)).toBeVisible()
    await row(p,'Long').click()
    await expect(p.getByText('06:00',{exact:true})).toBeInViewport()
    await expect(top(p)).toHaveText('1 earlier event')
    const box=(await p.locator('.fc-timegrid-slot-lane').nth(32).boundingBox())!
    await p.mouse.move(box.x+2,box.y+3)
    await p.mouse.down()
    try {
      await p.mouse.move(box.x+2,box.y+42,{steps:8})
      await expect(top(p)).not.toBeVisible()
    } finally { await p.mouse.up() }
    await expect(p.locator('dialog')).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(top(p)).toBeVisible()
  } finally {await app.close()}
})

test('U01 exact lower boundary, partial end, resize and rapid date change',async({},info)=>{
  const app=await launchDayFlow(info.outputPath('isolated'))
  try {
    const p=await prepare(app,[['Morning','02:00','03:00'],['Partial end','17:30','18:30'],
      ['Boundary','18:00','19:00'],['Final','21:00','22:00']])
    await p.setViewportSize({width:1421,height:941})
    await zoom(p)
    await zoom(p)
    await expect(top(p)).toHaveText('1 earlier event')
    await grid(p).evaluate(el=>{
      const lane=el.querySelectorAll('.fc-timegrid-slot-lane')[72]
      el.scrollTop+=lane.getBoundingClientRect().top-el.getBoundingClientRect().top-el.clientHeight
    })
    await expect(bottom(p)).toHaveText('2 later events')
    await expect(block(p,'Partial end')).toBeInViewport()
    await bottom(p).click()
    await expect(row(p,'Boundary')).toHaveAttribute('aria-pressed','true')
    await expect(block(p,'Boundary')).toBeInViewport({ratio:.99})
    await p.setViewportSize({width:1050,height:760})
    await expect(top(p)).toHaveText('1 earlier event')
    await expect(bottom(p)).toBeVisible()
    await expect(row(p,'Boundary')).toHaveAttribute('aria-pressed','true')
    await p.evaluate(()=>{
      document.querySelector<HTMLButtonElement>('.edge-chip.earlier')!.click()
      document.querySelector<HTMLButtonElement>('[aria-label="Next day"]')!.click()
    })
    await expect(p.locator('.agenda')).toContainText('No events')
    await expect(p.locator('.edge-chip')).toHaveCount(0)
    await expect(p.getByText('07:00',{exact:true})).toBeInViewport()
    await previous(p)
    await fit(p)
    await expect(top(p)).toHaveText('1 earlier event')
    await expect(bottom(p)).toHaveCount(0)
  } finally {await app.close()}
})

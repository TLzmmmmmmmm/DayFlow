import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
test('U01–04 shared navigation metrics and Import Schedule disclosure',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('layout'))
 try{
 const p=await app.firstWindow()
 const b=(name:string)=>p.getByRole('button',{name,exact:true})
 await b('Quick Input').waitFor()
 for(const width of [1421,1050,600,480]){
   await p.setViewportSize({width,height:width===1421?941:760})
   const metrics=await p.locator('nav button').evaluateAll(ns=>ns.map(n=>{
     const s=getComputedStyle(n),r=n.getBoundingClientRect(),icon=n.querySelector('b')!.getBoundingClientRect()
     const range=document.createRange()
     const label=[...n.childNodes].find(x=>x.nodeType===Node.TEXT_NODE&&x.textContent?.trim())!
     range.selectNodeContents(label)
     return {left:range.getBoundingClientRect().left,font:s.fontFamily,size:s.fontSize,weight:s.fontWeight,padding:s.padding,gap:s.gap,line:s.lineHeight,radius:s.borderRadius,x:icon.right+parseFloat(s.gap),fits:r.left>=0&&r.right<=innerWidth&&n.scrollWidth<=n.clientWidth+1}
   }))
   console.log(width,JSON.stringify(metrics))
   expect(metrics.length).toBe(4)
   for(const m of metrics){
     expect.soft(m.fits).toBe(true)
     expect.soft({...m,x:0,left:0}).toEqual({...metrics[0],x:0,left:0})
     if(width>680){
       expect.soft(m.x).toBe(metrics[0].x)
       expect.soft(m.left).toBe(metrics[0].left)
     }
   }
   await p.screenshot({path:info.outputPath('nav-'+width+'.png')})
   await b('Quick Input').click()
   const input=p.getByLabel('Event text')
   expect(await input.evaluate(n=>(n as HTMLTextAreaElement).selectionEnd)).toBe(10)
   await p.locator('.read-prompt > button').click()
   const box=await p.locator('.read-prompt section').boundingBox()
   const intro=await p.locator('.read-prompt section p').first().boundingBox()
   console.log('padding',width,intro!.y-box!.y)
   await p.screenshot({path:info.outputPath('open-'+width+'.png')})
   await expect.soft(p.locator('.read-prompt > button')).toHaveAccessibleName('Import Schedule',{timeout:200})
   await expect.soft(p.getByText('Event',{exact:true})).toBeVisible({timeout:200})
   await p.keyboard.press('Escape')
 }
 }finally{await app.close()}
})
test('R01 invalid offsets preserve original draft and write nothing',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('invalid'))
 try{
 const p=await app.firstWindow()
 await p.getByRole('button',{name:'Quick Input'}).click()
 const input=p.getByLabel('Event text')
 const day=await input.inputValue()
 for(const bad of ['+1','+ 1','+1.5 Gym','+1d Gym','+0 Gym']){
   const raw=day+'\n07:00-08:00 OK\n\n09:00-11:00 '+bad
   await input.fill(raw)
   await input.press('Control+Enter')
   await expect(input).toHaveValue(raw,{timeout:800})
   await expect(p.getByText(/Line 4/)).toBeVisible()
   await expect(p.locator('.agenda-row')).toHaveCount(0)
 }
 }finally{await app.close()}
})
test('R02 independent votes persist and stale commit requests another review',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('votes'))
 try{
 const p=await app.firstWindow()
 const b=(name:string)=>p.getByRole('button',{name,exact:true})
 await b('Quick Input').click()
 const input=p.getByLabel('Event text'),day=await input.inputValue()
 await input.fill(day+'\n9:00-10:00 One\n11:00-12:00 Two\n13:00-14:00 Three')
 await input.press('Control+Enter')
 await expect(p.locator('.agenda-row')).toHaveCount(3)
 await b('Quick Input').click()
 await input.fill(day+'\n9:30-10:30 A\n11:30-12:30 B\n13:30-14:30 C\n10:00-10:45 D')
 await input.press('Control+Enter')
 const lines=p.locator('.conflicts section')
 await expect(lines).toHaveCount(3,{timeout:1000})
 await expect(p.getByText(/Waiting for line 2/)).toBeVisible()
 await b('Skip').nth(2).click()
 await b('Create anyway').first().click()
 await expect(lines).toHaveCount(4)
 await b('Skip').first().click()
 await expect(lines).toHaveCount(3)
 await expect(b('Skip').nth(2)).toHaveAttribute('aria-pressed','true')
 await p.screenshot({path:info.outputPath('independent.png')})
 await b('Skip').nth(1).click()
 await testSQL(app,"UPDATE events SET title='Changed' WHERE title='One'")
 await b('Import').click()
 await expect(p.getByRole('alert')).toContainText('Schedule changed')
 await expect(b('Import')).toBeDisabled()
 await expect(p.locator('.agenda-row')).toHaveCount(3)
 }finally{await app.close()}
})
test('Q113 exact pagination exposes all pairs without mounting unbounded lists',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('pages'))
 try{
 const p=await app.firstWindow()
 await p.getByRole('button',{name:'Quick Input'}).click()
 const input=p.getByLabel('Event text'),day=await input.inputValue()
 const start=Date.parse(day+'T09:00Z')/60000
 await testSQL(app,Array.from({length:23},(_,i)=>"INSERT INTO events VALUES ('example"+String(i).padStart(2,'0')+"','Other "+i+"',"+start+","+(start+60)+",0,0,'',1,1);").join(''))
 await input.fill(day+'\n09:00-09:45 New')
 await input.press('Control+Enter')
 const pairs=p.locator('.pair b')
 const titles:string[]=[]
 for(let i=0;i<3;i++){
   await expect(pairs).toHaveCount(i===2?3:10)
   titles.push(...await pairs.allTextContents())
   if(i!==2)await p.locator('.choices').getByText('Next',{exact:true}).click()
 }
 expect(titles).toEqual(Array.from({length:23},(_,i)=>'Other '+i))
 await p.screenshot({path:info.outputPath('page.png')})
 }finally{await app.close()}
})

import {randomUUID} from 'node:crypto'
import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'
import {testSQL} from './fixtures'
import {today,bounds} from '../../src/shared/civil'
test('13 L1 L2 independently bounded panels and date changes',async({},info)=>{
 const app=await launchDayFlow(info.outputPath('profile'))
 try{
 const p=await app.firstWindow()
 await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
 await expect(p.locator('.scheduled')).toHaveCount(0)
 const day=(await p.locator('.month [aria-pressed=true]').getAttribute('data-date'))??today(),base=bounds(day).startMin
 await testSQL(app,Array.from({length:30},(_,i)=>
 "INSERT INTO events VALUES ('"+randomUUID()+"','Same',"+(base+480+i*25)+","+(base+505+i*25)+",2,0,'',1,1);"+
 "INSERT INTO goals VALUES ('"+randomUUID()+"','Goal "+i+"');"+
 "INSERT INTO tasks VALUES ('"+randomUUID()+"','Task "+i+"','"+day+"','"+day+"',"+i+",0);").join(''))
 await p.reload()
 await expect(p.locator('.agenda-row')).toHaveCount(30)
 const lists=p.locator('.panels :is(.goal-items,.agenda-items,.task-rows)')
 for(const [w,h] of [[1421,941],[1050,760],[600,650]]){
 await app.evaluate(({BrowserWindow},size)=>BrowserWindow.getAllWindows()[0].setSize(size[0],size[1]),[w,h])
 await expect(lists).toHaveCount(3)
 await expect.poll(()=>lists.evaluateAll(nodes=>nodes.every(n=>n.clientHeight>=45&&n.scrollHeight>n.clientHeight))).toBe(true)
 await p.screenshot({path:info.outputPath('lists-'+w+'.png')})
 if(w>770)expect(await p.locator('.panels').evaluate(n=>n.scrollHeight-n.clientHeight)).toBeLessThanOrEqual(1)
 }
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1050,760))
 await p.locator('.fc-event .event').last().click()
 await expect.poll(()=>p.locator('.agenda-items').evaluate(n=>n.scrollTop)).toBeGreaterThan(0)
 await p.locator('.agenda-items').evaluate(n=>n.scrollTop=0)
 await p.locator('.fc-event .event').last().click()
 await expect.poll(()=>p.locator('.agenda-items').evaluate(n=>n.scrollTop)).toBeGreaterThan(0)
 await lists.evaluateAll(ns=>ns.forEach(n=>n.scrollTop=70))
 await p.getByLabel('Next day').click()
 await expect(p.locator('.agenda-row')).toHaveCount(0)
 expect(await lists.evaluateAll(ns=>ns.map(n=>n.scrollTop))).toEqual([0,0,70])
 }finally{await app.close()}
})

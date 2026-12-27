import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'

test('task groups preserve manual slots across views and restart',async({},info)=>{
  const profile=info.outputPath('groups')
  let app=await launchDayFlow(profile)
  try{
    let p=await app.firstWindow()
    const row=(name:string)=>p.locator('.task-list .entry').filter({has:p.getByRole('checkbox',{name,exact:true})})
    const order=async(ids:string)=>{
      await expect.poll(()=>p.locator('.task-list .entry input[type=checkbox]').evaluateAll(
        boxes=>boxes.map(b=>b.getAttribute('aria-label')).join(''))).toBe(ids)
      await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.id==='task-completion')
        .map(a=>a.finished.catch(()=>{}))))
    }
    const toggle=async(name:string)=>row(name).getByRole('checkbox').click()
    const move=async(a:string,b:string)=>row(a).locator('.grip').dragTo(row(b))
    const input=p.getByPlaceholder('Add a task…')
    for(const name of 'ABCDE'){
      await input.fill(name)
      await input.press('Enter')
      await expect(row(name)).toHaveCount(1)
    }
    await toggle('B')
    await order('ACDEB')
    await p.getByRole('button',{name:'Tasks',exact:true}).click()
    await toggle('D')
    await order('ACEBD')
    await move('E','A')
    await order('EACBD')
    await move('B','D')
    await order('EACDB')
    await move('B','A')
    await order('EACDB')
    await app.close()
    app=await launchDayFlow(profile)
    p=await app.firstWindow()
    await order('EACDB')
    await toggle('B')
    await order('EABCD')
    await toggle('D')
    await order('EDABC')
  }finally{await app.close()}
})

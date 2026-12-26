import {test,expect} from '@playwright/test'
import {launchDayFlow} from './window'

test('V114 U06 U07 dialog geometry, safe focus and retained choices',async({},info)=>{
  test.setTimeout(100000)
  const app=await launchDayFlow(info.outputPath('profile'))
  try{
    const p=await app.firstWindow()
    const cdp=await p.context().newCDPSession(p)
    const b=(name:string)=>p.getByRole('button',{name,exact:true})
    const dialog=p.locator('dialog.event-editor[open]')
    const set=async(width:number,deviceScaleFactor:number)=>{
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height:width===1421?941:760,deviceScaleFactor,mobile:false})
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
    }
    async function check(name:string){
      await expect(dialog.locator('h2')).toHaveText(name)
      const results=[]
      for(const width of [1421,1050,480,320])for(const scale of [1,1.25,1.5]){
        await set(width,scale)
        const m=await dialog.evaluate(el=>{
          const d=el.getBoundingClientRect(),h=el.querySelector('h2')!
          const r=document.createRange()
          r.selectNodeContents(h)
          const lines=Array.from(r.getClientRects())
          const center=(d.left+d.right)/2
          const close=el.querySelector('header button')?.getBoundingClientRect()
          const buttons=Array.from(el.querySelectorAll('.editor-actions button')).filter(n=>n.getClientRects().length).map(n=>n.getBoundingClientRect())
          const message=el.querySelector('.discard-message')
          return {
            dpr:devicePixelRatio,width:d.width,viewport:innerWidth,
            error:Math.max(...lines.map(l=>Math.abs((l.left+l.right)/2-center))),
            safe:!close||(close.right<=d.right&&d.right-close.right<50&&close.left>center&&lines.every(l=>l.right<close.left)&&close.top>=d.top&&close.top<d.top+60),
            fits:d.left>=0&&d.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1,
            actions:Math.abs((buttons[0].left+buttons[buttons.length-1].right)/2-center),
            message:message&&getComputedStyle(message).textAlign
          }
        })
        results.push({widthRequested:width,scale,...m})
        if(scale===1&&(width===1050||width===320&&name==='Discard draft?')){
          await p.screenshot({path:info.outputPath(name.replace(/[^a-z]+/gi,'-')+width+'.png')})
        }
      }
      console.log('geometry',name,JSON.stringify(results))
      expect.soft(results.filter(m=>m.scale!==m.dpr||m.viewport!==m.widthRequested||m.error>1||!m.safe||!m.fits),name).toEqual([])
      if(name==='Discard draft?'){
        expect.soft(results.every(m=>Math.abs(m.width-Math.min(360,m.viewport*.92))<1&&m.actions<1&&m.message==='center')).toBe(true)
      }
      await set(1050,1)
    }
    await expect(p.getByPlaceholder('Add a task…')).toBeEnabled()
    await set(1050,1)
    await b('Quick Input').click()
    await check('Quick Input')
    const input=p.getByLabel('Event text')
    const date=await input.inputValue()
    const raw=date+'\n09:00-10:00 One\n09:15-10:15 Two\n09:30-11:00 Three'
    await input.fill(raw)
    await p.keyboard.press('Escape')
    expect.soft(await b('Keep editing').evaluate(el=>el===document.activeElement)).toBe(true)
    await check('Discard draft?')
    await b('Keep editing').click()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue(raw)
    await b('Import').click()
    await b('Skip').first().click()
    await check('Review conflicts')
    for(const action of ['Escape','Close','Keep editing']){
      await b('Cancel').click()
      await expect(dialog.locator('h2')).toHaveText('Discard draft?')
      await expect(b('Keep editing')).toBeFocused()
      if(action==='Escape')await p.keyboard.press(action)
      else await b(action).click()
      await expect(dialog.locator('h2')).toHaveText('Review conflicts')
      await expect(b('Skip').first()).toHaveAttribute('aria-pressed','true')
      await expect(b('Cancel')).toBeFocused()
    }
    await b('Back').click()
    await expect(input).toHaveValue(raw)
    await b('Close').click()
    await b('Discard').click()
    await expect(dialog).toHaveCount(0)
    await expect(p.locator('.agenda-row')).toHaveCount(0)
    for(const name of ['AI Planning','Google Calendar','AI Analysis']){
      await b('Copy Context').click()
      await b(name).click()
      await expect(b('Copy')).toBeVisible()
      await check(name)
      await b('Close').click()
    }
    await b('New event').click()
    await check('New event')
    await p.getByLabel('Title',{exact:true}).fill('Example')
    for(const day of ['Mo','Tu','We','Th','Fr','Sa','Su'])await b(day).click()
    await b('Save').click()
    await p.locator('.agenda [data-id]').first().dblclick()
    await check('Edit event')
    await b('Stop repeating').click()
    await check('Stop repeating?')
    await b('Cancel').click()
    await b('Close editor').click()
    await b('Tasks').click()
    await b('Goals').click()
    const goal=p.getByPlaceholder('Add a goal…')
    await goal.fill('Example')
    await goal.press('Enter')
    await b('Delete goal').click()
    await check('Delete goal?')
    await b('Cancel').click()
  }finally{await app.close()}
})

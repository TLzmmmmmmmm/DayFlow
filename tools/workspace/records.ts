import { appendFileSync, writeFileSync, statSync, mkdirSync, existsSync } from 'node:fs'
import { join,relative,dirname,resolve } from 'node:path'
import { createHash,randomUUID } from 'node:crypto'
import { test,type ElectronApplication,type Page,type TestInfo } from '@playwright/test'

export const root=process.env.DAYFLOW_RUN
const id=process.env.DAYFLOW_RUN_ID
export const key=(testId:string,retry:number,repeat:number)=>
  createHash('sha256').update(JSON.stringify([id,testId,retry,repeat])).digest('hex')

export function record(kind:string,fields:object){
  if(root)writeFileSync(join(root,'ledger',randomUUID()+'.json'),
    JSON.stringify({run:id,time:new Date().toISOString(),kind,...fields}),{flag:'wx'})
}

export function recordOutput(info:TestInfo){
  if(!root)return
  const output=resolve(info.outputDir)
  if(dirname(output)!==join(root,'out'))throw Error('Invalid managed output')
  record('output',{attempt:key(info.testId,info.retry,info.repeatEachIndex),
    worker:info.workerIndex,output:relative(root,output)})
}

function identity(path:string){
  const s=statSync(path,{bigint:true})
  return [String(s.dev),String(s.ino),String(s.birthtimeNs)]
}

export function register(profile:string,direct=false){
  if(!root)return
  const info=test.info()
  const attempt=key(info.testId,info.retry,info.repeatEachIndex)
  const output=resolve(info.outputDir)
  if(dirname(output)!==join(root,'out')||dirname(profile)!==output)
    throw Error('Profile must be a direct child of this managed attempt')
  const launch=randomUUID()
  const base={attempt,launch,worker:info.workerIndex,profile:relative(root,profile)}
  record('launch',{...base,direct,output:relative(root,output)})
  const fresh=!existsSync(profile)
  if(fresh){
    mkdirSync(output,{recursive:true})
    mkdirSync(profile)
  }
  record('claim',{...base,fresh,identity:identity(profile)})
  return {base,profile}
}

export function observeApp(app:ElectronApplication,registration:ReturnType<typeof register>){
  if(!registration||!root)return
  const {base,profile}=registration
  const child=app.process()
  record('opened',{...base,pid:child.pid,identity:identity(profile)})
  child.once('exit',(code,signal)=>record('exit',{...base,code,signal,pid:child.pid}))
  const file=join(root,'ledger',base.launch+'.jsonl')
  const log=(data:object)=>appendFileSync(file,JSON.stringify({at:Date.now(),...data})+'\n')
  const attach=(p:Page)=>{
    p.on('console',m=>log({console:m.type(),text:m.text()}))
    p.on('pageerror',e=>log({pageError:e.stack??e.message}))
    p.on('crash',()=>record('crash',base))
    const sample=()=>void p.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,
      zoom:document.querySelector<HTMLElement>('.calendar-grid')?.style.getPropertyValue('--hour')}))
      .then(metrics=>log({metrics}),()=>log({missing:'page closed during load'}))
    p.on('load',sample)
    sample()
  }
  void app.evaluate(({BrowserWindow,screen})=>BrowserWindow.getAllWindows().map(win=>({
    bounds:win.getBounds(),zoom:win.webContents.getZoomFactor(),
    scale:screen.getDisplayMatching(win.getBounds()).scaleFactor
  }))).then(windows=>log({windows}),()=>log({missing:'window metrics unavailable'}))
  app.windows().forEach(attach)
  app.on('window',attach)
  child.stderr?.on('data',data=>log({stderr:String(data)}))
  child.stdout?.on('data',data=>log({stdout:String(data)}))
}

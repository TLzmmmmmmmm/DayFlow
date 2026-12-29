import {EventEmitter} from 'node:events'
import {expect,test,vi} from 'vitest'

async function start(owner:boolean) {
  vi.resetModules()
  let resolve!:()=>void
  const ready=new Promise<void>(done=>{resolve=done})
  const app=Object.assign(new EventEmitter(),{
    requestSingleInstanceLock:()=>owner,
    quit:vi.fn(),whenReady:()=>ready,getPath:()=>'/synthetic'
  })
  const window=Object.assign(new EventEmitter(),{
    webContents:Object.assign(new EventEmitter(),{setWindowOpenHandler:vi.fn()}),
    loadFile:vi.fn(async()=>{}),show:vi.fn(),focus:vi.fn(),
    isDestroyed:()=>false,isMinimized:()=>false
  })
  const close=vi.fn()
  const openDatabase=vi.fn(()=>({close}))
  vi.doMock('electron',()=>({
    app,powerMonitor:new EventEmitter(),dialog:{showErrorBox:vi.fn()},
    BrowserWindow:class {constructor(){return window}}
  }))
  vi.doMock('../../src/main/ipc/planning',()=>({registerPlanning:vi.fn()}))
  vi.doMock('../../src/main/db/connection',()=>({openDatabase}))
  vi.doMock('../../src/main/renderer-url',()=>({devRendererUrl:()=>undefined}))
  await import('../../src/main/index')
  return {app,window,openDatabase,close,async boot(){resolve();await ready}}
}

test('secondary never opens storage or a window even after ready',async()=>{
  const {app,boot,openDatabase,window}=await start(false)
  await boot()
  expect(app.quit).toHaveBeenCalledOnce()
  expect(openDatabase).not.toHaveBeenCalled()
  expect(window.loadFile).not.toHaveBeenCalled()
})

test('startup activation waits for first paint and quitting never reopens',async()=>{
  const {app,boot,openDatabase,close,window}=await start(true)
  app.emit('second-instance')
  await boot()
  app.emit('second-instance')
  expect(window.focus).not.toHaveBeenCalled()
  window.emit('ready-to-show')
  expect(window.focus).toHaveBeenCalledOnce()
  app.emit('before-quit')
  app.emit('second-instance')
  app.emit('will-quit')
  expect(window.focus).toHaveBeenCalledOnce()
  expect(openDatabase).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})

test('shutdown before ready skips storage',async()=>{
  const {app,boot,openDatabase}=await start(true)
  app.emit('before-quit')
  await boot()
  expect(openDatabase).not.toHaveBeenCalled()
})

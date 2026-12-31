import { app, BrowserWindow, dialog, powerMonitor } from 'electron'
import { basename, join } from 'node:path'
import { devRendererUrl } from './renderer-url'
import { openDatabase } from './db/connection'

import { registerPlanning } from './ipc/planning'
import { pathToFileURL } from 'node:url'

// The isolated Preview copy is renamed at delivery. Direct launch must also
// use its sibling profile, even if the shortcut arguments are lost.
const preview=app.isPackaged && basename(process.execPath).toLowerCase() === 'dayflow preview.exe'
if (preview) {
  const profile = join(process.resourcesPath, '..', '..', 'UserData')
  app.setPath('userData',profile)
  app.setPath('sessionData',profile)
  app.setAppUserModelId('com.tlzmmmmmmmm.dayflow.preview')
}

function createWindow(db:ReturnType<typeof openDatabase>): BrowserWindow {
  const win = new BrowserWindow({
    title: preview?'DayFlow v0.1.7 Preview · Development build':'DayFlow',
    width: 1421,
    height: 941,
    minWidth: 480,
    minHeight: 360,
    autoHideMenuBar: true,
    backgroundColor: '#10101e',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  if(preview)win.on('page-title-updated',event=>event.preventDefault())
  const resume=()=>win.webContents.send('dayflow-resume')
  powerMonitor.on('resume',resume)
  win.once('closed',()=>powerMonitor.off('resume',resume))
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.once('ready-to-show', () => win.show())

  const server = devRendererUrl(app.isPackaged, process.env.ELECTRON_RENDERER_URL)
  const html = join(__dirname, '../renderer/index.html')
  registerPlanning(win,server ?? pathToFileURL(html).href,db)
  const ready = server
    ? win.loadURL(server)
    : win.loadFile(html)
  ready.catch(() => {
    dialog.showErrorBox('DayFlow', 'Could not open the application window.')
    app.quit()
  })
  return win
}

// Electron scopes the lock to userData. Resolve Preview and CLI profiles first.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let window: BrowserWindow | undefined
  let quitting = false
  let ready = false
  let activate = false
  function wake() {
    if (quitting || window?.isDestroyed()) return
    if (!window || !ready) {
      activate = true
      return
    }
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
  app.on('second-instance', wake)
  app.once('before-quit', () => { quitting = true })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(() => {
    if (quitting) return
    try {
      const db = openDatabase(join(app.getPath('userData'), 'dayflow-v2.sqlite'))
      app.once('will-quit', () => db.close())
      window = createWindow(db)
      window.once('ready-to-show', () => {
        ready = true
        if (activate) wake()
      })
    } catch {
      dialog.showErrorBox('DayFlow', 'Unable to open dayflow-v2.sqlite. Keep the file and its sidecars. Check permissions, database version and backups before retrying.')
      app.quit()
      return
    }
  })
}

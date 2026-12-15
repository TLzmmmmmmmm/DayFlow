import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { devRendererUrl } from './renderer-url'
import { openDatabase } from './db/connection'

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    title: 'DayFlow',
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

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.once('ready-to-show', () => win.show())

  const server = devRendererUrl(app.isPackaged, process.env.ELECTRON_RENDERER_URL)
  const ready = server
    ? win.loadURL(server)
    : win.loadFile(join(__dirname, '../renderer/index.html'))
  ready.catch(() => {
    dialog.showErrorBox('DayFlow', 'Could not open the application window.')
    app.quit()
  })
  return win
}

app.whenReady().then(() => {
  try {
    const db = openDatabase(join(app.getPath('userData'), 'dayflow.sqlite'))
    app.once('will-quit', () => db.close())
  } catch {
    dialog.showErrorBox('DayFlow', 'Could not open the local database. Check your storage and folder permissions.')
    app.quit()
    return
  }
  createWindow()
})
app.on('window-all-closed', () => app.quit())

const path = require('node:path');
const { app, BrowserWindow, session } = require('electron');
const { createOfflineServer } = require('./server.cjs');

app.setName('Callmiruko Offline');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let server;
  let mainWindow;

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const siteDir = path.join(__dirname, '.prepared-site');
    const dataDir = path.join(app.getPath('userData'), 'data');
    server = createOfflineServer({ siteDir, dataDir });
    const address = await server.listen();
    const origin = `http://127.0.0.1:${address.port}`;

    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const requestUrl = new URL(details.url);
      const isLocal = requestUrl.origin === origin;
      const isInline = ['data:', 'blob:'].includes(requestUrl.protocol);
      callback({ cancel: !isLocal && !isInline });
    });

    mainWindow = new BrowserWindow({
      width: 1440,
      height: 920,
      minWidth: 900,
      minHeight: 640,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#111115',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: !app.isPackaged
      }
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, target) => {
      if (new URL(target).origin !== origin) event.preventDefault();
    });
    mainWindow.once('ready-to-show', () => mainWindow.show());
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
    await mainWindow.loadURL(`${origin}/blog.html`);
  }).catch(error => {
    console.error('Unable to start the offline blog:', error);
    app.quit();
  });

  app.on('before-quit', () => {
    if (server) server.close();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}

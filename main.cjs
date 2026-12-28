const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('node:path');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
let win, backend;
let updateCheckStarted = false;

function startBackend() {
  const candidates = [path.join(process.resourcesPath || '', 'server', 'server.py'), path.join(__dirname, '..', 'server', 'server.py')];
  const script = candidates.find(fs.existsSync);
  if (!script) return;
  const py = process.platform === 'win32' ? 'python' : 'python3';
  backend = spawn(py, [script, '--host', '127.0.0.1', '--port', '8765'], { stdio: 'ignore', windowsHide: true });
}

function startWindowsUpdater() {
  if (!app.isPackaged || process.platform !== 'win32' || updateCheckStarted) return;
  updateCheckStarted = true;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', () => {
      if (win && !win.isDestroyed()) {
        dialog.showMessageBox(win, {
          type: 'info',
          title: 'Café Comptoir — mise à jour',
          message: 'Une mise à jour est disponible.',
          detail: 'Le téléchargement commence automatiquement. Café Comptoir installera la mise à jour à la fermeture.',
          buttons: ['OK']
        });
      }
    });
    autoUpdater.on('update-downloaded', async () => {
      const choice = await dialog.showMessageBox(win, {
        type: 'info',
        title: 'Café Comptoir — prêt à mettre à jour',
        message: 'La mise à jour est téléchargée.',
        detail: 'Redémarrer maintenant pour installer la nouvelle version ?',
        buttons: ['Redémarrer et mettre à jour', 'Plus tard'],
        defaultId: 0,
        cancelId: 1
      });
      if (choice.response === 0) autoUpdater.quitAndInstall();
    });
    autoUpdater.on('error', error => {
      console.error('Café Comptoir updater:', error);
    });
    autoUpdater.checkForUpdates().catch(error => console.error('Update check failed:', error));
    setInterval(() => {
      if (app.isReady()) autoUpdater.checkForUpdates().catch(error => console.error('Update check failed:', error));
    }, 4 * 60 * 60 * 1000).unref();
  } catch (error) {
    console.error('Windows updater unavailable:', error);
  }
}

function createWindow() {
  win = new BrowserWindow({ width: 1440, height: 920, minWidth: 1024, minHeight: 700,
    title: 'Café Comptoir', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, '..', 'shared', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}
app.whenReady().then(() => {
  startBackend();
  createWindow();
  startWindowsUpdater();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (backend && !backend.killed) backend.kill(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (backend && !backend.killed) backend.kill(); });

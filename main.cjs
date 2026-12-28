const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const { spawn } = require('node:child_process');
const fs = require('node:fs');

let win;
let backend;

function startBackend() {
  const resources = process.resourcesPath || __dirname;
  const userData = app.getPath('userData');
  const args = ['--host', '127.0.0.1', '--port', '8765', '--db', path.join(userData, 'cafe_comptoir.sqlite3')];

  if (process.platform === 'win32') {
    const executable = path.join(resources, 'server', 'CafeComptoirBackend.exe');
    if (!fs.existsSync(executable)) {
      console.error('Bundled Café Comptoir backend missing:', executable);
      return;
    }
    backend = spawn(executable, args, { stdio: 'ignore', windowsHide: true });
  } else {
    const candidates = [path.join(resources, 'server', 'server.py'), path.join(__dirname, '..', 'server', 'server.py')];
    const script = candidates.find(fs.existsSync);
    if (!script) {
      console.error('Café Comptoir backend script missing');
      return;
    }
    backend = spawn('python3', [script, ...args], { stdio: 'ignore' });
  }

  backend.on('error', error => console.error('Café Comptoir backend failed to start:', error));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1024, minHeight: 700,
    title: 'Café Comptoir', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, '..', 'shared', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  startBackend();
  createWindow();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (backend && !backend.killed) backend.kill();
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => {
  if (backend && !backend.killed) backend.kill();
});

const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('node:path');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
let win, backend;
function startBackend() {
  const candidates = [path.join(process.resourcesPath || '', 'server', 'server.py'), path.join(__dirname, '..', 'server', 'server.py')];
  const script = candidates.find(fs.existsSync);
  if (!script) return;
  const py = process.platform === 'win32' ? 'python' : 'python3';
  backend = spawn(py, [script, '--host', '127.0.0.1', '--port', '8765'], { stdio: 'ignore', windowsHide: true });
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
app.whenReady().then(() => { startBackend(); createWindow(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); });
app.on('window-all-closed', () => { if (backend && !backend.killed) backend.kill(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (backend && !backend.killed) backend.kill(); });

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const http = require('http');

const DEFAULT_PORT = process.env.PORT || '3001';
const isDev = process.argv.includes('--dev');
let mainWindow = null;
let serverProcess = null;

function configPath() {
  return path.join(app.getPath('userData'), 'tillbook-config.json');
}

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), 'utf8'));
  } catch (_error) {
    return {};
  }
}

function writeConfig(config) {
  fs.writeFileSync(configPath(), JSON.stringify(config, null, 2));
}

function waitForHealth(url, attempts = 40) {
  return new Promise((resolve, reject) => {
    const ping = (left) => {
      const req = http.get(`${url}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) resolve();
        else retry(left);
      });
      req.on('error', () => retry(left));
      req.setTimeout(1000, () => {
        req.destroy();
        retry(left);
      });
    };
    const retry = (left) => {
      if (left <= 0) reject(new Error('Tillbook server did not start'));
      else setTimeout(() => ping(left - 1), 250);
    };
    ping(attempts);
  });
}

function startLocalServer() {
  if (serverProcess) return;
  const serverFile = path.join(__dirname, '..', 'server', 'server.js');
  // Run the server with Electron's own Node, so no separate Node install is needed.
  serverProcess = spawn(process.execPath, [serverFile], {
    cwd: app.getPath('userData'),
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: DEFAULT_PORT,
      HOST: '0.0.0.0',
      // Keep the database with the user's app data, not inside the (read-only) install folder.
      TILLBOOK_DB_PATH: process.env.TILLBOOK_DB_PATH || path.join(app.getPath('userData'), 'tillbook.sqlite'),
    },
    stdio: 'inherit',
  });
}

async function resolveAppUrl() {
  const config = readConfig();
  if (config.serverUrl) return config.serverUrl.replace(/\/$/, '');
  if (isDev) return 'http://127.0.0.1:3000';
  const url = `http://127.0.0.1:${DEFAULT_PORT}`;
  try {
    await waitForHealth(url, 6);
    return url;
  } catch (_error) {
    startLocalServer();
    await waitForHealth(url);
    return url;
  }
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 420,
    minHeight: 640,
    title: 'Tillbook',
    backgroundColor: '#E9ECE8',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  try {
    const url = await resolveAppUrl();
    await mainWindow.loadURL(url);
  } catch (error) {
    dialog.showErrorBox('Tillbook', error.message);
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('before-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});

ipcMain.handle('tillbook:get-config', () => readConfig());
ipcMain.handle('tillbook:set-server-url', (_event, serverUrl) => {
  const config = readConfig();
  config.serverUrl = String(serverUrl || '').trim();
  writeConfig(config);
  return config;
});

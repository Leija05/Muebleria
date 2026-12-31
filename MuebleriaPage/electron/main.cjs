const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { createConnection } = require('node:net');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

const GITHUB_OWNER = 'Leija05';
const GITHUB_REPO = 'Muebleria';
let mainWindow = null;
let backendProcess = null;

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(350, () => done(false));
  });
}

async function ensureLocalPythonBackend() {
  if (await isPortOpen(8000)) return;
  const candidateDirs = [
    path.resolve(__dirname, '../../muebleria-backend'),
    path.resolve(process.resourcesPath || '', 'muebleria-backend'),
  ];
  const backendDir = candidateDirs.find((dir) => fs.existsSync(path.join(dir, 'run.py')));
  if (!backendDir) return;
  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
  backendProcess = spawn(pythonBin, ['run.py'], {
    cwd: backendDir,
    env: { ...process.env, PORT: '8000' },
    stdio: 'ignore',
    windowsHide: true,
  });
  backendProcess.on('error', () => {
    backendProcess = null;
  });
}

function emitUpdate(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('nova:update-event', payload);
  }
}

function configureUpdater() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: GITHUB_OWNER,
    repo: GITHUB_REPO,
  });

  autoUpdater.on('checking-for-update', () => {
    emitUpdate({ status: 'checking', message: 'Consultando lanzamientos en GitHub...' });
  });

  autoUpdater.on('update-available', (info) => {
    emitUpdate({
      status: 'available',
      version: info.version,
      releaseName: info.releaseName || `Nova Furniture v${info.version}`,
      releaseDate: info.releaseDate,
      releaseNotes: Array.isArray(info.releaseNotes)
        ? info.releaseNotes.map((n) => n.note || '').join('\n')
        : String(info.releaseNotes || 'Mejoras de rendimiento, visor 3D e interfaz.'),
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    emitUpdate({
      status: 'up-to-date',
      version: info.version || app.getVersion(),
      message: 'Ya tienes la versión más reciente instalada.',
    });
  });

  autoUpdater.on('download-progress', (prog) => {
    emitUpdate({
      status: 'downloading',
      percent: Math.round(prog.percent || 0),
      bytesPerSecond: prog.bytesPerSecond || 0,
      transferred: prog.transferred || 0,
      total: prog.total || 0,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitUpdate({
      status: 'downloaded',
      version: info.version,
      message: 'Actualización lista para instalar y reiniciar.',
    });
  });

  autoUpdater.on('error', (err) => {
    emitUpdate({
      status: 'error',
      message: err?.message || 'No se pudo comprobar actualizaciones en GitHub.',
    });
  });
}

function createWindow() {
  const iconPath = path.resolve(__dirname, '../build/icon.png');
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'Nova Furniture · Escritorio',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#1c1a18',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.resolve(__dirname, '../dist/index.html'));
  }
}

ipcMain.handle('nova:print', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
  mainWindow.webContents.print({
    silent: false,
    printBackground: true,
    displayHeaderFooter: false,
    marginsType: 0,
    pageSize: 'Letter',
  }, () => {});
  return { ok: true };
});

ipcMain.handle('nova:app-info', () => ({
  isElectron: true,
  version: app.getVersion(),
  platform: process.platform,
  repo: `${GITHUB_OWNER}/${GITHUB_REPO}`,
}));

ipcMain.handle('nova:check-updates', async () => {
  if (!app.isPackaged || !autoUpdater) {
    emitUpdate({ status: 'checking', message: 'Consultando GitHub Releases...' });
    return { delegatedToWeb: true, version: app.getVersion(), repo: `${GITHUB_OWNER}/${GITHUB_REPO}` };
  }
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    emitUpdate({ status: 'error', message: err?.message || 'Error al buscar actualizaciones' });
    return { ok: false, error: err?.message };
  }
});

ipcMain.handle('nova:download-update', async () => {
  if (!app.isPackaged || !autoUpdater) return { ok: false };
  await autoUpdater.downloadUpdate();
  return { ok: true };
});

ipcMain.handle('nova:install-update', () => {
  if (app.isPackaged && autoUpdater) {
    autoUpdater.quitAndInstall(false, true);
  }
});

app.whenReady().then(async () => {
  await ensureLocalPythonBackend();
  configureUpdater();
  createWindow();

  if (app.isPackaged && autoUpdater) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 4500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (backendProcess && !backendProcess.killed) {
    try {
      backendProcess.kill();
    } catch {}
  }
  if (process.platform !== 'darwin') app.quit();
});

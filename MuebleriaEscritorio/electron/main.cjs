const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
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

async function waitForPort(port, maxWaitMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return await isPortOpen(port);
}

async function ensureLocalPythonBackend() {
  if (process.env.NOVA_REMOTE_API_ONLY === '1') return;
  if (await isPortOpen(8000)) return;
  const candidateDirs = [
    path.resolve(__dirname, '../../muebleria-backend'),
    path.resolve(process.resourcesPath || '', 'muebleria-backend'),
  ];
  const backendDir = candidateDirs.find((dir) => fs.existsSync(path.join(dir, 'run.py')));
  if (!backendDir) return;
  const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
  const logFile = path.join(app.getPath('userData'), 'backend-sidecar.log');
  let outFd = 'ignore';
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    outFd = fs.openSync(logFile, 'a');
  } catch {
    outFd = 'ignore';
  }
  backendProcess = spawn(pythonBin, ['run.py'], {
    cwd: backendDir,
    env: { ...process.env, PORT: '8000' },
    stdio: ['ignore', outFd, outFd],
    windowsHide: true,
  });
  backendProcess.on('error', () => {
    backendProcess = null;
  });
  await waitForPort(8000, 3500);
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
    emitUpdate({ status: 'checking', message: 'Buscando actualizaciones disponibles...' });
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
      message: err?.message || 'No se pudo comprobar actualizaciones.',
    });
  });
}

function readWindowsMachineGuid() {
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { encoding: 'utf-8', windowsHide: true, timeout: 2500 }
    );
    const match = /MachineGuid\s+REG_SZ\s+([^\r\n]+)/i.exec(out);
    if (match && match[1].trim()) return match[1].trim().toUpperCase();
  } catch {
    // fallback below
  }
  try {
    const uuidOut = execFileSync(
      'powershell',
      ['-NoProfile', '-Command', '(Get-CimInstance -ClassName Win32_ComputerSystemProduct).UUID'],
      { encoding: 'utf-8', windowsHide: true, timeout: 3000 }
    ).trim();
    if (uuidOut && !/^0+$|^F+$/i.test(uuidOut.replace(/-/g, ''))) {
      return uuidOut.toUpperCase();
    }
  } catch {
    // ignore
  }
  return '';
}

function getPersistentDeviceCode() {
  const filePath = path.join(app.getPath('userData'), 'nova-device.json');
  const machineGuid = readWindowsMachineGuid();

  if (machineGuid) {
    const hex = crypto
      .createHash('sha256')
      .update(`NOVA-HW|${machineGuid}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();
    const hwCode = `NF-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify({ device_code: hwCode, machine: os.hostname(), hw: true }), 'utf-8');
    } catch {
      // almacenamiento opcional
    }
    return hwCode;
  }

  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && typeof parsed.device_code === 'string' && /^NF-[0-9A-F]{4}(-[0-9A-F]{4}){3}$/.test(parsed.device_code)) {
        return parsed.device_code;
      }
    }
  } catch {
    // regenera de forma determinista
  }

  const seed = [os.hostname(), os.platform(), os.arch(), os.cpus()?.[0]?.model || ''].join('|');
  const hex = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16).toUpperCase();
  const code = `NF-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify({ device_code: code, machine: os.hostname() }), 'utf-8');
  } catch {
    // almacenamiento opcional
  }
  return code;
}

function createWindow() {
  const candidateIcons = [
    path.resolve(__dirname, '../build/icon.png'),
    path.resolve(__dirname, '../public/icon.png'),
    path.resolve(process.resourcesPath || '', 'build/icon.png'),
  ];
  const iconPath = candidateIcons.find((p) => fs.existsSync(p));
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'Nova Furniture · Escritorio',
    icon: iconPath,
    backgroundColor: '#1c1a18',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  if (iconPath && typeof mainWindow.setIcon === 'function') {
    mainWindow.setIcon(iconPath);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'deny' };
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
    margins: { marginType: 'default' },
    pageSize: 'Letter',
  }, () => {});
  return { ok: true };
});

ipcMain.handle('nova:save-pdf', async (_event, suggestedName) => {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, canceled: true };
  const safeName = String(suggestedName || 'documento-nova-furniture.pdf').replace(/[\\/:*?"<>|]/g, '-');
  const finalName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Guardar documento PDF (vectorial original)',
    defaultPath: path.join(app.getPath('documents'), finalName),
    filters: [{ name: 'Documento PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  const pdfBuffer = await mainWindow.webContents.printToPDF({
    printBackground: true,
    preferCSSPageSize: true,
    pageSize: 'Letter',
  });
  fs.writeFileSync(filePath, pdfBuffer);
  await shell.openPath(filePath);
  return { ok: true, filePath };
});

ipcMain.handle('nova:app-info', () => ({
  isElectron: true,
  version: app.getVersion(),
  platform: process.platform,
  device_code: getPersistentDeviceCode(),
}));

ipcMain.handle('nova:device-code', () => ({
  device_code: getPersistentDeviceCode(),
  device_label: os.hostname(),
}));

function licenseTokensFilePath() {
  return path.join(app.getPath('userData'), 'nova-license.json');
}

function readLicenseTokensMap() {
  try {
    const filePath = licenseTokensFilePath();
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

ipcMain.handle('nova:get-license-token', (_event, slot = 'web') => {
  const map = readLicenseTokensMap();
  const entry = map[String(slot || 'web')];
  return typeof entry === 'string' && entry.startsWith('NF1.') ? entry : null;
});

ipcMain.handle('nova:save-license-token', (_event, payload) => {
  const slot = String((payload && payload.slot) || 'web');
  const token = String((payload && payload.token) || '').replace(/\s+/g, '');
  const map = readLicenseTokensMap();
  if (token && token.startsWith('NF1.')) {
    map[slot] = token;
  } else {
    delete map[slot];
  }
  try {
    const filePath = licenseTokensFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(map, null, 2), 'utf-8');
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('nova:check-updates', async () => {
  if (!app.isPackaged || !autoUpdater) {
    emitUpdate({ status: 'checking', message: 'Buscando actualizaciones disponibles...' });
    return { delegatedToWeb: true, version: app.getVersion() };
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
  if (backendProcess && !backendProcess.killed && backendProcess.pid) {
    try {
      if (process.platform === 'win32') {
        execFileSync('taskkill', ['/pid', String(backendProcess.pid), '/T', '/F'], { windowsHide: true });
      } else {
        backendProcess.kill();
      }
    } catch {}
  }
  if (process.platform !== 'darwin') app.quit();
});

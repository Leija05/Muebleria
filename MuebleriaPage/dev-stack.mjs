import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(webDir, '../muebleria-backend');

function envPort(text) {
  const line = text.split(/\r?\n/).find((value) => /^\s*(?:export\s+)?PORT\s*=/.test(value));
  if (!line) return undefined;
  const value = line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '').split('#')[0].trim();
  const port = Number(value);
  return Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined;
}

async function backendPort() {
  if (process.env.PORT) return Number(process.env.PORT);
  try {
    return envPort(await readFile(path.join(backendDir, '.env'), 'utf8')) ?? 8000;
  } catch {
    return 8000;
  }
}

function isListening(port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    const finish = (listening) => {
      socket.destroy();
      resolve(listening);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(400, () => finish(false));
  });
}

async function waitForBackend(child, port) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (shuttingDown || child.exitCode !== null) return false;
    if (await isListening(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

const port = await backendPort();
let apiChild = null;
let webChild = null;
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  process.exitCode = code;
  if (webChild && webChild.exitCode === null) webChild.kill();
  if (apiChild && apiChild.exitCode === null) apiChild.kill();
}

process.once('SIGINT', () => shutdown(0));
process.once('SIGTERM', () => shutdown(0));

if (await isListening(port)) {
  console.log(`[dev] API ya disponible en http://127.0.0.1:${port}`);
} else {
  console.log(`[dev] Iniciando API Python en http://127.0.0.1:${port}`);
  const pythonBin = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');
  apiChild = spawn(pythonBin, ['run.py'], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(port) },
    stdio: 'inherit',
  });
  apiChild.once('error', (error) => {
    console.error(`[dev] No se pudo iniciar la API: ${error.message}`);
    shutdown(1);
  });
  apiChild.once('exit', (code) => {
    if (webChild && !shuttingDown) {
      console.error('[dev] La API se detuvo; cerrando Vite para evitar errores de proxy.');
      shutdown(code ?? 1);
    }
  });
  if (!(await waitForBackend(apiChild, port))) {
    console.error('[dev] La API no abrió el puerto. Revisa muebleria-backend/.env, MongoDB y las credenciales de inicio.');
    shutdown(1);
    process.exit(1);
  }
}

const viteEntry = path.join(webDir, 'node_modules', 'vite', 'bin', 'vite.js');
webChild = spawn(process.execPath, [viteEntry], {
  cwd: webDir,
  env: { ...process.env, VITE_API_PROXY_TARGET: `http://127.0.0.1:${port}` },
  stdio: 'inherit',
});
webChild.once('error', (error) => {
  console.error(`[dev] No se pudo iniciar Vite: ${error.message}`);
  shutdown(1);
});
webChild.once('exit', (code) => shutdown(code ?? 0));

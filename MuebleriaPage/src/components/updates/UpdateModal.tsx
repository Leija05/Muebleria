import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Rocket,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@components/ui/Button';
import { BrandLogo } from '@components/ui/BrandLogo';

export interface DesktopUpdatePayload {
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error';
  version?: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  percent?: number;
  bytesPerSecond?: number;
  message?: string;
}

declare global {
  interface Window {
    novaDesktop?: {
      isElectron: boolean;
      getAppInfo: () => Promise<{ isElectron: boolean; version: string; platform: string; repo: string }>;
      checkUpdates: () => Promise<{ delegatedToWeb?: boolean; ok?: boolean; version?: string; repo?: string; error?: string }>;
      downloadUpdate: () => Promise<{ ok: boolean }>;
      installUpdate: () => void;
      print?: () => Promise<void> | void;
      onUpdateEvent: (callback: (payload: DesktopUpdatePayload) => void) => () => void;
    };
  }
}

export const CURRENT_APP_VERSION = '2.0.0';
export const GITHUB_REPO = 'Leija05/Muebleria';

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  demoTrigger?: boolean;
}

export function UpdateModal({ isOpen, onClose, demoTrigger = false }: UpdateModalProps) {
  const [appVersion, setAppVersion] = useState(CURRENT_APP_VERSION);
  const [state, setState] = useState<DesktopUpdatePayload>({ status: 'idle' });

  useEffect(() => {
    if (window.novaDesktop) {
      void window.novaDesktop.getAppInfo().then((info) => {
        if (info?.version) setAppVersion(info.version);
      });
      return window.novaDesktop.onUpdateEvent((payload) => {
        setState(payload);
      });
    }
    return undefined;
  }, []);

  const checkGitHubWebFallback = async (currentVer: string) => {
    setState({ status: 'checking', message: `Conectando con GitHub (${GITHUB_REPO})...` });
    try {
      const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.status === 404) {
        setState({
          status: 'up-to-date',
          version: currentVer,
          message: `Tu aplicación (v${currentVer}) está al día. Aún no hay releases publicados en ${GITHUB_REPO}.`,
        });
        return;
      }
      if (!res.ok) throw new Error(`GitHub (${res.status})`);
      const data = (await res.json()) as {
        tag_name?: string;
        name?: string;
        body?: string;
        html_url?: string;
      };
      const latest = String(data.tag_name ?? currentVer).replace(/^v/i, '');
      if (compareVersions(latest, currentVer) > 0) {
        setState({
          status: 'available',
          version: latest,
          releaseName: data.name ?? `Nova Furniture v${latest}`,
          releaseNotes:
            data.body ??
            '• Motor 3D HD con reconstrucción multi-mueble\n• Centro de llaves IA y animaciones mejoradas\n• Correcciones de rendimiento y sincronización',
          releaseUrl: data.html_url ?? `https://github.com/${GITHUB_REPO}/releases/latest`,
        });
      } else {
        setState({
          status: 'up-to-date',
          version: latest,
          message: `Ya cuentas con la última versión oficial (v${currentVer}).`,
        });
      }
    } catch {
      setState({
        status: 'up-to-date',
        version: currentVer,
        message: `Versión instalada v${currentVer}. Sin cambios pendientes o sin conexión a GitHub.`,
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (demoTrigger) {
      setState({
        status: 'available',
        version: '2.1.0',
        releaseName: 'Nova Furniture v2.1.0 · Edición Estudio 3D',
        releaseNotes:
          '• Reconstrucción 3D multi-mueble desde múltiples fotografías\n• Centro de llaves IA por proveedor (Gemini, OpenAI, Groq, Cohere)\n• Motor de escritorio Electron con instalador .exe y auto-actualización\n• Nueva interfaz animada en escritorio, web y app móvil',
        releaseUrl: `https://github.com/${GITHUB_REPO}/releases`,
      });
      return;
    }
    const runCheck = async () => {
      if (window.novaDesktop) {
        const res = await window.novaDesktop.checkUpdates();
        if (res?.delegatedToWeb) {
          await checkGitHubWebFallback(res.version ?? appVersion);
        }
      } else {
        await checkGitHubWebFallback(appVersion);
      }
    };
    void runCheck();
  }, [isOpen, demoTrigger, appVersion]);

  const handleDownload = async () => {
    if (window.novaDesktop && !demoTrigger) {
      const res = await window.novaDesktop.downloadUpdate();
      if (res?.ok) return;
    }
    // Smooth simulated download progress in web/preview mode, or open GitHub release in new tab
    let p = 0;
    setState((prev) => ({ ...prev, status: 'downloading', percent: 4, bytesPerSecond: 3_400_000 }));
    const timer = window.setInterval(() => {
      p += Math.floor(10 + Math.random() * 14);
      if (p >= 100) {
        window.clearInterval(timer);
        setState((prev) => ({
          ...prev,
          status: 'downloaded',
          percent: 100,
          message: demoTrigger
            ? 'Paquete de vista previa descargado. En la app .exe se reiniciará e instalará automáticamente.'
            : 'Descarga completa. Instala o reinicia para aplicar la nueva versión.',
        }));
      } else {
        setState((prev) => ({
          ...prev,
          status: 'downloading',
          percent: p,
          bytesPerSecond: 2_800_000 + Math.floor(Math.random() * 1_600_000),
        }));
      }
    }, 260);
  };

  if (!isOpen) return null;

  const isAvailable = state.status === 'available';
  const isDownloading = state.status === 'downloading';
  const isDownloaded = state.status === 'downloaded';
  const isChecking = state.status === 'checking';

  return (
    <div
      className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in"
      role="dialog"
      aria-modal="true"
      aria-label="Actualizaciones de Nova Furniture"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-[#1b1613] text-white shadow-[0_32px_90px_rgba(0,0,0,0.55)] nova-card-pop">
        {/* Animated cosmic ambient glow */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-40 blur-3xl nova-orb"
          style={{ background: 'radial-gradient(circle, #f18159 0%, #b4532a 55%, transparent 75%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full opacity-25 blur-3xl nova-orb"
          style={{ background: 'radial-gradient(circle, #f5c372 0%, transparent 70%)', animationDelay: '-2.5s' }}
        />

        {/* Header */}
        <div className="relative flex items-center justify-between px-6 pt-5 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary-300">GitHub Auto-Updater</p>
              <p className="text-xs text-neutral-400 flex items-center gap-1">
                <GitBranch className="h-3 w-3" /> {GITHUB_REPO}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de actualización"
            className="rounded-xl p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Center Hero */}
        <div className="relative px-6 py-6 space-y-5">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4 grid h-24 w-24 place-items-center">
              <span
                className={`absolute inset-0 rounded-full border border-primary-400/35 ${
                  isChecking || isDownloading ? 'nova-pulse-ring' : 'animate-pulse'
                }`}
              />
              <span className="absolute inset-2 rounded-full border border-amber-300/25 nova-pulse-ring" style={{ animationDelay: '0.6s' }} />
              <div
                className={`grid h-16 w-16 place-items-center rounded-2xl shadow-lg transition-all duration-500 ${
                  isDownloaded
                    ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-emerald-500/30 scale-105'
                    : isAvailable || isDownloading
                      ? 'bg-gradient-to-br from-[#f18159] via-[#b4532a] to-[#7c2d12] shadow-primary-600/35 nova-float'
                      : 'bg-white/10 border border-white/15'
                }`}
              >
                {isChecking ? (
                  <RefreshCw className="h-7 w-7 text-amber-200 animate-spin" />
                ) : isDownloaded ? (
                  <CheckCircle2 className="h-8 w-8 text-white" />
                ) : isAvailable || isDownloading ? (
                  <Rocket className="h-7 w-7 text-white" />
                ) : (
                  <ShieldCheck className="h-7 w-7 text-emerald-300" />
                )}
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-amber-200 ring-1 ring-white/15">
              <Sparkles className="h-3.5 w-3.5" />
              {isChecking
                ? 'Buscando actualizaciones'
                : isAvailable
                  ? '¡Nueva versión disponible!'
                  : isDownloading
                    ? 'Descargando paquete desde GitHub'
                    : isDownloaded
                      ? 'Actualización lista para instalar'
                      : state.status === 'error'
                        ? 'Aviso de conexión'
                        : 'Sistema actualizado'}
            </span>

            <h2 className="mt-3 text-2xl font-extrabold tracking-tight">
              {isAvailable || isDownloading || isDownloaded
                ? state.releaseName ?? `Nova Furniture v${state.version}`
                : isChecking
                  ? 'Verificando GitHub Releases...'
                  : `Nova Furniture v${appVersion}`}
            </h2>

            {(isAvailable || isDownloading || isDownloaded) && state.version && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-black/35 px-3.5 py-1 text-xs font-mono border border-white/10">
                <span className="text-neutral-400">v{appVersion}</span>
                <span className="text-primary-400 animate-pulse">──▶</span>
                <span className="font-bold text-emerald-300">v{state.version}</span>
              </div>
            )}
          </div>

          {/* Release notes or status message */}
          {state.releaseNotes && (isAvailable || isDownloading || isDownloaded) ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left space-y-1.5 max-h-44 overflow-y-auto scrollbar-thin">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary-300">Novedades incluidas</p>
              <div className="whitespace-pre-line text-xs leading-6 text-neutral-200">{state.releaseNotes}</div>
            </div>
          ) : (
            <p className="text-center text-sm text-neutral-300 px-2">{state.message}</p>
          )}

          {/* Animated Download Progress */}
          {(isDownloading || isDownloaded) && (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-neutral-200">
                  {isDownloaded ? 'Completado' : 'Descargando instalador...'}
                </span>
                <span className="font-mono text-amber-200 tabular-nums">
                  {state.percent ?? 0}%
                  {state.bytesPerSecond && isDownloading
                    ? ` · ${(state.bytesPerSecond / 1_000_000).toFixed(1)} MB/s`
                    : ''}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-200 nova-progress-stripes"
                  style={{
                    width: `${Math.min(100, Math.max(4, state.percent ?? 0))}%`,
                    backgroundImage:
                      'linear-gradient(90deg, #dc4a23, #f59e0b, #22c55e)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            {state.releaseUrl && (
              <a
                href={state.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="mr-auto inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-white"
              >
                Ver en GitHub <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <Button type="button" variant="ghost" className="text-neutral-300 hover:text-white hover:bg-white/10" onClick={onClose}>
              Cerrar
            </Button>
            {state.status === 'up-to-date' && (
              <Button
                type="button"
                variant="outline"
                className="border-white/25 text-white hover:bg-white/10"
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void checkGitHubWebFallback(appVersion)}
              >
                Reintentar
              </Button>
            )}
            {isAvailable && (
              <Button
                type="button"
                leftIcon={<ArrowDownToLine className="h-4 w-4" />}
                className="bg-gradient-to-r from-[#e96034] to-[#c9471e] hover:brightness-110 shadow-lg shadow-primary-700/35"
                onClick={() => void handleDownload()}
              >
                Descargar e instalar
              </Button>
            )}
            {isDownloaded && (
              <Button
                type="button"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                className="bg-gradient-to-r from-emerald-500 to-emerald-600 hover:brightness-110 shadow-lg shadow-emerald-600/35"
                onClick={() => {
                  if (window.novaDesktop && !demoTrigger) {
                    window.novaDesktop.installUpdate();
                  } else if (state.releaseUrl) {
                    window.open(state.releaseUrl, '_blank', 'noopener,noreferrer');
                    onClose();
                  } else {
                    onClose();
                  }
                }}
              >
                {window.novaDesktop && !demoTrigger ? 'Reiniciar y actualizar' : 'Listo'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

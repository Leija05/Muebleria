import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { SuccessCelebration } from '@components/ui/SuccessCelebration';
import { useActivateLicense, useLicenseDevice } from '@hooks/useApi';
import {
  LICENSE_CONTACT,
  buildLicenseRequestMessage,
  clearPersistedLicenseToken,
  daysUntilLicense,
  licenseCacheKey,
  readPersistedLicenseToken,
  savePersistedLicenseToken,
  type LicenseSlot,
} from '@lib/licenses';
import type { LicenseStatusResponse } from '@lib/types';
import { AlertTriangle, Check, Copy, KeyRound, Mail, MessageCircle, RefreshCw } from 'lucide-react';
import { RenewalModal } from './RenewalModal';

interface CachedLicense {
  activated: boolean;
  expires_at: string | null;
  device_code: string;
  slot: LicenseSlot;
}

function readCache(slot: LicenseSlot): CachedLicense | null {
  try {
    const raw = localStorage.getItem(licenseCacheKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLicense;
    if (!parsed?.activated || !parsed.expires_at) return null;
    if (daysUntilLicense(parsed.expires_at) < 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(slot: LicenseSlot, status: LicenseStatusResponse) {
  try {
    if (status.activated) {
      const entry: CachedLicense = {
        activated: true,
        expires_at: status.expires_at,
        device_code: status.device_code,
        slot,
      };
      localStorage.setItem(licenseCacheKey(slot), JSON.stringify(entry));
    } else {
      localStorage.removeItem(licenseCacheKey(slot));
    }
  } catch {
    // almacenamiento no disponible
  }
}

function sameCachedLicense(a: CachedLicense | null, b: CachedLicense | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.activated === b.activated &&
    a.expires_at === b.expires_at &&
    a.device_code === b.device_code &&
    a.slot === b.slot
  );
}

interface LicenseGateProps {
  children: ReactNode;
  slot?: LicenseSlot;
}

export function LicenseGate({ children, slot = 'web' }: LicenseGateProps) {
  const isPublicRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/catalogo') ||
      window.location.hash.startsWith('#/catalogo') ||
      window.location.pathname.startsWith('/mi-cuenta') ||
      window.location.hash.startsWith('#/mi-cuenta'));
  if (isPublicRoute) {
    return <>{children}</>;
  }
  return <LicenseGateInner slot={slot}>{children}</LicenseGateInner>;
}

function LicenseGateInner({ children, slot = 'web' }: LicenseGateProps) {
  const deviceQuery = useLicenseDevice(slot);
  const activate = useActivateLicense();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [renewalOpen, setRenewalOpen] = useState(false);
  const [cached, setCached] = useState<CachedLicense | null>(() => readCache(slot));
  const autoRestoreSlotRef = useRef<LicenseSlot | null>(null);
  const activateAsyncRef = useRef(activate.mutateAsync);
  activateAsyncRef.current = activate.mutateAsync;

  const syncCachedLicense = (statusToStore: LicenseStatusResponse) => {
    writeCache(slot, statusToStore);
    const next = readCache(slot);
    setCached((prev) => (sameCachedLicense(prev, next) ? prev : next));
  };

  const serverStatus = deviceQuery.data;
  const offlineWithCache = Boolean(deviceQuery.isError && cached?.activated);
  const status: LicenseStatusResponse | null =
    serverStatus ??
    (offlineWithCache && cached
      ? {
          activated: true,
          expired: false,
          days_remaining: cached.expires_at ? daysUntilLicense(cached.expires_at) : null,
          warning: Boolean(cached.expires_at && daysUntilLicense(cached.expires_at) <= 7),
          warning_message:
            cached.expires_at && daysUntilLicense(cached.expires_at) <= 7
              ? 'Tu licencia está por vencer. Contacta al desarrollador para renovarla.'
              : null,
          expires_at: cached.expires_at,
          contact: LICENSE_CONTACT,
          device_code: cached.device_code,
          slot,
        }
      : null);

  useEffect(() => {
    if (!serverStatus) return;
    if (serverStatus.activated) {
      syncCachedLicense(serverStatus);
      return;
    }

    if (autoRestoreSlotRef.current === slot) {
      syncCachedLicense(serverStatus);
      return;
    }

    let cancelled = false;
    void (async () => {
      const savedToken = await readPersistedLicenseToken(slot);
      if (cancelled) return;
      autoRestoreSlotRef.current = slot;
      if (!savedToken) {
        syncCachedLicense(serverStatus);
        return;
      }
      try {
        const restored = await activateAsyncRef.current({ token: savedToken, slot });
        if (!cancelled) {
          syncCachedLicense(restored);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (msg.includes('venc') || msg.includes('revoca')) {
          await clearPersistedLicenseToken(slot);
        }
        if (!cancelled) {
          syncCachedLicense(serverStatus);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // activateAsyncRef mantiene la referencia estable para evitar re-ejecución infinita con useMutation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverStatus, slot]);

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = token.trim();
    if (!cleaned) {
      setError('Ingresa el token de licencia.');
      return;
    }
    setError('');
    try {
      const result = await activate.mutateAsync({ token: cleaned, slot });
      await savePersistedLicenseToken(slot, cleaned);
      syncCachedLicense(result);
      setToken('');
      setCelebration(result.plan ? `Plan ${result.plan} · Vence ${result.expires_at ?? ''}` : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo activar la licencia');
    }
  };

  const copyCode = async () => {
    if (!status?.device_code) return;
    try {
      await navigator.clipboard.writeText(status.device_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Selecciona y copia el código manualmente.');
    }
  };

  if (!status) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#f7f4ef] text-neutral-900 dark:bg-[#191512] dark:text-white p-6">
        <BrandLogo size="xl" tone="auto" />
        <p className="text-sm text-neutral-600 dark:text-neutral-300">Verificando licencia...</p>
        <button
          type="button"
          onClick={() => void deviceQuery.refetch()}
          className="px-4 py-2 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-sm font-medium inline-flex items-center gap-2"
        >
          <RefreshCw className="h-4 w-4" /> Reintentar
        </button>
      </div>
    );
  }

  if (status.activated && !celebration) {
    return (
      <>
        {(status.warning || status.expired) && (
          <div
            role="alert"
            className={`print-hidden flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm border-b ${
              status.expired
                ? 'bg-red-950 text-red-100 border-red-800'
                : 'bg-amber-50 text-amber-950 border-amber-300 dark:bg-amber-950/75 dark:text-amber-100 dark:border-amber-700'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{status.warning_message ?? 'Tu licencia está por vencer.'}</span>
            </div>
            <button
              type="button"
              onClick={() => setRenewalOpen(true)}
              className="rounded-lg bg-[#b4532a] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#933e23]"
            >
              Renovar
            </button>
          </div>
        )}
        <RenewalModal open={renewalOpen} onClose={() => setRenewalOpen(false)} status={status} />
        {children}
      </>
    );
  }

  const contact = status.contact;
  const whatsappUrl = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(buildLicenseRequestMessage(status.device_code))}`;
  const mailUrl = `mailto:${contact.email}?subject=${encodeURIComponent('Licencia Nova Furniture')}&body=${encodeURIComponent(buildLicenseRequestMessage(status.device_code))}`;

  return (
    <div className="min-h-screen bg-[#f5efe8] dark:bg-[#161210] flex items-center justify-center p-4 sm:p-8 transition-colors">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#221c18] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-800 p-7 sm:p-9 shadow-2xl space-y-6 animate-[novaFadeIn_.35s_ease]">
        <div className="flex flex-col items-center text-center">
          <div className="w-full max-w-[300px] rounded-2xl bg-[#fbf8f4] dark:bg-[#181310] border border-neutral-200 dark:border-neutral-800 p-3.5 shadow-sm">
            <BrandLogo size="xl" tone="auto" className="w-full justify-center" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight mt-5">Activa tu licencia</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Un solo token para web/escritorio y app móvil en esta computadora.
          </p>
        </div>

        <div className="rounded-2xl border-2 border-neutral-900 dark:border-neutral-700 bg-neutral-50 dark:bg-[#191411] p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">Código de tu computadora</p>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="text-xs font-semibold text-[#b4532a] dark:text-[#e3865e] inline-flex items-center gap-1"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="font-mono text-lg sm:text-xl font-extrabold tracking-[0.06em] select-all break-all text-neutral-950 dark:text-white" data-testid="device-code">
            {status.device_code}
          </p>
        </div>

        <form onSubmit={(e) => void handleActivate(e)} className="space-y-3">
          <label htmlFor="license-token" className="block text-xs font-bold uppercase tracking-[0.14em] text-neutral-600 dark:text-neutral-400">
            Token del desarrollador
          </label>
          <input
            id="license-token"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="NF1.eyJ..."
            className="w-full px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#191411] text-neutral-900 dark:text-neutral-100 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#b4532a]"
          />
          <button
            type="submit"
            disabled={activate.isPending}
            className="w-full py-3 rounded-xl bg-neutral-900 dark:bg-[#b4532a] text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#b4532a] dark:hover:bg-[#c86237] transition-colors disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {activate.isPending ? 'Activando...' : 'Activar licencia'}
          </button>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400 font-medium text-center">{error}</p>}
        </form>

        <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-center gap-2.5 text-xs text-neutral-600 dark:text-neutral-400">
          <span className="w-full text-center">¿No tienes token?</span>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp {contact.phone}
          </a>
          <a
            href={mailUrl}
            className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 px-3 py-1.5 font-bold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
          >
            <Mail className="h-3.5 w-3.5" />
            {contact.email}
          </a>
        </div>
      </div>

      {celebration && (
        <SuccessCelebration
          title="¡Licencia activada!"
          detail={celebration}
          onDone={() => setCelebration(null)}
        />
      )}
    </div>
  );
}

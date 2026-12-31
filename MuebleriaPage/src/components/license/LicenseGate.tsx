import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { SuccessCelebration } from '@components/ui/SuccessCelebration';
import { useActivateLicense, useLicenseDevice } from '@hooks/useApi';
import {
  LICENSE_CONTACT,
  buildLicenseRequestMessage,
  daysUntilLicense,
  licenseCacheKey,
  type LicenseSlot,
} from '@lib/licenses';
import type { LicenseStatusResponse } from '@lib/types';
import { AlertTriangle, Check, Copy, KeyRound, RefreshCw } from 'lucide-react';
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

interface LicenseGateProps {
  children: ReactNode;
  slot?: LicenseSlot;
}

export function LicenseGate({ children, slot = 'web' }: LicenseGateProps) {
  const deviceQuery = useLicenseDevice(slot);
  const activate = useActivateLicense();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [renewalOpen, setRenewalOpen] = useState(false);
  const [cached, setCached] = useState<CachedLicense | null>(() => readCache(slot));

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
    if (serverStatus) {
      writeCache(slot, serverStatus);
      setCached(readCache(slot));
    }
  }, [serverStatus, slot]);

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError('Ingresa el token de licencia.');
      return;
    }
    setError('');
    try {
      const result = await activate.mutateAsync({ token: token.trim(), slot });
      writeCache(slot, result);
      setCached(readCache(slot));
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
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-neutral-950 text-white p-6">
        <BrandLogo size="xl" tone="light" />
        <p className="text-sm text-neutral-300">Verificando licencia...</p>
        <button
          type="button"
          onClick={() => void deviceQuery.refetch()}
          className="px-4 py-2 rounded-lg bg-white text-neutral-900 text-sm font-medium inline-flex items-center gap-2"
        >
          <RefreshCw className="h-4 w-4" /> Reintentar
        </button>
      </div>
    );
  }

  if (status.activated) {
    return (
      <>
        {(status.warning || status.expired) && (
          <div
            role="alert"
            className={`print-hidden flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm border-b ${
              status.expired
                ? 'bg-red-950 text-red-100 border-red-800'
                : 'bg-amber-50 text-amber-950 border-amber-300'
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
    <div className="min-h-screen bg-[#191512] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md rounded-3xl bg-white text-neutral-900 p-7 sm:p-9 shadow-2xl space-y-6 animate-[novaFadeIn_.35s_ease]">
        <div className="flex flex-col items-center text-center">
          <div className="w-full max-w-[300px] rounded-2xl bg-white border border-neutral-200 p-3 shadow-sm">
            <BrandLogo size="xl" className="w-full justify-center" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight mt-5">Activa tu licencia</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Un solo token para web/escritorio y app móvil en esta computadora.
          </p>
        </div>

        <div className="rounded-2xl border-2 border-neutral-900 bg-neutral-50 p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">Código de tu computadora</p>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="text-xs font-semibold text-[#b4532a] inline-flex items-center gap-1"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="font-mono text-lg sm:text-xl font-extrabold tracking-[0.06em] select-all break-all" data-testid="device-code">
            {status.device_code}
          </p>
        </div>

        <form onSubmit={(e) => void handleActivate(e)} className="space-y-3">
          <label htmlFor="license-token" className="block text-xs font-bold uppercase tracking-[0.14em] text-neutral-600">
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
            className="w-full px-4 py-3 rounded-xl border border-neutral-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
          <button
            type="submit"
            disabled={activate.isPending}
            className="w-full py-3 rounded-xl bg-neutral-900 text-white text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#b4532a] transition-colors disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {activate.isPending ? 'Activando...' : 'Activar licencia'}
          </button>
          {error && <p role="alert" className="text-sm text-red-700 font-medium text-center">{error}</p>}
        </form>

        <div className="pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-center gap-3 text-xs text-neutral-600">
          <span>¿No tienes token?</span>
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-bold text-emerald-700 underline">
            WhatsApp {contact.phone}
          </a>
          <span>·</span>
          <a href={mailUrl} className="font-bold text-neutral-900 underline">{contact.email}</a>
        </div>
      </div>

      {celebration && (
        <SuccessCelebration
          title="¡Licencia activada!"
          detail={celebration ?? undefined}
          onDone={() => setCelebration(null)}
        />
      )}
    </div>
  );
}

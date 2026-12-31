import { useMemo, useState } from 'react';
import { Button, Modal, toastHelpers } from '@components/ui';
import { LICENSE_PLANS, type LicensePlanInfo } from '@lib/licenses';
import type { LicenseStatusResponse } from '@lib/types';
import { Check, Copy, Mail, MessageCircle, RefreshCw } from 'lucide-react';

interface RenewalModalProps {
  open: boolean;
  onClose: () => void;
  status: LicenseStatusResponse;
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(value);
}

export function RenewalModal({ open, onClose, status }: RenewalModalProps) {
  const plans = useMemo<LicensePlanInfo[]>(() => {
    const source = status.plans?.length ? status.plans : LICENSE_PLANS;
    return source.filter((p) => Number(p.price) > 0 && p.id !== 'personalizado');
  }, [status.plans]);
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) {
        toastHelpers.warning('Puedes seleccionar hasta 2 opciones');
        return prev;
      }
      return [...prev, id];
    });
  };

  const chosen = plans.filter((p) => selected.includes(p.id));
  const message = [
    'Hola, quiero renovar la licencia de Nova Furniture.',
    `Código de dispositivo: ${status.device_code}`,
    status.expires_at ? `Vencimiento actual: ${status.expires_at}` : '',
    '',
    `Me interesan estas ${chosen.length} opción${chosen.length === 1 ? '' : 'es'}:`,
    ...chosen.map(
      (p, i) => `${i + 1}. ${p.name} · ${formatMoney(p.price)} (${p.months} mes${p.months === 1 ? '' : 'es'})`,
    ),
    '',
    '¿Me compartes los pasos y el token para activarla?',
  ]
    .filter((line, i) => line !== '' || (i > 0 && chosen.length > 0))
    .join('\n');

  const send = (channel: 'whatsapp' | 'email') => {
    if (!chosen.length) {
      toastHelpers.warning('Selecciona al menos 1 opción');
      return;
    }
    const encoded = encodeURIComponent(message);
    const url =
      channel === 'whatsapp'
        ? `https://wa.me/${status.contact.whatsapp}?text=${encoded}`
        : `mailto:${status.contact.email}?subject=${encodeURIComponent('Renovación de licencia Nova Furniture')}&body=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => {
        setSelected([]);
        onClose();
      }}
      title="Renovar licencia"
      description="Elige hasta 2 opciones y envía tu solicitud por WhatsApp o correo"
      size="lg"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50/50 dark:bg-primary-950/20 px-4 py-3 text-xs text-primary-900 dark:text-primary-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-semibold">
            <RefreshCw className="h-4 w-4" /> {selected.length} de 2 opciones seleccionadas
          </span>
          <span className="font-mono text-[11px] opacity-80">{status.device_code}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {plans.map((plan) => {
            const active = selected.includes(plan.id);
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => toggle(plan.id)}
                className={`relative flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-all ${
                  active
                    ? 'border-primary-700 bg-primary-50/70 dark:bg-primary-950/30 shadow-sm'
                    : 'border-neutral-200 dark:border-neutral-700 hover:border-primary-300'
                }`}
              >
                <span
                  className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border ${
                    active
                      ? 'border-primary-700 bg-primary-700 text-white'
                      : 'border-neutral-300 dark:border-neutral-600'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                </span>
                <p className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100 pr-6">
                  {plan.name}
                </p>
                <p className="mt-1 text-lg font-black tabular-nums text-primary-700 dark:text-primary-300">
                  {formatMoney(plan.price)}
                </p>
                <p className="mt-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                  {plan.includes}
                </p>
                {plan.detail && (
                  <p className="mt-1 text-[11px] font-medium text-primary-700 dark:text-primary-400">
                    {plan.detail}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {chosen.length > 0 && (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Mensaje listo para enviar
              </p>
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(message).then(() => toastHelpers.success('Mensaje copiado'))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:underline"
              >
                <Copy className="h-3 w-3" /> Copiar
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
              {message}
            </pre>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!chosen.length}
            leftIcon={<Mail className="h-4 w-4" />}
            onClick={() => send('email')}
          >
            Enviar por correo
          </Button>
          <Button
            type="button"
            disabled={!chosen.length}
            leftIcon={<MessageCircle className="h-4 w-4" />}
            onClick={() => send('whatsapp')}
          >
            Enviar por WhatsApp
          </Button>
        </div>
      </div>
    </Modal>
  );
}

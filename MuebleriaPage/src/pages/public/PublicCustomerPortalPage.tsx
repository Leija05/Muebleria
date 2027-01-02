import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BrandLogo } from '@components/ui/BrandLogo';
import { Badge, Card, CardContent, CardHeader } from '@components/ui';
import { getApiBaseUrl } from '@lib/api';
import { day, formatFolio, mxn } from '@lib/utils/format';
import { buildWhatsAppUrl } from '@lib/utils/whatsapp';
import { AlertTriangle, CheckCircle2, CreditCard, MessageCircle, PackageCheck, Receipt } from 'lucide-react';

interface PublicAccountPayload {
  business: {
    name: string;
    address: string;
    city: string;
    phone: string;
    whatsapp_prefix: string;
    public_catalog_url?: string;
    schedule_hours?: string;
  };
  account: {
    sale_id: number;
    day: string;
    type: 'contado' | 'credito' | 'apartado';
    status: string;
    customer_name: string;
    total: number;
    discount: number;
    down_payment: number;
    paid: number;
    refunded: number;
    balance: number;
    overdue: number;
    days_overdue: number;
    late_fee: number;
    late_fee_condoned: boolean;
    frequency?: string | null;
    num_payments?: number | null;
    apartado_due_date?: string | null;
    items: { name: string; sku: string; qty: number; unit_price: number }[];
    payments: { id: number; day: string; amount: number; method: string; concept: string }[];
    installments: { number: number; due_date: string; amount: number; paid: number }[];
    deliveries: {
      id: number;
      scheduled_date?: string | null;
      status: string;
      route?: string | null;
      received_by?: string | null;
    }[];
  };
}

export function PublicCustomerPortalPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<PublicAccountPayload | null>(null);

  useEffect(() => {
    if (!token) {
      setError('Enlace incompleto.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    const base = getApiBaseUrl();
    fetch(`${base}/public/account/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? 'No se pudo consultar este estado de cuenta');
        }
        return (await res.json()) as PublicAccountPayload;
      })
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error consultando cuenta');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const biz = data?.business;
  const acct = data?.account;
  const effectivePaid = acct ? Math.max(0, acct.paid - acct.refunded) : 0;
  const progressPct = acct && acct.total > 0 ? Math.min(100, Math.round((effectivePaid / acct.total) * 100)) : 0;
  const waHref =
    biz && acct
      ? buildWhatsAppUrl(
          biz.phone,
          `Hola ${biz.name}, consulto mi estado de cuenta #${formatFolio(acct.sale_id)} (${acct.customer_name}). Saldo actual: ${mxn(acct.balance)}.`,
          biz.whatsapp_prefix || '52'
        )
      : null;

  return (
    <div className="min-h-screen bg-[#f8f5f0] dark:bg-[#191512] text-neutral-900 dark:text-neutral-100">
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 dark:border-neutral-800 bg-white/90 dark:bg-[#191512]/90 backdrop-blur px-4 sm:px-8 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <p className="text-sm font-extrabold tracking-tight">{biz?.name ?? 'Portal de Cliente'}</p>
              <p className="text-xs text-neutral-500">
                {biz ? `${biz.address}, ${biz.city} · Tel. ${biz.phone}` : 'Estado de cuenta en tiempo real'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/catalogo" className="text-xs font-semibold text-primary-700 dark:text-primary-300 hover:underline">
              Ver catálogo 3D
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Reportar pago / Dudas
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-6 space-y-5">
        {loading ? (
          <Card padding="lg">
            <p className="text-center text-sm text-neutral-500 py-10">Consultando estado de cuenta...</p>
          </Card>
        ) : error || !acct ? (
          <Card padding="lg">
            <p className="text-center text-sm text-error-DEFAULT py-10">{error || 'Cuenta no encontrada'}</p>
          </Card>
        ) : (
          <>
            <Card padding="lg">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-neutral-500">
                    Folio #{formatFolio(acct.sale_id)} · Compra del {day(acct.day)}
                  </p>
                  <h1 className="text-2xl font-extrabold mt-1">{acct.customer_name}</h1>
                  <p className="text-sm text-neutral-500 mt-1">
                    Modalidad: <strong className="capitalize">{acct.type}</strong>
                    {acct.frequency ? ` · Abonos ${acct.frequency}es (${acct.num_payments ?? 0})` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={acct.status === 'liquidada' ? 'success' : acct.status === 'cancelada' ? 'error' : 'info'} size="sm" dot>
                    {acct.status}
                  </Badge>
                  {acct.overdue > 0 && (
                    <Badge variant="error" size="sm">
                      <AlertTriangle className="h-3.5 w-3.5 mr-1 inline" />
                      Atraso: {mxn(acct.overdue)}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <p className="text-xs text-neutral-500">Total</p>
                  <p className="text-lg font-bold tabular-nums">{mxn(acct.total)}</p>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <p className="text-xs text-neutral-500">Abonado</p>
                  <p className="text-lg font-bold text-emerald-600 tabular-nums">{mxn(effectivePaid)}</p>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <p className="text-xs text-neutral-500">Saldo pendiente</p>
                  <p className="text-lg font-bold text-primary-700 dark:text-primary-300 tabular-nums">{mxn(acct.balance)}</p>
                </div>
                <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-3">
                  <p className="text-xs text-neutral-500">Avance</p>
                  <p className="text-lg font-bold tabular-nums">{progressPct}%</p>
                </div>
              </div>

              <div className="mt-4">
                <div className="h-2.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${progressPct}%` }} />
                </div>
                {acct.late_fee > 0 && !acct.late_fee_condoned && (
                  <p className="text-xs text-error-DEFAULT mt-2">
                    Incluye recargo por mora estimado de {mxn(acct.late_fee)} ({acct.days_overdue} días de atraso).
                  </p>
                )}
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card>
                <CardHeader title="Artículos adquiridos" action={<Receipt className="h-4 w-4 text-neutral-400" />} />
                <CardContent className="space-y-2">
                  {acct.items.map((item, idx) => (
                    <div key={`${item.sku}-${idx}`} className="flex items-center justify-between text-sm py-1.5 border-b border-neutral-100 dark:border-neutral-800 last:border-0">
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="text-xs text-neutral-500">SKU {item.sku} · Cant. {item.qty}</p>
                      </div>
                      <span className="font-semibold tabular-nums">{mxn(item.unit_price * item.qty)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader title="Entregas programadas" action={<PackageCheck className="h-4 w-4 text-neutral-400" />} />
                <CardContent className="space-y-2">
                  {acct.deliveries.length === 0 ? (
                    <p className="text-sm text-neutral-500">Sin entregas programadas todavía.</p>
                  ) : (
                    acct.deliveries.map((d) => (
                      <div key={d.id} className="flex items-center justify-between text-sm py-1.5 border-b border-neutral-100 dark:border-neutral-800 last:border-0">
                        <div>
                          <p className="font-semibold">Envío #{d.id}{d.route ? ` · ${d.route}` : ''}</p>
                          <p className="text-xs text-neutral-500">
                            {d.scheduled_date ? `Programada: ${day(d.scheduled_date)}` : 'Por programar'}
                            {d.received_by ? ` · Recibió ${d.received_by}` : ''}
                          </p>
                        </div>
                        <Badge variant={d.status === 'entregada' ? 'success' : d.status === 'en_ruta' ? 'warning' : 'info'} size="sm">
                          {d.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            {acct.installments.length > 0 && (
              <Card>
                <CardHeader title="Calendario de abonos" action={<CreditCard className="h-4 w-4 text-neutral-400" />} />
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {acct.installments.map((inst) => {
                    const done = inst.paid >= inst.amount;
                    return (
                      <div
                        key={inst.number}
                        className={`rounded-xl border p-3 text-xs flex items-center justify-between ${
                          done
                            ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800'
                            : 'border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        <div>
                          <p className="font-bold">Pago #{inst.number}</p>
                          <p className="text-neutral-500">Vence {day(inst.due_date)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold tabular-nums">{mxn(inst.amount)}</p>
                          <p className={done ? 'text-emerald-600 font-semibold' : 'text-neutral-500'}>
                            {done ? 'Cubierto' : `Cubierto: ${mxn(inst.paid)}`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader title="Historial de abonos registrados" action={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} />
              <CardContent className="space-y-2">
                {acct.payments.length === 0 ? (
                  <p className="text-sm text-neutral-500">No hay pagos registrados aún.</p>
                ) : (
                  acct.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-sm py-1.5 border-b border-neutral-100 dark:border-neutral-800 last:border-0">
                      <div>
                        <p className="font-semibold capitalize">{p.concept}</p>
                        <p className="text-xs text-neutral-500">
                          {day(p.day)} · {p.method} · Recibo #{p.id}
                        </p>
                      </div>
                      <span className="font-bold text-emerald-600 tabular-nums">{mxn(p.amount)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {biz && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 pt-2">
                <span>
                  {biz.name} · {biz.schedule_hours ?? 'Lunes a Sábado 10:00 a 20:00 hrs'}
                </span>
                {waHref && (
                  <a href={waHref} target="_blank" rel="noreferrer" className="font-semibold text-primary-700 hover:underline">
                    ¿Ya realizaste tu pago? Envíanos tu comprobante por WhatsApp →
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

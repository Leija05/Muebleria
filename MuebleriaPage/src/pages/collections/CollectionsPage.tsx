import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  CardHeader,
  Table,
  Button,
  Modal,
  FormField,
  KpiCard,
  QueryErrorState,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { useOverduePayments, usePendingPayments, useCapturePendingPayment, useDismissPendingPayment, useSettings } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, dayTime, formatFolio, mxn } from '@lib/utils/format';
import { buildWhatsAppUrl, formatOverdueWhatsApp, formatStatementWhatsApp } from '@lib/utils/whatsapp';
import { PAYMENT_METHODS, type Role } from '@lib/utils/constants';
import { api } from '@lib/api';
import type { PendingPaymentRecord, SaleSummary } from '@lib/types';
import { Check, X, BellRing, AlertTriangle, DollarSign, Phone, MessageCircle, CalendarClock, Copy } from 'lucide-react';
import { SuccessCelebration } from '@components/ui/SuccessCelebration';

export function CollectionsPage() {
  const [celebration, setCelebration] = useState<{ title: string; detail?: string; amount?: string } | null>(null);
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const canDismiss = userRole === 'admin' || userRole === 'cobrador';

  const [collectionFilter, setCollectionFilter] = useState<'overdue' | 'promises_today' | 'all'>('overdue');
  const { data: pending = [], isLoading: loadingPending, isError: errPending, error: errPendingObj, refetch: refetchPending } = usePendingPayments();
  const { data: overdue = [], isLoading: loadingOverdue, isError: errOverdue, error: errOverdueObj, refetch: refetchOverdue } = useOverduePayments(collectionFilter);
  const { data: settings } = useSettings();
  const capturePayment = useCapturePendingPayment();
  const dismissPayment = useDismissPendingPayment();

  const [capturing, setCapturing] = useState<PendingPaymentRecord | null>(null);
  const [dismissing, setDismissing] = useState<PendingPaymentRecord | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [noteTarget, setNoteTarget] = useState<SaleSummary | null>(null);
  const [noteText, setNoteText] = useState('');
  const [promisedDate, setPromisedDate] = useState('');
  const [promisedAmount, setPromisedAmount] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const captureForm = useForm<{ amount: number; method: string }>({
    defaultValues: { method: 'efectivo' },
  });

  const totalOverdueAmount = useMemo(
    () => overdue.reduce((sum, s) => sum + s.overdue, 0),
    [overdue]
  );
  const promisesTodayCount = useMemo(
    () => overdue.filter((s) => s.promised_today).length,
    [overdue]
  );

  const handleSaveCollectionNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTarget || !noteText.trim()) return;
    setSavingNote(true);
    try {
      await api.post(`/sales/${noteTarget.id}/collection-note`, {
        note: noteText.trim(),
        promised_date: promisedDate || undefined,
        promised_amount: promisedAmount ? Number(promisedAmount) : undefined,
      });
      toastHelpers.success('Promesa / gestión de cobranza guardada');
      setNoteTarget(null);
      setNoteText('');
      setPromisedDate('');
      setPromisedAmount('');
      await refetchOverdue();
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la nota');
    } finally {
      setSavingNote(false);
    }
  };

  const openCaptureModal = (row: PendingPaymentRecord) => {
    setCapturing(row);
    captureForm.reset({
      amount: row.reported_amount ?? undefined,
      method: row.reported_method ?? 'efectivo',
    });
  };

  const handleCaptureSubmit = captureForm.handleSubmit(async (values) => {
    if (!capturing) return;
    try {
      const result = await capturePayment.mutateAsync({
        id: capturing.id,
        amount: Number(values.amount),
        method: values.method,
      });
      setCelebration(result.reconciled
        ? { title: 'Pago conciliado', detail: `La venta #${formatFolio(capturing.sale_id)} ya estaba liquidada; no se agregó otro cargo.`, amount: mxn(Number(values.amount)) }
        : { title: '¡Pago aplicado!', detail: `Venta #${formatFolio(capturing.sale_id)} · ${values.method}`, amount: mxn(Number(values.amount)) });
      setCapturing(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo capturar el pago');
    }
  });

  const handleDismissSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dismissing || !dismissReason.trim()) return;
    try {
      await dismissPayment.mutateAsync({ id: dismissing.id, reason: dismissReason.trim() });
      toastHelpers.info('Aviso descartado');
      setDismissing(null);
      setDismissReason('');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo descartar');
    }
  };

  const pendingColumns: Column<PendingPaymentRecord>[] = [
    {
      key: 'sale_id',
      header: 'Folio',
      cell: (r) => (
        <Link to={`/ventas/${r.sale_id}`} className="font-mono font-semibold text-primary-700 dark:text-primary-300 hover:underline">
          #{formatFolio(r.sale_id)}
        </Link>
      ),
    },
    { key: 'customer', header: 'Cliente', cell: (r) => <span className="font-medium">{r.customer ?? '—'}</span> },
    { key: 'driver', header: 'Repartidor', cell: (r) => r.driver ?? '—' },
    { key: 'delivered_at', header: 'Entregado', cell: (r) => dayTime(r.delivered_at) },
    {
      key: 'reported_amount',
      header: 'Monto avisado',
      align: 'right',
      cell: (r) =>
        r.reported_amount ? (
          <span className="tabular-nums font-semibold">{mxn(r.reported_amount)}</span>
        ) : (
          <span className="text-neutral-400 text-xs">No lo anotó</span>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="xs" leftIcon={<Check className="h-3.5 w-3.5" />} onClick={() => openCaptureModal(r)}>
            Capturar
          </Button>
          {canDismiss && (
            <Button type="button" size="xs" variant="danger" leftIcon={<X className="h-3.5 w-3.5" />} onClick={() => setDismissing(r)}>
              Descartar
            </Button>
          )}
        </div>
      ),
    },
  ];

  const overdueColumns: Column<SaleSummary>[] = [
    {
      key: 'id',
      header: 'Folio',
      cell: (r) => (
        <Link to={`/ventas/${r.id}`} className="font-mono font-semibold text-primary-700 dark:text-primary-300 hover:underline">
          #{formatFolio(r.id)}
        </Link>
      ),
    },
    { key: 'customer', header: 'Cliente', cell: (r) => <span className="font-medium">{r.customer ?? '—'}</span> },
    {
      key: 'phone',
      header: 'Teléfono',
      cell: (r) =>
        r.phone ? (
          <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:text-primary-700">
            <Phone className="h-3.5 w-3.5 text-neutral-400" />
            {r.phone}
          </a>
        ) : (
          '—'
        ),
    },
    {
      key: 'overdue',
      header: 'Atraso / Moratorio',
      align: 'right',
      sortable: true,
      cell: (r) => (
        <div className="text-right">
          <span className="tabular-nums font-bold text-error-DEFAULT">{mxn(r.overdue)}</span>
          {(r.days_overdue ?? 0) > 0 && (
            <span className="block text-[11px] text-neutral-500">
              {r.days_overdue}d atraso{(r.late_fee ?? 0) > 0 ? ` · +${mxn(r.late_fee)} mora` : ''}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'promised_date',
      header: 'Promesa / Gestión',
      cell: (r) =>
        r.promised_date ? (
          <div className="text-xs">
            <span className={`inline-flex items-center gap-1 font-semibold ${r.promised_today ? 'text-amber-600 dark:text-amber-300' : 'text-neutral-700 dark:text-neutral-300'}`}>
              <CalendarClock className="h-3.5 w-3.5" />
              {r.promised_today ? 'Hoy' : day(r.promised_date)}
              {r.promised_amount ? ` · ${mxn(r.promised_amount)}` : ''}
            </span>
            {r.latest_collection_note?.note && (
              <p className="text-[11px] text-neutral-500 truncate max-w-[190px]">{r.latest_collection_note.note}</p>
            )}
          </div>
        ) : (
          <span className="text-xs text-neutral-400">Sin promesa</span>
        ),
    },
    {
      key: 'balance',
      header: 'Saldo total',
      align: 'right',
      sortable: true,
      cell: (r) => <span className="tabular-nums">{mxn(r.balance)}</span>,
    },
    {
      key: 'whatsapp',
      header: 'Acciones',
      align: 'right',
      cell: (r) => {
        const url = buildWhatsAppUrl(
          r.phone,
          formatOverdueWhatsApp(r, settings?.name ?? 'Mueblería'),
          settings?.whatsapp_prefix ?? '52'
        );
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                setNoteTarget(r);
                setNoteText('');
                setPromisedDate(r.promised_date ?? '');
                setPromisedAmount(r.promised_amount ? String(r.promised_amount) : '');
              }}
            >
              Promesa
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              title="Copiar estado de cuenta"
              onClick={() => {
                const msg = formatStatementWhatsApp(r, settings?.name ?? 'Mueblería');
                void navigator.clipboard?.writeText(msg);
                toastHelpers.success('Estado de cuenta copiado');
              }}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-success-bg text-success-dark dark:bg-success-bgDark dark:text-success-light hover:opacity-90"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Recordar
              </a>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Cobranza" description="Confirmación de avisos de repartidores y cuentas vencidas" />

      {(errPending || errOverdue) && (
        <QueryErrorState
          title="No se pudo cargar la cobranza"
          error={errPendingObj ?? errOverdueObj}
          onRetry={() => {
            void refetchPending();
            void refetchOverdue();
          }}
        />
      )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="Avisos por capturar" value={pending.length} icon={BellRing} tone={pending.length > 0 ? 'warning' : 'neutral'} loading={loadingPending} />
          <KpiCard label="Promesas para hoy" value={promisesTodayCount} icon={CalendarClock} tone={promisesTodayCount > 0 ? 'warning' : 'neutral'} loading={loadingOverdue} />
          <KpiCard label="Cuentas con atraso" value={overdue.length} icon={AlertTriangle} tone={overdue.length > 0 ? 'error' : 'neutral'} loading={loadingOverdue} />
          <KpiCard label="Monto total vencido" value={mxn(totalOverdueAmount)} icon={DollarSign} tone={totalOverdueAmount > 0 ? 'error' : 'success'} loading={loadingOverdue} />
        </div>

        <Card>
          <CardHeader title="Pagos por capturar" description="Avisos enviados desde entregas pendientes de confirmar en oficina" />
          <CardContent>
            <Table
              columns={pendingColumns}
              data={pending}
              keyExtractor={(r) => String(r.id)}
              loading={loadingPending}
              emptyMessage="Sin avisos pendientes de repartidores"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Cobranza atrasada y promesas"
            description="Cuentas activas con cuotas vencidas o promesas de pago registradas"
            action={
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'overdue', label: 'Vencidas' },
                    { id: 'promises_today', label: 'Promesas hoy' },
                    { id: 'all', label: 'Todas con gestión' },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    type="button"
                    size="xs"
                    variant={collectionFilter === opt.id ? 'primary' : 'outline'}
                    onClick={() => setCollectionFilter(opt.id)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            }
          />
          <CardContent>
            <Table
              columns={overdueColumns}
              data={overdue}
              keyExtractor={(r) => String(r.id)}
              loading={loadingOverdue}
              sortable
              emptyMessage="Excelente: no hay cuentas en esta vista"
            />
          </CardContent>
        </Card>

        <Modal isOpen={Boolean(noteTarget)} onClose={() => setNoteTarget(null)} title={`Registrar gestión · Folio #${formatFolio(noteTarget?.id)}`} size="sm">
          <form onSubmit={(e) => void handleSaveCollectionNote(e)} className="space-y-4">
            <p className="text-xs text-neutral-500">
              Cliente: <strong>{noteTarget?.customer}</strong> · Saldo vencido: <strong className="text-error-DEFAULT">{mxn(noteTarget?.overdue)}</strong>
            </p>
            <div>
              <label htmlFor="collection-note-text" className="block text-sm font-medium mb-1">
                Resultado de llamada / visita <span className="text-error-DEFAULT">*</span>
              </label>
              <textarea
                id="collection-note-text"
                required
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Ej. Prometió liquidar el viernes por la tarde"
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="collection-promise-date" className="block text-xs font-medium mb-1">Fecha promesa</label>
                <input
                  id="collection-promise-date"
                  type="date"
                  value={promisedDate}
                  onChange={(e) => setPromisedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                />
              </div>
              <div>
                <label htmlFor="collection-promise-amount" className="block text-xs font-medium mb-1">Monto promesa ($)</label>
                <input
                  id="collection-promise-amount"
                  type="number"
                  min={1}
                  step={0.01}
                  value={promisedAmount}
                  onChange={(e) => setPromisedAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <Button type="button" variant="secondary" onClick={() => setNoteTarget(null)}>Cancelar</Button>
              <Button type="submit" loading={savingNote}>Guardar gestión</Button>
            </div>
          </form>
        </Modal>

        <Modal isOpen={Boolean(capturing)} onClose={() => setCapturing(null)} title="Capturar pago recibido" size="sm">
          <form onSubmit={(e) => void handleCaptureSubmit(e)} className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Folio <strong className="font-mono">#{formatFolio(capturing?.sale_id)}</strong> · Cliente: <strong>{capturing?.customer}</strong>
            </p>
            <FormField control={captureForm.control} name="amount" label="Monto realmente recibido ($)" type="number" step={0.01} min={0.01} required />
            <FormField
              control={captureForm.control}
              name="method"
              label="Forma de pago"
              type="select"
              options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
              required
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <Button type="button" variant="secondary" onClick={() => setCapturing(null)}>
                Cancelar
              </Button>
              <Button type="submit" leftIcon={<Check className="h-4 w-4" />} loading={capturePayment.isPending}>
                Confirmar pago
              </Button>
            </div>
          </form>
        </Modal>

        <Modal isOpen={Boolean(dismissing)} onClose={() => setDismissing(null)} title="Descartar aviso de pago" size="sm">
          <form onSubmit={(e) => void handleDismissSubmit(e)} className="space-y-4">
            <p className="text-sm text-neutral-500">
              Folio <strong className="font-mono">#{formatFolio(dismissing?.sale_id)}</strong> · Repartidor: <strong>{dismissing?.driver}</strong>
            </p>
            <div>
              <label htmlFor="dismiss-reason" className="block text-sm font-medium mb-1">
                Motivo del descarte <span className="text-error-DEFAULT">*</span>
              </label>
              <textarea
                id="dismiss-reason"
                required
                rows={3}
                value={dismissReason}
                onChange={(e) => setDismissReason(e.target.value)}
                placeholder="Ej. El repartidor marcó por error"
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <Button type="button" variant="secondary" onClick={() => setDismissing(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="danger" loading={dismissPayment.isPending}>
                Descartar
              </Button>
            </div>
          </form>
        </Modal>
        {celebration && <SuccessCelebration {...celebration} onDone={() => setCelebration(null)} />}
      </div>
      );
}

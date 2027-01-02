import { useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout/PageHeader';
import {
  Card,
  CardContent,
  CardHeader,
  Badge,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  Button,
  Modal,
  KpiCard,
  FormField,
  SkeletonCard,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PrintDocs } from '@components/print/PrintDocs';
import { SuccessCelebration } from '@components/ui/SuccessCelebration';
import {
  useAddCollectionNote,
  useCancelSale,
  useCaptureSalePayment,
  useCondoneLateFee,
  useConvertApartado,
  useCreateDelivery,
  useCreateWarranty,
  useRestructureSale,
  useReturnSaleItems,
  useSale,
  useSettings,
  useUsers,
  useVoidPayment,
} from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { compressImageToDataUrl, day, formatFolio, mxn, todayMatamorosIso } from '@lib/utils/format';
import { buildWhatsAppUrl, formatSaleWhatsApp } from '@lib/utils/whatsapp';
import { FREQUENCIES, PAYMENT_METHODS, type Frequency, type Role } from '@lib/utils/constants';
import type {
  SaleDeliverySummary,
  SaleInstallmentRecord,
  SaleItemRecord,
  SalePaymentRecord,
} from '@lib/types';
import {
  ArrowLeft,
  RotateCcw,
  Truck,
  Shield,
  FileText,
  DollarSign,
  Plus,
  Printer,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  Calendar,
  FileDown,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { downloadSaleDocumentPdf } from '@lib/utils/docPdf';
import { printCleanSheet } from '@lib/utils/print';
import { api } from '@lib/api';

export function SaleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const isAdmin = userRole === 'admin';
  const canCapturePayment = isAdmin || userRole === 'vendedor' || userRole === 'cobrador';
  const canScheduleDelivery = isAdmin || userRole === 'vendedor' || userRole === 'bodega';
  const canReportWarranty = isAdmin || userRole === 'vendedor' || userRole === 'bodega';
  const canReturnItems = isAdmin || userRole === 'vendedor' || userRole === 'cobrador' || userRole === 'bodega';

  const { data: sale, isLoading, isError, error } = useSale(id);
  const { data: settings } = useSettings();
  const { data: users = [] } = useUsers(canScheduleDelivery);

  const capturePayment = useCaptureSalePayment(id ?? '');
  const voidPayment = useVoidPayment();
  const cancelSale = useCancelSale(id ?? '');
  const createDelivery = useCreateDelivery();
  const createWarranty = useCreateWarranty();
  const addCollectionNote = useAddCollectionNote(id ?? '');
  const condoneLateFee = useCondoneLateFee(id ?? '');
  const convertApartado = useConvertApartado(id ?? '');
  const restructureSale = useRestructureSale(id ?? '');

  const [activeTab, setActiveTab] = useState('detalle');
  const [selectedDoc, setSelectedDoc] = useState('nota');
  const [collectionNoteText, setCollectionNoteText] = useState('');
  const [promisedDate, setPromisedDate] = useState('');
  const [promisedAmount, setPromisedAmount] = useState('');
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertType, setConvertType] = useState<'contado' | 'credito'>('contado');
  const [convertPayments, setConvertPayments] = useState(12);
  const [convertFreq, setConvertFreq] = useState<Frequency>('quincenal');
  const [showRestructureModal, setShowRestructureModal] = useState(false);
  const [restructurePayments, setRestructurePayments] = useState(8);
  const [restructureFreq, setRestructureFreq] = useState<Frequency>('quincenal');
  const [restructureNote, setRestructureNote] = useState('');
  const [restructureCondone, setRestructureCondone] = useState(true);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [celebration, setCelebration] = useState<{ title: string; detail?: string; amount?: string } | null>(null);
  const [voidTarget, setVoidTarget] = useState<SalePaymentRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [showWarrantyModal, setShowWarrantyModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);

  const paymentForm = useForm<{ amount: number; method: string }>({
    defaultValues: { method: 'efectivo' },
  });
  const cancelForm = useForm<{ reason: string; refund: number; method: string }>({
    defaultValues: { refund: 0, method: 'efectivo' },
  });
  const deliveryForm = useForm<{
    scheduled_date: string;
    driver_id: string;
    route: string;
    stop_order: number;
    notes: string;
    collect_on_delivery: boolean;
    amount_to_collect: string;
  }>({
    defaultValues: {
      scheduled_date: todayMatamorosIso(),
      driver_id: '',
      route: '',
      stop_order: 1,
      notes: '',
      collect_on_delivery: false,
      amount_to_collect: '',
    },
  });
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<number, number>>({});
  const warrantyForm = useForm<{ sale_item_id: string; issue: string }>();
  const returnForm = useForm<{
    reason: string;
    condition: 'vendible' | 'dañada';
    sale_item_id: number;
    qty: number;
    proof_photo: string;
    refund?: number;
    method?: string;
  }>({ defaultValues: { condition: 'vendible', qty: 1, method: 'efectivo', refund: 0 } });
  const [returnPhoto, setReturnPhoto] = useState('');
  const [returnQuantities, setReturnQuantities] = useState<Record<number, number>>({});
  const [photoPreview, setPhotoPreview] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const returnMutation = useReturnSaleItems(id ?? '');

  const drivers = useMemo(
    () => users.filter((u) => u.role === 'repartidor' && u.active),
    [users]
  );
  const pendingItems = useMemo(
    () => (sale?.items ?? []).filter((item) => item.delivered_qty < item.qty),
    [sale]
  );
  const deliveredItems = useMemo(
    () => (sale?.items ?? []).filter((item) => item.delivered_qty > 0),
    [sale]
  );
  const returnableItems = useMemo(
    () =>
      (sale?.items ?? []).map((item) => ({
        ...item,
        returnable_qty: Math.max(0, (item.delivered_qty ?? 0) - (item.returned_qty ?? 0)),
      })).filter((item) => item.returnable_qty > 0),
    [sale]
  );

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (isError || !sale) {
    return (
      <Card>
        <div className="text-center py-10 space-y-3">
          <AlertTriangle className="h-8 w-8 text-error-DEFAULT mx-auto" />
          <p className="font-semibold text-neutral-900 dark:text-neutral-100">No se encontró la venta</p>
          <p className="text-sm text-neutral-500">{error?.message}</p>
          <Button type="button" variant="outline" onClick={() => navigate('/ventas')}>
            Volver a ventas
          </Button>
        </div>
      </Card>
    );
  }

  const tabs = [
    { value: 'detalle', label: 'Detalle', icon: FileText },
    { value: 'pagos', label: `Pagos (${sale.payments.length})`, icon: DollarSign },
    { value: 'entregas', label: `Entregas (${sale.deliveries.length})`, icon: Truck },
    { value: 'garantias', label: 'Garantías', icon: Shield },
    { value: 'docs', label: 'Documentos', icon: Printer },
  ];

  const handlePaymentSubmit = paymentForm.handleSubmit(async (values) => {
    try {
      await capturePayment.mutateAsync({ amount: Number(values.amount), method: values.method });
      setCelebration({ title: '¡Pago registrado!', detail: `Venta #${formatFolio(sale?.id)} · ${values.method}`, amount: mxn(Number(values.amount)) });
      paymentForm.reset({ method: 'efectivo' });
      setShowPaymentModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'Error al registrar pago');
    }
  });

  const handleVoidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    try {
      await voidPayment.mutateAsync({ paymentId: voidTarget.id, reason: voidReason.trim() });
      toastHelpers.success('Pago anulado');
      setVoidTarget(null);
      setVoidReason('');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo anular el pago');
    }
  };

  const handleCancelSubmit = cancelForm.handleSubmit(async (values) => {
    try {
      await cancelSale.mutateAsync({
        reason: values.reason,
        refund: Number(values.refund || 0),
        method: values.method,
      });
      toastHelpers.success('Venta cancelada');
      setShowCancelModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo cancelar la venta');
    }
  });

  const handleReturnSubmit = returnForm.handleSubmit(async (values) => {
    const selected = returnableItems.find((item) => item.id === Number(values.sale_item_id));
    if (!selected) {
      toastHelpers.warning('Selecciona una pieza entregada');
      return;
    }
    const qty = Number(values.qty ?? returnQuantities[selected.id] ?? 1);
    if (qty > selected.returnable_qty) {
      toastHelpers.warning(`Solo se pueden devolver ${selected.returnable_qty} pieza(s) de este artículo`);
      return;
    }
    if (!values.proof_photo) {
      toastHelpers.warning('La foto de prueba es obligatoria');
      return;
    }
    try {
      await returnMutation.mutateAsync({
        sale_item_id: selected.id,
        qty,
        reason: values.reason,
        condition: values.condition,
        proof_photo: values.proof_photo,
        refund: Number(values.refund ?? 0),
        method: values.method,
      });
      toastHelpers.success('Devolución registrada');
      setShowReturnModal(false);
      setReturnPhoto('');
      setPhotoPreview('');
      returnForm.reset({ condition: 'vendible', qty: 1, method: 'efectivo', refund: 0 });
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar la devolución');
    }
  });

  const handleReturnPhoto = (file?: File) => {
    if (!file) return;
    void compressImageToDataUrl(file, 800, 0.8)
      .then((data) => {
        setReturnPhoto(data);
        setPhotoPreview(data);
        returnForm.setValue('proof_photo', data, { shouldValidate: true });
      })
      .catch(() => {
        toastHelpers.error('No se pudo procesar la foto seleccionada');
      });
  };

  const openDeliveryModal = () => {
    const initialQty: Record<number, number> = {};
    pendingItems.forEach((item) => {
      initialQty[item.id] = item.qty - item.delivered_qty;
    });
    setDeliveryQuantities(initialQty);
    deliveryForm.setValue('collect_on_delivery', false);
    deliveryForm.setValue('amount_to_collect', sale.balance > 0 ? String(sale.balance) : '0');
    setShowDeliveryModal(true);
  };

  const handleDeliverySubmit = deliveryForm.handleSubmit(async (values) => {
    const items = pendingItems
      .map((item) => ({ sale_item_id: item.id, qty: Number(deliveryQuantities[item.id] ?? 0) }))
      .filter((x) => x.qty > 0);
    if (items.length === 0) {
      toastHelpers.warning('Indica al menos un producto a entregar');
      return;
    }
    const wantsCollect = sale.balance > 0 && Boolean(values.collect_on_delivery);
    const collectAmt = wantsCollect ? Number(values.amount_to_collect || sale.balance) : 0;
    if (wantsCollect && (collectAmt <= 0 || collectAmt > sale.balance)) {
      toastHelpers.warning(`El cobro al entregar debe estar entre $0.01 y ${mxn(sale.balance)}`);
      return;
    }
    try {
      await createDelivery.mutateAsync({
        sale_id: sale.id,
        scheduled_date: values.scheduled_date,
        driver_id: values.driver_id ? Number(values.driver_id) : undefined,
        route: values.route || undefined,
        stop_order: Number(values.stop_order || 1),
        notes: values.notes || undefined,
        collect_on_delivery: wantsCollect,
        amount_to_collect: wantsCollect ? collectAmt : 0,
        items,
      });
      toastHelpers.success('Entrega programada');
      setShowDeliveryModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo programar la entrega');
    }
  });

  const handleWarrantySubmit = warrantyForm.handleSubmit(async (values) => {
    try {
      await createWarranty.mutateAsync({
        sale_item_id: Number(values.sale_item_id),
        issue: values.issue,
      });
      toastHelpers.success('Garantía registrada');
      warrantyForm.reset();
      setShowWarrantyModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo reportar la garantía');
    }
  });

  const itemColumns: Column<SaleItemRecord>[] = [
    {
      key: 'name',
      header: 'Producto',
      cell: (r) => (
        <div>
          <p className="font-medium text-neutral-900 dark:text-neutral-100">{r.name}</p>
          <p className="text-xs font-mono text-neutral-500">{r.sku}</p>
          {r.return_reason && (
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="error" size="sm">Devuelta: {r.return_reason}</Badge>
              {r.return_photo && (
                <button
                  type="button"
                  onClick={() => setPhotoPreview(r.return_photo ?? '')}
                  className="shrink-0"
                  title="Ver foto de evidencia"
                >
                  <img src={r.return_photo} alt="Evidencia de devolución" className="h-8 w-8 rounded object-cover border border-neutral-300" />
                </button>
              )}
            </div>
          )}
        </div>
      ),
    },
    { key: 'qty', header: 'Cantidad', align: 'center', accessor: 'qty' },
    { key: 'unit_price', header: 'Precio unit.', align: 'right', cell: (r) => <span className="tabular-nums">{mxn(r.unit_price)}</span> },
    { key: 'subtotal', header: 'Importe', align: 'right', cell: (r) => <span className="tabular-nums font-medium">{mxn(r.unit_price * r.qty)}</span> },
    {
      key: 'delivered_qty',
      header: 'Entregado',
      align: 'center',
      cell: (r) => (
        <Badge variant={r.delivered_qty >= r.qty ? 'success' : r.delivered_qty > 0 ? 'warning' : 'neutral'} size="sm">
          {r.delivered_qty} / {r.qty}
        </Badge>
      ),
    },
  ];

  const paymentColumns: Column<SalePaymentRecord>[] = [
    { key: 'id', header: 'Recibo', cell: (r) => <span className="font-mono">#{r.id}</span> },
    { key: 'created_at', header: 'Fecha', cell: (r) => day(r.created_at) },
    { key: 'concept', header: 'Concepto', accessor: 'concept' },
    { key: 'method', header: 'Forma', cell: (r) => <Badge variant="neutral" size="sm">{r.method}</Badge> },
    {
      key: 'amount',
      header: 'Monto',
      align: 'right',
      cell: (r) => (
        <span className={r.voided ? 'line-through text-neutral-400 tabular-nums' : 'font-semibold tabular-nums'}>
          {mxn(r.amount)}
        </span>
      ),
    },
    { key: 'user_name', header: 'Recibió', cell: (r) => r.user_name ?? '—' },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) =>
        r.voided ? (
          <Badge variant="error" size="sm">Anulado: {r.void_reason}</Badge>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            {sale?.type === 'credito' && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() =>
                  void api
                    .get<{ xml_rep: string }>(`/payments/${r.id}/rep-draft`)
                    .then((res) => {
                      const blob = new Blob([res.xml_rep], { type: 'application/xml' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `rep-20-recibo-${r.id}.xml`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                      toastHelpers.info('REP 2.0 XML generado');
                    })
                    .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar REP'))
                }
              >
                REP 2.0
              </Button>
            )}
            {isAdmin && (
              <Button type="button" variant="ghost" size="xs" className="text-error-DEFAULT" onClick={() => setVoidTarget(r)}>
                Anular
              </Button>
            )}
          </div>
        ),
    },
  ];

  const installmentColumns: Column<SaleInstallmentRecord>[] = [
    { key: 'number', header: '#', cell: (r) => <span className="font-mono">Pago {r.number}</span> },
    { key: 'due_date', header: 'Vence', cell: (r) => day(r.due_date) },
    { key: 'amount', header: 'Monto', align: 'right', cell: (r) => <span className="tabular-nums">{mxn(r.amount)}</span> },
    {
      key: 'paid',
      header: 'Cubierto',
      align: 'right',
      cell: (r) => {
        const covered = r.paid ?? 0;
        return (
          <Badge variant={covered >= r.amount ? 'success' : covered > 0 ? 'warning' : 'neutral'} size="sm">
            {mxn(covered)}
          </Badge>
        );
      },
    },
  ];

  const deliveryColumns: Column<SaleDeliverySummary>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono">#{r.id}</span> },
    { key: 'scheduled_date', header: 'Fecha', cell: (r) => day(r.scheduled_date) },
    { key: 'route', header: 'Ruta', cell: (r) => r.route ?? '—' },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => (
        <Badge
          variant={r.status === 'entregada' ? 'success' : r.status === 'en_ruta' ? 'warning' : r.status === 'fallida' ? 'error' : 'info'}
          size="sm"
          dot
        >
          {r.status}
        </Badge>
      ),
    },
    { key: 'received_by', header: 'Recibió', cell: (r) => r.received_by ?? '—' },
  ];

  return (
    <div className="space-y-6">
      <div className="print-hidden space-y-6">
        <PageHeader
          title={`Venta #${formatFolio(sale.id)}`}
          description={`${sale.customer ?? 'Cliente'} · ${day(sale.created_at)} · Vendió ${sale.seller ?? '—'}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/ventas')}>
                Volver
              </Button>
              {(() => {
                const wa = buildWhatsAppUrl(
                  sale.customerData?.phone ?? sale.phone,
                  formatSaleWhatsApp(sale, settings?.name ?? 'Mueblería'),
                  settings?.whatsapp_prefix ?? '52'
                );
                return wa ? (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-success-bg text-success-dark dark:bg-success-bgDark dark:text-success-light hover:opacity-90"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                ) : null;
              })()}
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<ExternalLink className="h-4 w-4" />}
                onClick={() =>
                  void api
                    .get<{ url: string; path: string }>(`/sales/${sale.id}/portal-link`)
                    .then(async (res) => {
                      const portalUrl =
                        res.url.startsWith('http')
                          ? res.url
                          : window.location.protocol !== 'file:'
                            ? `${window.location.origin}${res.path}`
                            : res.path;
                      if (navigator.clipboard) {
                        await navigator.clipboard.writeText(portalUrl).catch(() => undefined);
                      }
                      const waPortal = buildWhatsAppUrl(
                        sale.customerData?.phone ?? sale.phone,
                        `Hola ${sale.customer ?? ''}, aquí puedes consultar tu estado de cuenta #${formatFolio(sale.id)} en tiempo real: ${portalUrl}`,
                        settings?.whatsapp_prefix ?? '52'
                      );
                      toastHelpers.success('Enlace de portal cliente copiado al portapapeles');
                      if (waPortal) window.open(waPortal, '_blank', 'noopener,noreferrer');
                    })
                    .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar enlace del portal'))
                }
              >
                Portal cliente
              </Button>
              {sale.status === 'apartado' && canCapturePayment && (
                <Button type="button" size="sm" leftIcon={<CheckCircle2 className="h-4 w-4" />} onClick={() => setShowConvertModal(true)}>
                  Convertir apartado
                </Button>
              )}
              {sale.status === 'activa' && sale.type === 'credito' && sale.balance > 0 && isAdmin && (
                <Button type="button" variant="outline" size="sm" leftIcon={<Calendar className="h-4 w-4" />} onClick={() => setShowRestructureModal(true)}>
                  Reestructurar crédito
                </Button>
              )}
              {(sale.late_fee ?? 0) > 0 && !sale.late_fee_condoned && isAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void condoneLateFee
                      .mutateAsync({ reason: 'Condonación directa desde expediente de venta' })
                      .then(() => toastHelpers.success('Moratorio condonado'))
                      .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error'))
                  }
                  loading={condoneLateFee.isPending}
                >
                  Condonar moratorio ({mxn(sale.late_fee)})
                </Button>
              )}
              {sale.status !== 'cancelada' && isAdmin && (
                <Button type="button" variant="danger" size="sm" leftIcon={<Ban className="h-4 w-4" />} onClick={() => setShowCancelModal(true)}>
                  Cancelar venta
                </Button>
              )}
              {sale.status !== 'cancelada' && canReturnItems && returnableItems.length > 0 && (
                <Button type="button" variant="outline" size="sm" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => {
                  const initial: Record<number, number> = {};
                  returnableItems.forEach((item) => { initial[item.id] = item.returnable_qty; });
                  setReturnQuantities(initial);
                  if (returnableItems[0]) returnForm.setValue('sale_item_id', returnableItems[0].id);
                  setShowReturnModal(true);
                }}>
                  Devolver piezas
                </Button>
              )}
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={sale.status === 'liquidada' ? 'success' : sale.status === 'cancelada' ? 'error' : sale.status === 'apartado' ? 'warning' : 'info'} dot>
            {sale.status === 'liquidada' ? 'Liquidada' : sale.status === 'cancelada' ? 'Cancelada' : sale.status === 'apartado' ? 'Apartado' : 'Activa'}
          </Badge>
          {(() => {
            const tot = sale.total_qty ?? sale.items.reduce((acc, i) => acc + i.qty, 0);
            const del = sale.delivered_qty ?? sale.items.reduce((acc, i) => acc + i.delivered_qty, 0);
            const st = sale.delivery_status ?? (tot > 0 && del >= tot ? 'entregado' : del > 0 ? 'parcial' : 'pendiente');
            return (
              <Badge variant={st === 'entregado' ? 'success' : st === 'parcial' ? 'warning' : 'neutral'} dot>
                Entrega: {st === 'entregado' ? `Completa (${del}/${tot})` : st === 'parcial' ? `Parcial (${del}/${tot})` : `Pendiente (0/${tot})`}
              </Badge>
            );
          })()}
          <Badge variant="neutral">{sale.type === 'credito' ? 'Crédito' : sale.type === 'apartado' ? 'Apartado' : 'Contado'}</Badge>
          {sale.apartado_expires_at && sale.status === 'apartado' && (
            <Badge variant={sale.apartado_expired ? 'error' : 'warning'}>
              {sale.apartado_expired ? `Apartado vencido (${day(sale.apartado_expires_at)})` : `Apartado vence ${day(sale.apartado_expires_at)}`}
            </Badge>
          )}
          {(sale.late_fee ?? 0) > 0 && !sale.late_fee_condoned && (
            <Badge variant="error">Moratorio acumulado: {mxn(sale.late_fee)} ({sale.days_overdue ?? 0}d)</Badge>
          )}
          {sale.late_fee_condoned && <Badge variant="success">Moratorio condonado</Badge>}
          {sale.discount > 0 && <Badge variant="success">Descuento {mxn(sale.discount)}</Badge>}
          {(sale.refunded ?? 0) > 0 && <Badge variant="error">Reembolsado {mxn(sale.refunded)}</Badge>}
          {sale.cancel_reason && <Badge variant="error">Motivo: {sale.cancel_reason}</Badge>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard label="Total venta" value={mxn(sale.total)} icon={DollarSign} tone="primary" />
          <KpiCard label="Pagado a hoy" value={mxn(sale.paid)} icon={CheckCircle2} tone="success" />
          <KpiCard label="Saldo pendiente" value={mxn(sale.balance)} icon={Wallet} tone={sale.balance > 0 ? 'info' : 'neutral'} />
          <KpiCard label="Atraso" value={mxn(sale.overdue)} icon={AlertTriangle} tone={sale.overdue > 0 ? 'error' : 'neutral'} />
        </div>

        <Tabs defaultValue="detalle" value={activeTab} onChange={setActiveTab}>
          <TabsList>
            {tabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="flex items-center gap-2">
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="detalle" className="space-y-6">
            <Card>
              <CardHeader title="Información general" />
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-neutral-500">Cliente</p>
                    <p className="font-semibold">{sale.customerData?.name ?? sale.customer}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">Teléfono</p>
                    <p className="font-semibold">{sale.customerData?.phone ?? sale.phone ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">Domicilio</p>
                    <p className="font-medium">
                      {[sale.customerData?.address, sale.customerData?.neighborhood, sale.customerData?.city].filter(Boolean).join(', ') || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500">Plan</p>
                    <p className="font-medium">
                      {sale.type === 'credito' ? `${sale.num_payments ?? 0} pagos (${sale.frequency ?? '—'})` : 'Pago de contado'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader title="Artículos de la venta" />
              <CardContent>
                <Table columns={itemColumns} data={sale.items} keyExtractor={(r) => String(r.id)} />
              </CardContent>
            </Card>

            {sale.installments.length > 0 && (
              <Card>
                <CardHeader title="Calendario de pagos" description="Aplicación de abonos al plan de crédito" />
                <CardContent className="space-y-4">
                  <Table columns={installmentColumns} data={sale.installments} keyExtractor={(r) => String(r.number)} density="compact" />
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      Bitácora de cobranza y promesas de pago
                    </p>
                    {sale.collection_notes && sale.collection_notes.length > 0 && (
                      <div className="space-y-1.5">
                        {sale.collection_notes.map((cn, idx) => (
                          <div key={idx} className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 text-xs flex flex-wrap justify-between gap-2">
                            <span>
                              <strong>{cn.user_name ?? 'Gestor'}:</strong> {cn.note}
                              {cn.promised_date ? ` · Promesa: ${day(cn.promised_date)}` : ''}
                              {cn.promised_amount ? ` (${mxn(cn.promised_amount)})` : ''}
                            </span>
                            <span className="text-neutral-400">{day(cn.day)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {canCapturePayment && sale.status === 'activa' && (
                      <form
                        className="flex flex-wrap gap-2 items-center"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!collectionNoteText.trim()) return;
                          void addCollectionNote
                            .mutateAsync({
                              note: collectionNoteText.trim(),
                              promised_date: promisedDate || undefined,
                              promised_amount: promisedAmount ? Number(promisedAmount) : undefined,
                            })
                            .then(() => {
                              toastHelpers.success('Gestión de cobranza registrada');
                              setCollectionNoteText('');
                              setPromisedDate('');
                              setPromisedAmount('');
                            })
                            .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error'));
                        }}
                      >
                        <input
                          value={collectionNoteText}
                          onChange={(e) => setCollectionNoteText(e.target.value)}
                          placeholder="Registrar llamada / promesa de pago..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                        <input
                          type="date"
                          value={promisedDate}
                          onChange={(e) => setPromisedDate(e.target.value)}
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={promisedAmount}
                          onChange={(e) => setPromisedAmount(e.target.value)}
                          placeholder="Monto ($)"
                          className="w-28 px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
                        />
                        <Button type="submit" size="xs" loading={addCollectionNote.isPending}>Guardar nota</Button>
                      </form>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="pagos">
            <Card>
              <CardHeader
                title="Pagos recibidos"
                description="Historial de abonos capturados en caja"
                action={
                  (sale.status === 'activa' || sale.status === 'apartado') &&
                  canCapturePayment && (
                    <Button
                      type="button"
                      size="sm"
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => {
                        paymentForm.setValue('amount', sale.balance);
                        setShowPaymentModal(true);
                      }}
                    >
                      Capturar pago
                    </Button>
                  )
                }
              />
              <CardContent>
                <Table columns={paymentColumns} data={sale.payments} keyExtractor={(r) => String(r.id)} emptyMessage="Sin pagos registrados" />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="entregas">
            <Card>
              <CardHeader
                title="Entregas programadas"
                action={
                  sale.status !== 'cancelada' &&
                  sale.status !== 'apartado' &&
                  pendingItems.length > 0 &&
                  canScheduleDelivery && (
                    <Button type="button" size="sm" leftIcon={<Calendar className="h-4 w-4" />} onClick={openDeliveryModal}>
                      Programar entrega
                    </Button>
                  )
                }
              />
              <CardContent>
                <Table columns={deliveryColumns} data={sale.deliveries} keyExtractor={(r) => String(r.id)} emptyMessage="No hay entregas programadas para esta venta" />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="garantias">
            <Card>
              <CardHeader
                title="Garantías de esta venta"
                description="Solo se pueden reportar productos que ya fueron entregados"
                action={
                  deliveredItems.length > 0 &&
                  canReportWarranty && (
                    <Button type="button" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowWarrantyModal(true)}>
                      Reportar garantía
                    </Button>
                  )
                }
              />
              <CardContent>
                <p className="text-sm text-neutral-500">
                  {deliveredItems.length === 0
                    ? 'Aún no hay productos entregados en esta venta.'
                    : 'Puedes reportar una incidencia sobre los artículos ya entregados o consultar el seguimiento en el módulo de Garantías.'}
                </p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="docs" className="space-y-4">
            <Card>
              <CardHeader
                title="Documentos de venta"
                description="Selecciona un documento para previsualizar o imprimir"
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      leftIcon={<FileDown className="h-4 w-4" />}
                      onClick={() => {
                        downloadSaleDocumentPdf(sale, selectedDoc, settings);
                        toastHelpers.success('PDF vectorial descargado');
                      }}
                    >
                      Guardar PDF vectorial
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      leftIcon={<FileText className="h-4 w-4" />}
                      onClick={() =>
                        void api
                          .get<{ xml_draft: string; requires_pac_credentials: boolean }>(`/sales/${sale.id}/cfdi-draft`)
                          .then((res) => {
                            const blob = new Blob([res.xml_draft], { type: 'application/xml' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `pre-cfdi-40-folio-${formatFolio(sale.id)}.xml`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                            toastHelpers.info('Pre-CFDI XML descargado (borrador; requiere timbrado PAC/CSD ante el SAT)');
                          })
                          .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar Pre-CFDI'))
                      }
                    >
                      Pre-CFDI 4.0 (XML)
                    </Button>
                    {isAdmin && (
                      <Button
                        type="button"
                        variant={sale.cfdi_uuid ? 'secondary' : 'outline'}
                        leftIcon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() =>
                          void api
                            .post<{ ok: boolean; uuid: string; status: string }>(`/sales/${sale.id}/cfdi/stamp`, {})
                            .then((res) => {
                              toastHelpers.success(`CFDI timbrado: ${res.uuid}`);
                            })
                            .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Requiere configurar PAC/CSD'))
                        }
                      >
                        {sale.cfdi_uuid ? `CFDI ${sale.cfdi_uuid.slice(0, 8)}…` : 'Timbrar CFDI (PAC)'}
                      </Button>
                    )}
                    <Button type="button" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
                      Imprimir
                    </Button>
                  </div>
                }
              />
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={selectedDoc === 'nota' ? 'primary' : 'outline'} onClick={() => setSelectedDoc('nota')}>
                    Nota de venta
                  </Button>
                  {sale.type === 'credito' && (
                    <>
                      <Button type="button" size="sm" variant={selectedDoc === 'contrato' ? 'primary' : 'outline'} onClick={() => setSelectedDoc('contrato')}>
                        Contrato de crédito
                      </Button>
                      <Button type="button" size="sm" variant={selectedDoc === 'pagare' ? 'primary' : 'outline'} onClick={() => setSelectedDoc('pagare')}>
                        Pagaré
                      </Button>
                    </>
                  )}
                  {sale.payments
                    .filter((p) => !p.voided)
                    .map((p) => (
                      <Button
                        key={p.id}
                        type="button"
                        size="sm"
                        variant={selectedDoc === `recibo-${p.id}` ? 'primary' : 'outline'}
                        onClick={() => setSelectedDoc(`recibo-${p.id}`)}
                      >
                        Recibo #{p.id} ({mxn(p.amount)})
                      </Button>
                    ))}
                  <Button type="button" size="sm" variant={selectedDoc === 'garantia' ? 'primary' : 'outline'} onClick={() => setSelectedDoc('garantia')}>
                    Póliza de garantía
                  </Button>
                  <Button type="button" size="sm" variant={selectedDoc === 'privacidad' ? 'primary' : 'outline'} onClick={() => setSelectedDoc('privacidad')}>
                    Aviso de privacidad
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Vista previa visible en pestaña Documentos Y visible siempre al imprimir */}
      <div className={activeTab === 'docs' ? 'block' : 'hidden print:block'}>
        <PrintDocs sale={sale} doc={selectedDoc} />
      </div>

      {/* Modal capturar pago */}
      <Modal isOpen={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="Capturar abono" size="sm">
        <form onSubmit={(e) => void handlePaymentSubmit(e)} className="space-y-4">
          <p className="text-sm text-neutral-500">
            Saldo pendiente actual: <strong className="text-neutral-900 dark:text-neutral-100">{mxn(sale.balance)}</strong>
          </p>
          <FormField control={paymentForm.control} name="amount" label="Monto recibido" type="number" step={0.01} max={sale.balance} required />
          <FormField
            control={paymentForm.control}
            name="method"
            label="Forma de pago"
            type="select"
            options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowPaymentModal(false)}>Cancelar</Button>
            <Button type="submit" loading={capturePayment.isPending}>Guardar pago</Button>
          </div>
        </form>
      </Modal>

      {/* Modal anular pago */}
      <Modal isOpen={Boolean(voidTarget)} onClose={() => setVoidTarget(null)} title={`Anular recibo #${voidTarget?.id ?? ''}`} size="sm">
        <form onSubmit={(e) => void handleVoidSubmit(e)} className="space-y-4">
          <p className="text-sm text-neutral-500">
            Se anulará el pago de <strong>{mxn(voidTarget?.amount)}</strong> y se recalculará el saldo de la venta.
          </p>
          <div>
            <label htmlFor="void-reason" className="block text-sm font-medium mb-1">Motivo de anulación</label>
            <textarea
              id="void-reason"
              required
              rows={3}
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Ej. Error de captura o transferencia devuelta"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>Cancelar</Button>
            <Button type="submit" variant="danger" loading={voidPayment.isPending}>Anular pago</Button>
          </div>
        </form>
      </Modal>

      {/* Modal devolver piezas */}
      <Modal isOpen={showReturnModal} onClose={() => setShowReturnModal(false)} title="Devolver piezas" size="lg">
        <form onSubmit={(e) => void handleReturnSubmit(e)} className="space-y-4">
          <p className="text-sm text-neutral-500">
            Solo se pueden devolver piezas entregadas y que no hayan sido devueltas antes.
          </p>
          <div className="space-y-2">
            <p className="text-sm font-medium">Pieza y cantidad</p>
            {returnableItems.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700">
                <div className="flex items-center gap-2 text-sm">
                  <input
                    id={`return-item-${item.id}`}
                    type="radio"
                    name="sale_item_id"
                    checked={Number(returnForm.watch('sale_item_id')) === item.id}
                    onChange={() => {
                      returnForm.setValue('sale_item_id', item.id);
                      returnForm.setValue('qty', returnQuantities[item.id] ?? 1);
                    }}
                  />
                  <label htmlFor={`return-item-${item.id}`} className="cursor-pointer">
                    <strong>{item.name}</strong>
                    <span className="block text-xs text-neutral-500">Disponibles para devolver: {item.returnable_qty}</span>
                  </label>
                </div>
                <input
                  type="number"
                  min={1}
                  max={item.returnable_qty}
                  value={returnQuantities[item.id] ?? 1}
                  onChange={(e) =>
                    setReturnQuantities((prev) => ({
                      ...prev,
                      [item.id]: Math.max(0, Math.min(item.returnable_qty, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-20 px-2.5 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                />
              </div>
            ))}
          </div>
          <FormField control={returnForm.control} name="reason" label="Motivo de la devolución" type="textarea" required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={returnForm.control}
              name="condition"
              label="Condición de la pieza"
              type="select"
              options={[
                { value: 'vendible' as const, label: 'Vendible (regresa a existencia)' },
                { value: 'dañada' as const, label: 'Dañada (no se suma a existencia)' },
              ]}
              required
            />
            <div>
              <label htmlFor="return-proof-photo" className="block text-sm font-medium mb-1">Foto de prueba (obligatoria)</label>
              <input
                id="return-proof-photo"
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                capture="environment"
                onChange={(e) => handleReturnPhoto(e.target.files?.[0])}
                className="w-full text-xs"
                required
              />
              {returnPhoto && <img src={returnPhoto} alt="Evidencia" className="mt-2 h-20 rounded border object-cover" />}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              control={returnForm.control}
              name="refund"
              label={`Reembolso (máx ${mxn(Math.max(0, sale.paid - (sale.refunded ?? 0)))})`}
              type="number"
              step={0.01}
              min={0}
              max={Math.max(0, sale.paid - (sale.refunded ?? 0))}
            />
            <FormField
              control={returnForm.control}
              name="method"
              label="Forma de pago del reembolso"
              type="select"
              options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowReturnModal(false)}>Cancelar</Button>
            <Button type="submit" loading={returnMutation.isPending}>Registrar devolución</Button>
          </div>
        </form>
      </Modal>

      {photoPreview && (
        <Modal isOpen onClose={() => setPhotoPreview('')} title="Foto de evidencia" size="sm">
          <img src={photoPreview} alt="Foto de evidencia de devolución" className="max-h-[70vh] w-full rounded-lg object-contain" />
        </Modal>
      )}

      {/* Modal cancelar venta */}
      <Modal isOpen={showCancelModal} onClose={() => setShowCancelModal(false)} title="Cancelar venta" size="sm">
        <form onSubmit={(e) => void handleCancelSubmit(e)} className="space-y-4">
          <p className="text-sm text-neutral-500">
            Los productos ya entregados regresarán al inventario y las entregas abiertas se cancelarán.
          </p>
          <FormField control={cancelForm.control} name="reason" label="Motivo de cancelación" type="textarea" required />
          <div className="grid grid-cols-2 gap-3">
            <FormField control={cancelForm.control} name="refund" label={`Devolución (máx ${mxn(sale.paid)})`} type="number" step={0.01} min={0} max={sale.paid} />
            <FormField
              control={cancelForm.control}
              name="method"
              label="Forma de devolución"
              type="select"
              options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowCancelModal(false)}>Cerrar</Button>
            <Button type="submit" variant="danger" loading={cancelSale.isPending}>Confirmar cancelación</Button>
          </div>
        </form>
      </Modal>

      {/* Modal convertir apartado */}
      <Modal isOpen={showConvertModal} onClose={() => setShowConvertModal(false)} title="Convertir apartado en venta" size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void convertApartado
              .mutateAsync({
                type: convertType,
                num_payments: convertType === 'credito' ? convertPayments : undefined,
                frequency: convertType === 'credito' ? convertFreq : undefined,
              })
              .then(() => {
                toastHelpers.success('Apartado convertido correctamente');
                setShowConvertModal(false);
              })
              .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo convertir'));
          }}
          className="space-y-4"
        >
          <p className="text-xs text-neutral-500">
            Pagado como anticipo: <strong>{mxn(sale.paid)}</strong>. El inventario sigue reservado para este cliente.
          </p>
          <div>
            <label htmlFor="convert-type" className="block text-sm font-medium mb-1">Convertir a modalidad</label>
            <select
              id="convert-type"
              value={convertType}
              onChange={(e) => setConvertType(e.target.value as 'contado' | 'credito')}
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            >
              <option value="contado">Contado (saldo {mxn(sale.balance)})</option>
              <option value="credito">Crédito (requiere crédito aprobado)</option>
            </select>
          </div>
          {convertType === 'credito' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="convert-num" className="block text-xs font-medium mb-1">Pagos</label>
                <input
                  id="convert-num"
                  type="number"
                  min={1}
                  max={104}
                  value={convertPayments}
                  onChange={(e) => setConvertPayments(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                />
              </div>
              <div>
                <label htmlFor="convert-freq" className="block text-xs font-medium mb-1">Frecuencia</label>
                <select
                  id="convert-freq"
                  value={convertFreq}
                  onChange={(e) => setConvertFreq(e.target.value as Frequency)}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                >
                  {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowConvertModal(false)}>Cancelar</Button>
            <Button type="submit" loading={convertApartado.isPending}>Confirmar conversión</Button>
          </div>
        </form>
      </Modal>

      {/* Modal reestructurar crédito */}
      <Modal isOpen={showRestructureModal} onClose={() => setShowRestructureModal(false)} title="Reestructurar crédito" size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void restructureSale
              .mutateAsync({
                num_payments: restructurePayments,
                frequency: restructureFreq,
                condone_late_fee: restructureCondone,
                note: restructureNote.trim() || undefined,
              })
              .then(() => {
                toastHelpers.success('Convenio de reestructuración aplicado');
                setShowRestructureModal(false);
                setRestructureNote('');
              })
              .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'Error al reestructurar'));
          }}
          className="space-y-4"
        >
          <p className="text-xs text-neutral-500">
            Saldo restante a recalendarizar: <strong>{mxn(sale.balance)}</strong>.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="restruct-num" className="block text-xs font-medium mb-1">Nuevos pagos</label>
              <input
                id="restruct-num"
                type="number"
                min={1}
                max={104}
                value={restructurePayments}
                onChange={(e) => setRestructurePayments(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label htmlFor="restruct-freq" className="block text-xs font-medium mb-1">Frecuencia</label>
              <select
                id="restruct-freq"
                value={restructureFreq}
                onChange={(e) => setRestructureFreq(e.target.value as Frequency)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="restruct-note" className="block text-xs font-medium mb-1">Motivo / acuerdo</label>
            <input
              id="restruct-note"
              value={restructureNote}
              onChange={(e) => setRestructureNote(e.target.value)}
              placeholder="Ej. Ajuste por capacidad de pago"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input type="checkbox" checked={restructureCondone} onChange={(e) => setRestructureCondone(e.target.checked)} />
            Condonar interés moratorio acumulado al firmar convenio
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowRestructureModal(false)}>Cancelar</Button>
            <Button type="submit" loading={restructureSale.isPending}>Aplicar convenio</Button>
          </div>
        </form>
      </Modal>

      {/* Modal programar entrega */}
      <Modal isOpen={showDeliveryModal} onClose={() => setShowDeliveryModal(false)} title="Programar entrega" size="lg">
        <form onSubmit={(e) => void handleDeliverySubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={deliveryForm.control} name="scheduled_date" label="Fecha programada" type="date" required />
            <FormField
              control={deliveryForm.control}
              name="driver_id"
              label="Repartidor"
              type="select"
              placeholder="Sin asignar"
              options={drivers.map((d) => ({ value: String(d.id), label: d.name }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={deliveryForm.control} name="route" label="Ruta / Zona" placeholder="Ej. Norte, Centro" />
            <FormField control={deliveryForm.control} name="stop_order" label="Orden de parada" type="number" min={1} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Artículos a entregar</p>
            {pendingItems.map((item) => {
              const remaining = item.qty - item.delivered_qty;
              return (
                <div key={item.id} className="flex items-center justify-between p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700">
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-neutral-500">Pendiente por entregar: {remaining}</p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={remaining}
                    value={deliveryQuantities[item.id] ?? 0}
                    onChange={(e) =>
                      setDeliveryQuantities((prev) => ({
                        ...prev,
                        [item.id]: Math.max(0, Math.min(remaining, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-20 px-2.5 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                  />
                </div>
              );
            })}
          </div>
          <FormField control={deliveryForm.control} name="notes" label="Observaciones" />
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${sale.balance <= 0 ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/20' : 'border-amber-200 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/20'}`}>
            {sale.balance <= 0 ? (
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                Venta pagada al 100% en sucursal ({mxn(sale.paid)}). El repartidor NO debe cobrar dinero al entregar.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-900 dark:text-amber-200">
                    Saldo pendiente de la venta: {mxn(sale.balance)}
                  </span>
                  <span className="text-neutral-500">Pagado en sucursal: {mxn(sale.paid)}</span>
                </div>
                <FormField
                  control={deliveryForm.control}
                  name="collect_on_delivery"
                  label="El repartidor debe cobrar dinero al entregar"
                  type="checkbox"
                />
                {deliveryForm.watch('collect_on_delivery') && (
                  <FormField
                    control={deliveryForm.control}
                    name="amount_to_collect"
                    label={`Cantidad exacta a recibir al entregar (máx ${mxn(sale.balance)})`}
                    type="number"
                    min={0.01}
                    max={sale.balance}
                    step={0.01}
                    required
                  />
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowDeliveryModal(false)}>Cancelar</Button>
            <Button type="submit" loading={createDelivery.isPending}>Programar</Button>
          </div>
        </form>
      </Modal>

      {/* Modal reportar garantía */}
      <Modal isOpen={showWarrantyModal} onClose={() => setShowWarrantyModal(false)} title="Reportar garantía" size="sm">
        <form onSubmit={(e) => void handleWarrantySubmit(e)} className="space-y-4">
          <FormField
            control={warrantyForm.control}
            name="sale_item_id"
            label="Producto entregado"
            type="select"
            placeholder="Selecciona el producto"
            options={deliveredItems.map((item) => ({ value: String(item.id), label: item.name }))}
            required
          />
          <FormField control={warrantyForm.control} name="issue" label="Descripción del problema" type="textarea" required />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowWarrantyModal(false)}>Cancelar</Button>
            <Button type="submit" loading={createWarranty.isPending}>Registrar garantía</Button>
          </div>
        </form>
      </Modal>
      {celebration && <SuccessCelebration {...celebration} onDone={() => setCelebration(null)} />}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  FormField,
  KpiCard,
  QueryErrorState,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import {
  useCreatePurchase,
  useCreateSupplier,
  useDashboardStats,
  usePaySupplier,
  useProducts,
  usePurchases,
  useReceivePurchase,
  useSettings,
  useSuppliers,
  useUpdateSupplier,
} from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { useTutorialSession } from '@lib/tutorialSession';
import { day, mxn } from '@lib/utils/format';
import { downloadPurchaseOrderPdf } from '@lib/utils/docPdf';
import { PAYMENT_METHODS, type Role } from '@lib/utils/constants';
import type { PurchaseRecord, SupplierRecord } from '@lib/types';
import { Truck, DollarSign, Plus, Building2, Trash2, ClipboardList, CheckCircle2, Wallet, Pencil, FileText, History } from 'lucide-react';

const STATUS_BADGE: Record<string, { label: string; variant: 'success' | 'warning' | 'info' | 'error' }> = {
  recibida: { label: 'Recibida', variant: 'success' },
  parcial: { label: 'Parcial', variant: 'warning' },
  pedida: { label: 'Pedida', variant: 'info' },
  cancelada: { label: 'Cancelada', variant: 'error' },
};

interface DraftOrderItem {
  product_id: number;
  name: string;
  qty: number;
  cost: number;
}

export function PurchasesPage() {
  const { user } = useAuth();
  const tutorialSession = useTutorialSession();
  const userRole = (user?.role as Role) ?? 'bodega';
  const isAdmin = userRole === 'admin';
  const canManagePurchases = isAdmin || userRole === 'bodega';

  const { data: purchases = [], isLoading, isError, error, refetch } = usePurchases();
  const { data: suppliers = [] } = useSuppliers();
  const { data: products = [] } = useProducts();
  const { data: dashStats } = useDashboardStats(isAdmin);
  const { data: settings } = useSettings();

  const createSupplier = useCreateSupplier();
  const updateSupplier = useUpdateSupplier();
  const createPurchase = useCreatePurchase();
  const receivePurchase = useReceivePurchase();
  const paySupplier = usePaySupplier();

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseRecord | null>(null);
  const [receiveQuantities, setReceiveQuantities] = useState<Record<number, number>>({});
  const [payTarget, setPayTarget] = useState<PurchaseRecord | null>(null);
  const [historyTarget, setHistoryTarget] = useState<PurchaseRecord | null>(null);

  const [orderItems, setOrderItems] = useState<DraftOrderItem[]>([]);
  const [itemProductId, setItemProductId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemCost, setItemCost] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [payFilter, setPayFilter] = useState<'all' | 'owed' | 'overdue'>('all');

  const supplierForm = useForm<{ name: string; phone: string; contact: string; rfc: string; credit_days: number; category: string; bank_info: string }>();
  const payForm = useForm<{ amount: number; method: string; reference: string }>({ defaultValues: { method: 'transferencia', reference: '' } });

  useEffect(() => {
    if (showSupplierModal && tutorialSession) {
      supplierForm.reset({
        name: `Proveedor de Prueba (${tutorialSession.id.slice(0, 4).toUpperCase()})`,
        phone: '',
        contact: '',
        rfc: '',
        credit_days: 0,
        category: '',
        bank_info: '',
      });
    }
  }, [showSupplierModal, tutorialSession, supplierForm]);

  useEffect(() => {
    if (showOrderModal && tutorialSession && products.length > 0 && orderItems.length === 0) {
      const p = products.find((item) => item.id === tutorialSession.product_id) ?? products[0]!;
      const unitCost = p.cost && p.cost > 0 ? Number(p.cost) : Number(p.price_cash ?? 1000);
      setOrderItems([{ product_id: p.id, name: p.name, qty: 1, cost: unitCost }]);
    }
    if (showOrderModal && tutorialSession && !supplierId && suppliers.length > 0) {
      const preferred =
        suppliers.find((s) => s.id === tutorialSession.supplier_id) ?? suppliers[0]!;
      setSupplierId(String(preferred.id));
    }
  }, [showOrderModal, tutorialSession, products, orderItems.length, supplierId, suppliers]);

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const stats = useMemo(() => {
    const pendingOrders = purchases.filter((p) => p.status === 'pedida').length;
    const totalPayable = purchases.reduce((sum, p) => sum + Math.max(0, p.total - p.paid), 0);
    const overduePayable = purchases
      .filter((p) => p.paid < p.total && p.due_date && p.due_date < todayIso)
      .reduce((sum, p) => sum + Math.max(0, p.total - p.paid), 0);
    const totalReceivable = dashStats?.receivable ?? 0;
    return { pendingOrders, totalPayable, overduePayable, totalReceivable, netCpcCpp: totalReceivable - totalPayable };
  }, [purchases, dashStats, todayIso]);

  const filteredPurchases = useMemo(() => {
    if (payFilter === 'owed') return purchases.filter((p) => p.paid < p.total);
    if (payFilter === 'overdue') return purchases.filter((p) => p.paid < p.total && Boolean(p.due_date && p.due_date < todayIso));
    return purchases;
  }, [purchases, payFilter, todayIso]);

  const handleAddOrderItem = () => {
    const prod = products.find((p) => String(p.id) === itemProductId);
    const costNum = Number(itemCost);
    if (!prod || itemQty < 1 || Number.isNaN(costNum) || costNum < 0) {
      toastHelpers.warning('Selecciona producto, cantidad válida y costo');
      return;
    }
    setOrderItems((prev) => [...prev, { product_id: prod.id, name: prod.name, qty: itemQty, cost: costNum }]);
    setItemProductId('');
    setItemQty(1);
    setItemCost('');
  };

  const handleCreateSupplier = supplierForm.handleSubmit(async (values) => {
    try {
      const payload = {
        ...values,
        credit_days: values.credit_days ? Number(values.credit_days) : 0,
      };
      if (editingSupplier) {
        await updateSupplier.mutateAsync({ id: editingSupplier.id, ...payload });
        toastHelpers.success('Proveedor actualizado');
        setEditingSupplier(null);
      } else {
        const created = await createSupplier.mutateAsync({
          ...payload,
          ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
        });
        toastHelpers.success(tutorialSession ? 'Proveedor temporal guardado (se limpiará al salir)' : 'Proveedor registrado');
        setSupplierId(String(created.id));
        window.dispatchEvent(new CustomEvent('nova:tour-advance'));
      }
      supplierForm.reset();
      setShowSupplierModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el proveedor');
    }
  });

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || orderItems.length === 0) {
      toastHelpers.warning('Selecciona proveedor y agrega al menos un producto');
      return;
    }
    try {
      await createPurchase.mutateAsync({
        supplier_id: Number(supplierId),
        expected_date: expectedDate || undefined,
        due_date: dueDate || undefined,
        notes: orderNotes.trim() || undefined,
        ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
        items: orderItems.map(({ product_id, qty, cost }) => ({ product_id, qty, cost })),
      });
      toastHelpers.success(tutorialSession ? 'Pedido de práctica guardado (se limpiará al salir)' : 'Pedido a proveedor registrado en CPP');
      setOrderItems([]);
      setSupplierId('');
      setExpectedDate('');
      setDueDate('');
      setOrderNotes('');
      setShowOrderModal(false);
      window.dispatchEvent(new CustomEvent('nova:tour-advance'));
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el pedido');
    }
  };

  const openReceiveModal = (row: PurchaseRecord) => {
    const initial: Record<number, number> = {};
    for (const item of row.items) {
      initial[item.product_id] = Math.max(0, item.qty - (item.received_qty ?? 0));
    }
    setReceiveQuantities(initial);
    setReceiveTarget(row);
  };

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    const itemsPayload = receiveTarget.items
      .map((it) => ({
        product_id: it.product_id,
        qty: Math.max(0, receiveQuantities[it.product_id] ?? 0),
      }))
      .filter((x) => x.qty > 0);
    if (itemsPayload.length === 0) {
      toastHelpers.warning('Indica al menos 1 unidad recibida');
      return;
    }
    try {
      const res = await receivePurchase.mutateAsync({ id: receiveTarget.id, items: itemsPayload });
      toastHelpers.success(res.status === 'parcial' ? 'Recepción parcial ingresada al inventario' : 'Mercancía recibida e ingresada al inventario');
      setReceiveTarget(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo recibir la compra');
    }
  };

  const handlePaySubmit = payForm.handleSubmit(async (values) => {
    if (!payTarget) return;
    try {
      await paySupplier.mutateAsync({
        id: payTarget.id,
        amount: Number(values.amount),
        method: values.method,
        reference: values.reference.trim() || undefined,
      });
      toastHelpers.success('Abono a proveedor registrado y reflejado en Caja');
      setPayTarget(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el pago');
    }
  });

  const columns: Column<PurchaseRecord>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono font-semibold">#{r.id}</span> },
    {
      key: 'supplier',
      header: 'Proveedor',
      cell: (r) => (
        <div>
          <p className="font-medium">{r.supplier ?? '—'}</p>
        </div>
      ),
    },
    { key: 'detail', header: 'Productos', cell: (r) => <span className="text-xs">{r.detail}</span> },
    {
      key: 'due_date',
      header: 'Vencimiento CPP',
      cell: (r) => {
        if (!r.due_date) return r.expected_date ? day(r.expected_date) : '—';
        const isOverdue = r.paid < r.total && r.due_date < todayIso;
        return (
          <span className={isOverdue ? 'text-xs font-bold text-error-DEFAULT' : 'text-xs text-neutral-600 dark:text-neutral-400'}>
            {day(r.due_date)} {isOverdue ? '(Vencida)' : ''}
          </span>
        );
      },
    },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => <span className="tabular-nums font-medium">{mxn(r.total)}</span> },
    {
      key: 'owed',
      header: 'Saldo CPP',
      align: 'right',
      cell: (r) => {
        const owed = Math.max(0, r.total - r.paid);
        return <span className={owed > 0 ? 'tabular-nums font-semibold text-error-DEFAULT' : 'tabular-nums text-neutral-400'}>{mxn(owed)}</span>;
      },
    },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => {
        const badge = STATUS_BADGE[r.status] ?? { label: r.status, variant: 'info' as const };
        return (
          <Badge variant={badge.variant} size="sm" dot>
            {badge.label}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          {(r.status === 'pedida' || r.status === 'parcial') && (
            <Button type="button" size="xs" leftIcon={<Truck className="h-3.5 w-3.5" />} onClick={() => openReceiveModal(r)}>
              Recibir
            </Button>
          )}
          {isAdmin && r.paid < r.total && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              leftIcon={<DollarSign className="h-3.5 w-3.5" />}
              onClick={() => {
                setPayTarget(r);
                payForm.reset({ amount: r.total - r.paid, method: 'transferencia', reference: '' });
              }}
            >
              Pagar
            </Button>
          )}
          <Button
            type="button"
            size="xs"
            variant="ghost"
            title="Descargar Orden de Compra PDF"
            onClick={() => downloadPurchaseOrderPdf(r, suppliers.find((s) => s.id === r.supplier_id), settings)}
          >
            <FileText className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            title="Historial de abonos CPP"
            onClick={() => setHistoryTarget(r)}
          >
            <History className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores · CPP y CPC"
        description="Cuentas por Pagar (CPP), pedidos a fábrica y vencimientos. Consulta aquí el saldo por pagar y la cartera por cobrar (CPC)."
        actions={
          canManagePurchases && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" data-tour="supplier-new" variant="outline" leftIcon={<Building2 className="h-4 w-4" />} onClick={() => setShowSupplierModal(true)}>
                Nuevo proveedor
              </Button>
              <Button type="button" data-tour="purchase-new" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowOrderModal(true)}>
                Nuevo pedido
              </Button>
            </div>
          )
        }
      />

      {isError && (
        <QueryErrorState title="No se pudieron cargar las compras" error={error} onRetry={() => void refetch()} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="CPP · Saldo a proveedores" value={mxn(stats.totalPayable)} subtitle={stats.overduePayable > 0 ? `${mxn(stats.overduePayable)} vencido` : 'Al corriente'} icon={DollarSign} tone={stats.overduePayable > 0 ? 'error' : stats.totalPayable > 0 ? 'warning' : 'success'} loading={isLoading} />
        <KpiCard label="CPC · Saldo por cobrar a clientes" value={mxn(stats.totalReceivable)} subtitle="Cartera activa" icon={Wallet} tone="info" loading={isLoading} />
        <KpiCard label="Diferencia de saldos (CPC − CPP)" value={mxn(stats.netCpcCpp)} subtitle="Comparación de cartera; no representa efectivo disponible" icon={CheckCircle2} tone={stats.netCpcCpp >= 0 ? 'success' : 'warning'} loading={isLoading} />
        <KpiCard label="Pedidos por recibir" value={stats.pendingOrders} icon={ClipboardList} tone={stats.pendingOrders > 0 ? 'info' : 'neutral'} loading={isLoading} />
      </div>

      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {[
              { k: 'all' as const, label: `Todas (${purchases.length})` },
              { k: 'owed' as const, label: 'Pendientes de pago (CPP)' },
              { k: 'overdue' as const, label: 'CPP Vencidas' },
            ].map((f) => (
              <Button
                key={f.k}
                type="button"
                size="xs"
                variant={payFilter === f.k ? 'primary' : 'outline'}
                onClick={() => setPayFilter(f.k)}
              >
                {f.label}
              </Button>
            ))}
          </div>

          <Table
            columns={columns}
            data={filteredPurchases}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            emptyMessage="Sin compras registradas"
          />

          {isAdmin && suppliers.length > 0 && (
            <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                Directorio de proveedores ({suppliers.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {suppliers.map((sup) => (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => {
                      setEditingSupplier(sup);
                      supplierForm.reset({
                        name: sup.name,
                        phone: sup.phone ?? '',
                        contact: sup.contact ?? '',
                        rfc: sup.rfc ?? '',
                        credit_days: sup.credit_days ?? 0,
                        category: sup.category ?? '',
                        bank_info: sup.bank_info ?? '',
                      });
                      setShowSupplierModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/50 text-xs hover:border-primary-500 transition-colors"
                  >
                    <Pencil className="h-3 w-3 text-primary-700" />
                    <span className="font-semibold">{sup.name}</span>
                    {sup.credit_days ? <span className="text-neutral-500">({sup.credit_days}d)</span> : null}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal nuevo / editar proveedor */}
      <Modal
        isOpen={showSupplierModal}
        onClose={() => {
          setShowSupplierModal(false);
          setEditingSupplier(null);
        }}
        title={editingSupplier ? `Editar proveedor · ${editingSupplier.name}` : 'Nuevo proveedor'}
        size="md"
      >
        <form onSubmit={(e) => void handleCreateSupplier(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={supplierForm.control} name="name" label="Nombre / Razón social" required />
            <FormField control={supplierForm.control} name="rfc" label="RFC (opcional)" placeholder="XAXX010101000" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField control={supplierForm.control} name="phone" label="Teléfono" type="tel" />
            <FormField control={supplierForm.control} name="contact" label="Persona de contacto" />
            <FormField control={supplierForm.control} name="credit_days" label="Días de crédito CPP" type="number" min={0} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={supplierForm.control} name="category" label="Línea / Giro" placeholder="Salas, Maderas, Colchones" />
            <FormField control={supplierForm.control} name="bank_info" label="CLABE / Banco para transferencias" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" data-tour="supplier-cancel" variant="secondary" onClick={() => setShowSupplierModal(false)}>Cancelar</Button>
            <Button type="submit" data-tour="supplier-save" loading={createSupplier.isPending}>Guardar proveedor</Button>
          </div>
        </form>
      </Modal>

      {/* Modal nuevo pedido */}
      <Modal isOpen={showOrderModal} onClose={() => setShowOrderModal(false)} title="Nuevo pedido a proveedor (CPP)" size="lg">
        <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="order-supplier" className="block text-sm font-medium mb-1">Proveedor *</label>
              <select
                id="order-supplier"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                data-tour="purchase-supplier"
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Selecciona proveedor...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.credit_days ? ` (${s.credit_days}d crédito)` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="order-expected" className="block text-sm font-medium mb-1">Fecha llegada</label>
              <input
                id="order-expected"
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
            </div>
            <div>
              <label htmlFor="order-due" className="block text-sm font-medium mb-1">Vencimiento CPP</label>
              <input
                id="order-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              />
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Agregar productos al pedido</p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={itemProductId}
                onChange={(e) => {
                  const id = e.target.value;
                  setItemProductId(id);
                  const found = products.find((p) => String(p.id) === id);
                  if (found?.cost !== undefined) setItemCost(String(found.cost));
                }}
                aria-label="Producto"
                data-tour="purchase-product"
                className="sm:col-span-6 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Producto...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={itemQty}
                onChange={(e) => setItemQty(Math.max(1, Number(e.target.value) || 1))}
                placeholder="Cant."
                aria-label="Cantidad"
                className="sm:col-span-2 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={itemCost}
                onChange={(e) => setItemCost(e.target.value)}
                placeholder="Costo u."
                aria-label="Costo unitario"
                className="sm:col-span-2 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
              />
              <Button type="button" data-tour="purchase-add" variant="outline" onClick={handleAddOrderItem} className="sm:col-span-2">
                Agregar
              </Button>
            </div>

            {orderItems.length > 0 && (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-700 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-700">
                {orderItems.map((item, idx) => (
                  <div key={`${item.product_id}-${idx}`} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span>{item.qty} × {item.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums font-medium">{mxn(item.cost * item.qty)}</span>
                      <button
                        type="button"
                        onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-neutral-400 hover:text-error-DEFAULT"
                        aria-label="Quitar producto"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex justify-between px-3 py-2 text-sm font-bold">
                  <span>Total pedido</span>
                  <span className="tabular-nums">{mxn(orderItems.reduce((s, i) => s + i.cost * i.qty, 0))}</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="order-notes" className="block text-sm font-medium mb-1">Notas / Referencia para fabricante</label>
            <input
              id="order-notes"
              type="text"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Ej. Entrega en bodega matriz, tel. chofer..."
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" data-tour="purchase-cancel" variant="secondary" onClick={() => setShowOrderModal(false)}>Cancelar</Button>
            <Button type="submit" data-tour="purchase-save" loading={createPurchase.isPending}>Guardar pedido</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={`Historial de pagos · Compra #${historyTarget?.id ?? ''}`}
        size="sm"
      >
        <div className="space-y-3 text-sm">
          {historyTarget?.notes && (
            <p className="rounded-lg bg-neutral-50 dark:bg-neutral-800/60 p-2.5 text-xs text-neutral-600 dark:text-neutral-300">
              Notas: {historyTarget.notes}
            </p>
          )}
          <div className="flex justify-between text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800 pb-2">
            <span>Total pedido: <strong>{mxn(historyTarget?.total ?? 0)}</strong></span>
            <span>Pagado: <strong className="text-emerald-600">{mxn(historyTarget?.paid ?? 0)}</strong></span>
          </div>
          {!(historyTarget?.payment_history?.length) ? (
            <p className="text-xs text-neutral-500 text-center py-4">Sin abonos registrados todavía para esta compra.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {historyTarget.payment_history.map((ph, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-lg border border-neutral-200 dark:border-neutral-700 px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold capitalize">{ph.method}{ph.reference ? ` · Ref: ${ph.reference}` : ''}</p>
                    <p className="text-neutral-500">{day(ph.day)}</p>
                  </div>
                  <span className="font-bold tabular-nums text-emerald-600">{mxn(ph.amount)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end pt-2">
            <Button type="button" variant="secondary" onClick={() => setHistoryTarget(null)}>Cerrar</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={Boolean(receiveTarget)} onClose={() => setReceiveTarget(null)} title={`Recibir mercancía · Compra #${receiveTarget?.id ?? ''}`} size="sm">
        <form onSubmit={(e) => void handleReceive(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Ajusta las piezas que realmente llegaron en esta entrega (recepción total o parcial).
          </p>
          <div className="space-y-2">
            {(receiveTarget?.items ?? []).map((item) => {
              const pending = Math.max(0, item.qty - (item.received_qty ?? 0));
              return (
                <div key={item.product_id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 text-xs">
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-neutral-500">Pendiente: {pending} de {item.qty}</p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={pending}
                    value={receiveQuantities[item.product_id] ?? 0}
                    onChange={(e) =>
                      setReceiveQuantities((prev) => ({
                        ...prev,
                        [item.product_id]: Math.max(0, Math.min(pending, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-20 px-2.5 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setReceiveTarget(null)}>Cancelar</Button>
            <Button type="submit" loading={receivePurchase.isPending}>Ingresar a bodega</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Pagar compra #${payTarget?.id ?? ''}`} size="sm">
        <form onSubmit={(e) => void handlePaySubmit(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Proveedor: <strong>{payTarget?.supplier}</strong> · Saldo pendiente: <strong>{mxn((payTarget?.total ?? 0) - (payTarget?.paid ?? 0))}</strong>
          </p>
          <FormField
            control={payForm.control}
            name="amount"
            label="Monto a pagar ($)"
            type="number"
            step={0.01}
            min={0.01}
            max={(payTarget?.total ?? 0) - (payTarget?.paid ?? 0)}
            required
          />
          <FormField
            control={payForm.control}
            name="method"
            label="Forma de pago"
            type="select"
            options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
          />
          <FormField control={payForm.control} name="reference" label="Referencia / Folio transferencia (opcional)" placeholder="Ej. SPEI-99201" />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancelar</Button>
            <Button type="submit" loading={paySupplier.isPending}>Registrar pago</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

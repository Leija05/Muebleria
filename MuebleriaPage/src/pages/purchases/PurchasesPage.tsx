import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  ConfirmDialog,
  FormField,
  KpiCard,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import {
  useCreatePurchase,
  useCreateSupplier,
  usePaySupplier,
  useProducts,
  usePurchases,
  useReceivePurchase,
  useSuppliers,
} from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, mxn } from '@lib/utils/format';
import { PAYMENT_METHODS, type Role } from '@lib/utils/constants';
import type { PurchaseRecord } from '@lib/types';
import { Truck, DollarSign, Plus, Building2, Trash2, ClipboardList, CheckCircle2 } from 'lucide-react';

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
  const userRole = (user?.role as Role) ?? 'bodega';
  const isAdmin = userRole === 'admin';

  const { data: purchases = [], isLoading } = usePurchases();
  const { data: suppliers = [] } = useSuppliers();
  const { data: products = [] } = useProducts();

  const createSupplier = useCreateSupplier();
  const createPurchase = useCreatePurchase();
  const receivePurchase = useReceivePurchase();
  const paySupplier = usePaySupplier();

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseRecord | null>(null);
  const [payTarget, setPayTarget] = useState<PurchaseRecord | null>(null);

  const [orderItems, setOrderItems] = useState<DraftOrderItem[]>([]);
  const [itemProductId, setItemProductId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemCost, setItemCost] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState('');

  const supplierForm = useForm<{ name: string; phone: string; contact: string }>();
  const payForm = useForm<{ amount: number; method: string }>({ defaultValues: { method: 'transferencia' } });

  const stats = useMemo(() => {
    const pendingOrders = purchases.filter((p) => p.status === 'pedida').length;
    const totalPayable = purchases.reduce((sum, p) => sum + Math.max(0, p.total - p.paid), 0);
    const receivedOrders = purchases.filter((p) => p.status === 'recibida').length;
    return { pendingOrders, totalPayable, receivedOrders };
  }, [purchases]);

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
      const created = await createSupplier.mutateAsync(values);
      toastHelpers.success('Proveedor registrado');
      supplierForm.reset();
      setSupplierId(String(created.id));
      setShowSupplierModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el proveedor');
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
        items: orderItems.map(({ product_id, qty, cost }) => ({ product_id, qty, cost })),
      });
      toastHelpers.success('Pedido a proveedor registrado');
      setOrderItems([]);
      setSupplierId('');
      setExpectedDate('');
      setShowOrderModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el pedido');
    }
  };

  const handleReceive = async () => {
    if (!receiveTarget) return;
    try {
      await receivePurchase.mutateAsync(receiveTarget.id);
      toastHelpers.success('Mercancía recibida e ingresada al inventario');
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
      });
      toastHelpers.success('Pago a proveedor registrado');
      setPayTarget(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el pago');
    }
  });

  const columns: Column<PurchaseRecord>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono font-semibold">#{r.id}</span> },
    { key: 'supplier', header: 'Proveedor', cell: (r) => <span className="font-medium">{r.supplier ?? '—'}</span> },
    { key: 'detail', header: 'Productos', cell: (r) => <span className="text-xs">{r.detail}</span> },
    { key: 'expected_date', header: 'Llega', cell: (r) => (r.expected_date ? day(r.expected_date) : '—') },
    { key: 'total', header: 'Total', align: 'right', cell: (r) => <span className="tabular-nums font-medium">{mxn(r.total)}</span> },
    {
      key: 'owed',
      header: 'Se debe',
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
          {r.status === 'pedida' && (
            <Button type="button" size="xs" leftIcon={<Truck className="h-3.5 w-3.5" />} onClick={() => setReceiveTarget(r)}>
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
                payForm.reset({ amount: r.total - r.paid, method: 'transferencia' });
              }}
            >
              Pagar
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compras y proveedores"
        description="Pedidos a fábrica, recepción en bodega y pagos a proveedores"
        actions={
          isAdmin && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" leftIcon={<Building2 className="h-4 w-4" />} onClick={() => setShowSupplierModal(true)}>
                Nuevo proveedor
              </Button>
              <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowOrderModal(true)}>
                Nuevo pedido
              </Button>
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Pedidos por recibir" value={stats.pendingOrders} icon={ClipboardList} tone={stats.pendingOrders > 0 ? 'info' : 'neutral'} loading={isLoading} />
        <KpiCard label="Saldo por pagar" value={mxn(stats.totalPayable)} icon={DollarSign} tone={stats.totalPayable > 0 ? 'warning' : 'success'} loading={isLoading} />
        <KpiCard label="Compras recibidas" value={stats.receivedOrders} icon={CheckCircle2} tone="success" loading={isLoading} />
      </div>

      <Card>
        <CardContent>
          <Table
            columns={columns}
            data={purchases}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            emptyMessage="Sin compras registradas"
          />
        </CardContent>
      </Card>

      {/* Modal nuevo proveedor */}
      <Modal isOpen={showSupplierModal} onClose={() => setShowSupplierModal(false)} title="Nuevo proveedor" size="sm">
        <form onSubmit={(e) => void handleCreateSupplier(e)} className="space-y-4">
          <FormField control={supplierForm.control} name="name" label="Nombre / Razón social" required />
          <FormField control={supplierForm.control} name="phone" label="Teléfono" type="tel" />
          <FormField control={supplierForm.control} name="contact" label="Persona de contacto" />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowSupplierModal(false)}>Cancelar</Button>
            <Button type="submit" loading={createSupplier.isPending}>Guardar proveedor</Button>
          </div>
        </form>
      </Modal>

      {/* Modal nuevo pedido */}
      <Modal isOpen={showOrderModal} onClose={() => setShowOrderModal(false)} title="Nuevo pedido a proveedor" size="lg">
        <form onSubmit={(e) => void handleCreateOrder(e)} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="order-supplier" className="block text-sm font-medium mb-1">Proveedor *</label>
              <select
                id="order-supplier"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Selecciona proveedor...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="order-expected" className="block text-sm font-medium mb-1">Fecha estimada de llegada</label>
              <input
                id="order-expected"
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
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
              <Button type="button" variant="outline" onClick={handleAddOrderItem} className="sm:col-span-2">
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

          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowOrderModal(false)}>Cancelar</Button>
            <Button type="submit" loading={createPurchase.isPending}>Guardar pedido</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        onConfirm={() => void handleReceive()}
        title={`Recibir compra #${receiveTarget?.id ?? ''}`}
        message={`¿Confirmas la recepción de "${receiveTarget?.detail ?? ''}"? Las piezas se sumarán automáticamente al inventario.`}
        confirmText="Sí, ingresar a bodega"
        loading={receivePurchase.isPending}
      />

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
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancelar</Button>
            <Button type="submit" loading={paySupplier.isPending}>Registrar pago</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

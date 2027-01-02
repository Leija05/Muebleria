import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  CardHeader,
  Button,
  Badge,
  Modal,
  ConfirmDialog,
  FormField,
  EmptyState,
  toastHelpers,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import {
  useCreateCustomer,
  useCreateQuote,
  useCreateSale,
  useCustomerSummary,
  useCustomers,
  useProducts,
  useSettings,
} from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { useTutorialSession } from '@lib/tutorialSession';
import { day, mxn, todayMatamorosIso } from '@lib/utils/format';
import { FREQUENCIES, PAYMENT_METHODS, type Frequency, type PaymentMethod } from '@lib/utils/constants';
import type { ProductRecord, QuoteRecord } from '@lib/types';
import {
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  UserPlus,
  CreditCard,
  Banknote,
  FileText,
  AlertCircle,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { cn } from '@lib/utils/cn';

interface CartItem {
  product: ProductRecord;
  qty: number;
}

interface QuickCustomerForm {
  name: string;
  phone: string;
  address?: string;
  neighborhood?: string;
  city?: string;
}

function computeDueDate(startIso: string, frequency: Frequency, n: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  if (!y || !m || !d) return startIso;
  if (frequency !== 'mensual') {
    const stepDays = frequency === 'semanal' ? 7 : 15;
    const dt = new Date(Date.UTC(y, m - 1, d + stepDays * n));
    return dt.toISOString().slice(0, 10);
  }
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

export function NewSalePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const stateData = location.state as { fromQuote?: QuoteRecord; prefillItems?: CartItem[] } | null;
  const quoteSeed = stateData?.fromQuote;
  const prefillSeed = stateData?.prefillItems;

  const { user } = useAuth();
  const tutorialSession = useTutorialSession();
  const { data: settings } = useSettings();
  const { data: products = [], isLoading: loadingProducts } = useProducts();
  const { data: customers = [], isLoading: loadingCustomers } = useCustomers();
  const createSale = useCreateSale();
  const createQuote = useCreateQuote();
  const createCustomer = useCreateCustomer();

  const [productQuery, setProductQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [cart, setCart] = useState<CartItem[]>(() => {
    if (prefillSeed?.length) return prefillSeed;
    if (!quoteSeed?.items?.length) return [];
    return quoteSeed.items.map((item) => ({
      qty: item.qty,
      product: {
        id: item.product_id,
        sku: item.sku,
        name: item.name,
        price_cash: item.price_cash,
        price_credit: item.price_credit,
        min_stock: 0,
        stock: 0,
        reserved: 0,
        available: 0,
        active: true,
      },
    }));
  });

  const [customerId, setCustomerId] = useState<string>(quoteSeed ? String(quoteSeed.customer_id) : '');
  const [saleType, setSaleType] = useState<'contado' | 'credito' | 'apartado'>('contado');
  const [apartadoExpiresAt, setApartadoExpiresAt] = useState<string>(() => computeDueDate(todayMatamorosIso(), 'mensual', 1));
  const [method, setMethod] = useState<PaymentMethod>('efectivo');
  const [discount, setDiscount] = useState<string>('');
  const [downPayment, setDownPayment] = useState<string>('');
  const [numPayments, setNumPayments] = useState<number>(12);
  const [frequency, setFrequency] = useState<Frequency>('quincenal');
  const [notes, setNotes] = useState<string>('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showSchedulePreview, setShowSchedulePreview] = useState(false);

  const customerForm = useForm<QuickCustomerForm>();

  useEffect(() => {
    if (!tutorialSession) return;
    if (!customerId) setCustomerId(String(tutorialSession.customer_id));
    if (!selectedProductId && products.length > 0) {
      const available = products.filter((p) => p.available > 0);
      const preferred =
        available.find((p) => p.id === tutorialSession.product_id) ?? available[0] ?? products[0];
      if (preferred) setSelectedProductId(String(preferred.id));
    }
  }, [tutorialSession, customerId, selectedProductId, products]);

  useEffect(() => {
    if (showNewCustomer && tutorialSession) {
      customerForm.reset({
        name: `Cliente Prueba (${tutorialSession.id.slice(0, 4).toUpperCase()})`,
        phone: '8670009999',
        address: '',
        neighborhood: '',
        city: '',
      });
    }
  }, [showNewCustomer, tutorialSession, customerForm]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        Boolean(p.model?.toLowerCase().includes(q)) ||
        Boolean(p.color?.toLowerCase().includes(q))
    );
  }, [products, productQuery]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === customerId) ?? null,
    [customers, customerId]
  );
  const { data: customerCreditSummary } = useCustomerSummary(selectedCustomer?.id ?? null);

  const cashSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price_cash * item.qty, 0),
    [cart]
  );
  const creditSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price_credit * item.qty, 0),
    [cart]
  );

  const isCredit = saleType === 'credito';
  const isApartado = saleType === 'apartado';
  const isCash = saleType === 'contado';
  const selectedProduct = products.find((product) => String(product.id) === selectedProductId);
  const selectedUnitPrice = selectedProduct
    ? (isCredit ? selectedProduct.price_credit : selectedProduct.price_cash)
    : 0;
  const subtotal = isCredit ? creditSubtotal : cashSubtotal;

  // Deducción inteligente por producto: si es contado aplica hasta 20% respetando costo cuando está capturado.
  const discountDeduction = useMemo(() => {
    if (cart.length === 0) {
      return { eligibleTotal: 0, eligibleCount: 0, blockedNames: [] as string[] };
    }
    if (isCredit) {
      return { eligibleTotal: 0, eligibleCount: 0, blockedNames: [] as string[] };
    }
    let eligibleTotal = 0;
    let eligibleCount = 0;
    const blockedNames: string[] = [];
    for (const { product, qty } of cart) {
      const lineCash = product.price_cash * qty;
      const twentyPct = Math.round(lineCash * 0.2 * 100) / 100;
      const pctCap = product.max_cash_discount_pct;
      if (typeof pctCap === 'number') {
        const capAmt = Math.round(lineCash * (pctCap / 100) * 100) / 100;
        const usable = Math.min(twentyPct, Math.max(0, capAmt));
        if (usable > 0) {
          eligibleTotal += usable;
          eligibleCount += 1;
        } else {
          blockedNames.push(product.name);
        }
      } else {
        const costVal = (product.cost ?? 0) * qty;
        if (costVal > 0) {
          const safeMargin = Math.max(0, Math.round((lineCash - costVal) * 100) / 100);
          const usable = Math.min(twentyPct, safeMargin);
          if (usable > 0) {
            eligibleTotal += usable;
            eligibleCount += 1;
          } else {
            blockedNames.push(product.name);
          }
        } else {
          eligibleTotal += twentyPct;
          eligibleCount += 1;
        }
      }
    }
    return {
      eligibleTotal: Math.round(eligibleTotal * 100) / 100,
      eligibleCount,
      blockedNames,
    };
  }, [cart, isCredit]);

  const discountNum = Math.max(0, Number(discount || 0));
  const maxSellerDiscount = isCash ? discountDeduction.eligibleTotal : 0;
  const needsAdminDiscount = user?.role !== 'admin' && discountNum > maxSellerDiscount + 0.01;
  const total = Math.max(0, subtotal - discountNum);
  const downNum = isCash ? total : Math.max(0, Number(downPayment || 0));
  const financedBalance = Math.max(0, total - downNum);
  const creditCharge = isCredit ? Math.max(0, creditSubtotal - cashSubtotal) : 0;
  const estimatedInstallment = isCredit && numPayments > 0 ? financedBalance / numPayments : 0;

  const schedulePreview = useMemo(() => {
    if (!isCredit || financedBalance <= 0 || numPayments <= 0) return [];
    const todayIso = todayMatamorosIso();
    const totalCents = Math.round(financedBalance * 100);
    const baseCents = Math.floor(totalCents / numPayments);
    return Array.from({ length: numPayments }, (_, idx) => {
      const n = idx + 1;
      const centsAmount = n === numPayments ? totalCents - baseCents * (numPayments - 1) : baseCents;
      return {
        number: n,
        dueDate: computeDueDate(todayIso, frequency, n),
        amount: centsAmount / 100,
      };
    });
  }, [isCredit, financedBalance, numPayments, frequency]);

  const handleAddProduct = () => {
    const prod = products.find((p) => String(p.id) === selectedProductId);
    if (!prod) {
      toastHelpers.warning('Selecciona un producto del catálogo');
      return;
    }
    if (selectedQty < 1 || !Number.isInteger(selectedQty)) {
      toastHelpers.warning('La cantidad debe ser al menos 1');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === prod.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === prod.id ? { ...item, qty: item.qty + selectedQty } : item
        );
      }
      return [...prev, { product: prod, qty: selectedQty }];
    });
    setSelectedProductId('');
    setSelectedQty(1);
  };

  const updateCartQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId ? { ...item, qty: Math.max(0, item.qty + delta) } : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const validateBeforeSale = (): string | null => {
    if (cart.length === 0) return 'Agrega al menos un producto a la venta';
    if (!customerId) return 'Selecciona un cliente';
    if (quoteSeed) {
      if (quoteSeed.status === 'convertida') return 'Esta cotización ya fue convertida en venta';
      if (quoteSeed.valid_until < todayMatamorosIso()) return 'La cotización ya venció; genera una nueva';
    }
    if (discountNum > subtotal) return 'El descuento no puede superar el subtotal';
    if (needsAdminDiscount) {
      return isCash
        ? 'El descuento rebasa el margen permitido al contado; solicita autorización de administrador'
        : 'Esta modalidad no admite descuento de vendedor; solicita autorización de administrador';
    }
    if (isApartado) {
      if (downNum > total) return 'El anticipo no puede ser mayor al total';
      if (!apartadoExpiresAt || apartadoExpiresAt < todayMatamorosIso()) return 'Selecciona una fecha límite vigente para el apartado';
    }
    if (isCredit) {
      if (!selectedCustomer?.credit_approved) return 'El cliente seleccionado no tiene crédito aprobado';
      if (downNum > total) return 'El enganche no puede ser mayor al total';
      if (numPayments < 1 || numPayments > 104) return 'El número de pagos debe estar entre 1 y 104';
      const availableCredit = customerCreditSummary?.available_credit ?? selectedCustomer.credit_limit ?? 0;
      if (financedBalance > availableCredit + 0.01) {
        return `El saldo a financiar (${mxn(financedBalance)}) supera el crédito disponible (${mxn(availableCredit)})`;
      }
    }
    return null;
  };

  const handleConfirmSale = async () => {
    const validationError = validateBeforeSale();
    if (validationError) {
      toastHelpers.error(validationError);
      setShowConfirm(false);
      return;
    }

    try {
      const res = await createSale.mutateAsync({
        customer_id: Number(customerId),
        type: saleType,
        method,
        discount: discountNum,
        down_payment: isCash ? total : downNum,
        num_payments: isCredit ? numPayments : undefined,
        frequency: isCredit ? frequency : undefined,
        apartado_expires_at: isApartado ? apartadoExpiresAt : undefined,
        notes: notes.trim() || undefined,
        ...(quoteSeed?.id ? { quote_id: quoteSeed.id } : {}),
        ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
        items: cart.map((item) => ({ product_id: item.product.id, qty: item.qty })),
      });
      toastHelpers.success('Venta registrada correctamente');
      setShowConfirm(false);
      if (!tutorialSession) navigate(`/ventas/${res.id}`);
      else window.dispatchEvent(new CustomEvent('nova:tour-advance'));
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar la venta');
    }
  };

  const handleSaveQuote = async () => {
    if (cart.length === 0) {
      toastHelpers.error('Agrega al menos un producto para cotizar');
      return;
    }
    if (!customerId) {
      toastHelpers.error('Selecciona un cliente para la cotización');
      return;
    }
    try {
      await createQuote.mutateAsync({
        customer_id: Number(customerId),
        ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
        items: cart.map((item) => ({ product_id: item.product.id, qty: item.qty })),
      });
      toastHelpers.success(
        tutorialSession
          ? 'Cotización de práctica guardada (se limpiará al salir de la guía)'
          : `Cotización guardada con vigencia de ${settings?.quote_valid_days ?? 15} días`
      );
      if (tutorialSession) {
        window.dispatchEvent(new CustomEvent('nova:tour-advance'));
      } else {
        navigate('/cotizaciones');
      }
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar la cotización');
    }
  };

  const handleCreateQuickCustomer = customerForm.handleSubmit(async (values) => {
    try {
      const created = await createCustomer.mutateAsync({
        ...values,
        ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
      });
      toastHelpers.success(`Cliente "${created.name}" registrado`);
      setCustomerId(String(created.id));
      customerForm.reset();
      setShowNewCustomer(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el cliente');
    }
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nueva venta"
        description="Arma el pedido, elige contado o crédito y genera la nota o cotización"
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 space-y-6">
          {/* Paso 1: Productos */}
          <Card>
            <CardHeader
              title="1. Productos"
              description="Busca en inventario y agrega piezas al pedido"
              action={
                cart.length > 0 && (
                  <Badge variant="default" size="sm">
                    {cart.reduce((s, i) => s + i.qty, 0)} piezas
                  </Badge>
                )
              }
            />
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                <input
                  type="search"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Filtrar catálogo por clave o nombre..."
                  className="min-w-0 sm:col-span-1 lg:col-span-4 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  disabled={loadingProducts}
                  aria-label="Seleccionar producto"
                  data-tour="sale-product"
                  className="min-w-0 sm:col-span-2 lg:col-span-5 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="">{loadingProducts ? 'Cargando catálogo...' : 'Seleccionar producto...'}</option>
                  {filteredProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name} (disp: {p.available}) — {mxn(isCredit ? p.price_credit : p.price_cash)}
                    </option>
                  ))}
                </select>
                <div className="min-w-0 sm:col-span-2 lg:col-span-3 flex gap-2">
                  <input
                    type="number"
                    min={1}
                    value={selectedQty}
                    onChange={(e) => setSelectedQty(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Cantidad"
                    className="w-20 shrink-0 px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <Button type="button" data-tour="sale-add" onClick={handleAddProduct} leftIcon={<Plus className="h-4 w-4" />} className="flex-1">
                    Agregar
                  </Button>
                </div>
              </div>

              {selectedProduct && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50/70 px-4 py-3 dark:border-primary-900/60 dark:bg-primary-950/30">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">{selectedProduct.name}</p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {selectedProduct.sku} · {isCredit ? 'Precio a crédito' : 'Precio de contado'} · {selectedProduct.available} disponibles
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-lg font-bold text-primary-700 dark:text-primary-300">{mxn(selectedUnitPrice * selectedQty)}</p>
                    <p className="text-xs text-neutral-500">{mxn(selectedUnitPrice)} por pieza · {selectedQty} {selectedQty === 1 ? 'pieza' : 'piezas'}</p>
                  </div>
                </div>
              )}

              {cart.length === 0 ? (
                <div className="border border-dashed border-neutral-300 dark:border-neutral-700 rounded-xl">
                  <EmptyState
                    icon={ShoppingCart}
                    title="Tu pedido está vacío"
                    description="Selecciona productos del catálogo arriba para calcular totales de contado o crédito."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full text-sm">
                    <thead className="bg-neutral-50 dark:bg-neutral-800/60 text-xs uppercase text-neutral-500">
                      <tr>
                        <th className="px-3.5 py-2.5 text-left">Producto</th>
                        <th className="px-3.5 py-2.5 text-center">Cantidad</th>
                        <th className="px-3.5 py-2.5 text-right">Contado</th>
                        <th className="px-3.5 py-2.5 text-right">Crédito</th>
                        <th className="px-3.5 py-2.5 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {cart.map(({ product, qty }) => {
                        const onOrder = qty > product.available;
                        return (
                          <tr key={product.id}>
                            <td className="px-3.5 py-3">
                              <p className="font-medium text-neutral-900 dark:text-neutral-100">{product.name}</p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-neutral-500">
                                <span className="font-mono">{product.sku}</span>
                                <span>Disp: {product.available}</span>
                                {onOrder && (
                                  <Badge variant="warning" size="sm">
                                    Sobre pedido
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-3.5 py-3">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(product.id, -1)}
                                  aria-label={`Disminuir cantidad de ${product.name}`}
                                  className="p-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(product.id, 1)}
                                  aria-label={`Aumentar cantidad de ${product.name}`}
                                  className="p-1 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3.5 py-3 text-right tabular-nums text-neutral-700 dark:text-neutral-300">
                              {mxn(product.price_cash * qty)}
                            </td>
                            <td className="px-3.5 py-3 text-right tabular-nums font-medium text-neutral-900 dark:text-neutral-100">
                              {mxn(product.price_credit * qty)}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => updateCartQty(product.id, -qty)}
                                aria-label={`Quitar ${product.name}`}
                                className="p-1.5 text-neutral-400 hover:text-error-DEFAULT rounded-lg hover:bg-error-bg/60 dark:hover:bg-error-bgDark/40 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Paso 2: Cliente y condiciones */}
          <Card>
            <CardHeader
              title="2. Cliente y condiciones de pago"
              description="Define el comprador, tipo de operación y plan"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<UserPlus className="h-4 w-4" />}
                  onClick={() => setShowNewCustomer(true)}
                >
                  Nuevo cliente
                </Button>
              }
            />
            <CardContent className="space-y-5">
              <div>
                <label htmlFor="sale-customer" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Cliente <span className="text-error-DEFAULT">*</span>
                </label>
                <select
                  id="sale-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  disabled={loadingCustomers}
                  data-tour="sale-customer"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                >
                  <option value="">{loadingCustomers ? 'Cargando clientes...' : 'Selecciona un cliente...'}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.phone} {c.credit_approved ? `(Crédito: ${mxn(c.credit_limit)})` : '(Sin crédito)'}
                    </option>
                  ))}
                </select>
                {selectedCustomer && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {selectedCustomer.credit_approved ? (
                      <Badge variant="success" size="sm" dot>
                        Crédito aprobado · Disponible {mxn(customerCreditSummary?.available_credit ?? selectedCustomer.credit_limit)} / {mxn(selectedCustomer.credit_limit)}
                      </Badge>
                    ) : (
                      <Badge variant="neutral" size="sm" dot>
                        Crédito no aprobado (solo contado)
                      </Badge>
                    )}
                    {customerCreditSummary && customerCreditSummary.overdue_total > 0 && (
                      <Badge variant="error" size="sm">
                        Atraso: {mxn(customerCreditSummary.overdue_total)}
                      </Badge>
                    )}
                    {selectedCustomer.neighborhood && (
                      <span className="text-neutral-500">Col. {selectedCustomer.neighborhood}</span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <span className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Modalidad de venta
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    data-tour="sale-cash"
                    onClick={() => setSaleType('contado')}
                    className={cn(
                      'flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all',
                      saleType === 'contado'
                        ? 'border-primary-700 bg-primary-50/70 dark:bg-primary-900/20 text-primary-900 dark:text-primary-100 ring-1 ring-primary-700'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                    )}
                  >
                    <Banknote className="h-5 w-5 text-primary-700 dark:text-primary-300 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Contado</p>
                      <p className="text-xs text-neutral-500">{mxn(cashSubtotal)}</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-tour="sale-credit"
                    onClick={() => {
                      setSaleType('credito');
                      if (user?.role !== 'admin') setDiscount('');
                    }}
                    className={cn(
                      'flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all',
                      saleType === 'credito'
                        ? 'border-primary-700 bg-primary-50/70 dark:bg-primary-900/20 text-primary-900 dark:text-primary-100 ring-1 ring-primary-700'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                    )}
                  >
                    <CreditCard className="h-5 w-5 text-primary-700 dark:text-primary-300 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Crédito</p>
                      <p className="text-xs text-neutral-500">{mxn(creditSubtotal)}</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSaleType('apartado');
                      if (user?.role !== 'admin') setDiscount('');
                    }}
                    className={cn(
                      'flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all',
                      saleType === 'apartado'
                        ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-900/20 text-amber-950 dark:text-amber-100 ring-1 ring-amber-600'
                        : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                    )}
                  >
                    <Calendar className="h-5 w-5 text-amber-600 dark:text-amber-300 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">Apartado</p>
                      <p className="text-xs text-neutral-500">Reserva {mxn(cashSubtotal)}</p>
                    </div>
                  </button>
                </div>
                {isCredit && selectedCustomer && !selectedCustomer.credit_approved && (
                  <div className="mt-2.5 flex items-center gap-2 p-2.5 rounded-lg bg-warning-bg dark:bg-warning-bgDark text-warning-dark dark:text-warning-light text-xs">
                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                    <span>Este cliente no tiene crédito aprobado por administración. Cambia a contado o aprueba su crédito en Clientes.</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sale-method" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {isCredit ? 'Forma del enganche' : 'Forma de pago'}
                  </label>
                  <select
                    id="sale-method"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    data-tour="sale-method"
                    className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="sale-discount" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                      Descuento ($)
                    </label>
                    {!isCredit && discountDeduction.eligibleTotal > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiscount(discountDeduction.eligibleTotal.toFixed(2))}
                        className="text-[11px] font-bold text-[#b4532a] dark:text-amber-300 hover:underline"
                      >
                        Aplicar 20% contado ({mxn(discountDeduction.eligibleTotal)})
                      </button>
                    )}
                  </div>
                  <input
                    id="sale-discount"
                    type="number"
                    min={0}
                    step="any"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    disabled={isCredit && user?.role !== 'admin'}
                    placeholder="0.00"
                    className={cn(
                      'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-neutral-900 tabular-nums focus:outline-none focus:ring-2',
                      needsAdminDiscount
                        ? 'border-error-DEFAULT focus:ring-error-DEFAULT'
                        : 'border-neutral-300 dark:border-neutral-700 focus:ring-primary-500'
                    )}
                  />
                  {subtotal > 0 && (
                    <p className={cn('mt-1 text-xs', needsAdminDiscount ? 'text-error-DEFAULT' : 'text-neutral-500')}>
                      {needsAdminDiscount
                        ? `Excede el máximo permitido (${mxn(maxSellerDiscount)})`
                        : isCredit
                          ? 'Venta a crédito: no aplica descuento de vendedor'
                          : discountDeduction.eligibleTotal > 0
                            ? `Descuento contado (hasta 20% en ${discountDeduction.eligibleCount} prod.): ${mxn(discountDeduction.eligibleTotal)}`
                            : 'Sin margen para descuento de contado en los productos elegidos'}
                    </p>
                  )}
                </div>
              </div>

              {isApartado && (
                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="apartado-down" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Anticipo inicial ($)
                    </label>
                    <input
                      id="apartado-down"
                      type="number"
                      min={0}
                      step="any"
                      value={downPayment}
                      onChange={(e) => setDownPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="apartado-expires" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Fecha límite para liquidar o convertir
                    </label>
                    <input
                      id="apartado-expires"
                      type="date"
                      value={apartadoExpiresAt}
                      min={todayMatamorosIso()}
                      onChange={(e) => setApartadoExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                    />
                  </div>
                </div>
              )}

              {isCredit && (
                <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-neutral-500 mr-1">Planes rápidos:</span>
                    {[6, 12, 18, 24].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setNumPayments(q)}
                        className={cn(
                          'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors',
                          numPayments === q
                            ? 'bg-primary-700 text-white border-primary-700'
                            : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-600'
                        )}
                      >
                        {q} pagos
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="sale-down" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                        Enganche ($)
                      </label>
                      <input
                        id="sale-down"
                        type="number"
                        min={0}
                        step="any"
                        value={downPayment}
                        onChange={(e) => setDownPayment(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="sale-num-payments" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                        Número de pagos
                      </label>
                      <input
                        id="sale-num-payments"
                        type="number"
                        min={1}
                        max={104}
                        value={numPayments}
                        onChange={(e) => setNumPayments(Math.max(1, Math.min(104, Number(e.target.value) || 1)))}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="sale-frequency" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                        Frecuencia
                      </label>
                      <select
                        id="sale-frequency"
                        value={frequency}
                        onChange={(e) => setFrequency(e.target.value as Frequency)}
                        data-tour="sale-frequency"
                        className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                      >
                        {FREQUENCIES.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {schedulePreview.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowSchedulePreview((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 dark:text-primary-300 hover:underline"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        {showSchedulePreview ? 'Ocultar calendario proyectado' : `Ver ${schedulePreview.length} fechas de pago proyectadas`}
                      </button>

                      {showSchedulePreview && (
                        <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto scrollbar-thin pr-1">
                          {schedulePreview.map((inst) => (
                            <div
                              key={inst.number}
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs flex justify-between tabular-nums"
                            >
                              <span className="text-neutral-500">#{inst.number} · {day(inst.dueDate)}</span>
                              <span className="font-semibold">{mxn(inst.amount)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="sale-notes" className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Notas internas (opcional)
                </label>
                <textarea
                  id="sale-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Indicaciones de entrega, color especial, horario..."
                  className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Columna derecha: Resumen Sticky */}
        <div className="xl:sticky xl:top-24 space-y-4">
          <Card padding="lg" className="border-primary-200/70 dark:border-neutral-800">
            <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 mb-4">Resumen de operación</h3>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Artículos</span>
                <span className="tabular-nums font-medium">{cart.reduce((s, i) => s + i.qty, 0)}</span>
              </div>
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Precio de contado</span>
                <span className="tabular-nums">{mxn(cashSubtotal)}</span>
              </div>
              {isApartado && (
                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="apartado-down" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Anticipo inicial ($)
                    </label>
                    <input
                      id="apartado-down"
                      type="number"
                      min={0}
                      step="any"
                      value={downPayment}
                      onChange={(e) => setDownPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="apartado-expires" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Fecha límite para liquidar o convertir
                    </label>
                    <input
                      id="apartado-expires"
                      type="date"
                      value={apartadoExpiresAt}
                      min={todayMatamorosIso()}
                      onChange={(e) => setApartadoExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                    />
                  </div>
                </div>
              )}

              {isCredit && (
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Cargo por crédito</span>
                  <span className="tabular-nums">+{mxn(creditCharge)}</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Descuento</span>
                <span className="tabular-nums text-success-dark dark:text-success-light">-{mxn(discountNum)}</span>
              </div>
              <div className="flex justify-between items-baseline pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">Total venta</span>
                <span className="text-2xl font-bold text-primary-700 dark:text-primary-300 tabular-nums">{mxn(total)}</span>
              </div>

              {isApartado && (
                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="apartado-down" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Anticipo inicial ($)
                    </label>
                    <input
                      id="apartado-down"
                      type="number"
                      min={0}
                      step="any"
                      value={downPayment}
                      onChange={(e) => setDownPayment(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="apartado-expires" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Fecha límite para liquidar o convertir
                    </label>
                    <input
                      id="apartado-expires"
                      type="date"
                      value={apartadoExpiresAt}
                      min={todayMatamorosIso()}
                      onChange={(e) => setApartadoExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                    />
                  </div>
                </div>
              )}

              {isCredit && (
                <div className="mt-3 pt-3 border-t border-dashed border-neutral-200 dark:border-neutral-700 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Enganche inicial</span>
                    <span className="font-semibold tabular-nums">{mxn(downNum)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Saldo financiado</span>
                    <span className="font-semibold tabular-nums">{mxn(financedBalance)}</span>
                  </div>
                  <div className="flex justify-between text-primary-700 dark:text-primary-300 font-medium pt-1">
                    <span>{numPayments} pagos ({frequency})</span>
                    <span className="tabular-nums">~{mxn(estimatedInstallment)} c/u</span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              <Button
                type="button"
                data-tour="sale-register"
                fullWidth
                size="lg"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={() => {
                  const err = validateBeforeSale();
                  if (err) {
                    toastHelpers.error(err);
                    return;
                  }
                  setShowConfirm(true);
                }}
                loading={createSale.isPending}
              >
                Registrar venta
              </Button>
              <Button
                type="button"
                data-tour="sale-quote"
                variant="outline"
                fullWidth
                leftIcon={<FileText className="h-4 w-4" />}
                onClick={() => void handleSaveQuote()}
                loading={createQuote.isPending}
              >
                Guardar como cotización
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={() => void handleConfirmSale()}
        title="Confirmar registro de venta"
        message={`¿Confirmas registrar esta venta de ${saleType} para ${selectedCustomer?.name ?? ''} por un total de ${mxn(total)}?`}
        confirmText="Sí, registrar venta"
        loading={createSale.isPending}
      />

      <Modal isOpen={showNewCustomer} onClose={() => setShowNewCustomer(false)} title="Nuevo cliente rápido" size="md">
        <form onSubmit={(e) => void handleCreateQuickCustomer(e)} className="space-y-4">
          <FormField control={customerForm.control} name="name" label="Nombre completo" required />
          <FormField control={customerForm.control} name="phone" label="Teléfono" type="tel" required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={customerForm.control} name="address" label="Calle y número" />
            <FormField control={customerForm.control} name="neighborhood" label="Colonia" />
          </div>
          <FormField control={customerForm.control} name="city" label="Ciudad" />
          <div className="flex justify-end gap-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowNewCustomer(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={createCustomer.isPending}>
              Guardar cliente
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

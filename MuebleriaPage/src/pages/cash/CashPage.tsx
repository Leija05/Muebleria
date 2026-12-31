import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  CardHeader,
  Table,
  Button,
  Modal,
  FormField,
  Badge,
  KpiCard,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { useCashToday, useCloseCash, useCreateExpense } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, downloadCsv, formatFolio, mxn } from '@lib/utils/format';
import { PAYMENT_METHODS } from '@lib/utils/constants';
import type { CashExpenseRow, CashIncomeRow } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import {
  Plus,
  DollarSign,
  Download,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  CreditCard,
  Landmark,
  ShieldCheck,
  Lock,
  Banknote,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import { CashCloseAnimation } from '@components/ui/CashCloseAnimation';

const METHOD_BADGE: Record<string, 'success' | 'info' | 'neutral'> = {
  efectivo: 'success',
  tarjeta: 'info',
  transferencia: 'neutral',
};

const DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

interface CloseFormValues {
  counted: number;
  confirm_counted: number;
  notes: string;
}

export function CashPage() {
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const canClose = userRole === 'admin' || userRole === 'cobrador';

  const [selectedDate, setSelectedDate] = useState('');
  const { data: cash, isLoading } = useCashToday(selectedDate || undefined);
  const createExpense = useCreateExpense();
  const closeCash = useCloseCash();

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeStep, setCloseStep] = useState<1 | 2>(1);
  const [denomCounts, setDenomCounts] = useState<Record<number, number>>({});
  const [expectedAck, setExpectedAck] = useState(false);
  const [diffAck, setDiffAck] = useState(false);
  const [animation, setAnimation] = useState<{ amount: number; difference: number; closedBy?: string } | null>(null);

  const expenseForm = useForm<{ concept: string; category: string; amount: number; method: string }>({
    defaultValues: { category: 'Operación', method: 'efectivo' },
  });
  const closeForm = useForm<CloseFormValues>({
    defaultValues: { counted: 0, confirm_counted: 0, notes: '' },
  });
  const countedValue = closeForm.watch('counted');
  const confirmCountedValue = closeForm.watch('confirm_counted');

  const cashIncomeTotal = useMemo(
    () => (cash?.income ?? []).filter((i) => i.method === 'efectivo').reduce((s, i) => s + i.amount, 0),
    [cash]
  );
  const cashExpenseTotal = useMemo(
    () => (cash?.expenses ?? []).filter((e) => e.method === 'efectivo').reduce((s, e) => s + e.amount, 0),
    [cash]
  );
  const expected = cash?.expected ?? 0;
  const counted = Number(countedValue ?? 0);
  const difference = Number.isFinite(counted) ? Math.round((counted - expected) * 100) / 100 : 0;
  const denomTotal = useMemo(
    () => DENOMINATIONS.reduce((sum, d) => sum + d * (Number(denomCounts[d] ?? 0) || 0), 0),
    [denomCounts]
  );
  const countedMatches = Math.abs(Number(confirmCountedValue ?? -1) - counted) < 0.005;
  const canConfirmClose = expectedAck && countedMatches && (difference === 0 || diffAck);

  const openCloseModal = () => {
    setCloseStep(1);
    setDenomCounts({});
    setExpectedAck(false);
    setDiffAck(false);
    closeForm.reset({ counted: expected, confirm_counted: 0, notes: '' });
    setShowCloseModal(true);
  };

  const handleExpenseSubmit = expenseForm.handleSubmit(async (values) => {
    try {
      await createExpense.mutateAsync({
        concept: values.concept,
        category: values.category,
        amount: Number(values.amount),
        method: values.method,
      });
      toastHelpers.success('Gasto registrado en flujo de dinero');
      expenseForm.reset({ concept: '', category: 'Operación', amount: 0, method: 'efectivo' });
      setShowExpenseModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo registrar el gasto');
    }
  });

  const handleCloseSubmit = closeForm.handleSubmit(async (values) => {
    if (!canConfirmClose) {
      toastHelpers.warning('Completa las verificaciones de seguridad antes de cerrar');
      return;
    }
    try {
      const res = await closeCash.mutateAsync({
        counted: Number(values.counted),
        confirm_counted: Number(values.confirm_counted),
        expected_confirm: expected,
        difference_ack: difference !== 0 ? diffAck : undefined,
        notes: values.notes.trim() || undefined,
      });
      setShowCloseModal(false);
      setAnimation({ amount: res.counted, difference: res.difference, closedBy: res.closed_by_name });
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo cerrar la caja');
    }
  });

  const handleExportIncome = () => {
    if (!cash) return;
    downloadCsv(
      `caja-ingresos-${cash.day}.csv`,
      ['Recibo', 'Folio venta', 'Concepto', 'Forma', 'Monto', 'Recibió'],
      cash.income.map((i) => [i.id, formatFolio(i.folio), i.concept, i.method, i.amount, i.user_name ?? ''])
    );
  };

  const incomeColumns: Column<CashIncomeRow>[] = [
    { key: 'id', header: 'Recibo', cell: (r) => <span className="font-mono">#{r.id}</span> },
    { key: 'folio', header: 'Folio', cell: (r) => <span className="font-mono">#{formatFolio(r.folio)}</span> },
    { key: 'concept', header: 'Concepto', accessor: 'concept' },
    { key: 'method', header: 'Forma', cell: (r) => <Badge variant={METHOD_BADGE[r.method] ?? 'neutral'} size="sm">{r.method}</Badge> },
    { key: 'amount', header: 'Monto', align: 'right', cell: (r) => <span className="tabular-nums font-semibold">{mxn(r.amount)}</span> },
    { key: 'user_name', header: 'Recibió', cell: (r) => r.user_name ?? '—' },
  ];

  const expenseColumns: Column<CashExpenseRow>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono">#{r.id}</span> },
    {
      key: 'concept',
      header: 'Concepto',
      cell: (r) => (
        <div>
          <p className="font-medium">{r.concept}</p>
          {r.category && <p className="text-[11px] text-neutral-500">{r.category}</p>}
        </div>
      ),
    },
    { key: 'method', header: 'Forma', cell: (r) => <Badge variant={METHOD_BADGE[r.method] ?? 'neutral'} size="sm">{r.method}</Badge> },
    { key: 'amount', header: 'Monto', align: 'right', cell: (r) => <span className="tabular-nums font-semibold text-error-DEFAULT">{mxn(r.amount)}</span> },
  ];

  const isClosed = Boolean(cash?.closing);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Caja ${cash?.day ? `· ${day(cash.day)}` : 'de hoy'}`}
        description="Control diario de ingresos, salidas de efectivo y corte seguro"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Seleccionar fecha de caja"
              className="px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
            {!isClosed && canClose && (!selectedDate || selectedDate === cash?.day) && (
              <Button type="button" leftIcon={<Lock className="h-4 w-4" />} onClick={openCloseModal}>
                Cerrar el día
              </Button>
            )}
          </div>
        }
      />

      {isClosed && cash?.closing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="font-bold text-emerald-900 dark:text-emerald-200">Corte sellado · {day(cash.closing.day)}</p>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                Contado {mxn(cash.closing.counted)} · Esperado {mxn(cash.closing.expected)} · Diferencia {mxn(cash.closing.difference ?? 0)}
                {cash.closing.user_name ? ` · Cerró ${cash.closing.user_name}` : ''}
              </p>
              {cash.closing.notes && <p className="text-xs text-emerald-800/70 dark:text-emerald-300/70 mt-0.5">Nota: {cash.closing.notes}</p>}
            </div>
          </div>
          <Badge variant="success" dot>Caja cerrada</Badge>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Efectivo esperado" value={mxn(cash?.expected)} icon={DollarSign} tone="primary" loading={isLoading} />
        <KpiCard label="Ingresos (efectivo)" value={mxn(cashIncomeTotal)} icon={ArrowUpCircle} tone="success" loading={isLoading} />
        <KpiCard label="Gastos (efectivo)" value={mxn(cashExpenseTotal)} icon={ArrowDownCircle} tone="error" loading={isLoading} />
        <KpiCard
          label="Corte de caja"
          value={cash?.closing ? mxn(cash.closing.counted - cash.closing.expected) : 'Abierta'}
          subtitle={cash?.closing ? `Contado: ${mxn(cash.closing.counted)}` : 'Pendiente de cierre'}
          icon={CheckCircle2}
          tone={cash?.closing ? (cash.closing.counted === cash.closing.expected ? 'success' : 'warning') : 'neutral'}
          loading={isLoading}
        />
      </div>

      {cash?.totals_by_method && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card padding="md">
            <div className="flex items-center justify-between text-xs text-neutral-500">
              <span className="font-semibold flex items-center gap-1.5"><DollarSign className="h-3.5 w-3.5 text-emerald-600" /> Caja Efectivo</span>
              <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums">{mxn(cash.totals_by_method.efectivo.net)}</span>
            </div>
            <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
              Entradas: {mxn(cash.totals_by_method.efectivo.income)} · Salidas: {mxn(cash.totals_by_method.efectivo.expense)}
            </p>
          </Card>
          <Card padding="md">
            <div className="flex items-center justify-between text-xs text-neutral-500">
              <span className="font-semibold flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5 text-blue-600" /> Terminal Tarjeta</span>
              <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums">{mxn(cash.totals_by_method.tarjeta.net)}</span>
            </div>
            <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
              Entradas: {mxn(cash.totals_by_method.tarjeta.income)} · Salidas: {mxn(cash.totals_by_method.tarjeta.expense)}
            </p>
          </Card>
          <Card padding="md">
            <div className="flex items-center justify-between text-xs text-neutral-500">
              <span className="font-semibold flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5 text-primary-700" /> Banco / Transferencia</span>
              <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums">{mxn(cash.totals_by_method.transferencia.net)}</span>
            </div>
            <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
              Entradas: {mxn(cash.totals_by_method.transferencia.income)} · Salidas: {mxn(cash.totals_by_method.transferencia.expense)}
            </p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader
            title="Ingresos"
            description="Pagos recibidos de contado, enganches y abonos"
            action={
              <Button type="button" size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportIncome} disabled={!cash?.income?.length}>
                Exportar
              </Button>
            }
          />
          <CardContent>
            <Table columns={incomeColumns} data={cash?.income ?? []} keyExtractor={(r) => String(r.id)} loading={isLoading} emptyMessage="Sin ingresos en esta fecha" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title="Gastos y salidas"
            description="Salidas de caja y pagos a proveedores"
            action={
              <Button type="button" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowExpenseModal(true)}>
                Registrar gasto
              </Button>
            }
          />
          <CardContent>
            <Table columns={expenseColumns} data={cash?.expenses ?? []} keyExtractor={(r) => String(r.id)} loading={isLoading} emptyMessage="Sin gastos registrados" />
          </CardContent>
        </Card>
      </div>

      <Modal isOpen={showExpenseModal} onClose={() => setShowExpenseModal(false)} title="Registrar gasto o salida" size="sm">
        <form onSubmit={(e) => void handleExpenseSubmit(e)} className="space-y-4">
          <FormField control={expenseForm.control} name="concept" label="Concepto" placeholder="Ej. Gasolina reparto, papelería" required />
          <FormField
            control={expenseForm.control}
            name="category"
            label="Categoría del gasto"
            type="select"
            options={[
              { value: 'Operación', label: 'Operación / Tienda' },
              { value: 'Reparto', label: 'Reparto y combustible' },
              { value: 'Nómina', label: 'Nómina / Comisiones' },
              { value: 'Servicios', label: 'Luz, renta e internet' },
              { value: 'Proveedores', label: 'Pago a proveedores' },
              { value: 'General', label: 'General' },
            ]}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField control={expenseForm.control} name="amount" label="Monto ($)" type="number" step={0.01} min={0.01} required />
            <FormField
              control={expenseForm.control}
              name="method"
              label="Forma"
              type="select"
              options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowExpenseModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={createExpense.isPending}>
              Registrar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        title="Corte de caja seguro"
        description={`Paso ${closeStep} de 2 · ${day(cash?.day ?? new Date().toISOString())}`}
        size="md"
      >
        <div className="mb-4 flex items-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${closeStep === 1 ? 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-300' : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800'}`}>
            1. Conteo físico
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${closeStep === 2 ? 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-300' : 'bg-neutral-100 text-neutral-500 dark:bg-neutral-800'}`}>
            2. Confirmación
          </span>
        </div>

        <form onSubmit={(e) => void handleCloseSubmit(e)} className="space-y-4">
          {closeStep === 1 ? (
            <>
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/50 p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-500">Ingresos efectivo</span>
                  <span className="tabular-nums font-medium">{mxn(cashIncomeTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">Gastos efectivo</span>
                  <span className="tabular-nums font-medium text-error-DEFAULT">-{mxn(cashExpenseTotal)}</span>
                </div>
                <div className="flex justify-between border-t border-neutral-200 dark:border-neutral-700 pt-2 font-bold">
                  <span>Efectivo esperado en caja</span>
                  <span className="tabular-nums">{mxn(expected)}</span>
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-hidden">
                <div className="flex items-center justify-between bg-neutral-100 dark:bg-neutral-800 px-3.5 py-2">
                  <p className="text-xs font-bold flex items-center gap-1.5 text-neutral-800 dark:text-neutral-100">
                    <Banknote className="h-4 w-4 text-emerald-600" /> Auxiliar de conteo por denominación
                  </p>
                  <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">{mxn(denomTotal)}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3">
                  {DENOMINATIONS.map((denom) => (
                    <label key={denom} className="flex items-center justify-between gap-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2 py-1.5 text-xs">
                      <span className="font-semibold tabular-nums text-neutral-600 dark:text-neutral-300">${denom}</span>
                      <input
                        type="number"
                        min={0}
                        aria-label={`Billetes o monedas de ${denom}`}
                        value={denomCounts[denom] ?? ''}
                        onChange={(e) => setDenomCounts((prev) => ({ ...prev, [denom]: Math.max(0, Number(e.target.value) || 0) }))}
                        placeholder="0"
                        className="w-11 border-0 bg-transparent text-right text-xs font-bold tabular-nums focus:outline-none dark:text-neutral-100 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                    </label>
                  ))}
                </div>
                <div className="px-3 pb-3 flex justify-end">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={denomTotal <= 0}
                    onClick={() => closeForm.setValue('counted', denomTotal, { shouldValidate: true })}
                  >
                    Usar {mxn(denomTotal)} como contado
                  </Button>
                </div>
              </div>

              <FormField
                control={closeForm.control}
                name="counted"
                label="Efectivo contado físicamente ($)"
                type="number"
                step={0.01}
                min={0}
                required
                helperText="Cuenta billetes y monedas en caja o usa el auxiliar de denominaciones."
              />

              <div className={`flex justify-between rounded-lg px-3 py-2 text-xs font-semibold ${difference === 0 ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'}`}>
                <span>Diferencia estimada</span>
                <span className="tabular-nums">{mxn(difference)}</span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <Button type="button" variant="secondary" onClick={() => setShowCloseModal(false)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={!Number.isFinite(counted) || counted < 0}
                  rightIcon={<ChevronRight className="h-4 w-4" />}
                  onClick={() => setCloseStep(2)}
                >
                  Continuar a confirmación
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border-2 border-primary-200 dark:border-primary-800 bg-gradient-to-br from-neutral-50 to-primary-50/40 dark:from-neutral-800 dark:to-primary-950/20 p-4 space-y-2 text-sm">
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary-700 dark:text-primary-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Resumen para sellar el corte
                </p>
                <div className="flex justify-between"><span className="text-neutral-500">Esperado</span><span className="font-semibold tabular-nums">{mxn(expected)}</span></div>
                <div className="flex justify-between"><span className="text-neutral-500">Contado</span><span className="font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">{mxn(counted)}</span></div>
                <div className={`flex justify-between border-t border-neutral-200 dark:border-neutral-700 pt-2 font-bold ${difference === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                  <span>Diferencia</span>
                  <span className="tabular-nums">{mxn(difference)}</span>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3 cursor-pointer">
                <input type="checkbox" checked={expectedAck} onChange={(e) => setExpectedAck(e.target.checked)} className="mt-0.5 h-4 w-4 text-primary-700 rounded cursor-pointer" />
                <span className="text-xs text-neutral-700 dark:text-neutral-300">
                  Confirmo que el efectivo esperado de esta caja es <strong>{mxn(expected)}</strong> y que no hay movimientos nuevos pendientes.
                </span>
              </label>

              <FormField
                control={closeForm.control}
                name="confirm_counted"
                label="Vuelve a capturar el efectivo contado ($)"
                type="number"
                step={0.01}
                min={0}
                required
                helperText="Doble captura para evitar errores de digitación en el cierre."
              />
              {Number(confirmCountedValue ?? 0) > 0 && !countedMatches && (
                <p className="text-xs font-semibold text-error-DEFAULT">La confirmación debe coincidir exactamente con {mxn(counted)}</p>
              )}

              {difference !== 0 && (
                <div className="space-y-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/20 p-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={diffAck} onChange={(e) => setDiffAck(e.target.checked)} className="mt-0.5 h-4 w-4 text-amber-700 rounded cursor-pointer" />
                    <span className="text-xs text-amber-900 dark:text-amber-200">
                      Revisé físicamente la caja y acepto la diferencia de <strong>{mxn(difference)}</strong> antes de sellar el corte.
                    </span>
                  </label>
                  <FormField control={closeForm.control} name="notes" label="Motivo de la diferencia" placeholder="Ej. Abono no registrado, cambio de billetes" />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <Button type="button" variant="secondary" leftIcon={<ChevronLeft className="h-4 w-4" />} onClick={() => setCloseStep(1)}>
                  Atrás
                </Button>
                <Button type="submit" disabled={!canConfirmClose} loading={closeCash.isPending} leftIcon={<Lock className="h-4 w-4" />}>
                  Sellar y cerrar caja
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {animation && <CashCloseAnimation {...animation} onDone={() => setAnimation(null)} />}
    </div>
  );
}

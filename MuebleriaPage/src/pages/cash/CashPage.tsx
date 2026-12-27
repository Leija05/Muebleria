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
import { day, downloadCsv, formatFolio, mxn } from '@lib/utils/format';
import { PAYMENT_METHODS } from '@lib/utils/constants';
import type { CashExpenseRow, CashIncomeRow } from '@lib/types';
import { Plus, DollarSign, Download, Calculator, ArrowDownCircle, ArrowUpCircle, CheckCircle2, CreditCard, Landmark } from 'lucide-react';

const METHOD_BADGE: Record<string, 'success' | 'info' | 'neutral'> = {
  efectivo: 'success',
  tarjeta: 'info',
  transferencia: 'neutral',
};

export function CashPage() {
  const [selectedDate, setSelectedDate] = useState('');
  const { data: cash, isLoading } = useCashToday(selectedDate || undefined);
  const createExpense = useCreateExpense();
  const closeCash = useCloseCash();

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);

  const expenseForm = useForm<{ concept: string; category: string; amount: number; method: string }>({
    defaultValues: { category: 'Operación', method: 'efectivo' },
  });
  const closeForm = useForm<{ counted: number }>();
  const countedValue = closeForm.watch('counted');

  const cashIncomeTotal = useMemo(
    () => (cash?.income ?? []).filter((i) => i.method === 'efectivo').reduce((s, i) => s + i.amount, 0),
    [cash]
  );
  const cashExpenseTotal = useMemo(
    () => (cash?.expenses ?? []).filter((e) => e.method === 'efectivo').reduce((s, e) => s + e.amount, 0),
    [cash]
  );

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
    try {
      const res = await closeCash.mutateAsync({ counted: Number(values.counted) });
      toastHelpers.success(`Corte registrado · Diferencia: ${mxn(res.difference)}`);
      setShowCloseModal(false);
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
        description="Control diario de ingresos, salidas de efectivo y corte"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Seleccionar fecha de caja"
              className="px-3 py-1.5 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
            {!isClosed && (
              <Button type="button" leftIcon={<Calculator className="h-4 w-4" />} onClick={() => setShowCloseModal(true)}>
                Cerrar el día
              </Button>
            )}
          </div>
        }
      />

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

      <Modal isOpen={showCloseModal} onClose={() => setShowCloseModal(false)} title="Corte de caja del día" size="sm">
        <form onSubmit={(e) => void handleCloseSubmit(e)} className="space-y-4">
          <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">Ingresos efectivo</span>
              <span className="tabular-nums">{mxn(cashIncomeTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Gastos efectivo</span>
              <span className="tabular-nums text-error-DEFAULT">-{mxn(cashExpenseTotal)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-700 font-bold">
              <span>Efectivo esperado</span>
              <span className="tabular-nums">{mxn(cash?.expected)}</span>
            </div>
            {countedValue !== undefined && !Number.isNaN(Number(countedValue)) && (
              <div className="flex justify-between text-xs pt-1">
                <span className="text-neutral-500">Diferencia estimada</span>
                <span className="font-semibold tabular-nums">
                  {mxn(Number(countedValue) - (cash?.expected ?? 0))}
                </span>
              </div>
            )}
          </div>
          <FormField
            control={closeForm.control}
            name="counted"
            label="Efectivo contado físicamente ($)"
            type="number"
            step={0.01}
            min={0}
            required
            helperText="Cuenta billetes y monedas en caja antes de confirmar."
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowCloseModal(false)}>
              Cancelar
            </Button>
            <Button type="submit" leftIcon={<Calculator className="h-4 w-4" />} loading={closeCash.isPending}>
              Confirmar corte
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

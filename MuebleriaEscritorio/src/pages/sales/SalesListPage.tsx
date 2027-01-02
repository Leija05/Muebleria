import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@components/layout/PageHeader';
import {
  Card,
  CardContent,
  Button,
  Badge,
  Table,
  SearchFilterBar,
  KpiCard,
  QueryErrorState,
  type Column,
} from '@components/ui';
import { useSales } from '@hooks/useApi';
import { useDebounce } from '@hooks/useDebounce';
import { useAuth } from '@lib/auth';
import { canAccessPage } from '@lib/auth/permissions';
import { day, downloadCsv, formatFolio, mxn, todayMatamorosIso } from '@lib/utils/format';
import type { SaleSummary } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { Plus, Download, Receipt, DollarSign, AlertTriangle, CheckCircle2 } from 'lucide-react';

const STATUS_BADGE: Record<SaleSummary['status'], { label: string; variant: 'info' | 'success' | 'error' | 'warning' }> = {
  activa: { label: 'Activa', variant: 'info' },
  apartado: { label: 'Apartado', variant: 'warning' },
  liquidada: { label: 'Liquidada', variant: 'success' },
  cancelada: { label: 'Cancelada', variant: 'error' },
};

export function SalesListPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const { data: sales = [], isLoading, isError, error, refetch } = useSales(debouncedSearch || undefined);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (statusFilter && s.status !== statusFilter) return false;
      if (typeFilter && s.type !== typeFilter) return false;
      return true;
    });
  }, [sales, statusFilter, typeFilter]);

  const stats = useMemo(() => {
    const active = filteredSales.filter((s) => s.status !== 'cancelada');
    return {
      totalSold: active.reduce((sum, s) => sum + s.total, 0),
      totalBalance: active.reduce((sum, s) => sum + s.balance, 0),
      totalOverdue: active.reduce((sum, s) => sum + s.overdue, 0),
      count: filteredSales.length,
    };
  }, [filteredSales]);

  const canCreate = canAccessPage((user?.role as Role) ?? 'vendedor', '/nueva-venta');

  const handleExport = () => {
    downloadCsv(
      `ventas-${todayMatamorosIso()}.csv`,
      ['Folio', 'Fecha', 'Cliente', 'Teléfono', 'Tipo', 'Estado', 'Total', 'Pagado', 'Saldo', 'Atraso'],
      filteredSales.map((s) => [
        formatFolio(s.id),
        day(s.created_at),
        s.customer ?? '',
        s.phone ?? '',
        s.type,
        s.status,
        s.total,
        s.paid,
        s.balance,
        s.overdue,
      ]),
      {
        title: 'Catálogo de ventas',
        subtitle: `Estado: ${statusFilter || 'todos'} · Tipo: ${typeFilter || 'todos'} · Búsqueda: ${debouncedSearch || 'todas'}`,
        summary: [
          `TOTAL VENDIDO: ${mxn(stats.totalSold)}`,
          `SALDO POR COBRAR: ${mxn(stats.totalBalance)}`,
          `ATRASO: ${mxn(stats.totalOverdue)} · REGISTROS: ${stats.count}`,
        ],
      },
    );
  };

  const columns: Column<SaleSummary>[] = [
    {
      key: 'id',
      header: 'Folio',
      sortable: true,
      cell: (row) => <span className="font-mono font-semibold text-primary-700 dark:text-primary-300">#{formatFolio(row.id)}</span>,
    },
    { key: 'created_at', header: 'Fecha', sortable: true, cell: (row) => day(row.created_at) },
    {
      key: 'customer',
      header: 'Cliente',
      sortable: true,
      cell: (row) => (
        <div>
          <p className="font-medium text-neutral-900 dark:text-neutral-100">{row.customer ?? '—'}</p>
          {row.phone && <p className="text-xs text-neutral-500">{row.phone}</p>}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Tipo',
      cell: (row) => (
        <Badge variant={row.type === 'credito' ? 'info' : 'neutral'} size="sm">
          {row.type === 'credito' ? 'Crédito' : 'Contado'}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortable: true,
      cell: (row) => <span className="tabular-nums font-medium">{mxn(row.total)}</span>,
    },
    {
      key: 'balance',
      header: 'Saldo',
      align: 'right',
      sortable: true,
      cell: (row) => <span className="tabular-nums">{mxn(row.balance)}</span>,
    },
    {
      key: 'overdue',
      header: 'Atraso',
      align: 'right',
      sortable: true,
      cell: (row) =>
        row.overdue > 0 ? (
          <span className="tabular-nums font-semibold text-error-DEFAULT">{mxn(row.overdue)}</span>
        ) : (
          <span className="text-neutral-400">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Pago',
      cell: (row) => {
        const badge = STATUS_BADGE[row.status] ?? { label: row.status, variant: 'neutral' as const };
        return (
          <Badge variant={badge.variant} size="sm" dot>
            {badge.label}
          </Badge>
        );
      },
    },
    {
      key: 'delivery_status',
      header: 'Entrega',
      cell: (row) => {
        const tot = row.total_qty ?? row.items?.reduce((acc, i) => acc + i.qty, 0) ?? 0;
        const del = row.delivered_qty ?? row.items?.reduce((acc, i) => acc + (i.delivered_qty ?? 0), 0) ?? 0;
        const status = row.delivery_status ?? (tot > 0 && del >= tot ? 'entregado' : del > 0 ? 'parcial' : 'pendiente');
        const variant = status === 'entregado' ? 'success' : status === 'parcial' ? 'warning' : status === 'cancelada' ? 'error' : 'neutral';
        const label = status === 'entregado' ? `Entregado (${del}/${tot})` : status === 'parcial' ? `Parcial (${del}/${tot})` : status === 'cancelada' ? 'Cancelada' : `Pendiente (0/${tot})`;
        return (
          <Badge variant={variant} size="sm" dot>
            {label}
          </Badge>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ventas"
        description="Historial de operaciones, saldos y documentos"
        actions={
          canCreate && (
            <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={() => navigate('/nueva-venta')}>
              Nueva venta
            </Button>
          )
        }
      />

      {isError && (
        <QueryErrorState title="No se pudieron cargar las ventas" error={error} onRetry={() => void refetch()} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Registros" value={stats.count} icon={Receipt} tone="neutral" loading={isLoading} />
        <KpiCard label="Total vendido" value={mxn(stats.totalSold)} icon={CheckCircle2} tone="success" loading={isLoading} />
        <KpiCard label="Saldo por cobrar" value={mxn(stats.totalBalance)} icon={DollarSign} tone="info" loading={isLoading} />
        <KpiCard label="Cartera atrasada" value={mxn(stats.totalOverdue)} icon={AlertTriangle} tone={stats.totalOverdue > 0 ? 'error' : 'neutral'} loading={isLoading} />
      </div>

      <Card>
        <CardContent>
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Buscar por folio, cliente o teléfono..."
            resultCount={filteredSales.length}
            filters={
              <>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filtrar por estado"
                  className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                >
                  <option value="">Todos los estados</option>
                  <option value="activa">Activa</option>
                  <option value="apartado">Apartado</option>
                  <option value="liquidada">Liquidada</option>
                  <option value="cancelada">Cancelada</option>
                </select>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filtrar por tipo"
                  className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
                >
                  <option value="">Todas las modalidades</option>
                  <option value="contado">Contado</option>
                  <option value="credito">Crédito</option>
                  <option value="apartado">Apartado</option>
                </select>
              </>
            }
            actions={
              <Button type="button" variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExport} disabled={filteredSales.length === 0}>
                Exportar Excel
              </Button>
            }
          />

          <Table
            columns={columns}
            data={filteredSales}
            keyExtractor={(row) => String(row.id)}
            loading={isLoading}
            sortable
            onRowClick={(row) => navigate(`/ventas/${row.id}`)}
            emptyMessage="No se encontraron ventas"
            emptyDescription="Ajusta los filtros o registra una nueva venta."
          />
        </CardContent>
      </Card>
    </div>
  );
}

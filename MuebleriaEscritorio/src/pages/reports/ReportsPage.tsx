import { useState } from 'react';
import { PageHeader } from '@components/layout';
import { Card, CardContent, CardHeader, KpiCard, Table, Button, Badge, EmptyState, type Column } from '@components/ui';
import { useReports } from '@hooks/useApi';
import type { ReportCommissionRow } from '@lib/types';
import { day, downloadCsv, mxn, todayMatamorosIso } from '@lib/utils/format';
import {
  TrendingUp,
  DollarSign,
  Package,
  AlertTriangle,
  Download,
  BarChart3,
  Percent,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

export function ReportsPage() {
  const [startDay, setStartDay] = useState('');
  const [endDay, setEndDay] = useState('');
  const { data, isLoading } = useReports(
    startDay || endDay ? { start_day: startDay || undefined, end_day: endDay || undefined } : undefined
  );

  const handleExportProducts = () => {
    if (!data?.top_products?.length) return;
    downloadCsv(
      `reporte-productos-${todayMatamorosIso()}.csv`,
      ['SKU', 'Producto', 'Unidades vendidas', 'Ingresos'],
      data.top_products.map((p) => [p.sku, p.name, p.qty, p.revenue]),
      {
        title: 'Top productos más vendidos',
        subtitle: 'Ranking de ingresos por mueble',
        summary: [
          `TOTAL DE UNIDADES: ${data.top_products.reduce((s, p) => s + Number(p.qty || 0), 0)}`,
          `INGRESOS ACUMULADOS: ${mxn(data.top_products.reduce((s, p) => s + Number(p.revenue || 0), 0))}`,
        ],
      },
    );
  };

  const handleExportCommissions = () => {
    const rows = data?.commissions_by_seller ?? [];
    if (!rows.length) return;
    downloadCsv(
      `liquidacion-comisiones-${todayMatamorosIso()}.csv`,
      ['Vendedor', 'Puesto', '% Comisión', 'Ventas', 'Contado', 'Crédito', 'Apartado', 'Total vendido', 'Comisión a pagar'],
      rows.map((r) => [
        r.seller_name,
        r.role,
        r.commission_pct,
        r.sales_count,
        r.cash_total,
        r.credit_total,
        r.apartado_total,
        r.total_sold,
        r.commission_total,
      ]),
      {
        title: 'Liquidación de Comisiones por Vendedor',
        subtitle: startDay || endDay ? `Periodo: ${startDay || 'inicio'} a ${endDay || 'hoy'}` : 'Histórico completo',
        summary: [
          `VENDEDORES: ${rows.length}`,
          `TOTAL COMISIONES: ${mxn(rows.reduce((s, r) => s + Number(r.commission_total || 0), 0))}`,
        ],
      },
    );
  };

  const commissionColumns: Column<ReportCommissionRow>[] = [
    {
      key: 'seller_name',
      header: 'Vendedor',
      cell: (r) => (
        <div>
          <span className="font-semibold">{r.seller_name}</span>
          <span className="ml-2 text-xs uppercase text-neutral-400">{r.role}</span>
        </div>
      ),
    },
    { key: 'sales_count', header: 'Ventas', align: 'center', cell: (r) => <Badge variant="info" size="sm">{r.sales_count}</Badge> },
    { key: 'commission_pct', header: '%', align: 'right', cell: (r) => <span className="tabular-nums text-xs">{r.commission_pct}%</span> },
    { key: 'cash_total', header: 'Contado', align: 'right', cell: (r) => <span className="tabular-nums text-xs">{mxn(r.cash_total)}</span> },
    { key: 'credit_total', header: 'Crédito', align: 'right', cell: (r) => <span className="tabular-nums text-xs">{mxn(r.credit_total)}</span> },
    { key: 'total_sold', header: 'Vendido', align: 'right', cell: (r) => <span className="tabular-nums font-medium">{mxn(r.total_sold)}</span> },
    { key: 'commission_total', header: 'Comisión', align: 'right', cell: (r) => <span className="tabular-nums font-bold text-primary-700 dark:text-primary-300">{mxn(r.commission_total)}</span> },
  ];

  const topColumns: Column<{ product_id: number; sku: string; name: string; qty: number; revenue: number }>[] = [
    { key: 'sku', header: 'Clave', cell: (r) => <span className="font-mono text-xs">{r.sku}</span> },
    { key: 'name', header: 'Mueble', cell: (r) => <span className="font-medium">{r.name}</span> },
    { key: 'qty', header: 'Vendidos', align: 'center', cell: (r) => <Badge variant="info" size="sm">{r.qty}</Badge> },
    { key: 'revenue', header: 'Ingresos', align: 'right', cell: (r) => <span className="tabular-nums font-semibold">{mxn(r.revenue)}</span> },
  ];

  const chartData = (data?.daily_sales ?? []).map((d) => ({
    ...d,
    label: day(d.day).slice(0, 5),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes y rentabilidad"
        description="Tendencia de ventas vs cobranza, margen bruto estimado, antigüedad de cartera y productos estrella"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDay}
              onChange={(e) => setStartDay(e.target.value)}
              aria-label="Fecha inicial"
              className="px-2.5 py-1.5 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
            <input
              type="date"
              value={endDay}
              onChange={(e) => setEndDay(e.target.value)}
              aria-label="Fecha final"
              className="px-2.5 py-1.5 text-xs border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExportProducts}
              disabled={!data?.top_products?.length}
            >
              Excel top
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Award className="h-4 w-4" />}
              onClick={handleExportCommissions}
              disabled={!data?.commissions_by_seller?.length}
            >
              Excel comisiones
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Ingresos totales"
          value={mxn(data?.margin.revenue)}
          subtitle="Ventas no canceladas"
          icon={DollarSign}
          tone="primary"
          loading={isLoading}
        />
        <KpiCard
          label="Utilidad bruta est."
          value={mxn(data?.margin.gross_profit)}
          subtitle={`Costo est.: ${mxn(data?.margin.estimated_cost)}`}
          icon={TrendingUp}
          tone="success"
          loading={isLoading}
        />
        <KpiCard
          label="Margen bruto"
          value={`${data?.margin.margin_pct ?? 0}%`}
          subtitle="Sobre catálogo con costo"
          icon={Percent}
          tone="info"
          loading={isLoading}
        />
        <KpiCard
          label="Salud de inventario"
          value={`${data?.stock_summary.total_units ?? 0} pzas`}
          subtitle={`${data?.stock_summary.low_stock_count ?? 0} bajos · ${data?.stock_summary.out_of_stock_count ?? 0} agotados`}
          icon={Package}
          tone={(data?.stock_summary.low_stock_count ?? 0) > 0 ? 'warning' : 'success'}
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader title="Ventas vs Cobranza (últimos 14 días)" description="Ventas registradas frente al dinero recibido" />
          <CardContent>
            {isLoading ? (
              <div className="h-72 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
            ) : !chartData.length ? (
              <EmptyState icon={BarChart3} title="Sin datos suficientes" />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-neutral-200 dark:text-neutral-800" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#8a8580" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#8a8580" tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip
                      formatter={(value: number, name: string) => [
                        mxn(value),
                        name === 'sales_total' ? 'Vendido' : 'Cobrado',
                      ]}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid rgba(128,128,128,0.28)',
                        backgroundColor: 'rgba(28, 26, 24, 0.94)',
                        color: '#fffaf4',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#ffe5ae' }}
                      labelStyle={{ color: '#fffaf4', fontWeight: 600 }}
                    />
                    <Area type="monotone" dataKey="sales_total" stroke="#b4532a" fill="#b4532a" fillOpacity={0.18} strokeWidth={2} />
                    <Area type="monotone" dataKey="collected_total" stroke="#22c55e" fill="#22c55e" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Antigüedad de cartera vencida" description="Distribución por días de atraso" />
          <CardContent className="space-y-3">
            {[
              { label: '1 a 15 días de atraso', value: data?.aging.bucket_1_15 ?? 0, tone: 'warning' as const },
              { label: '16 a 30 días de atraso', value: data?.aging.bucket_16_30 ?? 0, tone: 'error' as const },
              { label: 'Más de 30 días', value: data?.aging.bucket_31_plus ?? 0, tone: 'error' as const },
            ].map((bucket) => (
              <div key={bucket.label} className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className={bucket.tone === 'warning' ? 'h-4 w-4 text-warning-DEFAULT' : 'h-4 w-4 text-error-DEFAULT'} />
                  <span className="text-sm font-medium">{bucket.label}</span>
                </div>
                <span className="text-sm font-bold tabular-nums">{mxn(bucket.value)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader title="Muebles más vendidos" description="Ranking por ingresos acumulados" />
        <CardContent>
          <Table
            columns={topColumns}
            data={data?.top_products ?? []}
            keyExtractor={(r) => String(r.product_id)}
            loading={isLoading}
            emptyMessage="Aún no hay ventas registradas"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Liquidación de comisiones por vendedor"
          description="Desglose por modalidad y total acumulado para corte de nómina"
        />
        <CardContent>
          <Table
            columns={commissionColumns}
            data={data?.commissions_by_seller ?? []}
            keyExtractor={(r) => String(r.seller_id)}
            loading={isLoading}
            emptyMessage="Sin ventas comisionables en el periodo"
          />
        </CardContent>
      </Card>
    </div>
  );
}

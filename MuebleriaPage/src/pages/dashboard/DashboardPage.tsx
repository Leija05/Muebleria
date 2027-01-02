import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  CardContent,
  CardHeader,
  Button,
  KpiCard,
  Badge,
  EmptyState,
  toastHelpers,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import { useAIDailyBrief, useDashboardStats } from '@hooks/useApi';
import { mxn } from '@lib/utils/format';
import {
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Package,
  Truck,
  Wallet,
  CreditCard,
  ShoppingCart,
  RefreshCw,
  ArrowRight,
  BarChart3,
  Sparkles,
  Copy,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useDashboardStats();
  const dailyBrief = useAIDailyBrief();
  const [briefText, setBriefText] = useState<string>('');
  const [briefSource, setBriefSource] = useState<string>('');

  return (
    <div className="space-y-6 stagger-in">
      <PageHeader
        title="Dashboard"
        description="Panorama financiero, inventario y operación del día"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void refetch()}
              loading={isLoading}
            >
              Actualizar
            </Button>
            <Button
              type="button"
              size="sm"
              leftIcon={<ShoppingCart className="h-4 w-4" />}
              onClick={() => navigate('/nueva-venta')}
            >
              Nueva venta
            </Button>
          </div>
        }
      />

      {isError && (
        <Card className="border-error-border dark:border-error-borderDark bg-error-bg/60 dark:bg-error-bgDark/40">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-error-DEFAULT flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-error-dark dark:text-error-light">No se pudieron cargar las métricas</p>
                <p className="text-xs text-error-dark/80 dark:text-error-light/80">{error?.message}</p>
              </div>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
        <KpiCard
          label="Ventas de hoy"
          value={mxn(data?.sales_today)}
          subtitle="Ventas registradas hoy"
          icon={DollarSign}
          tone="success"
          trend="up"
          loading={isLoading}
          onClick={() => navigate('/ventas')}
        />
        <KpiCard
          label="Cobrado hoy"
          value={mxn(data?.collected_today)}
          subtitle="Ingresos en caja"
          icon={Wallet}
          tone="primary"
          trend="up"
          loading={isLoading}
          onClick={() => navigate('/caja')}
        />
        <KpiCard
          label="Por cobrar"
          value={mxn(data?.receivable)}
          subtitle={data?.overdue ? `${mxn(data.overdue)} atrasado` : 'Sin atrasos'}
          icon={CreditCard}
          tone={data?.overdue ? 'warning' : 'info'}
          trend={data?.overdue ? 'down' : 'neutral'}
          loading={isLoading}
          onClick={() => navigate('/cobranza')}
        />
        <KpiCard
          label="Inventario (costo)"
          value={mxn(data?.inventory_value)}
          subtitle={`${data?.low_stock.length ?? 0} productos bajos`}
          icon={Package}
          tone={data?.low_stock.length ? 'warning' : 'neutral'}
          loading={isLoading}
          onClick={() => navigate('/productos')}
        />
        <KpiCard
          label="Entregas abiertas"
          value={data?.pending_deliveries ?? 0}
          subtitle="Programadas, en ruta o fallidas"
          icon={Truck}
          tone="info"
          loading={isLoading}
          onClick={() => navigate('/entregas')}
        />
        <KpiCard
          label="Por pagar"
          value={mxn(data?.payable)}
          subtitle="Saldo a proveedores"
          icon={TrendingUp}
          tone={data?.payable ? 'error' : 'neutral'}
          loading={isLoading}
          onClick={() => navigate('/compras')}
        />
      </div>

      <Card className="border-primary-200/80 dark:border-primary-900/50">
        <CardHeader
          title="Resumen ejecutivo del día"
          description="Diagnóstico inmediato de ventas, cobranza vencida, entregas y reabasto"
          action={
            <div className="flex flex-wrap gap-2">
              {briefText && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Copy className="h-4 w-4" />}
                  onClick={() => {
                    void navigator.clipboard?.writeText(briefText);
                    toastHelpers.success('Resumen copiado para compartir');
                  }}
                >
                  Copiar
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                leftIcon={<Sparkles className="h-4 w-4" />}
                loading={dailyBrief.isPending}
                onClick={() =>
                  void dailyBrief
                    .mutateAsync()
                    .then((res) => {
                      setBriefText(res.summary);
                      setBriefSource(res.provider);
                    })
                    .catch((err) => toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar el resumen'))
                }
              >
                {briefText ? 'Regenerar resumen' : 'Generar resumen IA'}
              </Button>
            </div>
          }
        />
        {briefText && (
          <CardContent>
            <div className="rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 p-4 text-sm whitespace-pre-line leading-relaxed">
              {briefText}
              {briefSource && (
                <p className="mt-2 text-[11px] text-neutral-400 font-mono uppercase">Fuente: {briefSource}</p>
              )}
            </div>
          </CardContent>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Ventas y comisiones del mes"
            description="Desempeño por vendedor en el mes en curso"
            action={
              <Button type="button" variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => navigate('/ventas')}>
                Ver ventas
              </Button>
            }
          />
          <CardContent>
            {isLoading ? (
              <div className="h-72 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
            ) : !data?.by_seller?.length ? (
              <EmptyState
                icon={BarChart3}
                title="Sin ventas registradas este mes"
                description="Cuando el equipo registre ventas en el mes aparecerá la comparativa aquí."
                action={
                  <Button type="button" size="sm" onClick={() => navigate('/nueva-venta')}>
                    Registrar primera venta
                  </Button>
                }
              />
            ) : (
              <div className="space-y-4">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.by_seller} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-neutral-200 dark:text-neutral-800" />
                      <XAxis dataKey="seller" tick={{ fontSize: 12 }} stroke="#8a8580" />
                      <YAxis tick={{ fontSize: 11 }} stroke="#8a8580" tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`} />
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          mxn(value),
                          name === 'total' ? 'Total vendido' : 'Comisión',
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
                      <Bar dataKey="total" name="total" fill="#b4532a" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="commission" name="commission" fill="#f18159" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  {data.by_seller.slice(0, 4).map((s) => (
                    <div
                      key={s.seller}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-neutral-900 dark:text-neutral-100">{s.seller}</p>
                        <p className="text-neutral-500">{s.sales} {s.sales === 1 ? 'venta' : 'ventas'}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-semibold text-neutral-900 dark:text-neutral-100">{mxn(s.total)}</p>
                        <p className="text-primary-700 dark:text-primary-300">Com: {mxn(s.commission)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Existencia baja"
            description="Productos por debajo de su mínimo"
            action={
              <Button type="button" variant="ghost" size="sm" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => navigate('/productos')}>
                Inventario
              </Button>
            }
          />
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-14 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
                ))}
              </div>
            ) : !data?.low_stock?.length ? (
              <EmptyState
                icon={Package}
                title="Inventario saludable"
                description="Todos los productos activos cumplen con su existencia mínima."
              />
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto scrollbar-thin pr-1">
                {data.low_stock.map((product) => {
                  const pct = product.min_stock > 0 ? Math.min(100, Math.round((product.stock / product.min_stock) * 100)) : 0;
                  return (
                    <div
                      key={product.id}
                      className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                            {product.name}
                          </p>
                          <p className="text-xs text-neutral-500 font-mono">{product.sku}</p>
                        </div>
                        <Badge variant={product.stock === 0 ? 'error' : 'warning'} size="sm" dot>
                          {product.stock} / {product.min_stock} mín.
                        </Badge>
                      </div>
                      <div className="h-1.5 w-full bg-neutral-200 dark:bg-neutral-700 rounded-full overflow-hidden">
                        <div
                          className={product.stock === 0 ? 'h-full bg-error-DEFAULT' : 'h-full bg-warning-DEFAULT'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

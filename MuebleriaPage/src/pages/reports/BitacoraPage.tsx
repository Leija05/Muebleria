import { useState } from 'react';
import { Badge, Button, Card, CardContent, QueryErrorState } from '@components/ui';
import { BrandLogo } from '@components/ui/BrandLogo';
import { PageHeader } from '@components/layout';
import { useAuditLogs, useBitacora, useSettings } from '@hooks/useApi';
import { BUSINESS } from '../../business';
import { dayTime, downloadCsv, mxn, todayMatamorosIso } from '@lib/utils/format';
import { Download, FileDown, Printer, ShieldCheck } from 'lucide-react';
import { exportStructuredPdf, printCleanSheet } from '@lib/utils/print';

export function BitacoraPage() {
  const [viewMode, setViewMode] = useState<'ledger' | 'audit'>('ledger');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [initialBalance, setInitialBalance] = useState(0);
  const { data: settings } = useSettings();
  const { data, isLoading, isError, error, refetch } = useBitacora(startDate || null, endDate || null, initialBalance);
  const { data: auditLogs = [], isLoading: loadingAudit } = useAuditLogs(viewMode === 'audit');
  const rows = data?.rows ?? [];

  const handleDownloadCSV = () => {
    downloadCsv(
      `bitacora-CONTNOVA-01-${todayMatamorosIso()}.csv`,
      ['No.', 'Fecha', 'Descripción', 'Ingreso', 'Egreso', 'Método de pago', 'Saldo'],
      rows.map((r) => [
        r.no,
        r.fecha,
        r.descripcion,
        r.ingreso > 0 ? r.ingreso : '',
        r.egreso > 0 ? r.egreso : '',
        r.metodo_pago,
        r.saldo,
      ]),
      {
        title: 'Bitácora CONTNOVA-01',
        subtitle: `${startDate || 'inicio'} al ${endDate || 'hoy'} · Saldo inicial ${mxn(initialBalance)}`,
        summary: [
          `MOVIMIENTOS: ${rows.length}`,
          `INGRESOS: ${mxn(rows.reduce((s, r) => s + Number(r.ingreso || 0), 0))}`,
          `EGRESOS: ${mxn(rows.reduce((s, r) => s + Number(r.egreso || 0), 0))}`,
          `SALDO FINAL: ${mxn(rows.length ? rows[rows.length - 1]?.saldo ?? initialBalance : initialBalance)}`,
        ],
      },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bitácora CONTNOVA-01"
        description="Libro diario de ingresos, egresos y saldo acumulado"
        className="print-hidden"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={viewMode === 'ledger' ? 'primary' : 'outline'} onClick={() => setViewMode('ledger')}>
              Flujo diario
            </Button>
            <Button type="button" size="sm" variant={viewMode === 'audit' ? 'primary' : 'outline'} leftIcon={<ShieldCheck className="h-4 w-4" />} onClick={() => setViewMode('audit')}>
              Auditoría de cambios
            </Button>
            <Button type="button" size="sm" leftIcon={<FileDown className="h-4 w-4" />} onClick={() => void exportStructuredPdf(`bitacora-CONTNOVA-01-${todayMatamorosIso()}.pdf`)}>
              Guardar PDF
            </Button>
            <Button type="button" size="sm" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
              Imprimir
            </Button>
            <Button type="button" size="sm" variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={handleDownloadCSV} disabled={rows.length === 0}>
              Descargar Excel
            </Button>
          </div>
        }
      />

      {isError && (
        <QueryErrorState title="No se pudo cargar la bitácora" error={error} onRetry={() => void refetch()} />
      )}

      {viewMode === 'audit' ? (
        <Card className="print-hidden">
          <CardContent className="space-y-3">
            <p className="text-xs text-neutral-500">
              Registro inmutable de modificaciones críticas (precios, anulaciones, cancelaciones, créditos, cierres y ajustes).
            </p>
            {loadingAudit ? (
              <p className="text-sm text-neutral-500 py-8 text-center">Cargando bitácora de auditoría...</p>
            ) : auditLogs.length === 0 ? (
              <p className="text-sm text-neutral-500 py-8 text-center">Sin eventos registrados todavía.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge variant="info" size="sm">{log.action}</Badge>
                        <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {log.entity} #{log.entity_id}
                        </span>
                      </div>
                      <p className="text-neutral-500 font-mono">
                        {JSON.stringify(log.details ?? {})}
                      </p>
                    </div>
                    <div className="text-right text-neutral-500">
                      <p className="font-semibold text-neutral-700 dark:text-neutral-300">{log.user_name ?? 'Sistema'}</p>
                      <p>{dayTime(log.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
      <>
      <Card className="print-hidden">
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="bit-start" className="block text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">Fecha inicial</label>
              <input
                id="bit-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-950"
              />
            </div>
            <div>
              <label htmlFor="bit-end" className="block text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">Fecha final</label>
              <input
                id="bit-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-950"
              />
            </div>
            <div>
              <label htmlFor="bit-initial" className="block text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">Saldo inicial ($)</label>
              <input
                id="bit-initial"
                type="number"
                step={0.01}
                value={initialBalance}
                onChange={(e) => setInitialBalance(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-xl bg-white dark:bg-neutral-950"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="nova-print-root nova-print-sheet bg-white text-neutral-900 p-4 sm:p-6 rounded-lg border border-neutral-200">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border-2 border-neutral-900 bg-white px-2.5 py-1 shadow-sm">
              <BrandLogo size="custom" tone="dark" svgClassName="h-16 w-auto" />
            </div>
            <div>
              <h1 className="text-[13pt] font-extrabold uppercase tracking-wide">Bitácora entrada y salida de dinero</h1>
              <p className="text-[10pt] text-neutral-600">{settings?.name ?? BUSINESS.name} · {settings?.address ?? BUSINESS.address}</p>
            </div>
          </div>
          <div className="text-right text-[10pt]">
            <p className="font-mono font-bold tracking-wider">CONTNOVA-01</p>
            <p className="text-neutral-600">
              {data?.start_date ? `Del ${data.start_date}` : 'Desde el inicio'} al {data?.end_date ?? ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-3 text-[10pt] mb-3">
          <span>Saldo inicial ingresado: <strong>{mxn(data?.initial_balance ?? initialBalance)}</strong></span>
          <span>Saldo acumulado anterior: <strong>{mxn(data?.prior_balance ?? initialBalance)}</strong></span>
        </div>

        {error && <p className="text-sm text-red-700 mb-3">{(error as Error).message}</p>}
        {isLoading ? (
          <p className="text-sm text-neutral-500 py-8 text-center">Cargando bitácora...</p>
        ) : (
          <table className="nova-ledger w-full">
            <thead>
              <tr className="border-b-2 border-neutral-900 text-left font-bold">
                <th>No.</th>
                <th>Fecha</th>
                <th>Descripción</th>
                <th className="text-right">Ingreso</th>
                <th className="text-right">Egreso</th>
                <th>Método de pago</th>
                <th className="text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.no}>
                  <td>{r.no}</td>
                  <td className="whitespace-nowrap">{r.fecha}</td>
                  <td>{r.descripcion}</td>
                  <td className="text-right tabular-nums">{r.ingreso > 0 ? mxn(r.ingreso) : '—'}</td>
                  <td className="text-right tabular-nums">{r.egreso > 0 ? mxn(r.egreso) : '—'}</td>
                  <td className="capitalize">{r.metodo_pago}</td>
                  <td className="text-right tabular-nums font-bold">{mxn(r.saldo)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={7} className="text-center text-neutral-500 py-6">No hay movimientos en este rango.</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-neutral-900 font-bold">
                <td colSpan={3}>Totales</td>
                <td className="text-right tabular-nums">{mxn(data?.total_ingreso ?? 0)}</td>
                <td className="text-right tabular-nums">{mxn(data?.total_egreso ?? 0)}</td>
                <td>Saldo final</td>
                <td className="text-right tabular-nums">{mxn(data?.final_balance ?? initialBalance)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
      </>
      )}
    </div>
  );
}

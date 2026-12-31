import { useState } from 'react';
import { BrandLogo } from '@components/ui/BrandLogo';
import { useBitacora } from '@hooks/useApi';
import { downloadCsv, mxn } from '@lib/utils/format';
import { Download, FileDown, Printer } from 'lucide-react';
import { exportStructuredPdf, printCleanSheet } from '@lib/utils/print';

export function BitacoraPage() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [initialBalance, setInitialBalance] = useState(0);
  const { data, isLoading, error } = useBitacora(startDate || null, endDate || null, initialBalance);
  const rows = data?.rows ?? [];

  const handleDownloadCSV = () => {
    downloadCsv(
      `bitacora-CONTNOVA-01-${new Date().toISOString().slice(0, 10)}.csv`,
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
      <div className="print-hidden border rounded-lg p-4 bg-neutral-50 dark:bg-neutral-900">
        <h2 className="font-bold text-neutral-900 dark:text-neutral-100 mb-3">Filtros de bitácora</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="bit-start" className="block text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">Fecha inicial</label>
            <input
              id="bit-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-950"
            />
          </div>
          <div>
            <label htmlFor="bit-end" className="block text-sm font-medium text-neutral-600 dark:text-neutral-400 mb-1">Fecha final</label>
            <input
              id="bit-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-950"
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
              className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-950"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button
            type="button"
            onClick={() => void exportStructuredPdf(`bitacora-CONTNOVA-01-${new Date().toISOString().slice(0, 10)}.pdf`)}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[#b4532a] text-white inline-flex items-center gap-1.5"
          >
            <FileDown className="h-4 w-4" /> Guardar PDF
          </button>
          <button
            type="button"
            onClick={() => printCleanSheet()}
            className="px-3 py-2 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 inline-flex items-center gap-1.5"
          >
            <Printer className="h-4 w-4" /> Imprimir
          </button>
          <button
            type="button"
            onClick={handleDownloadCSV}
            disabled={rows.length === 0}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-neutral-300 dark:border-neutral-700 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Descargar CSV
          </button>
        </div>
      </div>

      <div className="nova-print-root nova-print-sheet bg-white text-neutral-900 p-4 sm:p-6 rounded-lg border border-neutral-200">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border-2 border-neutral-900 bg-white px-2.5 py-1 shadow-sm">
              <BrandLogo size="custom" tone="dark" svgClassName="h-16 w-auto" />
            </div>
            <div>
              <h1 className="text-[13pt] font-extrabold uppercase tracking-wide">Bitácora entrada y salida de dinero</h1>
              <p className="text-[10pt] text-neutral-600">Nova Furniture · Av. Niños Héroes #2021</p>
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
    </div>
  );
}

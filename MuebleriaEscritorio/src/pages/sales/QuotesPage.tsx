import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, Table, Button, Badge, SearchFilterBar, QueryErrorState, type Column } from '@components/ui';
import { BrandLogo } from '@components/ui/BrandLogo';
import { PageHeader } from '@components/layout';
import { useQuotes, useSettings } from '@hooks/useApi';
import { day, mxn, todayMatamorosIso } from '@lib/utils/format';
import { formatQuoteWhatsApp } from '@lib/utils/whatsapp';
import type { QuoteRecord } from '@lib/types';
import { Plus, Printer, ArrowRight, Share2, FileDown } from 'lucide-react';
import { downloadQuotePdf } from '@lib/utils/docPdf';
import { printCleanSheet } from '@lib/utils/print';

export function QuotesPage() {
  const navigate = useNavigate();
  const { data: quotes = [], isLoading, isError, error, refetch } = useQuotes();
  const { data: settings } = useSettings();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter(
      (item) =>
        String(item.id).includes(q) ||
        Boolean(item.customer?.toLowerCase().includes(q)) ||
        item.items.some((p) => p.name.toLowerCase().includes(q))
    );
  }, [quotes, search]);

  const todayIso = todayMatamorosIso();

  const columns: Column<QuoteRecord>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono font-semibold">#{String(r.id).padStart(3, '0')}</span> },
    { key: 'customer', header: 'Cliente', cell: (r) => <span className="font-medium">{r.customer ?? '—'}</span> },
    { key: 'seller', header: 'Vendedor', cell: (r) => r.seller ?? '—' },
    {
      key: 'items',
      header: 'Productos',
      cell: (r) => (
        <span className="text-xs text-neutral-600 dark:text-neutral-300">
          {r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
        </span>
      ),
    },
    { key: 'total_cash', header: 'Contado', align: 'right', cell: (r) => <span className="tabular-nums">{mxn(r.total_cash)}</span> },
    { key: 'total_credit', header: 'Crédito', align: 'right', cell: (r) => <span className="tabular-nums font-medium">{mxn(r.total_credit)}</span> },
    {
      key: 'valid_until',
      header: 'Vigencia',
      cell: (r) => {
        if (r.status === 'convertida') {
          return (
            <Badge variant="info" size="sm">
              Convertida #{r.converted_sale_id ?? ''}
            </Badge>
          );
        }
        const expired = r.valid_until < todayIso;
        return (
          <Badge variant={expired ? 'error' : 'success'} size="sm">
            {expired ? `Vencida (${day(r.valid_until)})` : `Hasta ${day(r.valid_until)}`}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => {
        const disabled = r.status === 'convertida' || r.valid_until < todayIso;
        return (
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              leftIcon={<FileDown className="h-3.5 w-3.5" />}
              onClick={() => downloadQuotePdf(r, settings)}
            >
              PDF
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              leftIcon={<Share2 className="h-3.5 w-3.5" />}
              onClick={() => {
                const msg = formatQuoteWhatsApp(r, settings?.name ?? 'Nova Furniture');
                window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
              }}
            >
              WhatsApp
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={disabled}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              onClick={() => navigate('/nueva-venta', { state: { fromQuote: r } })}
            >
              Vender
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
    <div className="space-y-6 print-hidden">
      <PageHeader
        title="Cotizaciones"
        description={`Presupuestos generados con vigencia de ${settings?.quote_valid_days ?? 15} días`}
        actions={
          <div className="flex items-center gap-2 print-hidden">
            <Button type="button" variant="outline" size="sm" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
              Imprimir lista
            </Button>
            <Button type="button" size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => navigate('/nueva-venta')}>
              Nueva cotización
            </Button>
          </div>
        }
      />

      {isError && (
        <QueryErrorState title="No se pudieron cargar las cotizaciones" error={error} onRetry={() => void refetch()} />
      )}

      <Card>
        <CardContent>
          <div className="print-hidden">
            <SearchFilterBar
              search={search}
              onSearchChange={setSearch}
              placeholder="Buscar por cliente o producto..."
              resultCount={filtered.length}
            />
          </div>

          <Table
            columns={columns}
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            emptyMessage="No hay cotizaciones registradas"
            emptyDescription="Crea una nueva desde el asistente de Nueva venta y guárdala como cotización."
          />
        </CardContent>
      </Card>
    </div>

    <div className="nova-print-root hidden print:block bg-white p-8 text-black">
      <div className="flex items-center justify-between gap-4 mb-4 border-b-2 border-neutral-900 pb-3">
        <div>
          <h1 className="text-xl font-bold">Lista de cotizaciones</h1>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#b4532a] mt-0.5">
            {settings?.name ?? 'Nova Furniture'} · {filtered.length} cotización(es) · {day(todayIso)}
          </p>
        </div>
        <div className="shrink-0 rounded-xl border-2 border-neutral-900 bg-white px-3 py-1.5">
          <BrandLogo size="custom" tone="dark" svgClassName="h-14 w-auto" />
        </div>
      </div>
      <table className="nova-ledger">
        <thead>
          <tr>
            <th align="left">Folio</th>
            <th align="left">Cliente</th>
            <th align="left">Productos</th>
            <th align="right">Contado</th>
            <th align="right">Crédito</th>
            <th align="left">Vigencia</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r) => (
            <tr key={r.id}>
              <td>#{String(r.id).padStart(3, '0')}</td>
              <td>{r.customer ?? '—'}</td>
              <td>{r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</td>
              <td align="right">{mxn(r.total_cash)}</td>
              <td align="right">{mxn(r.total_credit)}</td>
              <td>{r.status === 'convertida' ? `Convertida #${r.converted_sale_id ?? ''}` : day(r.valid_until)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

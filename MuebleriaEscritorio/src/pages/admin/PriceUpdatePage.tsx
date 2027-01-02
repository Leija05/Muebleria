import { useMemo, useState } from 'react';
import { Button, Card, CardContent, Modal, QueryErrorState, SearchFilterBar, toastHelpers } from '@components/ui';
import { PageHeader } from '@components/layout';
import { useAuth } from '@lib/auth';
import { usePriceHistory, useProducts, useUpdateManyProductPrices } from '@hooks/useApi';
import { day, mxn } from '@lib/utils/format';
import { History } from 'lucide-react';

interface DraftPrice {
  price_cash: string;
  price_credit: string;
}

function getDraft(drafts: Record<number, DraftPrice>, price_cash: number, price_credit: number, id: number): DraftPrice {
  return drafts[id] ?? { price_cash: String(price_cash), price_credit: String(price_credit) };
}

export function PriceUpdatePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { data: products = [], isLoading, isError, error, refetch } = useProducts();
  const { data: history = [] } = usePriceHistory();
  const updatePrices = useUpdateManyProductPrices();

  const [query, setQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<number, DraftPrice>>({});
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  const visibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }, [products, query]);

  const setField = (id: number, field: keyof DraftPrice, value: string) => {
    setDrafts((prev) => {
      const base = prev[id] ?? { price_cash: '', price_credit: '' };
      return { ...prev, [id]: { ...base, [field]: value } };
    });
  };

  const pending = useMemo(
    () =>
      Object.entries(selected)
        .filter(([, checked]) => checked)
        .map(([id]) => {
          const product = products.find((p) => p.id === Number(id));
          if (!product) return null;
          const draft = getDraft(drafts, product.price_cash, product.price_credit, product.id);
          const cashStr = draft.price_cash.trim();
          const creditStr = draft.price_credit.trim();
          if (!cashStr && !creditStr) return null;
          const cash = cashStr === '' ? undefined : Number(cashStr);
          const credit = creditStr === '' ? undefined : Number(creditStr);
          if ((cash !== undefined && (!Number.isFinite(cash) || cash < 0)) || (credit !== undefined && (!Number.isFinite(credit) || credit < 0))) {
            return null;
          }
          return {
            product_id: product.id,
            name: product.name,
            sku: product.sku,
            previous_cash: product.price_cash,
            previous_credit: product.price_credit,
            price_cash: cash,
            price_credit: credit,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [selected, drafts, products]
  );

  if (!isAdmin) {
    return <div className="p-8 text-center text-sm text-neutral-600">Esta pantalla es exclusiva para administradores.</div>;
  }

  const apply = async () => {
    const updates = pending
      .filter((p) => p.price_cash !== undefined || p.price_credit !== undefined)
      .map(({ product_id, price_cash, price_credit }) => ({ product_id, price_cash, price_credit }));
    if (updates.length === 0) {
      toastHelpers.warning('No hay cambios de precio por aplicar.');
      setConfirmOpen(false);
      return;
    }
    try {
      await updatePrices.mutateAsync({ updates });
      toastHelpers.success(`Se actualizaron ${updates.length} producto(s). Ventas y cotizaciones anteriores conservan sus precios.`);
      setSelected({});
      setDrafts({});
      setConfirmOpen(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudieron actualizar los precios');
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Actualizar precios"
        description="Cambia solo precios de contado y crédito. Ventas y cotizaciones ya emitidas conservan sus precios."
      />

      {isError && (
        <QueryErrorState title="No se pudo cargar el catálogo de precios" error={error} onRetry={() => void refetch()} />
      )}

      <Card>
        <CardContent className="space-y-4">
          <SearchFilterBar
            search={query}
            onSearchChange={setQuery}
            placeholder="Buscar por nombre o clave..."
            resultCount={visibleProducts.length}
            actions={
              <Button
                type="button"
                disabled={pending.length === 0 || updatePrices.isPending}
                onClick={() => setConfirmOpen(true)}
              >
                Aplicar cambios ({pending.length})
              </Button>
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={visibleProducts.length > 0 && visibleProducts.every((p) => selected[p.id])}
                onChange={(e) => {
                  const next: Record<number, boolean> = {};
                  if (e.target.checked) visibleProducts.forEach((p) => { next[p.id] = true; });
                  setSelected(next);
                }}
                className="h-4 w-4 rounded text-primary-700"
              />
              Seleccionar visibles ({visibleProducts.length})
            </label>
          </div>
          <div className="max-h-[55vh] overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-800 text-xs uppercase text-neutral-500">
              <tr>
                <th className="p-2 text-left" />
                <th className="p-2 text-left">Producto</th>
                <th className="p-2 text-right">Contado actual</th>
                <th className="p-2 text-right">Nuevo contado</th>
                <th className="p-2 text-right">Crédito actual</th>
                <th className="p-2 text-right">Nuevo crédito</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="p-6 text-center text-neutral-500">Cargando catálogo...</td></tr>
              ) : visibleProducts.map((p) => {
                const draft = getDraft(drafts, p.price_cash, p.price_credit, p.id);
                return (
                  <tr key={p.id} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        checked={Boolean(selected[p.id])}
                        onChange={(e) => setSelected((prev) => ({ ...prev, [p.id]: e.target.checked }))}
                      />
                    </td>
                    <td className="p-2">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs font-mono text-neutral-500">{p.sku}</p>
                    </td>
                    <td className="p-2 text-right tabular-nums">{mxn(p.price_cash)}</td>
                    <td className="p-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={draft.price_cash}
                        onChange={(e) => setField(p.id, 'price_cash', e.target.value)}
                        className="w-28 px-2 py-1 text-right rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 tabular-nums"
                      />
                    </td>
                    <td className="p-2 text-right tabular-nums">{mxn(p.price_credit)}</td>
                    <td className="p-2 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={draft.price_credit}
                        onChange={(e) => setField(p.id, 'price_credit', e.target.value)}
                        className="w-28 px-2 py-1 text-right rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 tabular-nums"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </CardContent>
      </Card>

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirmar actualización de precios"
        description={`Se registrarán ${pending.length} cambio(s) en el historial con tu usuario y fecha.`}
        size="md"
      >
        <div className="space-y-4">
          <div className="max-h-60 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 dark:bg-neutral-800 text-neutral-500">
                <tr><th className="p-2 text-left">Producto</th><th className="p-2 text-right">Anterior</th><th className="p-2 text-right">Nuevo</th></tr>
              </thead>
              <tbody>
                {pending.map((p) => (
                  <tr key={p.product_id} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="p-2">{p.name}</td>
                    <td className="p-2 text-right tabular-nums">{mxn(p.previous_cash)} / {mxn(p.previous_credit)}</td>
                    <td className="p-2 text-right tabular-nums font-bold">
                      {p.price_cash !== undefined ? mxn(p.price_cash) : '—'} / {p.price_credit !== undefined ? mxn(p.price_credit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>Cancelar</Button>
            <Button type="button" onClick={() => void apply()} loading={updatePrices.isPending}>
              Confirmar y aplicar
            </Button>
          </div>
        </div>
      </Modal>

      <Card>
        <CardContent className="p-0">
          <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2 font-semibold text-sm">
            <History className="h-4 w-4 text-primary-700" /> Historial de cambios de precio
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-xs">
              <thead className="bg-neutral-50 dark:bg-neutral-800 text-neutral-500 uppercase">
                <tr>
                  <th className="p-2.5 text-left">Fecha</th>
                  <th className="p-2.5 text-left">Producto</th>
                  <th className="p-2.5 text-right">Anterior (contado / crédito)</th>
                  <th className="p-2.5 text-right">Nuevo (contado / crédito)</th>
                  <th className="p-2.5 text-left">Usuario</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="p-2.5 whitespace-nowrap">{day(h.created_at)}</td>
                    <td className="p-2.5">{h.name ?? h.sku ?? `#${h.product_id}`}</td>
                    <td className="p-2.5 text-right tabular-nums">{mxn(h.previous_price_cash)} / {mxn(h.previous_price_credit)}</td>
                    <td className="p-2.5 text-right tabular-nums font-semibold">{mxn(h.new_price_cash)} / {mxn(h.new_price_credit)}</td>
                    <td className="p-2.5">{h.user_name ?? `Usuario #${h.user_id}`}</td>
                  </tr>
                ))}
                {history.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-neutral-500">Aún no hay cambios registrados.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Modal, toastHelpers } from '@components/ui';
import { useDeliveryChecklist, useSaveDeliveryChecklist } from '@hooks/useApi';
import { formatFolio } from '@lib/utils/format';
import { CheckCircle2, ClipboardCheck, Minus, Package, Plus, ShieldCheck } from 'lucide-react';
import type { DeliveryChecklistItem, DeliveryRecord } from '@lib/types';

interface DeliveryChecklistModalProps {
  delivery: DeliveryRecord | null;
  onClose: () => void;
  onConfirmed?: (deliveryId: number) => void;
}

export function DeliveryChecklistModal({ delivery, onClose, onConfirmed }: DeliveryChecklistModalProps) {
  const id = delivery?.id ?? null;
  const { data: checklist, isLoading } = useDeliveryChecklist(id, id !== null);
  const save = useSaveDeliveryChecklist();

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [ack, setAck] = useState(false);

  useEffect(() => {
    if (!checklist) return;
    const next: Record<string, number> = {};
    checklist.items.forEach((i) => { next[i.key] = i.qty_checked; });
    setCounts(next);
    setNotes(checklist.notes ?? '');
    setAck(Boolean(checklist.confirmed && checklist.all_ok));
  }, [checklist]);

  const groups = useMemo(() => {
    const map = new Map<string, DeliveryChecklistItem[]>();
    (checklist?.items ?? []).forEach((item) => {
      const key = `${item.sale_item_id}:${item.product}`;
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [checklist]);

  const totalExpected = useMemo(
    () => (checklist?.items ?? []).reduce((sum, i) => sum + i.qty_expected, 0),
    [checklist]
  );
  const totalChecked = useMemo(
    () => (checklist?.items ?? []).reduce((sum, i) => sum + Math.min(Number(counts[i.key] ?? 0), i.qty_expected), 0),
    [checklist, counts]
  );
  const allOk = totalExpected > 0 && totalChecked >= totalExpected;
  const progress = totalExpected > 0 ? Math.round((totalChecked / totalExpected) * 100) : 0;

  const setQty = (key: string, value: number, max: number) => {
    const safe = Math.max(0, Math.min(max, Number.isFinite(value) ? Math.floor(value) : 0));
    setCounts((prev) => ({ ...prev, [key]: safe }));
  };

  const markAll = () => {
    const next: Record<string, number> = {};
    (checklist?.items ?? []).forEach((i) => { next[i.key] = i.qty_expected; });
    setCounts(next);
  };

  const submit = async (confirmed: boolean) => {
    if (!id || !checklist) return;
    if (confirmed && !allOk) {
      toastHelpers.warning('Faltan muebles o piezas por verificar antes de confirmar la ruta');
      return;
    }
    if (confirmed && !ack) {
      toastHelpers.warning('Confirma que revisaste físicamente todas las piezas');
      return;
    }
    try {
      const result = await save.mutateAsync({
        id,
        items: checklist.items.map((i) => ({ key: i.key, qty_checked: Number(counts[i.key] ?? 0) })),
        confirmed,
        notes: notes.trim() || undefined,
      });
      if (confirmed && result.can_start_route) {
        toastHelpers.success('Checklist confirmado · Pedido listo para salir a ruta');
        onConfirmed?.(id);
      } else {
        toastHelpers.success('Avance del checklist guardado');
      }
      onClose();
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el checklist');
    }
  };

  return (
    <Modal
      isOpen={delivery !== null}
      onClose={onClose}
      title={`Checklist de muebles y piezas · Folio #${formatFolio(delivery?.sale_id)}`}
      description="Verifica cada pieza antes de iniciar la ruta de entrega"
      size="lg"
    >
      {isLoading || !checklist ? (
        <p className="py-10 text-center text-sm text-neutral-500">Cargando piezas del pedido…</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                <ClipboardCheck className="h-4 w-4 text-primary-700" />
                <span>{delivery?.customer ?? 'Cliente'}</span>
                <span className="text-xs font-normal text-neutral-500">{delivery?.address}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {checklist.confirmed && checklist.all_ok ? (
                  <Badge variant="success" size="sm" dot>Confirmado</Badge>
                ) : allOk ? (
                  <Badge variant="info" size="sm" dot>Completo · sin confirmar</Badge>
                ) : (
                  <Badge variant="warning" size="sm" dot>Pendiente</Badge>
                )}
              </div>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${allOk ? 'bg-emerald-500' : 'bg-primary-600'}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-xs font-semibold tabular-nums text-neutral-600 dark:text-neutral-300">
                {totalChecked}/{totalExpected} piezas · {progress}%
              </span>
            </div>
            <div className="mt-3 flex justify-end">
              <Button type="button" variant="ghost" size="xs" onClick={markAll}>
                Marcar todas las piezas como verificadas
              </Button>
            </div>
          </div>

          <div className="space-y-3 max-h-[42vh] overflow-y-auto pr-1">
            {groups.map(([groupKey, items]) => (
              <section
                key={groupKey}
                className="rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-hidden"
              >
                <header className="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 px-3.5 py-2">
                  <Package className="h-4 w-4 text-primary-700 dark:text-primary-300" />
                  <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{items[0]?.product}</h3>
                  <span className="ml-auto text-[11px] text-neutral-500">{items.length} piezas</span>
                </header>
                <ul className="divide-y divide-neutral-200 dark:divide-neutral-700">
                  {items.map((item) => {
                    const checked = Number(counts[item.key] ?? 0);
                    const ok = checked >= item.qty_expected;
                    return (
                      <li key={item.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${ok ? 'text-emerald-600' : 'text-neutral-300 dark:text-neutral-600'}`}
                          />
                          <span className={`text-sm truncate ${ok ? 'font-medium text-neutral-900 dark:text-neutral-100' : 'text-neutral-700 dark:text-neutral-300'}`}>
                            {item.part_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-900">
                            <button
                              type="button"
                              aria-label={`Quitar ${item.part_name}`}
                              onClick={() => setQty(item.key, checked - 1, item.qty_expected)}
                              className="px-2 py-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={item.qty_expected}
                              aria-label={`Cantidad verificada de ${item.part_name}`}
                              value={checked}
                              onChange={(e) => setQty(item.key, Number(e.target.value), item.qty_expected)}
                              className="w-12 border-0 bg-transparent text-center text-sm font-semibold tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none dark:text-neutral-100"
                            />
                            <button
                              type="button"
                              aria-label={`Agregar ${item.part_name}`}
                              onClick={() => setQty(item.key, checked + 1, item.qty_expected)}
                              className="px-2 py-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className={`text-xs tabular-nums w-12 text-right ${ok ? 'text-emerald-600 font-semibold' : 'text-neutral-500'}`}>
                            / {item.qty_expected}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          <div>
            <label htmlFor="checklist-notes" className="block text-xs font-medium text-neutral-600 dark:text-neutral-300 mb-1">
              Notas de verificación (opcional)
            </label>
            <input
              id="checklist-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Espejo con protección de esquinas, herrajes en bolsa sellada"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>

          <label htmlFor="checklist-ack" className="flex items-start gap-2.5 rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50/60 dark:bg-primary-900/20 p-3 cursor-pointer">
            <input
              id="checklist-ack"
              type="checkbox"
              checked={ack}
              onChange={(e) => setAck(e.target.checked)}
              className="mt-0.5 h-4 w-4 text-primary-700 rounded cursor-pointer"
            />
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 leading-relaxed flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary-700 shrink-0" />
              Confirmo físicamente que están todos los muebles y piezas de este pedido
            </span>
          </label>
          <p className="text-[11px] text-neutral-500 pl-9 -mt-1">
            No se podrá iniciar la ruta hasta que cada pieza esté verificada y confirmada.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="button" variant="outline" onClick={() => void submit(false)} loading={save.isPending}>
              Guardar avance
            </Button>
            <Button
              type="button"
              onClick={() => void submit(true)}
              loading={save.isPending}
              disabled={!allOk || !ack}
              leftIcon={<ClipboardCheck className="h-4 w-4" />}
            >
              Confirmar checklist y marcar lista
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

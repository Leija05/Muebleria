import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { PageHeader } from '@components/layout/PageHeader';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  FormField,
  SearchFilterBar,
  toastHelpers,
  type Column,
} from '@components/ui';
import { useUpdateWarranty, useWarranties } from '@hooks/useApi';
import { useAuth } from '@lib/auth';
import { day, formatFolio } from '@lib/utils/format';
import type { WarrantyRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { RefreshCw } from 'lucide-react';

const STATUS_BADGE: Record<WarrantyRecord['status'], { label: string; variant: 'success' | 'warning' | 'info' | 'error' }> = {
  resuelta: { label: 'Resuelta', variant: 'success' },
  en_proveedor: { label: 'En proveedor', variant: 'warning' },
  abierta: { label: 'Abierta', variant: 'info' },
  rechazada: { label: 'Rechazada', variant: 'error' },
};

export function WarrantiesPage() {
  const { user } = useAuth();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const canEdit = userRole === 'admin' || userRole === 'bodega';

  const { data: warranties = [], isLoading } = useWarranties();
  const updateWarranty = useUpdateWarranty();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState<WarrantyRecord | null>(null);

  const form = useForm<{ status: WarrantyRecord['status']; resolution: string }>();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warranties.filter((w) => {
      if (statusFilter && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(w.folio).includes(q) ||
        w.product.toLowerCase().includes(q) ||
        Boolean(w.customer?.toLowerCase().includes(q)) ||
        w.issue.toLowerCase().includes(q)
      );
    });
  }, [warranties, search, statusFilter]);

  const openModal = (w: WarrantyRecord) => {
    setEditing(w);
    form.reset({ status: w.status, resolution: w.resolution ?? '' });
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    if (!editing) return;
    try {
      await updateWarranty.mutateAsync({
        id: editing.id,
        status: values.status,
        resolution: values.resolution,
      });
      toastHelpers.success('Garantía actualizada');
      setEditing(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar la garantía');
    }
  });

  const columns: Column<WarrantyRecord>[] = [
    { key: 'id', header: '#', cell: (r) => <span className="font-mono">#{r.id}</span> },
    {
      key: 'folio',
      header: 'Venta',
      cell: (r) => (
        <Link to={`/ventas/${r.folio}`} className="font-mono font-semibold text-primary-700 dark:text-primary-300 hover:underline">
          #{formatFolio(r.folio)}
        </Link>
      ),
    },
    { key: 'created_at', header: 'Fecha', cell: (r) => day(r.created_at) },
    { key: 'customer', header: 'Cliente', cell: (r) => r.customer ?? '—' },
    { key: 'product', header: 'Producto', cell: (r) => <span className="font-medium">{r.product}</span> },
    { key: 'issue', header: 'Problema', cell: (r) => <span className="text-xs">{r.issue}</span> },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => {
        const badge = STATUS_BADGE[r.status] ?? { label: r.status, variant: 'info' as const };
        return (
          <Badge variant={badge.variant} size="sm" dot>
            {badge.label}
          </Badge>
        );
      },
    },
    { key: 'resolution', header: 'Solución', cell: (r) => <span className="text-xs text-neutral-500">{r.resolution ?? '—'}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) =>
        canEdit && (
          <Button type="button" variant="ghost" size="sm" onClick={() => openModal(r)} aria-label={`Actualizar garantía ${r.id}`}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Garantías"
        description="Seguimiento de reclamaciones y devoluciones con proveedor (se reportan desde el detalle de venta)"
      />

      <Card>
        <CardContent>
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Buscar por folio, cliente o producto..."
            resultCount={filtered.length}
            filters={
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar por estado"
                className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Todos los estados</option>
                <option value="abierta">Abierta</option>
                <option value="en_proveedor">En proveedor</option>
                <option value="resuelta">Resuelta</option>
                <option value="rechazada">Rechazada</option>
              </select>
            }
          />

          <Table
            columns={columns}
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            emptyMessage="Sin garantías registradas"
            emptyDescription="Las garantías se reportan en la pestaña Garantías dentro de una venta con productos entregados."
          />
        </CardContent>
      </Card>

      <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={`Actualizar garantía #${editing?.id ?? ''}`} size="sm">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">
            Folio <strong className="font-mono">#{formatFolio(editing?.folio)}</strong> · Cliente: <strong>{editing?.customer}</strong> · {editing?.product}
          </p>
          <FormField
            control={form.control}
            name="status"
            label="Estado"
            type="select"
            options={[
              { value: 'abierta', label: 'Abierta' },
              { value: 'en_proveedor', label: 'En proveedor' },
              { value: 'resuelta', label: 'Resuelta' },
              { value: 'rechazada', label: 'Rechazada' },
            ]}
            required
          />
          <FormField
            control={form.control}
            name="resolution"
            label="Solución o nota"
            type="textarea"
            placeholder="Describe la reparación, cambio realizado o motivo"
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={updateWarranty.isPending}>
              Guardar cambios
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

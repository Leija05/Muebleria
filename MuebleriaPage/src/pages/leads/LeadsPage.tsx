import { useState } from 'react';
import { PageHeader } from '@components/layout';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Modal,
  SearchFilterBar,
  Table,
  toastHelpers,
  type Column,
} from '@components/ui';
import { useLeads, useUpdateLead } from '@hooks/useApi';
import type { LeadRecord } from '@lib/types';
import { day, mxn } from '@lib/utils/format';
import { buildWhatsAppUrl } from '@lib/utils/whatsapp';
import { MessageCircle, UserPlus } from 'lucide-react';

const STATUS_BADGE: Record<string, { label: string; variant: 'info' | 'warning' | 'success' | 'neutral' }> = {
  nuevo: { label: 'Nuevo', variant: 'info' },
  contactado: { label: 'Contactado', variant: 'warning' },
  convertido: { label: 'Convertido', variant: 'success' },
  descartado: { label: 'Descartado', variant: 'neutral' },
};

export function LeadsPage() {
  const { data: leads = [], isLoading } = useLeads();
  const updateLead = useUpdateLead();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState<LeadRecord | null>(null);
  const [nextStatus, setNextStatus] = useState('contactado');
  const [notes, setNotes] = useState('');

  const filtered = leads.filter((l) => {
    if (statusFilter && (l.status ?? 'nuevo') !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.name.toLowerCase().includes(q) ||
      (l.business ?? '').toLowerCase().includes(q) ||
      l.contact.toLowerCase().includes(q) ||
      (l.device_code ?? '').toLowerCase().includes(q)
    );
  });

  const openEdit = (lead: LeadRecord) => {
    setEditing(lead);
    setNextStatus(lead.status ?? 'contactado');
    setNotes(lead.notes ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateLead.mutateAsync({ id: editing.id, status: nextStatus, notes });
      toastHelpers.success('Seguimiento de prospecto actualizado');
      setEditing(null);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar');
    }
  };

  const columns: Column<LeadRecord>[] = [
    {
      key: 'created_at',
      header: 'Fecha',
      sortable: true,
      cell: (r) => <span className="text-xs text-neutral-500 whitespace-nowrap">{day(r.day || r.created_at)}</span>,
    },
    {
      key: 'name',
      header: 'Prospecto',
      sortable: true,
      cell: (r) => (
        <div>
          <p className="font-semibold text-neutral-900 dark:text-neutral-100">{r.name}</p>
          {r.business && <p className="text-xs text-neutral-500">{r.business}</p>}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contacto',
      cell: (r) => <span className="text-xs font-mono">{r.contact}</span>,
    },
    {
      key: 'plan_id',
      header: 'Plan / Equipos',
      cell: (r) => (
        <div className="text-xs">
          <span className="font-semibold uppercase">{r.plan_id}</span>
          <p className="text-neutral-500">
            {r.computers_count} PC{r.computers_count === 1 ? '' : 's'}
            {r.mobile_uses ? ` · ${r.mobile_uses} móvil` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'estimated_total',
      header: 'Cotización',
      align: 'right',
      cell: (r) => <span className="tabular-nums font-bold">{mxn(r.estimated_total)}</span>,
    },
    {
      key: 'status',
      header: 'Estado',
      cell: (r) => {
        const meta = STATUS_BADGE[r.status ?? 'nuevo'] ?? { label: 'Nuevo', variant: 'info' as const };
        return <Badge variant={meta.variant} size="sm">{meta.label}</Badge>;
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => {
        const waUrl = buildWhatsAppUrl(
          r.contact,
          `Hola ${r.name}, recibimos tu solicitud en Mobiko / Nova Furniture (Plan ${r.plan_id} · ${mxn(r.estimated_total)}). ¿Te ayudamos a activar tu licencia o agendar demo?`
        );
        return (
          <div className="flex justify-end gap-1.5">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WA
              </a>
            )}
            <Button type="button" size="xs" variant="outline" onClick={() => openEdit(r)}>
              Seguimiento
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prospectos de la Landing"
        description="Solicitudes recibidas desde el sitio web comercial con seguimiento y enlace directo a WhatsApp"
      />

      <Card>
        <CardContent>
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Buscar por nombre, negocio, teléfono o código NF..."
            resultCount={filtered.length}
            filters={
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar estado"
                className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Todos los estados</option>
                <option value="nuevo">Nuevo</option>
                <option value="contactado">Contactado</option>
                <option value="convertido">Convertido</option>
                <option value="descartado">Descartado</option>
              </select>
            }
          />

          {!isLoading && filtered.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="Sin prospectos todavía"
              description="Cuando un visitante envíe el formulario de la landing page (con VITE_API_URL configurado), aparecerá aquí."
            />
          ) : (
            <Table
              columns={columns}
              data={filtered}
              keyExtractor={(r) => String(r.id)}
              loading={isLoading}
              sortable
            />
          )}
        </CardContent>
      </Card>

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Seguimiento · ${editing.name}` : 'Prospecto'}
        size="sm"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {editing?.device_code && (
            <div className="rounded-lg bg-neutral-50 dark:bg-neutral-800/60 p-3 text-xs">
              <span className="text-neutral-500">Código reportado: </span>
              <span className="font-mono font-bold">{editing.device_code}</span>
            </div>
          )}
          <div>
            <label htmlFor="lead-status" className="block text-sm font-medium mb-1">Estado</label>
            <select
              id="lead-status"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            >
              <option value="nuevo">Nuevo</option>
              <option value="contactado">Contactado</option>
              <option value="convertido">Convertido</option>
              <option value="descartado">Descartado</option>
            </select>
          </div>
          <div>
            <label htmlFor="lead-notes" className="block text-sm font-medium mb-1">Notas comerciales</label>
            <textarea
              id="lead-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Se envió demo guiada / pidió 3 PCs + 2 móviles..."
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button type="submit" loading={updateLead.isPending}>Guardar seguimiento</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

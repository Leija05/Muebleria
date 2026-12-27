import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@components/layout';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  EmptyState,
  KpiCard,
  Modal,
  Table,
  toastHelpers,
  type Column,
} from '@components/ui';
import {
  useCreateInvoice,
  useInvoices,
  useSales,
  useSettings,
  useUpdateInvoiceStatus,
} from '@hooks/useApi';
import { downloadPreCfdiXml } from '@lib/utils/cfdi';
import { day, formatFolio, mxn } from '@lib/utils/format';
import type { InvoiceRecord } from '@lib/types';
import {
  FileText,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  ShieldCheck,
  Building2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

const STATUS_BADGE: Record<InvoiceRecord['status'], { label: string; variant: 'warning' | 'success' | 'error' }> = {
  borrador_cfdi: { label: 'Pre-CFDI listo', variant: 'warning' },
  timbrada: { label: 'Timbrada SAT', variant: 'success' },
  cancelada: { label: 'Cancelada', variant: 'error' },
};

export function InvoicesPage() {
  const { data: invoices = [], isLoading } = useInvoices();
  const { data: sales = [] } = useSales();
  const { data: settings } = useSettings();
  const updateStatus = useUpdateInvoiceStatus();

  const [showCreate, setShowCreate] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [rfc, setRfc] = useState('XAXX010101000');
  const [razonSocial, setRazonSocial] = useState('PÚBLICO EN GENERAL');
  const [regimen, setRegimen] = useState('616');
  const [cp, setCp] = useState('88000');
  const [usoCfdi, setUsoCfdi] = useState('S01');
  const [email, setEmail] = useState('');
  const [ivaIncluded, setIvaIncluded] = useState(true);

  const [timbrarTarget, setTimbrarTarget] = useState<InvoiceRecord | null>(null);
  const [uuidInput, setUuidInput] = useState('');

  const createInvoice = useCreateInvoice(selectedSaleId);

  const billableSales = useMemo(
    () => sales.filter((s) => s.status !== 'cancelada'),
    [sales]
  );

  const stats = useMemo(() => {
    const totalBilled = invoices.filter((i) => i.status !== 'cancelada').reduce((s, i) => s + i.total, 0);
    const timbradas = invoices.filter((i) => i.status === 'timbrada').length;
    const drafts = invoices.filter((i) => i.status === 'borrador_cfdi').length;
    return { totalBilled, timbradas, drafts };
  }, [invoices]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSaleId) {
      toastHelpers.warning('Selecciona una venta para facturar');
      return;
    }
    try {
      await createInvoice.mutateAsync({
        rfc,
        razon_social: razonSocial,
        regimen_fiscal: regimen,
        codigo_postal: cp,
        uso_cfdi: usoCfdi,
        email,
        iva_included: ivaIncluded,
      });
      toastHelpers.success('Pre-Factura CFDI 4.0 generada con XML descargable');
      setShowCreate(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo generar la factura');
    }
  };

  const handleMarkTimbrada = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timbrarTarget || !uuidInput.trim()) return;
    try {
      await updateStatus.mutateAsync({
        id: timbrarTarget.id,
        status: 'timbrada',
        uuid: uuidInput.trim().toUpperCase(),
      });
      toastHelpers.success('Folio fiscal UUID vinculado a la factura');
      setTimbrarTarget(null);
      setUuidInput('');
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar');
    }
  };

  const columns: Column<InvoiceRecord>[] = [
    {
      key: 'id',
      header: 'Factura',
      cell: (r) => <span className="font-mono font-bold text-neutral-900 dark:text-neutral-100">{r.serie}-{formatFolio(r.id)}</span>,
    },
    {
      key: 'sale_id',
      header: 'Venta',
      cell: (r) => (
        <Link to={`/ventas/${r.sale_id}`} className="font-mono text-primary-700 dark:text-primary-300 hover:underline inline-flex items-center gap-1">
          #{formatFolio(r.sale_id)} <ExternalLink className="h-3 w-3" />
        </Link>
      ),
    },
    {
      key: 'receptor',
      header: 'Receptor CFDI',
      cell: (r) => (
        <div>
          <p className="font-medium text-neutral-900 dark:text-neutral-100">{r.receptor_nombre}</p>
          <p className="text-xs font-mono text-neutral-500">{r.receptor_rfc} · Uso {r.uso_cfdi}</p>
        </div>
      ),
    },
    { key: 'day', header: 'Fecha', cell: (r) => day(r.day) },
    { key: 'metodo', header: 'Método', cell: (r) => <Badge variant="neutral" size="sm">{r.metodo_pago}</Badge> },
    { key: 'total', header: 'Total (c/IVA)', align: 'right', cell: (r) => <span className="tabular-nums font-bold">{mxn(r.total)}</span> },
    {
      key: 'status',
      header: 'Estado SAT',
      cell: (r) => {
        const b = STATUS_BADGE[r.status];
        return <Badge variant={b.variant} size="sm" dot>{b.label}</Badge>;
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="xs" variant="outline" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => downloadPreCfdiXml(r)}>
            XML 4.0
          </Button>
          {r.status === 'borrador_cfdi' && (
            <Button type="button" size="xs" onClick={() => setTimbrarTarget(r)}>
              Registrar UUID
            </Button>
          )}
        </div>
      ),
    },
  ];

  const fiscalReady = Boolean(settings?.rfc && settings?.regimen_fiscal && settings?.cp_expedicion);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Facturación CFDI 4.0"
        description="Emisión de pre-facturas, descarga de XML 4.0 SAT y requisitos de timbrado oficial"
        actions={
          <Button type="button" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowCreate(true)}>
            Nueva factura
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Total facturado" value={mxn(stats.totalBilled)} icon={FileText} tone="primary" loading={isLoading} />
        <KpiCard label="Timbradas (UUID)" value={stats.timbradas} icon={CheckCircle2} tone="success" loading={isLoading} />
        <KpiCard label="Pre-CFDIs por timbrar" value={stats.drafts} icon={Clock} tone={stats.drafts > 0 ? 'warning' : 'neutral'} loading={isLoading} />
      </div>

      {/* Guía práctica: Qué necesitas para timbrado oficial CFDI 4.0 */}
      <Card>
        <CardHeader
          title="Guía de implementación: ¿Qué necesitas para emitir Facturas CFDI 4.0 reales?"
          description="El sistema ya genera la estructura fiscal CFDI 4.0 (XML, claves SAT 56101500, IVA 16%, PUE/PPD). Para timbrar ante el SAT solo faltan estos 4 requisitos legales:"
          action={
            fiscalReady ? (
              <Badge variant="success" dot>Datos fiscales configurados</Badge>
            ) : (
              <Link to="/configuracion" className="text-xs font-semibold text-primary-700 hover:underline">
                Completar RFC en Configuración →
              </Link>
            )
          }
        />
        <CardContent className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
              <Building2 className="h-4 w-4 text-primary-700" /> 1. RFC y Régimen Fiscal
            </p>
            <p className="text-neutral-600 dark:text-neutral-400">
              Estar dado de alta ante el SAT (Persona Física Actividad Empresarial 612, RESICO 626 o Moral 601) y capturar tu RFC + CP en Configuración.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
              <ShieldCheck className="h-4 w-4 text-primary-700" /> 2. e.firma y CSD (.cer / .key)
            </p>
            <p className="text-neutral-600 dark:text-neutral-400">
              Tramitar tus Certificados de Sello Digital (CSD) en el portal del SAT para poder firmar digitalmente cada XML de factura.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
              <CheckCircle2 className="h-4 w-4 text-primary-700" /> 3. Proveedor PAC autorizado
            </p>
            <p className="text-neutral-600 dark:text-neutral-400">
              Contratar paquete de timbres con un PAC (Facturama, Finkok o SW Sapien; ~\$1 a \$3 MXN por timbre) y conectar la API Key en el backend.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
              <AlertCircle className="h-4 w-4 text-primary-700" /> 4. Constancia del Cliente
            </p>
            <p className="text-neutral-600 dark:text-neutral-400">
              Solicitar al cliente RFC, Razón Social exacta, Código Postal y Régimen Fiscal; si no requiere factura, usa público general XAXX010101000.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Historial de facturas y pre-comprobantes" />
        <CardContent>
          {invoices.length === 0 && !isLoading ? (
            <EmptyState
              icon={FileText}
              title="Aún no hay facturas generadas"
              description="Crea una factura desde una venta existente para generar su XML 4.0 y representación impresa."
              action={<Button type="button" onClick={() => setShowCreate(true)}>Crear primera factura</Button>}
            />
          ) : (
            <Table columns={columns} data={invoices} keyExtractor={(r) => String(r.id)} loading={isLoading} />
          )}
        </CardContent>
      </Card>

      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Generar Factura / Pre-CFDI 4.0" size="md">
        <form onSubmit={(e) => void handleGenerate(e)} className="space-y-4">
          <div>
            <label htmlFor="inv-sale" className="block text-xs font-medium text-neutral-600 mb-1">Venta a facturar</label>
            <select
              id="inv-sale"
              required
              value={selectedSaleId}
              onChange={(e) => setSelectedSaleId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
            >
              <option value="">Selecciona un folio...</option>
              {billableSales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  #{formatFolio(s.id)} · {s.customer ?? 'Cliente'} · {mxn(s.total)} ({s.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-rfc" className="block text-xs font-medium text-neutral-600 mb-1">RFC Receptor</label>
              <input id="inv-rfc" required value={rfc} onChange={(e) => setRfc(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900" />
            </div>
            <div>
              <label htmlFor="inv-cp" className="block text-xs font-medium text-neutral-600 mb-1">Código Postal Fiscal</label>
              <input id="inv-cp" required value={cp} onChange={(e) => setCp(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900" />
            </div>
          </div>

          <div>
            <label htmlFor="inv-razon" className="block text-xs font-medium text-neutral-600 mb-1">Nombre / Razón Social (como en Constancia SAT)</label>
            <input id="inv-razon" required value={razonSocial} onChange={(e) => setRazonSocial(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-regimen" className="block text-xs font-medium text-neutral-600 mb-1">Régimen Fiscal Receptor</label>
              <select id="inv-regimen" value={regimen} onChange={(e) => setRegimen(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                <option value="616">616 - Sin obligaciones fiscales</option>
                <option value="612">612 - Personas Físicas Act. Empresarial</option>
                <option value="626">626 - Régimen Simplificado de Confianza (RESICO)</option>
                <option value="601">601 - General de Ley Personas Morales</option>
                <option value="605">605 - Sueldos y Salarios</option>
              </select>
            </div>
            <div>
              <label htmlFor="inv-uso" className="block text-xs font-medium text-neutral-600 mb-1">Uso CFDI</label>
              <select id="inv-uso" value={usoCfdi} onChange={(e) => setUsoCfdi(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900">
                <option value="S01">S01 - Sin efectos fiscales</option>
                <option value="G03">G03 - Gastos en general</option>
                <option value="G01">G01 - Adquisición de mercancías</option>
                <option value="I02">I02 - Mobiliario y equipo de oficina</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label htmlFor="inv-email" className="block text-xs font-medium text-neutral-600 mb-1">Correo para envío</label>
              <input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@correo.com" className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900" />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium pt-4">
              <input type="checkbox" checked={ivaIncluded} onChange={(e) => setIvaIncluded(e.target.checked)} className="rounded border-neutral-300 text-primary-700" />
              Precios ya incluyen IVA (16%)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button type="submit" loading={createInvoice.isPending}>Generar Pre-CFDI</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(timbrarTarget)} onClose={() => setTimbrarTarget(null)} title={`Vincular UUID SAT · ${timbrarTarget ? `${timbrarTarget.serie}-${formatFolio(timbrarTarget.id)}` : ''}`} size="sm">
        <form onSubmit={(e) => void handleMarkTimbrada(e)} className="space-y-4">
          <p className="text-xs text-neutral-500">Si timbraste el XML en el portal del SAT o PAC externo, pega aquí el UUID fiscal para cerrar la factura.</p>
          <div>
            <label htmlFor="uuid-sat" className="block text-xs font-medium mb-1">Folio Fiscal (UUID)</label>
            <input id="uuid-sat" required value={uuidInput} onChange={(e) => setUuidInput(e.target.value)} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
            <Button type="button" variant="secondary" onClick={() => setTimbrarTarget(null)}>Cancelar</Button>
            <Button type="submit" loading={updateStatus.isPending}>Marcar Timbrada</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

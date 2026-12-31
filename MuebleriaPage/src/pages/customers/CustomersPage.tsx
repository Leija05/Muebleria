import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  Card,
  CardContent,
  Table,
  Button,
  Badge,
  Modal,
  FormField,
  SearchFilterBar,
  KpiCard,
  toastHelpers,
  type Column,
} from '@components/ui';
import { PageHeader } from '@components/layout';
import {
  useCreateCustomer,
  useCustomers,
  useCustomerSummary,
  useSettings,
  useUpdateCustomer,
  useUpdateCustomerCredit,
} from '@hooks/useApi';
import { useDebounce } from '@hooks/useDebounce';
import { useAuth } from '@lib/auth';
import { useTutorialSession } from '@lib/tutorialSession';
import { day, formatFolio, mxn } from '@lib/utils/format';
import { buildWhatsAppUrl } from '@lib/utils/whatsapp';
import type { CustomerRecord } from '@lib/types';
import type { Role } from '@lib/utils/constants';
import { Plus, Edit, ShieldCheck, Phone, Eye, MessageCircle, CreditCard, Wallet, AlertTriangle, Printer, FileText } from 'lucide-react';
import { CreditApplicationPrint } from '@components/print/CreditApplicationPrint';
import { printCleanSheet } from '@lib/utils/print';

interface CustomerFormValues {
  name: string;
  phone: string;
  address: string;
  neighborhood: string;
  city: string;
  references_text: string;
  curp?: string;
  ine_folio?: string;
  birth_date?: string;
  marital_status?: string;
  occupation?: string;
  workplace?: string;
  work_phone?: string;
  monthly_income?: number | '';
  housing_type?: string;
  years_at_address?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
}

interface CreditFormValues {
  id_checked: boolean;
  credit_approved: boolean;
  credit_limit: number;
  curp?: string;
  ine_folio?: string;
  occupation?: string;
  workplace?: string;
  work_phone?: string;
  monthly_income?: number | '';
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
  credit_officer_name?: string;
  credit_notes?: string;
}

export function CustomersPage() {
  const { user } = useAuth();
  const tutorialSession = useTutorialSession();
  const userRole = (user?.role as Role) ?? 'vendedor';
  const isAdmin = userRole === 'admin';
  const canEdit = isAdmin || userRole === 'vendedor';

  const [search, setSearch] = useState('');
  const [creditFilter, setCreditFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const { data: customers = [], isLoading } = useCustomers(debouncedSearch || undefined);
  const { data: settings } = useSettings();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const updateCredit = useUpdateCustomerCredit();

  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [profileCustomerId, setProfileCustomerId] = useState<number | null>(null);
  const [printCreditCustomer, setPrintCreditCustomer] = useState<CustomerRecord | null>(null);

  const { data: summary, isLoading: loadingSummary } = useCustomerSummary(profileCustomerId);

  const customerForm = useForm<CustomerFormValues>();
  const creditForm = useForm<CreditFormValues>();

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (creditFilter === 'approved') return c.credit_approved;
      if (creditFilter === 'none') return !c.credit_approved;
      return true;
    });
  }, [customers, creditFilter]);

  const openNewModal = () => {
    setEditingCustomer(null);
    customerForm.reset(
      tutorialSession
        ? {
            name: `Cliente Prueba Extra (${tutorialSession.id.slice(0, 4).toUpperCase()})`,
            phone: '8670009999',
            address: '',
            neighborhood: '',
            city: '',
            references_text: '',
          }
        : {
            name: '',
            phone: '',
            address: '',
            neighborhood: '',
            city: '',
            references_text: '',
            curp: '',
            ine_folio: '',
            occupation: '',
            workplace: '',
            emergency_contact_name: '',
            emergency_contact_phone: '',
            emergency_contact_relation: '',
          }
    );
    setShowModal(true);
  };

  const openEditModal = (customer: CustomerRecord) => {
    setEditingCustomer(customer);
    customerForm.reset({
      name: customer.name,
      phone: customer.phone,
      address: customer.address ?? '',
      neighborhood: customer.neighborhood ?? '',
      city: customer.city ?? '',
      references_text: customer.references_text ?? '',
      curp: customer.curp ?? '',
      ine_folio: customer.ine_folio ?? '',
      birth_date: customer.birth_date ?? '',
      marital_status: customer.marital_status ?? '',
      occupation: customer.occupation ?? '',
      workplace: customer.workplace ?? '',
      work_phone: customer.work_phone ?? '',
      monthly_income: customer.monthly_income ?? '',
      housing_type: customer.housing_type ?? '',
      years_at_address: customer.years_at_address ?? '',
      emergency_contact_name: customer.emergency_contact_name ?? '',
      emergency_contact_phone: customer.emergency_contact_phone ?? '',
      emergency_contact_relation: customer.emergency_contact_relation ?? '',
    });
    creditForm.reset({
      id_checked: customer.id_checked,
      credit_approved: customer.credit_approved,
      credit_limit: customer.credit_limit,
      curp: customer.curp ?? '',
      ine_folio: customer.ine_folio ?? '',
      occupation: customer.occupation ?? '',
      workplace: customer.workplace ?? '',
      work_phone: customer.work_phone ?? '',
      monthly_income: customer.monthly_income ?? '',
      emergency_contact_name: customer.emergency_contact_name ?? '',
      emergency_contact_phone: customer.emergency_contact_phone ?? '',
      emergency_contact_relation: customer.emergency_contact_relation ?? '',
      credit_officer_name: customer.credit_officer_name ?? user?.name ?? '',
      credit_notes: customer.credit_notes ?? '',
    });
    setShowModal(true);
  };

  const handleSaveCustomer = customerForm.handleSubmit(async (values) => {
    try {
      const payload = {
        ...values,
        monthly_income: values.monthly_income === '' || values.monthly_income === undefined ? null : Number(values.monthly_income),
      };
      if (editingCustomer) {
        await updateCustomer.mutateAsync({ id: editingCustomer.id, ...payload });
        toastHelpers.success('Cliente actualizado');
      } else {
        await createCustomer.mutateAsync({
          ...payload,
          ...(tutorialSession ? { tutorial_session_id: tutorialSession.id } : {}),
        });
        toastHelpers.success(tutorialSession ? 'Cliente temporal guardado (se limpiará al salir)' : 'Cliente registrado');
      }
      setShowModal(false);
      window.dispatchEvent(new CustomEvent('nova:tour-advance'));
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo guardar el cliente');
    }
  });

  const handleSaveCredit = creditForm.handleSubmit(async (values) => {
    if (!editingCustomer) return;
    try {
      await updateCredit.mutateAsync({
        id: editingCustomer.id,
        id_checked: Boolean(values.id_checked),
        credit_approved: Boolean(values.credit_approved),
        credit_limit: Number(values.credit_limit || 0),
        curp: values.curp,
        ine_folio: values.ine_folio,
        occupation: values.occupation,
        workplace: values.workplace,
        work_phone: values.work_phone,
        monthly_income: values.monthly_income === '' || values.monthly_income === undefined ? null : Number(values.monthly_income),
        emergency_contact_name: values.emergency_contact_name,
        emergency_contact_phone: values.emergency_contact_phone,
        emergency_contact_relation: values.emergency_contact_relation,
        credit_officer_name: values.credit_officer_name ?? user?.name,
        credit_notes: values.credit_notes,
      });
      toastHelpers.success('Expediente y crédito actualizados');
      setShowModal(false);
    } catch (err) {
      toastHelpers.error(err instanceof Error ? err.message : 'No se pudo actualizar el crédito');
    }
  });

  const columns: Column<CustomerRecord>[] = [
    { key: 'name', header: 'Nombre', sortable: true, cell: (r) => <span className="font-medium text-neutral-900 dark:text-neutral-100">{r.name}</span> },
    {
      key: 'phone',
      header: 'Teléfono',
      cell: (r) => (
        <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300 hover:text-primary-700">
          <Phone className="h-3.5 w-3.5 text-neutral-400" />
          {r.phone}
        </a>
      ),
    },
    { key: 'neighborhood', header: 'Colonia', cell: (r) => r.neighborhood ?? '—' },
    { key: 'city', header: 'Ciudad', cell: (r) => r.city ?? '—' },
    {
      key: 'credit_approved',
      header: 'Crédito',
      cell: (r) =>
        r.credit_approved ? (
          <Badge variant="success" size="sm" dot>
            {mxn(r.credit_limit)}
          </Badge>
        ) : (
          <Badge variant="neutral" size="sm">
            No aprobado
          </Badge>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPrintCreditCustomer(r)}
            title="Hoja de crédito imprimible"
            aria-label={`Imprimir hoja de crédito de ${r.name}`}
          >
            <FileText className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setProfileCustomerId(r.id)}
            title="Expediente 360°"
            aria-label={`Ver expediente de ${r.name}`}
          >
            <Eye className="h-4 w-4" />
          </Button>
          {canEdit && (
            <Button type="button" variant="ghost" size="sm" onClick={() => openEditModal(r)} aria-label={`Editar ${r.name}`}>
              <Edit className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  const creditUsagePct = summary?.customer.credit_limit
    ? Math.min(100, Math.round((summary.used_credit / summary.customer.credit_limit) * 100))
    : 0;

  return (
    <>
    <div className="space-y-6 print-hidden">
      <PageHeader
        title="Clientes"
        description="Directorio de clientes, domicilios, historial 360° y líneas de crédito"
        actions={
          canEdit && (
            <Button type="button" data-tour="customer-new" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewModal}>
              Nuevo cliente
            </Button>
          )
        }
      />

      <Card>
        <CardContent>
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Buscar por nombre o teléfono..."
            resultCount={filtered.length}
            filters={
              <select
                value={creditFilter}
                onChange={(e) => setCreditFilter(e.target.value)}
                aria-label="Filtrar por crédito"
                className="px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900"
              >
                <option value="">Todos los clientes</option>
                <option value="approved">Crédito aprobado</option>
                <option value="none">Sin crédito</option>
              </select>
            }
          />

          <Table
            columns={columns}
            data={filtered}
            keyExtractor={(r) => String(r.id)}
            loading={isLoading}
            sortable
            onRowClick={(r) => setProfileCustomerId(r.id)}
            emptyMessage="No se encontraron clientes"
            emptyDescription="Registra un nuevo cliente o prueba con otro nombre o teléfono."
          />
        </CardContent>
      </Card>

      {/* Modal crear / editar cliente */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingCustomer ? `Editar cliente: ${editingCustomer.name}` : 'Nuevo cliente'}
        size="lg"
      >
        <div className="space-y-6">
          <form onSubmit={(e) => void handleSaveCustomer(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={customerForm.control} name="name" label="Nombre completo" required />
              <FormField control={customerForm.control} name="phone" label="Teléfono" type="tel" required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField control={customerForm.control} name="address" label="Calle y número" />
              <FormField control={customerForm.control} name="neighborhood" label="Colonia" />
            </div>
            <FormField control={customerForm.control} name="city" label="Ciudad" />
            <FormField control={customerForm.control} name="references_text" label="Referencias / entre calles" type="textarea" />

            <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50/60 dark:bg-neutral-800/40 p-3.5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                Datos para solicitud de crédito y persona de respaldo (si no contesta)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField control={customerForm.control} name="curp" label="CURP" />
                <FormField control={customerForm.control} name="ine_folio" label="Clave / Folio INE" />
                <FormField control={customerForm.control} name="occupation" label="Ocupación / Empleo" />
                <FormField control={customerForm.control} name="workplace" label="Lugar de trabajo" />
                <FormField control={customerForm.control} name="monthly_income" label="Ingreso mensual ($)" type="number" min={0} step={100} />
                <FormField control={customerForm.control} name="housing_type" label="Vivienda (propia, rentada, familiar)" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-neutral-200 dark:border-neutral-700">
                <FormField control={customerForm.control} name="emergency_contact_name" label="Persona respaldo (si no contesta)" />
                <FormField control={customerForm.control} name="emergency_contact_phone" label="Tel. respaldo" type="tel" />
                <FormField control={customerForm.control} name="emergency_contact_relation" label="Parentesco" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" data-tour="customer-save" loading={createCustomer.isPending || updateCustomer.isPending}>
                Guardar datos
              </Button>
            </div>
          </form>

          {editingCustomer && isAdmin && (
            <form
              onSubmit={(e) => void handleSaveCredit(e)}
              className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  <ShieldCheck className="h-4 w-4 text-primary-700 dark:text-primary-300" />
                  Expediente y autorización de crédito
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => {
                    const v = creditForm.getValues();
                    setPrintCreditCustomer({
                      ...editingCustomer,
                      curp: v.curp ?? editingCustomer.curp,
                      ine_folio: v.ine_folio ?? editingCustomer.ine_folio,
                      occupation: v.occupation ?? editingCustomer.occupation,
                      workplace: v.workplace ?? editingCustomer.workplace,
                      work_phone: v.work_phone ?? editingCustomer.work_phone,
                      monthly_income: v.monthly_income === '' || v.monthly_income === undefined ? editingCustomer.monthly_income : Number(v.monthly_income),
                      emergency_contact_name: v.emergency_contact_name ?? editingCustomer.emergency_contact_name,
                      emergency_contact_phone: v.emergency_contact_phone ?? editingCustomer.emergency_contact_phone,
                      emergency_contact_relation: v.emergency_contact_relation ?? editingCustomer.emergency_contact_relation,
                      credit_officer_name: (v.credit_officer_name ?? editingCustomer.credit_officer_name) ?? user?.name,
                      credit_notes: v.credit_notes ?? editingCustomer.credit_notes,
                      id_checked: Boolean(v.id_checked),
                      credit_approved: Boolean(v.credit_approved),
                      credit_limit: Number(v.credit_limit || 0),
                    });
                  }}
                >
                  Hoja para firmar / imprimir
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <FormField control={creditForm.control} name="id_checked" label="Identificación revisada" type="checkbox" />
                <FormField control={creditForm.control} name="credit_approved" label="Crédito aprobado" type="checkbox" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField control={creditForm.control} name="credit_limit" label="Límite de crédito ($)" type="number" step={0.01} min={0} />
                <FormField control={creditForm.control} name="credit_officer_name" label="Asesor que tramitó / sacó crédito" />
                <FormField control={creditForm.control} name="emergency_contact_name" label="Contacto si no contesta" />
                <FormField control={creditForm.control} name="emergency_contact_phone" label="Tel. contacto respaldo" />
              </div>
              <FormField control={creditForm.control} name="credit_notes" label="Observaciones del crédito" type="textarea" />
              <div className="flex justify-end">
                <Button type="submit" variant="outline" size="sm" loading={updateCredit.isPending}>
                  Guardar crédito
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>

      {/* Modal Expediente 360° del cliente */}
      <Modal
        isOpen={Boolean(profileCustomerId)}
        onClose={() => setProfileCustomerId(null)}
        title={summary ? `Expediente 360° · ${summary.customer.name}` : 'Expediente del cliente'}
        size="xl"
      >
        {loadingSummary || !summary ? (
          <div className="h-48 rounded-xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800">
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">{summary.customer.phone}</p>
                <p className="text-neutral-500">
                  {[summary.customer.address, summary.customer.neighborhood, summary.customer.city].filter(Boolean).join(', ') || 'Sin domicilio capturado'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  leftIcon={<Printer className="h-4 w-4" />}
                  onClick={() => setPrintCreditCustomer(summary.customer)}
                >
                  Hoja de crédito
                </Button>
                {(() => {
                  const waUrl = buildWhatsAppUrl(
                    summary.customer.phone,
                    `Hola ${summary.customer.name}, te saludamos de ${settings?.name ?? 'Mueblería'}.`,
                    settings?.whatsapp_prefix ?? '52'
                  );
                  return waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-success-bg text-success-dark dark:bg-success-bgDark dark:text-success-light"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Enviar WhatsApp
                    </a>
                  ) : null;
                })()}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <KpiCard label="Total comprado" value={mxn(summary.total_spent)} icon={Wallet} tone="primary" />
              <KpiCard label="Crédito disponible" value={mxn(summary.available_credit)} subtitle={`Usado: ${mxn(summary.used_credit)}`} icon={CreditCard} tone="info" />
              <KpiCard label="Saldo atrasado" value={mxn(summary.overdue_total)} icon={AlertTriangle} tone={summary.overdue_total > 0 ? 'error' : 'success'} />
              <KpiCard
                label="Score crediticio"
                value={`${summary.credit_score ?? 80}/100`}
                subtitle={(summary.credit_score ?? 80) >= 75 ? 'Confiable' : 'Revisar atrasos'}
                icon={ShieldCheck}
                tone={(summary.credit_score ?? 80) >= 75 ? 'success' : 'warning'}
              />
            </div>

            {summary.customer.credit_approved && summary.customer.credit_limit > 0 && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-neutral-500">Uso de línea de crédito ({creditUsagePct}%)</span>
                  <span className="font-semibold tabular-nums">{mxn(summary.used_credit)} / {mxn(summary.customer.credit_limit)}</span>
                </div>
                <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className={creditUsagePct > 85 ? 'h-full bg-error-DEFAULT' : 'h-full bg-primary-700'}
                    style={{ width: `${creditUsagePct}%` }}
                  />
                </div>
              </div>
            )}

            <div>
              <h4 className="text-sm font-semibold mb-2">Historial de compras ({summary.sales.length})</h4>
              <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin">
                {summary.sales.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-4 text-center">Este cliente aún no tiene compras.</p>
                ) : (
                  summary.sales.map((s) => (
                    <Link
                      key={s.id}
                      to={`/ventas/${s.id}`}
                      onClick={() => setProfileCustomerId(null)}
                      className="flex items-center justify-between p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-primary-700 dark:text-primary-300">
                          Folio #{formatFolio(s.id)} · {day(s.created_at)}
                        </p>
                        <p className="text-neutral-500">{s.type} · {s.status}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-bold">{mxn(s.total)}</p>
                        <p className={s.balance > 0 ? 'text-warning-dark dark:text-warning-light' : 'text-neutral-400'}>
                          Saldo: {mxn(s.balance)}
                        </p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
      {/* Modal hoja de crédito para imprimir */}
      <Modal
        isOpen={Boolean(printCreditCustomer)}
        onClose={() => setPrintCreditCustomer(null)}
        title="Solicitud y Hoja de Crédito para Firmas"
        size="xl"
      >
        {printCreditCustomer && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <p className="text-xs text-neutral-500">
                Imprime esta hoja para recabar firma del cliente, persona de respaldo y asesor que tramitó el crédito.
              </p>
              <Button type="button" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet()}>
                Imprimir hoja
              </Button>
            </div>
            <CreditApplicationPrint customer={printCreditCustomer} />
          </div>
        )}
      </Modal>
    </div>
    {printCreditCustomer && (
      <div className="hidden print:block">
        <CreditApplicationPrint customer={printCreditCustomer} />
      </div>
    )}
    </>
  );
}

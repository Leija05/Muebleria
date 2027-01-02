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
  QueryErrorState,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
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
import { downloadCreditApplicationPdf } from '@lib/utils/creditApplicationPdf';
import { printCleanSheet } from '@lib/utils/print';

interface CustomerFormValues {
  name: string;
  phone: string;
  email?: string;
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
  work_address?: string;
  job_position?: string;
  work_phone?: string;
  monthly_income?: number | '';
  housing_type?: string;
  years_at_address?: string;
  spouse_name?: string;
  spouse_address?: string;
  spouse_phone?: string;
  spouse_email?: string;
  spouse_marital_status?: string;
  spouse_occupation?: string;
  spouse_company?: string;
  spouse_work_address?: string;
  spouse_work_phone?: string;
  spouse_position?: string;
  spouse_income?: string;
  pref1_name?: string;
  pref1_address?: string;
  pref1_phone?: string;
  pref1_relation?: string;
  pref2_name?: string;
  pref2_address?: string;
  pref2_phone?: string;
  pref2_relation?: string;
  pref3_name?: string;
  pref3_address?: string;
  pref3_phone?: string;
  pref3_relation?: string;
  landlord_name?: string;
  rent_years?: string;
  rent_amount?: string;
  landlord_phone?: string;
  cref1_company?: string;
  cref1_time?: string;
  cref1_active?: string;
  cref1_paid?: string;
  cref1_amount?: string;
  cref2_company?: string;
  cref2_time?: string;
  cref2_active?: string;
  cref2_paid?: string;
  cref2_amount?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
  rfc?: string;
  razon_social?: string;
  regimen_fiscal?: string;
  codigo_postal?: string;
  uso_cfdi?: string;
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

  const { data: customers = [], isLoading, isError, error, refetch } = useCustomers(debouncedSearch || undefined);
  const { data: settings } = useSettings();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();
  const updateCredit = useUpdateCustomerCredit();

  const [showModal, setShowModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [profileCustomerId, setProfileCustomerId] = useState<number | null>(null);
  const [printCreditCustomer, setPrintCreditCustomer] = useState<CustomerRecord | null>(null);
  const [printBlankCredit, setPrintBlankCredit] = useState(false);
  const [showExtendedCreditFields, setShowExtendedCreditFields] = useState(false);
  const [modalTab, setModalTab] = useState<'general' | 'credit'>('general');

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
    setModalTab('general');
    setShowExtendedCreditFields(false);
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
            email: '',
            address: '',
            neighborhood: '',
            city: '',
            references_text: '',
            curp: '',
            ine_folio: '',
            marital_status: '',
            occupation: '',
            workplace: '',
            work_address: '',
            job_position: '',
            work_phone: '',
            housing_type: '',
            emergency_contact_name: '',
            emergency_contact_phone: '',
            emergency_contact_relation: '',
            rfc: '',
            razon_social: '',
            regimen_fiscal: '616',
            codigo_postal: '',
            uso_cfdi: 'G03',
          }
    );
    setShowModal(true);
  };

  const openEditModal = (customer: CustomerRecord) => {
    setEditingCustomer(customer);
    setModalTab('general');
    const hasExtendedCredit = Boolean(
      (customer.spouse_name ?? '').trim() !== '' ||
      (customer.personal_refs?.length ?? 0) > 0 ||
      (customer.commercial_refs?.length ?? 0) > 0
    );
    setShowExtendedCreditFields(hasExtendedCredit);
    const pr = customer.personal_refs ?? [];
    const cr = customer.commercial_refs ?? [];
    const r = customer.rental_info ?? {};
    customerForm.reset({
      name: customer.name,
      phone: customer.phone,
      email: customer.email ?? '',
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
      work_address: customer.work_address ?? '',
      job_position: customer.job_position ?? '',
      work_phone: customer.work_phone ?? '',
      monthly_income: customer.monthly_income ?? '',
      housing_type: customer.housing_type ?? '',
      years_at_address: customer.years_at_address ?? '',
      spouse_name: customer.spouse_name ?? '',
      spouse_address: customer.spouse_address ?? '',
      spouse_phone: customer.spouse_phone ?? '',
      spouse_email: customer.spouse_email ?? '',
      spouse_marital_status: customer.spouse_marital_status ?? '',
      spouse_occupation: customer.spouse_occupation ?? '',
      spouse_company: customer.spouse_company ?? '',
      spouse_work_address: customer.spouse_work_address ?? '',
      spouse_work_phone: customer.spouse_work_phone ?? '',
      spouse_position: customer.spouse_position ?? '',
      spouse_income: customer.spouse_income ?? '',
      pref1_name: pr[0]?.name ?? '',
      pref1_address: pr[0]?.address ?? '',
      pref1_phone: pr[0]?.phone ?? '',
      pref1_relation: pr[0]?.relation ?? '',
      pref2_name: pr[1]?.name ?? '',
      pref2_address: pr[1]?.address ?? '',
      pref2_phone: pr[1]?.phone ?? '',
      pref2_relation: pr[1]?.relation ?? '',
      pref3_name: pr[2]?.name ?? '',
      pref3_address: pr[2]?.address ?? '',
      pref3_phone: pr[2]?.phone ?? '',
      pref3_relation: pr[2]?.relation ?? '',
      landlord_name: r.landlord_name ?? '',
      rent_years: r.rent_years ?? '',
      rent_amount: r.rent_amount ?? '',
      landlord_phone: r.landlord_phone ?? '',
      cref1_company: cr[0]?.company ?? '',
      cref1_time: cr[0]?.client_time ?? '',
      cref1_active: cr[0]?.active_account ?? '',
      cref1_paid: cr[0]?.paid_account ?? '',
      cref1_amount: cr[0]?.authorized_amount ?? '',
      cref2_company: cr[1]?.company ?? '',
      cref2_time: cr[1]?.client_time ?? '',
      cref2_active: cr[1]?.active_account ?? '',
      cref2_paid: cr[1]?.paid_account ?? '',
      cref2_amount: cr[1]?.authorized_amount ?? '',
      emergency_contact_name: customer.emergency_contact_name ?? '',
      emergency_contact_phone: customer.emergency_contact_phone ?? '',
      emergency_contact_relation: customer.emergency_contact_relation ?? '',
      rfc: customer.rfc ?? '',
      razon_social: customer.razon_social ?? '',
      regimen_fiscal: customer.regimen_fiscal ?? '616',
      codigo_postal: customer.codigo_postal ?? '',
      uso_cfdi: customer.uso_cfdi ?? 'G03',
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
        personal_refs: [
          { name: values.pref1_name ?? '', address: values.pref1_address ?? '', phone: values.pref1_phone ?? '', relation: values.pref1_relation ?? '' },
          { name: values.pref2_name ?? '', address: values.pref2_address ?? '', phone: values.pref2_phone ?? '', relation: values.pref2_relation ?? '' },
          { name: values.pref3_name ?? '', address: values.pref3_address ?? '', phone: values.pref3_phone ?? '', relation: values.pref3_relation ?? '' },
        ],
        rental_info: {
          landlord_name: values.landlord_name ?? '',
          rent_years: values.rent_years ?? '',
          rent_amount: values.rent_amount ?? '',
          landlord_phone: values.landlord_phone ?? '',
        },
        commercial_refs: [
          { company: values.cref1_company ?? '', client_time: values.cref1_time ?? '', active_account: values.cref1_active ?? '', paid_account: values.cref1_paid ?? '', authorized_amount: values.cref1_amount ?? '' },
          { company: values.cref2_company ?? '', client_time: values.cref2_time ?? '', active_account: values.cref2_active ?? '', paid_account: values.cref2_paid ?? '', authorized_amount: values.cref2_amount ?? '' },
        ],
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
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              leftIcon={<Printer className="h-4 w-4" />}
              onClick={() => {
                setPrintCreditCustomer(null);
                setPrintBlankCredit(true);
              }}
            >
              Solicitud de crédito (PDF)
            </Button>
            {canEdit && (
              <Button type="button" data-tour="customer-new" leftIcon={<Plus className="h-4 w-4" />} onClick={openNewModal}>
                Nuevo cliente
              </Button>
            )}
          </div>
        }
      />

      {isError && (
        <QueryErrorState title="No se pudieron cargar los clientes" error={error} onRetry={() => void refetch()} />
      )}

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
        <Tabs defaultValue="general" value={editingCustomer && isAdmin ? modalTab : 'general'} onChange={(v) => setModalTab(v as 'general' | 'credit')} variant="soft">
          {editingCustomer && isAdmin && (
            <TabsList className="mb-4">
              <TabsTrigger value="general">Datos y solicitud</TabsTrigger>
              <TabsTrigger value="credit">Crédito y autorización</TabsTrigger>
            </TabsList>
          )}
          <TabsContent value="general" className="mt-0">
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
                <FormField control={customerForm.control} name="email" label="Correo electrónico" type="email" />
                <FormField control={customerForm.control} name="marital_status" label="Estado civil" />
                <FormField control={customerForm.control} name="curp" label="CURP" />
                <FormField control={customerForm.control} name="ine_folio" label="Clave / Folio INE" />
                <FormField control={customerForm.control} name="occupation" label="Ocupación / Empleo" />
                <FormField control={customerForm.control} name="workplace" label="Nombre de la empresa" />
                <FormField control={customerForm.control} name="work_address" label="Domicilio del trabajo" />
                <FormField control={customerForm.control} name="job_position" label="Puesto" />
                <FormField control={customerForm.control} name="work_phone" label="Teléfono del trabajo" type="tel" />
                <FormField control={customerForm.control} name="monthly_income" label="Salario mensual neto ($)" type="number" min={0} step={100} />
                <FormField control={customerForm.control} name="housing_type" label="Vivienda (Propietario, Renta, Otro)" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-neutral-200 dark:border-neutral-700">
                <FormField control={customerForm.control} name="emergency_contact_name" label="Persona respaldo (si no contesta)" />
                <FormField control={customerForm.control} name="emergency_contact_phone" label="Tel. respaldo" type="tel" />
                <FormField control={customerForm.control} name="emergency_contact_relation" label="Parentesco" />
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-2">
                  Facturación CFDI 4.0 (opcional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <FormField control={customerForm.control} name="rfc" label="RFC" placeholder="XAXX010101000" />
                  <FormField control={customerForm.control} name="razon_social" label="Razón social" />
                  <FormField control={customerForm.control} name="codigo_postal" label="C.P. fiscal" placeholder="88000" />
                  <FormField control={customerForm.control} name="regimen_fiscal" label="Régimen fiscal SAT" placeholder="616" />
                  <FormField control={customerForm.control} name="uso_cfdi" label="Uso CFDI" placeholder="G03 / S01" />
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700">
                <button
                  type="button"
                  onClick={() => setShowExtendedCreditFields((v) => !v)}
                  className="text-xs font-bold text-primary-700 dark:text-primary-300 hover:underline"
                >
                  {showExtendedCreditFields ? '▾ Ocultar Cónyuge, Arrendador y Referencias de la solicitud' : '▸ Llenar Cónyuge, Arrendador y Referencias para la Solicitud de Crédito'}
                </button>
                {showExtendedCreditFields && (
                  <div className="mt-3 space-y-4">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">Sección 2 · Cónyuge</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <FormField control={customerForm.control} name="spouse_name" label="Nombre completo cónyuge" />
                        <FormField control={customerForm.control} name="spouse_address" label="Domicilio cónyuge" />
                        <FormField control={customerForm.control} name="spouse_phone" label="Teléfono cónyuge" />
                        <FormField control={customerForm.control} name="spouse_email" label="Correo cónyuge" />
                        <FormField control={customerForm.control} name="spouse_marital_status" label="Estado civil cónyuge" />
                        <FormField control={customerForm.control} name="spouse_occupation" label="Ocupación cónyuge" />
                        <FormField control={customerForm.control} name="spouse_company" label="Empresa cónyuge" />
                        <FormField control={customerForm.control} name="spouse_work_address" label="Domicilio trabajo cónyuge" />
                        <FormField control={customerForm.control} name="spouse_work_phone" label="Tel. trabajo cónyuge" />
                        <FormField control={customerForm.control} name="spouse_position" label="Puesto cónyuge" />
                        <FormField control={customerForm.control} name="spouse_income" label="Salario mensual neto ($)" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">Sección 3 · Referencias Personales / Familiares y Arrendador</p>
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-2 rounded-lg border border-neutral-200 dark:border-neutral-700">
                          <FormField control={customerForm.control} name={`pref${n}_name` as keyof CustomerFormValues} label={`Ref. ${n} · Nombre`} />
                          <FormField control={customerForm.control} name={`pref${n}_address` as keyof CustomerFormValues} label="Domicilio" />
                          <FormField control={customerForm.control} name={`pref${n}_phone` as keyof CustomerFormValues} label="Teléfono" />
                          <FormField control={customerForm.control} name={`pref${n}_relation` as keyof CustomerFormValues} label="Parentesco" />
                        </div>
                      ))}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <FormField control={customerForm.control} name="landlord_name" label="Arrendador" />
                        <FormField control={customerForm.control} name="rent_years" label="Tiempo de renta (años)" />
                        <FormField control={customerForm.control} name="rent_amount" label="Monto renta ($)" />
                        <FormField control={customerForm.control} name="landlord_phone" label="Tel. arrendador" />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">Sección 4 · Referencias Comerciales</p>
                      {[1, 2].map((n) => (
                        <div key={n} className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-2 rounded-lg border border-neutral-200 dark:border-neutral-700">
                          <FormField control={customerForm.control} name={`cref${n}_company` as keyof CustomerFormValues} label={`Comercial ${n} · Empresa`} />
                          <FormField control={customerForm.control} name={`cref${n}_time` as keyof CustomerFormValues} label="Tiempo cliente" />
                          <FormField control={customerForm.control} name={`cref${n}_active` as keyof CustomerFormValues} label="¿Cta Activa? (Sí/No)" />
                          <FormField control={customerForm.control} name={`cref${n}_paid` as keyof CustomerFormValues} label="Cta Saldada (Sí/No)" />
                          <FormField control={customerForm.control} name={`cref${n}_amount` as keyof CustomerFormValues} label="Crédito autorizado ($)" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
          </TabsContent>

          {editingCustomer && isAdmin && (
            <TabsContent value="credit" className="mt-0">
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
            </TabsContent>
          )}
        </Tabs>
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
                value={`${summary.credit_score ?? 80}/100 (${summary.credit_grade ?? 'A'})`}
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
        isOpen={Boolean(printCreditCustomer) || printBlankCredit}
        onClose={() => { setPrintCreditCustomer(null); setPrintBlankCredit(false); }}
        title="Solicitud de Crédito (Imprimible / PDF 1 hoja)"
        size="xl"
      >
        {(printCreditCustomer != null || printBlankCredit) && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs text-neutral-500">
                  {printBlankCredit ? 'Formato vacío listo para imprimir y llenar a mano.' : 'Formato prellenado (campos sin captura quedan listos para llenar a mano).'}
                </p>
                {printCreditCustomer && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setPrintBlankCredit((v) => !v)}
                  >
                    {printBlankCredit ? 'Mostrar datos del cliente' : 'Ver formato en blanco'}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  leftIcon={<FileText className="h-4 w-4" />}
                  onClick={() => downloadCreditApplicationPdf(printCreditCustomer, settings, printBlankCredit)}
                >
                  Descargar PDF vectorial
                </Button>
                <Button type="button" variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => printCleanSheet('.nova-credit-print-sheet')}>
                  Imprimir 1 hoja
                </Button>
              </div>
            </div>
            <CreditApplicationPrint customer={printCreditCustomer} blank={printBlankCredit} />
          </div>
        )}
      </Modal>
    </div>
    {(printCreditCustomer != null || printBlankCredit) && (
      <div className="hidden print:block">
        <CreditApplicationPrint customer={printCreditCustomer} blank={printBlankCredit} className="nova-print-root nova-credit-print-sheet" />
      </div>
    )}
    </>
  );
}

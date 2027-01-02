import { BrandLogo } from '@components/ui/BrandLogo';
import type { CustomerRecord } from '@lib/types';
import { BUSINESS } from '../../business';
import { useSettings } from '@hooks/useApi';
import { mxn } from '@lib/utils/format';

interface CreditApplicationPrintProps {
  customer?: CustomerRecord | null;
  blank?: boolean;
  className?: string;
}

function LineField({
  label,
  value,
  className = '',
}: {
  label: string;
  value?: string | number | null;
  className?: string;
}) {
  const display = value !== undefined && value !== null && String(value).trim() ? String(value) : '';
  return (
    <div className={`min-w-0 flex flex-col justify-end ${className}`}>
      <div className="min-h-[15px] border-b border-[#64748B] px-0.5 pb-[1px] text-[9.5px] font-medium text-[#0F172A] leading-tight truncate">
        {display || '\u00A0'}
      </div>
      <span className="mt-[1.5px] text-[7.6px] font-semibold text-[#475569] leading-none">{label}</span>
    </div>
  );
}

function CheckField({
  label,
  checkedYes,
  checkedNo,
}: {
  label: string;
  checkedYes: boolean;
  checkedNo: boolean;
}) {
  return (
    <div className="min-w-0 flex flex-col justify-end">
      <div className="min-h-[15px] border-b border-[#64748B] px-1 pb-[2px] flex items-center gap-4 text-[8.8px] text-[#1E293B]">
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex h-2.5 w-2.5 items-center justify-center border border-[#475569] text-[7.5px] font-bold leading-none">
            {checkedYes ? '✕' : ''}
          </span>
          <span>Sí</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex h-2.5 w-2.5 items-center justify-center border border-[#475569] text-[7.5px] font-bold leading-none">
            {checkedNo ? '✕' : ''}
          </span>
          <span>No</span>
        </span>
      </div>
      <span className="mt-[1.5px] text-[7.6px] font-semibold text-[#475569] leading-none">{label}</span>
    </div>
  );
}

function SectionBand({ title }: { title: string }) {
  return (
    <div className="bg-[#F1F5F9] border-y border-[#CBD5E1] px-2 py-[2.5px] text-[8.2px] font-extrabold uppercase tracking-[0.08em] text-[#1E293B]">
      {title}
    </div>
  );
}

export function CreditApplicationPrint({ customer, blank = false, className = '' }: CreditApplicationPrintProps) {
  const { data: settings } = useSettings();
  const bizName = settings?.name ?? BUSINESS.name;
  const c = blank ? null : (customer ?? null);

  const fullAddress = c
    ? [c.address, c.neighborhood, c.city].filter(Boolean).join(', ')
    : '';
  const housing = (c?.housing_type ?? '').toLowerCase();
  const isOwner = housing.includes('prop');
  const isRent = housing.includes('rent');
  const isOther = Boolean(housing) && !isOwner && !isRent;

  const personalRefs = [0, 1, 2].map((i) => c?.personal_refs?.[i] ?? {});
  const commercialRefs = [0, 1].map((i) => c?.commercial_refs?.[i] ?? {});
  const rental = c?.rental_info ?? {};

  return (
    <div
      className={`bg-white text-[#0F172A] mx-auto w-full max-w-[216mm] p-3 sm:p-4 rounded-xl border border-neutral-200 print:!p-[5.5mm_7mm] print:border-0 print:rounded-none print:max-w-none print:w-full print:mx-0 font-sans ${className}`}
    >
      {/* Encabezado ejecutivo */}
      <div className="flex items-end justify-between gap-4 border-b-2 border-[#1E293B] pb-1.5 mb-1.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="custom" tone="dark" svgClassName="h-9 w-auto" />
          <div>
            <h1 className="text-[15px] font-black tracking-[0.04em] uppercase text-[#1E293B] leading-none">
              SOLICITUD DE CREDITO
            </h1>
            <p className="text-[8px] font-medium text-[#64748B] mt-0.5">{bizName}</p>
          </div>
        </div>
        <div className="flex items-end gap-4 shrink-0">
          {c?.id ? (
            <div className="text-right">
              <span className="text-[7.5px] font-bold uppercase tracking-wider text-[#64748B] block">Folio</span>
              <span className="text-[9.5px] font-bold text-[#1E293B]">#{c.id}</span>
            </div>
          ) : null}
          <div className="flex items-end gap-1.5">
            <span className="text-[9px] font-bold text-[#1E293B]">Fecha:</span>
            <span className="inline-block w-32 border-b border-[#64748B] text-center text-[9.5px] font-medium pb-[1px]">
              {c?.created_at ? new Date(c.created_at).toLocaleDateString('es-MX') : '\u00A0'}
            </span>
          </div>
        </div>
      </div>

      {/* Sección 1: Datos Generales del Solicitante */}
      <div className="space-y-1 mb-1.5">
        <SectionBand title="Sección 1 · Datos Generales del Solicitante" />
        <div className="px-0.5 space-y-1">
          <LineField label="Nombre completo" value={c?.name} />
          <LineField label="Domicilio" value={fullAddress} />
          <div className="grid grid-cols-3 gap-2.5">
            <CheckField label="¿Es propietario?" checkedYes={Boolean(c && isOwner)} checkedNo={Boolean(c && !isOwner)} />
            <CheckField label="¿Renta?" checkedYes={Boolean(c && isRent)} checkedNo={Boolean(c && !isRent)} />
            <LineField label="Otro" value={isOther ? c?.housing_type : ''} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <LineField label="Teléfono" value={c?.phone} />
            <LineField label="Correo electrónico" value={c?.email} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <LineField label="Estado Civil" value={c?.marital_status} />
            <LineField label="Ocupación" value={c?.occupation} />
          </div>
          <LineField label="Nombre de la empresa" value={c?.workplace} />
          <LineField label="Domicilio del trabajo" value={c?.work_address} />
          <div className="grid grid-cols-3 gap-2.5">
            <LineField label="Teléfono" value={c?.work_phone} />
            <LineField label="Puesto" value={c?.job_position} />
            <LineField
              label="Salario Mensual Neto $"
              value={c?.monthly_income ? mxn(c.monthly_income) : ''}
            />
          </div>
        </div>
      </div>

      {/* Sección 2: Cónyuge */}
      <div className="space-y-1 mb-1.5">
        <SectionBand title="Sección 2 · Cónyuge" />
        <div className="px-0.5 space-y-1">
          <LineField label="Nombre completo" value={c?.spouse_name} />
          <LineField label="Domicilio" value={c?.spouse_address} />
          <div className="grid grid-cols-2 gap-2.5">
            <LineField label="Teléfono" value={c?.spouse_phone} />
            <LineField label="Correo electrónico" value={c?.spouse_email} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <LineField label="Estado Civil" value={c?.spouse_marital_status} />
            <LineField label="Ocupación" value={c?.spouse_occupation} />
          </div>
          <LineField label="Nombre de la empresa" value={c?.spouse_company} />
          <LineField label="Domicilio del trabajo" value={c?.spouse_work_address} />
          <div className="grid grid-cols-3 gap-2.5">
            <LineField label="Teléfono" value={c?.spouse_work_phone} />
            <LineField label="Puesto" value={c?.spouse_position} />
            <LineField label="Salario Mensual Neto $" value={c?.spouse_income} />
          </div>
        </div>
      </div>

      {/* Sección 3: Referencias Personales / Familiares */}
      <div className="space-y-1 mb-1.5">
        <SectionBand title="Sección 3 · Referencias Personales / Familiares" />
        <div className="grid grid-cols-1 gap-1 px-0.5">
          {personalRefs.map((refItem, idx) => (
            <div key={idx} className="rounded border border-[#CBD5E1] px-2 py-1 space-y-0.5">
              <div className="flex items-end gap-2">
                <span className="text-[8px] font-extrabold text-[#1E293B] pb-2.5 shrink-0">{idx + 1}.</span>
                <LineField label="Nombre completo" value={refItem.name} className="flex-1" />
              </div>
              <div className="grid grid-cols-12 gap-2 pl-4">
                <LineField label="Domicilio" value={refItem.address} className="col-span-6" />
                <LineField label="Teléfono" value={refItem.phone} className="col-span-3" />
                <LineField label="Parentesco" value={refItem.relation} className="col-span-3" />
              </div>
            </div>
          ))}
        </div>

        {/* Arrendamiento */}
        <div className="px-0.5 pt-0.5 space-y-1">
          <LineField label="Arrendador (en caso de rentar casa)" value={rental.landlord_name} />
          <div className="grid grid-cols-3 gap-2.5">
            <div className="min-w-0 flex flex-col justify-end">
              <div className="min-h-[15px] border-b border-[#64748B] px-0.5 pb-[1px] text-[9.5px] font-medium text-[#0F172A] flex items-end justify-between">
                <span>{rental.rent_years ?? '\u00A0'}</span>
                <span className="text-[8.2px] text-[#475569]">años</span>
              </div>
              <span className="mt-[1.5px] text-[7.6px] font-semibold text-[#475569] leading-none">Tiempo de renta</span>
            </div>
            <LineField label="Monto de renta $" value={rental.rent_amount} />
            <LineField label="Tel. Arrendador" value={rental.landlord_phone} />
          </div>
        </div>
      </div>

      {/* Sección 4: Referencias Comerciales */}
      <div className="space-y-1 mb-1.5">
        <SectionBand title="Sección 4 · Referencias Comerciales" />
        <div className="grid grid-cols-2 gap-2 px-0.5">
          {commercialRefs.map((cref, idx) => (
            <div key={idx} className="rounded border border-[#CBD5E1] px-2 py-1 space-y-0.5">
              <div className="flex items-end gap-1.5">
                <span className="text-[8px] font-extrabold text-[#1E293B] pb-2.5 shrink-0">{idx + 1}.</span>
                <LineField label="Empresa" value={cref.company} className="flex-1" />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <LineField label="Tiempo cliente" value={cref.client_time} />
                <LineField label="¿Cta Activa? (Sí/No)" value={cref.active_account} />
                <LineField label="Cta Saldada (Sí/No)" value={cref.paid_account} />
              </div>
              <LineField label="Monto de crédito autorizado $" value={cref.authorized_amount} />
            </div>
          ))}
        </div>
      </div>

      {/* Cierre: Firma y Nota obligatoria */}
      <div className="pt-3 flex flex-col items-center">
        <div className="w-64 border-t border-[#1E293B] pt-0.5 text-center">
          <span className="text-[9px] font-bold tracking-wide text-[#1E293B]">Firma</span>
        </div>
      </div>

      <div className="mt-1.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-center">
        <p className="text-[8px] italic font-semibold text-[#1E293B] leading-snug">
          Nota: Adjuntar INE del solicitante y cónyuge, comprobante de domicilio reciente (máximo 3 meses) y comprobante de ingresos.
        </p>
      </div>
    </div>
  );
}

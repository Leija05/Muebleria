import type { CustomerRecord } from '@lib/types';
import { BUSINESS } from '../../business';
import { useSettings } from '@hooks/useApi';
import { day, mxn } from '@lib/utils/format';

interface CreditApplicationPrintProps {
  customer: CustomerRecord;
}

export function CreditApplicationPrint({ customer: c }: CreditApplicationPrintProps) {
  const { data: settings } = useSettings();
  const bizName = settings?.name ?? BUSINESS.name;
  const bizAddress = settings?.address ?? BUSINESS.address;
  const bizCity = settings?.city ?? BUSINESS.city;
  const bizPhone = settings?.phone ?? BUSINESS.phone;
  const officer = (c.credit_officer_name ?? c.created_by_name) ?? 'Asesor en turno';

  const row = (label: string, val?: string | number | null) => (
    <div className="border-b border-neutral-200 py-1.5 flex justify-between gap-4 text-xs">
      <span className="font-semibold text-neutral-600">{label}</span>
      <span className="font-medium text-neutral-900 text-right">{val !== undefined && val !== null && String(val).trim() ? String(val) : '__________________________'}</span>
    </div>
  );

  return (
    <div className="nova-print-root bg-white text-neutral-900 p-6 sm:p-8 rounded-2xl border border-neutral-200 space-y-5 print:border-0 print:p-0">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b-2 border-neutral-900">
        <div className="flex items-center gap-4">
          <div className="shrink-0 rounded-xl border-2 border-neutral-900 bg-white px-2.5 py-1.5">
            <img src="/logo-nova.png" alt="Nova Furniture" className="h-16 w-auto object-contain" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Expediente y Autorización de Crédito</p>
            <h2 className="text-lg font-extrabold text-neutral-900">{bizName}</h2>
            <p className="text-xs text-neutral-600">{bizAddress}, {bizCity} · Tel. {bizPhone}</p>
          </div>
        </div>
        <div className="text-right text-xs">
          <span className="inline-block px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-neutral-100 border border-neutral-300">
            Cliente #{c.id}
          </span>
          <p className="font-mono mt-1 text-neutral-600">Fecha: {day((c.credit_approved_at ?? c.created_at) ?? new Date().toISOString())}</p>
          <p className="text-neutral-600">Tramitó crédito: <strong>{officer}</strong></p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="rounded-xl border border-neutral-200 p-4 bg-neutral-50/70">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-800 mb-2">1. Datos del Solicitante</h3>
          {row('Nombre completo', c.name)}
          {row('Teléfono principal', c.phone)}
          {row('CURP', c.curp)}
          {row('Folio / Clave INE', c.ine_folio)}
          {row('Fecha nacimiento', c.birth_date)}
          {row('Estado civil', c.marital_status)}
          {row('Calle y número', c.address)}
          {row('Colonia / Ciudad', [c.neighborhood, c.city].filter(Boolean).join(', '))}
          {row('Tipo vivienda / Antigüedad', [c.housing_type, c.years_at_address].filter(Boolean).join(' · '))}
          {row('Referencias domicilio', c.references_text)}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-neutral-200 p-4 bg-neutral-50/70">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-800 mb-2">2. Datos Laborales y Línea</h3>
            {row('Ocupación', c.occupation)}
            {row('Empresa / Lugar trabajo', c.workplace)}
            {row('Teléfono trabajo', c.work_phone)}
            {row('Ingreso mensual aprox.', c.monthly_income ? mxn(c.monthly_income) : null)}
            {row('Identificación revisada', c.id_checked ? 'Sí, verificada' : 'Pendiente')}
            {row('Estado del crédito', c.credit_approved ? `APROBADO (${mxn(c.credit_limit)})` : 'En evaluación')}
            {row('Asesor que sacó el crédito', officer)}
          </div>

          <div className="rounded-xl border-2 border-neutral-800 p-4 bg-[#fcfaf7]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-900 mb-2">
              3. Persona de Respaldo (si no contesta el titular)
            </h3>
            {row('Nombre completo respaldo', c.emergency_contact_name)}
            {row('Teléfono de contacto', c.emergency_contact_phone)}
            {row('Parentesco / Relación', c.emergency_contact_relation)}
          </div>
        </div>
      </div>

      {c.credit_notes && (
        <div className="rounded-xl border border-neutral-200 p-3 text-xs bg-neutral-50">
          <strong>Observaciones del expediente:</strong> {c.credit_notes}
        </div>
      )}

      <div className="rounded-xl border border-neutral-200 p-3 text-[11px] leading-relaxed text-neutral-700">
        El solicitante declara bajo protesta de decir verdad que los datos y domicilio proporcionados son verídicos y autoriza a{' '}
        <strong>{bizName}</strong> a validar su información y contactar a la persona de respaldo indicada en caso de no localizar al titular en su teléfono principal.
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-12 text-center">
        <div>
          <div className="border-t border-neutral-500 pt-2">
            <p className="text-xs font-bold text-neutral-900">Firma del Cliente Solicitante</p>
            <p className="text-[10px] text-neutral-500">{c.name}</p>
          </div>
        </div>
        <div>
          <div className="border-t border-neutral-500 pt-2">
            <p className="text-xs font-bold text-neutral-900">Firma Persona de Respaldo / Aval</p>
            <p className="text-[10px] text-neutral-500">{c.emergency_contact_name ?? 'Contacto en caso de no localizar'}</p>
          </div>
        </div>
        <div>
          <div className="border-t border-neutral-500 pt-2">
            <p className="text-xs font-bold text-neutral-900">Asesor que Tramitó el Crédito</p>
            <p className="text-[10px] text-neutral-500">{officer}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

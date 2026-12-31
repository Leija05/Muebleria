import { BrandLogo } from '@components/ui/BrandLogo';
import type { SaleDetail, SalePaymentRecord } from '@lib/types';
import { BUSINESS } from '../../business';
import { useSettings } from '@hooks/useApi';
import { day, formatFolio, mxn } from '@lib/utils/format';

interface PrintDocsProps {
  sale: SaleDetail;
  doc: string;
}

function VerificationMark({ folio, docType }: { folio: string; docType: string }) {
  const seed = (folio + docType).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const cells = Array.from({ length: 25 }, (_, i) => ((seed * (i + 7)) % 11) > 4);
  return (
    <div className="inline-flex flex-col items-center gap-1 p-2 rounded-lg border border-neutral-200 bg-neutral-50">
      <svg width="46" height="46" viewBox="0 0 25 25" aria-hidden="true">
        <rect width="25" height="25" fill="#ffffff" />
        {cells.map((filled, idx) => {
          const x = (idx % 5) * 5;
          const y = Math.floor(idx / 5) * 5;
          return filled ? <rect key={idx} x={x} y={y} width="4.2" height="4.2" fill="#231f1d" rx="0.6" /> : null;
        })}
      </svg>
      <span className="text-[9px] font-mono tracking-wider text-neutral-500 uppercase">{folio}</span>
    </div>
  );
}

export function PrintDocs({ sale: s, doc }: PrintDocsProps) {
  const { data: settings } = useSettings();
  const biz = {
    name: settings?.name ?? BUSINESS.name,
    legalName: settings?.legalName ?? BUSINESS.legalName,
    address: settings?.address ?? BUSINESS.address,
    city: settings?.city ?? BUSINESS.city,
    phone: settings?.phone ?? BUSINESS.phone,
    lateInterest: settings?.lateInterest ?? BUSINESS.lateInterest,
    creditTerms: settings?.creditTerms ?? BUSINESS.creditTerms,
    warranty: settings?.warranty ?? BUSINESS.warranty,
    privacy: settings?.privacy ?? BUSINESS.privacy,
  };

  const c = s.customerData;
  const address = c ? [c.address, c.neighborhood, c.city].filter(Boolean).join(', ') : '';
  const folioStr = `#${formatFolio(s.id)}`;
  const receipt: SalePaymentRecord | undefined = s.payments.find((p) => `recibo-${p.id}` === doc && !p.voided);

  const receiptIdx = receipt ? s.payments.findIndex((p) => p.id === receipt.id) : -1;
  const paidBefore = receiptIdx > 0
    ? s.payments.slice(0, receiptIdx).filter((p) => !p.voided).reduce((acc, p) => acc + p.amount, 0)
    : 0;
  const balanceBefore = receipt?.balance_before ?? Math.max(0, Math.round((s.total - paidBefore) * 100) / 100);
  const newBalance = receipt?.balance_after ?? Math.max(0, Math.round((balanceBefore - (receipt?.amount ?? 0)) * 100) / 100);

  const header = (title: string, subtitle?: string, balanceOverride?: number) => (
    <div className="mb-6">
      <div className="flex flex-wrap justify-between items-start gap-4 pb-5 border-b-2 border-neutral-900">
        <div className="flex items-start gap-4">
          <div className="shrink-0 rounded-xl border-2 border-neutral-900 bg-white px-2.5 py-1.5 shadow-sm">
            <BrandLogo size="custom" tone="dark" svgClassName="h-20 w-auto" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Nova Furniture · Sistema Comercial</p>
            <h2 className="text-lg font-extrabold text-neutral-900 tracking-tight">{biz.name}</h2>
            <p className="text-xs text-neutral-600">{biz.address}, {biz.city} · Tel. {biz.phone}</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="text-right">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-neutral-100 text-neutral-800 border border-neutral-300 mb-1">
              {subtitle ?? (s.type === 'credito' ? 'Operación a Crédito' : 'Operación de Contado')}
            </span>
            <h3 className="text-base font-extrabold text-neutral-900 uppercase tracking-tight">{title}</h3>
            <p className="text-xs text-neutral-600 font-mono mt-0.5">
              Folio {folioStr} · Fecha {day(s.created_at)}
            </p>
            {s.seller && <p className="text-[11px] text-neutral-500">Vendedor: {s.seller}</p>}
          </div>
          <VerificationMark folio={folioStr} docType={doc} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Datos del Cliente</p>
          <p className="font-bold text-neutral-900 text-sm">{c?.name ?? s.customer ?? 'Público en General'}</p>
          <p className="text-neutral-600">Tel: <span className="font-medium">{c?.phone ?? s.phone ?? '—'}</span></p>
          <p className="text-neutral-600">Domicilio: {address || 'Domicilio en mostrador'}</p>
        </div>
        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">{receipt ? 'Referencia de la Venta' : 'Resumen de Cuenta'}</p>
          <div className="flex justify-between">
            <span className="text-neutral-600">Total operación:</span>
            <span className="font-bold tabular-nums text-neutral-900">{mxn(s.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-600">{receipt ? 'Saldo anterior al recibo:' : 'Abonado / Enganche:'}</span>
            <span className="font-semibold tabular-nums text-neutral-900">{mxn(receipt ? balanceBefore : s.paid)}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-neutral-200">
            <span className="font-semibold text-neutral-800">{receipt ? 'Nuevo saldo:' : 'Saldo pendiente:'}</span>
            <span className="font-extrabold tabular-nums text-neutral-900">{mxn(receipt ? newBalance : balanceOverride ?? s.balance)}</span>
          </div>
        </div>
      </div>
    </div>
  );

  const itemsTable = (
    <div className="mb-5 overflow-hidden rounded-xl border border-neutral-200">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-neutral-900 text-white">
            <th className="px-3 py-2 text-center font-semibold">Cantidad</th>
            <th className="px-3 py-2 text-left font-semibold">Descripción</th>
            <th className="px-3 py-2 text-right font-semibold">Precio unitario</th>
            <th className="px-3 py-2 text-right font-semibold">Importe</th>
          </tr>
        </thead>
        <tbody>
          {s.items.map((item, idx) => (
            <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/80'}>
              <td className="px-3 py-2 text-center font-semibold tabular-nums border-t border-neutral-200">{item.qty}</td>
              <td className="px-3 py-2 font-medium text-neutral-900 border-t border-neutral-200">
                {item.name}
                <span className="block text-[10px] font-mono text-neutral-500">{item.sku}</span>
                {item.return_reason && (
                  <span className="block text-[10px] text-red-700 font-semibold">Devuelta: {item.return_reason}</span>
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums border-t border-neutral-200">{mxn(item.unit_price)}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums border-t border-neutral-200">{mxn(item.qty * item.unit_price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const totalsBlock = (
    <div className="flex justify-end mb-6">
      <div className="w-full sm:w-72 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs space-y-1.5">
        <div className="flex justify-between text-neutral-600">
          <span>Subtotal</span>
          <span className="tabular-nums font-medium">{mxn(s.subtotal)}</span>
        </div>
        {s.discount > 0 && (
          <div className="flex justify-between text-neutral-700">
            <span>Descuento aplicado</span>
            <span className="tabular-nums font-medium">-{mxn(s.discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-neutral-600">
          <span>IVA</span>
          <span className="tabular-nums">Incluido</span>
        </div>
        <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1.5 border-t border-neutral-200">
          <span>Total</span>
          <span className="tabular-nums">{mxn(s.total)}</span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Enganche / pago inicial</span>
          <span className="tabular-nums">{mxn(s.down_payment)}</span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Total pagado a la fecha</span>
          <span className="tabular-nums font-semibold">{mxn(s.paid)}</span>
        </div>
        <div className="flex justify-between font-bold text-neutral-900 pt-1 border-t border-neutral-200">
          <span>Saldo restante</span>
          <span className="tabular-nums">{mxn(s.balance)}</span>
        </div>
      </div>
    </div>
  );

  const signaturePad = (label: string, caption?: string) => (
    <div className="flex-1 min-w-[200px] pt-10">
      <div className="border-t border-neutral-400 pt-2 text-center">
        <p className="text-xs font-bold text-neutral-800">{label}</p>
        {caption && <p className="text-[10px] text-neutral-500 mt-0.5">{caption}</p>}
      </div>
    </div>
  );

  let body: React.ReactNode = null;

  if (receipt) {
    body = (
      <>
        {header(`Recibo de Pago #${receipt.id}`, 'Comprobante de Abono', newBalance)}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-xs">
          <div className="p-3.5 rounded-xl bg-neutral-900 text-white">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-300">Cantidad abonada</p>
            <p className="text-xl font-extrabold tabular-nums mt-1">{mxn(receipt.amount)}</p>
            <p className="text-[11px] text-neutral-300 mt-0.5 capitalize">Forma de pago: {receipt.method}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] font-bold uppercase text-neutral-500">Saldo anterior</p>
            <p className="text-lg font-bold tabular-nums mt-1">{mxn(balanceBefore)}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 border-2 border-neutral-900">
            <p className="text-[10px] font-bold uppercase text-neutral-700">Nuevo saldo</p>
            <p className="text-xl font-extrabold tabular-nums mt-1">{mxn(newBalance)}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] font-bold uppercase text-neutral-500">Detalle</p>
            <p className="font-semibold text-neutral-900 mt-1 capitalize">{receipt.concept}</p>
            <p className="text-[11px] text-neutral-600 mt-0.5">Fecha: {day(receipt.created_at)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad(`Recibió: ${receipt.user_name ?? biz.name}`, 'Cajero / Cobranza autorizada')}
          {signaturePad(c?.name ?? s.customer ?? 'Cliente', 'Conformidad del cliente')}
        </div>
      </>
    );
  } else if (doc === 'contrato') {
    const financingDiff = Math.max(0, s.total - (s.cash_price ?? s.subtotal));
    body = (
      <>
        {header('Contrato de Compraventa a Crédito', 'Documento Contractual')}
        {itemsTable}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 text-xs">
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Precio Contado</p>
            <p className="font-bold tabular-nums">{mxn(s.cash_price ?? s.subtotal)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Total Crédito</p>
            <p className="font-bold tabular-nums text-neutral-900">{mxn(s.total)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Enganche Inicial</p>
            <p className="font-bold tabular-nums">{mxn(s.down_payment)}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
            <p className="text-[10px] text-neutral-500 uppercase">Plan Pactado</p>
            <p className="font-bold">{s.num_payments ?? 0} pagos {s.frequency ?? ''}</p>
          </div>
        </div>

        {s.installments.length > 0 && (
          <div className="mb-5">
            <p className="text-xs font-bold text-neutral-800 mb-2 uppercase tracking-wide">Calendario de Amortización</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 text-[11px]">
              {s.installments.map((inst) => {
                const paid = Number(inst.paid ?? 0);
                const covered = paid >= inst.amount - 0.01;
                return (
                  <div
                    key={inst.number}
                    className={`p-2 rounded-lg border ${covered ? 'bg-neutral-100 border-neutral-400 text-neutral-900' : 'bg-white border-neutral-200 text-neutral-800'}`}
                  >
                    <div className="flex justify-between font-bold">
                      <span>#{inst.number}</span>
                      <span className="tabular-nums">{mxn(inst.amount)}</span>
                    </div>
                    <p className="text-[10px] text-neutral-500">{day(inst.due_date)} {covered ? '· Pagado' : ''}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-[11px] leading-relaxed text-neutral-700 space-y-1.5 mb-4">
          <p><strong>1. Objeto y Financiamiento:</strong> El comprador adquiere los muebles descritos bajo esquema de crédito con cargo financiero de {mxn(financingDiff)}.</p>
          <p><strong>2. Interés Moratorio:</strong> En caso de atraso en cualquier parcialidad, aplicará {biz.lateInterest}.</p>
          <p><strong>3. Liquidación Anticipada:</strong> {biz.creditTerms}</p>
        </div>

        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma del Comprador', c?.name ?? s.customer ?? 'Titular de la cuenta')}
          {signaturePad('Representante Autorizado', biz.legalName)}
        </div>
      </>
    );
  } else if (doc === 'pagare') {
    const lastDue = s.installments[s.installments.length - 1]?.due_date;
    const principal = Math.max(0, s.total - s.down_payment);
    body = (
      <>
        {header('Pagaré Mercantil Único', 'Título de Crédito')}
        <div className="p-5 rounded-2xl border-2 border-neutral-800 bg-[#fdfbf8] space-y-4 text-xs leading-relaxed text-neutral-800">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-neutral-300">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Bueno por</p>
              <p className="text-2xl font-extrabold font-mono text-neutral-900">{mxn(principal)} MXN</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Vencimiento</p>
              <p className="text-sm font-bold text-neutral-900">{lastDue ? day(lastDue) : 'A la vista'}</p>
            </div>
          </div>
          <p>
            Debe(mos) y pagaré(mos) incondicionalmente por este <strong>PAGARÉ</strong> a la orden de{' '}
            <strong>{biz.legalName}</strong> en la plaza de <strong>{biz.city}</strong>, la cantidad de{' '}
            <strong>{mxn(principal)} MXN</strong>, valor recibido en mercancía mobiliaria a entera satisfacción según folio{' '}
            <strong>{folioStr}</strong>, liquidable mediante {s.num_payments ?? 1} parcialidades {s.frequency ?? 'pactadas'}.
          </p>
          <p>
            La falta de pago puntual de cualquier abono dará por vencido anticipadamente el saldo insoluto y generará un interés moratorio de{' '}
            <strong>{biz.lateInterest}</strong> hasta su total liquidación.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 text-[11px]">
            <div>
              <p className="font-bold text-neutral-900">Datos del Suscriptor (Deudor)</p>
              <p>Nombre: {c?.name ?? s.customer ?? '—'}</p>
              <p>Teléfono: {c?.phone ?? s.phone ?? '—'}</p>
              <p>Domicilio: {address || '________________________________'}</p>
            </div>
            <div>
              <p className="font-bold text-neutral-900">Lugar y Fecha de Suscripción</p>
              <p>{biz.city}, a {day(s.created_at)}</p>
              <p className="mt-2 text-neutral-500">Acepto los términos y calendario del crédito.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma del Suscriptor / Deudor', c?.name ?? s.customer ?? '')}
          {signaturePad('Aval / Testigo (Opcional)', 'Nombre y firma')}
        </div>
      </>
    );
  } else if (doc === 'garantia') {
    body = (
      <>
        {header('Póliza de Garantía Oficial', 'Certificado de Calidad')}
        {itemsTable}
        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 leading-relaxed space-y-2 mb-4">
          <p className="font-bold text-neutral-900 uppercase text-[11px]">Cobertura y Condiciones</p>
          <p>{biz.warranty}</p>
          <p className="text-neutral-600">
            Para hacer válida la garantía es indispensable presentar esta póliza o el folio de compra {folioStr} sin alteraciones.
          </p>
        </div>
        <div className="flex flex-wrap gap-10">
          {signaturePad('Sello y Autorización', biz.name)}
          {signaturePad('Recibí Póliza de Conformidad', c?.name ?? s.customer ?? 'Cliente')}
        </div>
      </>
    );
  } else if (doc === 'privacidad') {
    body = (
      <>
        {header('Aviso de Privacidad Integral', 'Protección de Datos')}
        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 leading-relaxed space-y-2 mb-4">
          <p><strong>Responsable:</strong> {biz.legalName}, con domicilio en {biz.address}, {biz.city}.</p>
          <p>{biz.privacy}</p>
          <p className="text-neutral-600">
            Usted tiene derecho a conocer, rectificar o cancelar sus datos personales directamente en sucursal o al teléfono {biz.phone}.
          </p>
        </div>
        {signaturePad('Firma de Consentimiento del Titular', c?.name ?? s.customer ?? 'Cliente')}
      </>
    );
  } else {
    body = (
      <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-neutral-700 border-b border-neutral-200 pb-2">
          <span>@novafurniture25 · Facebook: Nova Furniture</span>
          <span>WhatsApp {biz.phone}</span>
        </div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs leading-relaxed">
            <p className="font-bold">{biz.address}</p>
            <p>Lunes a sábado 10:00am a 7:00pm</p>
            <p>WhatsApp {biz.phone}</p>
          </div>
          <div className="shrink-0 rounded-xl border-2 border-[#b4532a] bg-white px-3 py-1.5 shadow-sm">
            <BrandLogo size="custom" tone="dark" svgClassName="h-24 w-auto" />
          </div>
          <div className="border-2 border-red-700 rounded px-4 py-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-red-700">Folio</p>
            <p className="text-2xl font-extrabold text-red-700 tabular-nums">{formatFolio(s.id)}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs mb-5">
          <p><strong>Nombre:</strong> {c?.name ?? s.customer ?? '________________________'}</p>
          <p><strong>Teléfono:</strong> {c?.phone ?? s.phone ?? '________________'}</p>
          <p><strong>Dirección:</strong> {c?.address ?? '________________________'}</p>
          <p><strong>Ciudad y Estado:</strong> {c?.city ?? biz.city}</p>
          <p><strong>Día/Mes/Año:</strong> {day(s.created_at)}</p>
          <p><strong>Vendedor:</strong> {s.seller ?? '________________'}</p>
        </div>
        {itemsTable}
        {totalsBlock}
        {s.notes && (
          <div className="mb-4 p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800">
            <strong>Notas de venta / entrega:</strong> {s.notes}
          </div>
        )}
        <div className="flex flex-wrap gap-10">
          {signaturePad('Firma de Recibido de Conformidad', c?.name ?? s.customer ?? 'Cliente')}
          {signaturePad(`Atendió: ${s.seller ?? biz.name}`, biz.name)}
        </div>
        <div className="mt-6 p-4 border-2 border-neutral-800 rounded-lg text-[11px] leading-relaxed text-neutral-800">
          <p className="font-bold uppercase mb-1">Pagaré</p>
          <p>
            Debo y pagaré incondicionalmente a la orden de <strong>{biz.legalName}</strong> la cantidad total de este documento,
            valor de la mercancía recibida de conformidad. De no ser cubierto oportunamente, causará intereses moratorios de acuerdo a nuestras políticas ({biz.lateInterest}).
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="nova-print-root bg-white text-neutral-900 p-6 sm:p-8 rounded-2xl border border-neutral-200 shadow-sm print:shadow-none print:border-0 print:p-0">
      {body}
      <div className="mt-8 pt-3 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-neutral-400">
        <span>Documento emitido por {biz.name}</span>
        <span>Conserve este comprobante para aclaraciones, entregas y garantías</span>
      </div>
    </div>
  );
}
